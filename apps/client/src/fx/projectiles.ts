import * as THREE from "three"
import { lookFor, PROJECTILE_LIFE_MS, type ShotLook } from "../move-fx"
import { SHOT_ORIGIN_Y, SHOT_TARGET_Y } from "./fx-data"
import { pulseScale, shotArc, trailLag, wobbleZ } from "./fx-math"
import {
  FULL_CLOCK_OPTIONS,
  REDUCED_CLOCK_OPTIONS,
  ShaderClock,
  setFxMaterialTime,
} from "./glsl/clock"
import {
  createFxMaterialCache,
  type FxMaterialCache,
} from "./glsl/material-factory"
import type { EffectLoop } from "./loop"
import {
  buildShotCore,
  buildTrail,
  shotCoreSpec,
  shotTrailSpec,
} from "./shot-geometry"
import { buildTrailRibbon, type TrailRibbon } from "./trail-ribbon"

/**
 * The projectile layer: in-flight shots (a Fresnel shader core with an
 * arced, lagging shader-driven trail) advanced on the shared effect loop.
 */

/** One in-flight shot: a Fresnel core with an arced, lagging trail. */
interface Projectile {
  mesh: THREE.Object3D
  trail: THREE.Mesh[]
  ribbon?: TrailRibbon
  coreMaterial: THREE.ShaderMaterial
  trailMaterial: THREE.ShaderMaterial
  from: THREE.Vector3
  to: THREE.Vector3
  elapsed: number
  life: number
  look: ShotLook
}

export interface ProjectileLayerHost {
  arenaGroup: THREE.Group
  loop: EffectLoop
  /** Motion preference provider; reduced motion freezes shader flow. */
  pref?: () => "full" | "reduced"
  /** Active camera position provider for camera-facing trail ribbons. */
  viewPosition?: () => THREE.Vector3
  /** Trail representation: shader quad strip (default) or legacy segments. */
  trailStyle?: "ribbon" | "segments"
}

export interface ProjectileLayer {
  /** Launch a shot from the thrower's mouth line at the victim's chest.
   * `moveId` selects the row's `MOVE_SHOT_LOOK` override; without it the
   * shot renders its element default. */
  spawn(
    from: { group: { position: THREE.Vector3 } },
    to: { group: { position: THREE.Vector3 } },
    element: string | undefined,
    opts?: { size?: number; life?: number; spread?: number; moveId?: string },
  ): void
  /** Position of the oldest shot in flight, for camera-director framing. */
  firstPosition(): THREE.Vector3 | null
  /** Core mesh of the oldest shot in flight, for interpreter-level tests. */
  firstMesh(): THREE.Object3D | null
  /** Trail mesh of the oldest shot in flight, for interpreter-level tests. */
  firstTrailMesh(): THREE.Object3D | null
  /** Free every shot still in flight. */
  disposeAll(): void
}

