import * as THREE from "three"
import { createArenaBowl } from "./arena/bowl"
import {
  createArenaCrowd,
  setArenaCrowdPulse,
  setArenaCrowdTime,
} from "./arena/crowd"
import { createArenaFloor } from "./arena/floor"
import {
  createArenaHaze,
  ARENA_FOG_FAR as HAZE_FOG_FAR,
  ARENA_FOG_NEAR as HAZE_FOG_NEAR,
} from "./arena/haze"
import { createArenaPaint } from "./arena/paint"
import { ARENA_RIG as RIG } from "./arena/params"
import {
  ARENA_PULSE_GLOW_LIFT,
  createArenaPulseState,
  stepArenaPulse,
  triggerArenaPulse,
} from "./arena/pulse"
import { createArenaShell } from "./arena/shell"
import { RANCH_SKY } from "./environment"
import { disposeObject3D } from "./scene-utils"

/**
 * Broadcast arena environment: a bright, formal competition floor (no
 * moss, no golden hour), a painted boundary that frames the fight, a
 * procedural multi-tier stadium bowl with fascia and circulation band, a
 * layered backdrop/roof shell with warm broadcast fixtures, a deterministic
 * instanced crowd with shader sway, and an even, high-key "broadcast" rig
 * that replaces the ranch's warm one while the arena is on screen. Floor
 * and backdrop stay mid-tone so the tracked fighter silhouettes keep their
 * contrast against the set.
 */

/**
 * Arena backdrop tone. Fog dissolves everything past the stands into this
 * slate navy, so the horizon behind the crowd reads as a lit venue bowl
 * instead of the ranch's sunset. Darker than the floor: it is the constant
 * backdrop fighters are read against.
 */
export const ARENA_SKY = 0x323d54

/** Fog distance where the stands end and the venue bowl takes over. */
export const ARENA_FOG_NEAR = HAZE_FOG_NEAR
export const ARENA_FOG_FAR = HAZE_FOG_FAR

export interface ArenaHandle {
  /** The whole arena set; visibility is driven by setBlend. */
  group: THREE.Group
  /**
   * Cross-fade control, 0 = fully ranch (arena hidden, ranch sky), 1 =
   * fully broadcast (arena shown, arena sky). Drives the arena lights'
   * intensity from zero and swaps the fog color so the horizon changes
   * with the set.
   */
  setBlend(k: number): void
  /**
   * Drive ambient arena animation from the shared atmosphere clock
   * (seconds). Reduced motion freezes the current pose; non-finite time
   * is ignored. No per-frame allocations.
   */
  update(time: number, reducedMotion?: boolean): void
  /** Retrigger the restrained crowd/fixture energy pulse (0..1). */
  pulse(strength: number): void
  /** Current bounded pulse energy (0 at rest / under reduced motion). */
  pulseEnergy(): number
  /** Free the arena set's GPU resources and detach it from the scene. */
  dispose(): void
}

interface GlowMaterial {
  material: THREE.MeshLambertMaterial
  base: number
}

