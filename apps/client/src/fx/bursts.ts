import * as THREE from "three"
import { type BurstStyle, elementColor } from "../move-fx"
import {
  burstPhysics,
  FLASH_SHELL_MAX_RADIUS,
  PROJECTILE_RADIUS,
  SHOT_TARGET_Y,
} from "./fx-data"
import { burstVelocity, fadeOver, swayDrift } from "./fx-math"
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
import { FX_SEED_VARIANTS } from "./glsl/primitives"
import type { EffectLoop } from "./loop"

/**
 * The burst layer, moved verbatim out of `staging-fx.ts`: elemental pops —
 * an expanding glow flash plus fragments that scatter, fall, shrink and fade.
 */

/** One flying fragment of the element burst. */
interface BurstParticle {
  mesh: THREE.Mesh
  /** World-space velocity, units per second. */
  vel: THREE.Vector3
  /** Angular speed around the travel axis, radians per second. */
  spin: number
  /** Phase offset for the lateral sway sine, radians. */
  swayPhase: number
}

/**
 * A live elemental burst: an expanding glow flash plus fragments that
 * scatter outward, fall under gravity, shrink and fade.
 */
interface Burst {
  /** Expanding glow shell, removed once its fade completes. */
  flash: THREE.Mesh | null
  /** Procedural shader impact ring (authored `ring` style only). */
  ring: THREE.Mesh | null
  ringMaterial: THREE.ShaderMaterial | null
  /** Seed slot in 0..FX_SEED_VARIANTS-1 reserved for the live ring, if any. */
  ringSeed: number | null
  /** Flying fragments, scattered outward and falling. */
  particles: BurstParticle[]
  /** Accumulated burst age (ms), frozen during a hit-stop. */
  elapsed: number
  /** Total burst duration (ms). */
  life: number
  /** How far the glow shell swells over the burst (scale units). */
  flashGrow: number
  /** Downward pull on the fragments, units per second squared. */
  gravity: number
  /** Lateral sine drift on the fragments, units per second. */
  sway: number
}

export interface BurstLayerHost {
  arenaGroup: THREE.Group
  loop: EffectLoop
  /** Motion preference provider (reduced keeps visuals calm). */
  pref: () => "full" | "reduced"
  /** Free a burst's meshes. */
  killMesh: (mesh: THREE.Object3D) => void
}

export interface BurstLayer {
  /** An elemental pop where a blow connects or a shot lands. */
  spawn(
    at: THREE.Vector3,
    element: string | undefined,
    style?: BurstStyle,
  ): void
  /** Free every live burst. */
  disposeAll(): void
  /** How many bursts are alive right now (never more than BURST_MAX). */
  live(): number
}

/** Most impact bursts kept alive at once (FR-8): the oldest is recycled first. */
export const BURST_MAX = 8

/** Pure 32-bit mix returning a deterministic unit value in [0, 1). */
function unitHash(a: number, b: number, c: number, d: number): number {
  let h =
    (Math.imul(a | 0, 0x9e3779b1) ^
      Math.imul(b | 0, 0x85ebca6b) ^
      Math.imul(c | 0, 0xc2b2ae35) ^
      Math.imul(d | 0, 0x27d4eb2f)) >>>
    0
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d) >>> 0
  h ^= h >>> 12
  h = Math.imul(h, 0x297a2d39) >>> 0
  h = (h ^ (h >>> 15)) >>> 0
  return h / 4294967296
}