export function createProjectileLayer(
  host: ProjectileLayerHost,
): ProjectileLayer {
  const { arenaGroup, loop, viewPosition } = host
  const pref = host.pref ?? (() => "full")
  const trailStyle = host.trailStyle ?? "ribbon"
  const projectiles: Projectile[] = []
  const materials: FxMaterialCache = createFxMaterialCache()
  const shaderClock = new ShaderClock()

  // Scratch vectors hoisted out of the frame loop - the quality gate
  // forbids per-frame allocations while the fight is live.
  const shotDir = new THREE.Vector3()
  const shotPos = new THREE.Vector3()
  const segPos = new THREE.Vector3()
  const disposedGeo = new Set<THREE.BufferGeometry>()

  /** Dispose geometry only; shared shader materials are released via cache. */
  const disposeGeometries = (root: THREE.Object3D): void => {
    disposedGeo.clear()
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      if (disposedGeo.has(obj.geometry)) return
      disposedGeo.add(obj.geometry)
      obj.geometry.dispose()
    })
  }

  /** Free the shot's core + trail meshes/materials and drop it from the pool. */
  const retireShot = (p: Projectile, index: number): void => {
    disposeGeometries(p.mesh)
    arenaGroup.remove(p.mesh)
    for (const seg of p.trail) {
      disposeGeometries(seg)
      arenaGroup.remove(seg)
    }
    materials.release(p.coreMaterial)
    materials.release(p.trailMaterial)
    projectiles.splice(index, 1)
  }

  /** Advance the shots: returns false when none are in flight. */
  const projectileStep = (dtMs: number): boolean => {
    shaderClock.advance(
      dtMs,
      pref() === "reduced" ? REDUCED_CLOCK_OPTIONS : FULL_CLOCK_OPTIONS,
    )
    const time = shaderClock.time
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i]
      if (!p) continue
      setFxMaterialTime(p.coreMaterial, time)
      setFxMaterialTime(p.trailMaterial, time)
      p.elapsed += dtMs
      const t = p.elapsed / p.life
      shotDir.copy(p.to).sub(p.from)
      const travel = Math.min(1, t)
      shotPos.copy(p.from).addScaledVector(shotDir, travel)
      // Look-driven flight: arc lift, wobble, spin, pulse per element.
      shotPos.y += shotArc(travel, p.look.arc)
      if (p.look.wobble !== undefined && p.look.wobble > 0) {
        // Water streams with a slight side-to-side ripple across the lane.
        shotPos.z += wobbleZ(p.elapsed, p.look.wobble)
      }
      p.mesh.position.copy(shotPos)
      if (p.look.spin !== undefined && p.look.spin > 0) {
        // Seeds tumble; embers corkscrew around the travel axis.
        p.mesh.rotation.z += p.look.spin * dtMs
        p.mesh.rotation.x += p.look.spin * 0.6 * dtMs
      }
      if (p.look.pulse !== undefined && p.look.pulse > 0) {
        const s = pulseScale(p.elapsed, p.look.pulse)
        p.mesh.scale.setScalar(s)
      }
      if (p.ribbon !== undefined) {
        p.ribbon.update(p.from, shotDir, travel, p.look.arc, viewPosition?.())
      } else {
        // Trail lags behind it along the same line, with the same arc lift.
        for (let s = 0; s < p.trail.length; s++) {
          const lag = trailLag(travel, s)
          segPos.copy(p.from).addScaledVector(shotDir, lag)
          segPos.y += shotArc(lag, p.look.arc)
          p.trail[s]?.position.copy(segPos)
        }
      }
      if (t >= 1) {
        // Impact punctures: vanish (the impact step supplies the reaction).
        retireShot(p, i)
      }
    }
    return projectiles.length > 0
  }

  /** A Fresnel shader core plus a shader-driven trail in the look family. */
  const spawn = (
    from: { group: { position: THREE.Vector3 } },
    to: { group: { position: THREE.Vector3 } },
    element: string | undefined,
    opts?: { size?: number; life?: number; spread?: number; moveId?: string },
  ): void => {
    const size = opts?.size ?? 1
    // The row's flight look rides with the launch: fork/needle rows render
    // their own geometry while every other row keeps its element default.
    const look = lookFor(element, opts?.moveId)
    // Launch from the thrower's mouth line, land on the victim's chest.
    // `spread` fans the landing point sideways across the lane (z) for
    // volley choreography.
    const origin = from.group.position.clone()
    origin.y += SHOT_ORIGIN_Y
    const target = to.group.position.clone()
    target.y += SHOT_TARGET_Y
    if (opts?.spread) target.z += opts.spread
    const coreMaterial = materials.acquire(shotCoreSpec(element, look))
    const trailMaterial = materials.acquire(shotTrailSpec(element, look))
    setFxMaterialTime(coreMaterial, shaderClock.time)
    setFxMaterialTime(trailMaterial, shaderClock.time)
    // Core built from the look descriptor (FR5): ember + halo, seed
    // cluster, teardrop, or the neutral orb.
    const core = buildShotCore(look, size, element, coreMaterial)
    core.position.copy(origin)
    if (
      !(look.pulse !== undefined && look.pulse > 0) &&
      (look.stretch ?? 1) > 1.2
    ) {
      // Stretched shots face downrange once at spawn: the flight line is
      // fixed per shot, so a per-frame lookAt was redundant - and it kept
      // overwriting the spin the step accumulates, so a spun streak (wind)
      // never corkscrewed. The guard mirrors the per-frame predicate it
      // replaces exactly: water's pulse path never faced downrange and
      // still must not. Holding y at the origin keeps the aim horizontal,
      // matching the old branch's semantic.
      core.lookAt(target.x, origin.y, target.z)
    }
    arenaGroup.add(core)

    let trail: THREE.Mesh[]
    let ribbon: TrailRibbon | undefined
    if (trailStyle === "ribbon") {
      ribbon = buildTrailRibbon(look, size, trailMaterial)
      trail = [ribbon.mesh]
      shotDir.copy(target).sub(origin)
      ribbon.update(origin, shotDir, 0, look.arc, viewPosition?.())
      arenaGroup.add(ribbon.mesh)
    } else {
      trail = buildTrail(look, size, element, trailMaterial)
      for (const seg of trail) {
        seg.position.copy(origin)
        arenaGroup.add(seg)
      }
    }
    projectiles.push({
      mesh: core,
      trail,
      ...(ribbon !== undefined ? { ribbon } : {}),
      coreMaterial,
      trailMaterial,
      from: origin,
      to: target,
      elapsed: 0,
      life: opts?.life ?? PROJECTILE_LIFE_MS,
      look,
    })
    // The shared loop's clock makes stale-tick re-anchoring unnecessary.
    loop.add(projectileStep)
  }

  return {
    spawn,
    firstPosition() {
      return projectiles[0]?.mesh.position ?? null
    },
    firstMesh() {
      return projectiles[0]?.mesh ?? null
    },
    firstTrailMesh() {
      return projectiles[0]?.trail[0] ?? null
    },
    disposeAll() {
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i]
        if (p) retireShot(p, i)
      }
      materials.releaseAll()
      shaderClock.reset()
    },
  }
}