export function buildArena(scene: THREE.Scene): ArenaHandle {
  const group = new THREE.Group()
  group.name = "arena"

  // Show floor: a lit procedural court disc big enough that the boundary
  // ring is the edge you see; beyond it the barrier, stands and bowl exist.
  const floor = createArenaFloor()
  group.add(floor)

  // Painted court: boundary frame (the resolver's own fence), warm outer
  // trim, center ring/emblem, and corner/edge markings — all below the FX
  // decal base and above the floor.
  for (const part of createArenaPaint()) group.add(part)

  // Rebuilt stadium bowl: barrier + cap, stepped seating bands, fascia with
  // emissive trim, and the concourse circulation band. All merged by
  // material and outside the show-floor apron.
  for (const piece of createArenaBowl()) group.add(piece)

  // Layered backdrop/roof shell and broadcast fixtures: enclosing dome,
  // drum, canopy, warm trim, instanced truss ribs, light banks and
  // scoreboard-like frames.
  for (const piece of createArenaShell()) group.add(piece)

  // Deterministic multi-tier instanced crowd (one draw, shader sway).
  const crowd = createArenaCrowd()
  group.add(crowd)

  // Venue atmosphere: low-alpha haze shell, fixture light cones and seeded
  // drifting motes on the shared arena clock.
  const haze = createArenaHaze()
  for (const object of haze.objects) group.add(object)

  // Broadcast lighting rig: lives inside the group so it swaps with the
  // set. Intensities start at zero and ride the cross-fade in setBlend.
  const ambient = new THREE.AmbientLight(RIG.ambient.color, 0)
  const hemi = new THREE.HemisphereLight(RIG.hemi.sky, RIG.hemi.ground, 0)
  const key = new THREE.DirectionalLight(RIG.key.color, 0)
  key.position.set(0, 9.5, 5)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.camera.left = -9
  key.shadow.camera.right = 9
  key.shadow.camera.top = 9
  key.shadow.camera.bottom = -9
  key.shadow.camera.near = 1
  key.shadow.camera.far = 22
  const rim = new THREE.DirectionalLight(RIG.rim.color, 0)
  rim.position.set(-4, 7, -6)
  group.add(ambient, hemi, key, rim)

  // Collect fixture/trim glow materials once so setBlend scales their
  // emissive intensity linearly without per-frame traversals.
  const glowMaterials: GlowMaterial[] = []
  for (const child of group.children) {
    if (!(child instanceof THREE.Mesh)) continue
    const material = child.material
    if (!(material instanceof THREE.MeshLambertMaterial)) continue
    const base = material.userData.arenaGlow
    if (typeof base === "number" && Number.isFinite(base)) {
      material.emissiveIntensity = 0
      glowMaterials.push({ material, base })
    }
  }

  group.visible = false
  scene.add(group)

  // Fog swap: the ranch dissolves into its dusk amber, the arena into the
  // lit slate bowl. Blend lerps the shared fog color so the swap reads as
  // one continuous cross-fade, not a cut.
  const fog = scene.fog instanceof THREE.Fog ? scene.fog : null
  const ranchFog = new THREE.Color(RANCH_SKY)
  const arenaFog = new THREE.Color(ARENA_SKY)
  const pulseState = createArenaPulseState()
  let blendValue = 0
  let reduced = false
  let lastTime: number | null = null
  let disposed = false

  // Pulse energy drives the restrained crowd ripple uniform and the fixture
  // trim emissive lift; at rest (energy 0) glow is exactly base * blend.
  const applyPulse = (): void => {
    const energy = reduced ? 0 : pulseState.energy
    setArenaCrowdPulse(crowd, energy, reduced)
    const lift = 1 + energy * ARENA_PULSE_GLOW_LIFT
    for (const glow of glowMaterials) {
      glow.material.emissiveIntensity = glow.base * blendValue * lift
    }
  }

  const handle: ArenaHandle = {
    group,
    setBlend(k) {
      if (disposed) return
      const blend = Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 0
      blendValue = blend
      const visible = blend > 0.001
      group.visible = visible
      if (!visible) lastTime = null
      haze.setBlend(blend)
      ambient.intensity = RIG.ambient.intensity * blend
      hemi.intensity = RIG.hemi.intensity * blend
      key.intensity = RIG.key.intensity * blend
      rim.intensity = RIG.rim.intensity * blend
      applyPulse()
      if (fog) {
        fog.color.copy(ranchFog).lerp(arenaFog, blend)
        fog.near = THREE.MathUtils.lerp(16, ARENA_FOG_NEAR, blend)
        fog.far = THREE.MathUtils.lerp(30, ARENA_FOG_FAR, blend)
      }
    },
    update(time, reducedMotion = false) {
      if (disposed || blendValue <= 0.001) {
        lastTime = null
        return
      }
      reduced = reducedMotion
      if (reducedMotion) {
        stepArenaPulse(pulseState, 0, true)
      } else if (Number.isFinite(time) && lastTime !== null) {
        const dt = time - lastTime
        if (dt > 0) stepArenaPulse(pulseState, dt, false)
      }
      if (Number.isFinite(time)) lastTime = time
      setArenaCrowdTime(crowd, time, reducedMotion)
      haze.update(time, reducedMotion)
      applyPulse()
    },
    pulse(strength) {
      if (disposed) return
      triggerArenaPulse(pulseState, strength, reduced)
      applyPulse()
    },
    pulseEnergy() {
      return disposed || reduced ? 0 : pulseState.energy
    },
    dispose() {
      if (disposed) return
      // Zero the blend while every material/light is still live, then free
      // each attached resource exactly once. Haze owns a Points cloud too
      // (the group traversal frees only Meshes), so dispose it explicitly
      // before the remaining Mesh pass.
      handle.setBlend(0)
      disposed = true
      haze.dispose()
      disposeObject3D(group)
      key.shadow.dispose()
      // Detach every child (meshes, Points, lights) from the group so a
      // disposed set cannot keep GPU or scene references alive.
      group.clear()
      scene.remove(group)
    },
  }

  return handle
}