/** Stable 32-bit salt for element names (0 when omitted). */
function elementSalt(element: string | undefined): number {
  if (!element) return 0
  let h = 2166136261
  for (let i = 0; i < element.length; i++) {
    h ^= element.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h | 0
}

export function createBurstLayer(host: BurstLayerHost): BurstLayer {
  const { arenaGroup, loop, killMesh } = host
  const bursts: Burst[] = []
  const materials: FxMaterialCache = createFxMaterialCache()
  const shaderClock = new ShaderClock()
  let spawnCount = 0

  /** Pick a ring seed slot no live ring burst currently holds. */
  const pickRingSeed = (): number => {
    for (let seed = 0; seed < FX_SEED_VARIANTS; seed++) {
      if (!bursts.some((burst) => burst.ringSeed === seed)) return seed
    }
    return 0
  }

  const disposeBurst = (burst: Burst): void => {
    if (burst.flash) {
      killMesh(burst.flash)
      burst.flash = null
    }
    if (burst.ring) {
      arenaGroup.remove(burst.ring)
      burst.ring.geometry.dispose()
      burst.ring = null
    }
    if (burst.ringMaterial) {
      materials.release(burst.ringMaterial)
      burst.ringMaterial = null
      burst.ringSeed = null
    }
    for (const part of burst.particles) {
      arenaGroup.remove(part.mesh)
      part.mesh.geometry.dispose()
      ;(part.mesh.material as THREE.Material).dispose()
    }
    burst.particles.length = 0
  }

  /** Advance every live burst: flash swells and fades, fragments scatter. */
  const burstStep = (dtMs: number): boolean => {
    const dt = dtMs / 1000
    shaderClock.advance(
      dtMs,
      host.pref() === "reduced" ? REDUCED_CLOCK_OPTIONS : FULL_CLOCK_OPTIONS,
    )
    const time = shaderClock.time
    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i]
      if (!burst) continue
      burst.elapsed += dtMs
      const k = Math.min(1, burst.elapsed / burst.life)
      if (burst.flash) {
        const flashMat = burst.flash.material as THREE.MeshBasicMaterial
        burst.flash.scale.setScalar(1 + k * burst.flashGrow)
        // Soft quadratic falloff: the additive shell never white-outs a frame.
        flashMat.opacity = fadeOver(0.32, k * k)
      }
      if (burst.ring && burst.ringMaterial) {
        setFxMaterialTime(burst.ringMaterial, time)
        const progress = burst.ringMaterial.uniforms.uProgress
        if (progress !== undefined) progress.value = k
      }
      for (const part of burst.particles) {
        part.vel.y -= burst.gravity * dt
        part.mesh.position.addScaledVector(part.vel, dt)
        if (burst.sway > 0) {
          part.mesh.position.x += swayDrift(
            burst.elapsed,
            part.swayPhase,
            burst.sway,
            dt,
          )
        }
        part.mesh.rotation.x += part.spin * dtMs
        part.mesh.rotation.y += part.spin * 0.7 * dtMs
        part.mesh.scale.setScalar(Math.max(0.05, 1 - k))
        ;(part.mesh.material as THREE.MeshBasicMaterial).opacity = fadeOver(
          0.85,
          k,
        )
      }
      if (k >= 1) {
        disposeBurst(burst)
        bursts.splice(i, 1)
      }
    }
    return bursts.length > 0
  }

  const spawn = (
    at: THREE.Vector3,
    element: string | undefined,
    style: BurstStyle = {},
  ): void => {
    if (host.pref() === "reduced") return
    // Bounded accents (FR-8): the oldest burst is recycled first (FIFO, the
    // same policy as the floor marks), so a heavy trade can never grow the
    // layer without bound. Deterministic: spawn order decides, never a roll.
    while (bursts.length >= BURST_MAX) {
      const oldest = bursts.shift()
      if (oldest) disposeBurst(oldest)
    }
    const color = new THREE.Color(style.tint ?? elementColor(element))
    const size = style.size ?? 1
    const puffs = style.puffs ?? 6
    const base = at.clone()
    // Grounded rings (Phase 7 pyre_wall) erupt from the floor: skip the
    // chest-line lift so the flash and fragments start at the target
    // group origin (feet/floor).
    if (style.grounded !== true) base.y += SHOT_TARGET_Y
    let flashShell: THREE.Mesh | null = null
    let flashGrow = style.flashGrow ?? 2.4
    if (style.flash !== false) {
      // Cap the peak world radius (base x (1 + growth)) so even a finisher
      // row with a large authored grow stays inside the fighter's scale.
      let baseRadius = PROJECTILE_RADIUS * 1.2 * size
      if (baseRadius >= FLASH_SHELL_MAX_RADIUS * 0.5) {
        baseRadius = FLASH_SHELL_MAX_RADIUS * 0.5
        flashGrow = 1
      } else {
        flashGrow = Math.min(flashGrow, FLASH_SHELL_MAX_RADIUS / baseRadius - 1)
      }
      flashShell = new THREE.Mesh(
        new THREE.SphereGeometry(baseRadius, 12, 10),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.32,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      )
      flashShell.position.copy(base)
      arenaGroup.add(flashShell)
    }
    let ringMesh: THREE.Mesh | null = null
    let ringMaterial: THREE.ShaderMaterial | null = null
    let ringSeed: number | null = null
    if (style.ring === true) {
      ringSeed = pickRingSeed()
      ringMaterial = materials.acquire({
        kind: "ring",
        element,
        tint: style.tint,
        ring: true,
        seed: ringSeed,
      })
      setFxMaterialTime(ringMaterial, shaderClock.time)
      const ringProgress = ringMaterial.uniforms.uProgress
      if (ringProgress !== undefined) ringProgress.value = 0
      const ringSize = Math.min(
        FLASH_SHELL_MAX_RADIUS * 2,
        PROJECTILE_RADIUS * 8 * size,
      )
      ringMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(ringSize, ringSize),
        ringMaterial,
      )
      ringMesh.rotation.x = -Math.PI / 2
      ringMesh.position.copy(base)
      arenaGroup.add(ringMesh)
    }
    const isRing = style.ring === true
    const spawnSeq = spawnCount++
    const qx = Math.round(base.x * 32) | 0
    const qy = Math.round(base.y * 32) | 0
    const qz = Math.round(base.z * 32) | 0
    const posKey =
      (Math.imul(qx, 0x1b873593) ^
        Math.imul(qy, 0x5bd1e995) ^
        Math.imul(qz, 0x7feb352d)) |
      0
    const styleKey = (elementSalt(element) ^ (isRing ? 0x517cc1b7 : 0)) | 0
    const particles: BurstParticle[] = []
    for (let i = 0; i < puffs; i++) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(PROJECTILE_RADIUS * 0.4 * size, 8, 6),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      )
      mesh.position.copy(base)
      const pKey = i << 3
      const vel = burstVelocity({
        index: i,
        puffs,
        ring: isRing,
        j1: unitHash(spawnSeq, pKey | 0, styleKey, posKey),
        j2: unitHash(spawnSeq, pKey | 1, styleKey, posKey),
        j3: unitHash(spawnSeq, pKey | 2, styleKey, posKey),
        j4: unitHash(spawnSeq, pKey | 3, styleKey, posKey),
      })
      particles.push({
        mesh,
        vel: new THREE.Vector3(vel.vx, vel.vy, vel.vz),
        spin: vel.spin,
        swayPhase: unitHash(spawnSeq, pKey | 4, styleKey, posKey) * Math.PI * 2,
      })
      arenaGroup.add(mesh)
    }
    const physics = burstPhysics(element)
    bursts.push({
      flash: flashShell,
      ring: ringMesh,
      ringMaterial,
      ringSeed,
      particles,
      elapsed: 0,
      life: style.life ?? 520,
      flashGrow,
      gravity: style.gravity ?? physics.gravity,
      sway: style.sway ?? physics.sway,
    })
    loop.add(burstStep)
  }

  return {
    spawn,
    disposeAll() {
      for (const b of bursts) disposeBurst(b)
      bursts.length = 0
      materials.releaseAll()
      shaderClock.reset()
      spawnCount = 0
    },
    live: () => bursts.length,
  }
}
