import { makeRng } from "@apex/voxel"
import * as THREE from "three"
import {
  ARENA_CROWD_CAPSULE,
  ARENA_GEOMETRY_BUDGET,
  ARENA_PALETTE,
  ARENA_SEATING_BANDS,
  arenaCrowdCapacity,
  arenaSeed,
} from "./params"

/**
 * Deterministic multi-tier instanced crowd. Roughly 320 stylized capsule
 * spectators seat across all four stepped bands in one InstancedMesh draw.
 * Placement, scale, facing, tint and phase come from the seeded RNG and are
 * uploaded once; ambient sway/bob runs in the Lambert vertex shader off the
 * shared arena time uniform so reduced motion and hidden-tab pauses freeze
 * without a snap.
 */

export const ARENA_CROWD_SHADER_KEY = "arena-crowd-lambert-v2"

/** Shader sway parameters: deterministic, frozen, derived from the seed. */
export const ARENA_CROWD_SWAY = Object.freeze({
  amplitude: 0.032,
  speed: 1.6,
  bobSpeed: 2.1,
  seed: (arenaSeed("crowd-sway") % 1000) / 1000,
} as const)

export const ARENA_CROWD_VERTEX_HEADER = /* glsl */ `
attribute float aCrowdPhase;
uniform float uArenaTime;
uniform float uArenaSeed;
uniform float uArenaAmplitude;
uniform float uArenaPulse;
varying float vArenaCrowdPulse;
`

export const ARENA_CROWD_FRAGMENT_HEADER = /* glsl */ `
varying float vArenaCrowdPulse;
`

export const ARENA_CROWD_FRAGMENT_INJECTION = /* glsl */ `
  diffuseColor.rgb *= 1.0 + vArenaCrowdPulse * 0.42;
`

export const ARENA_CROWD_VERTEX_INJECTION = /* glsl */ `
  {
    float crowdPhase = aCrowdPhase + uArenaSeed * 6.2831853;
    float crowdSway = sin(uArenaTime * ${ARENA_CROWD_SWAY.speed.toFixed(4)} + crowdPhase);
    float crowdBob = sin(uArenaTime * ${ARENA_CROWD_SWAY.bobSpeed.toFixed(4)} + crowdPhase * 1.618) * 0.5;
    float crowdLift = clamp(transformed.y / ${ARENA_CROWD_CAPSULE.height.toFixed(4)} + 0.5, 0.0, 1.0);
    transformed.x += cos(crowdPhase) * crowdSway * uArenaAmplitude * crowdLift;
    transformed.z += sin(crowdPhase) * crowdSway * uArenaAmplitude * crowdLift;
    transformed.y += crowdBob * uArenaAmplitude * 0.75;
    float crowdRipple = 0.5 + 0.5 * sin(uArenaTime * 5.2 + crowdPhase * 2.0);
    float crowdEnergy = clamp(uArenaPulse, 0.0, 1.0);
    transformed.y += crowdEnergy * crowdRipple * 0.045 * crowdLift;
    vArenaCrowdPulse = crowdEnergy * (0.4 + 0.6 * crowdRipple);
  }
`

export interface CrowdPlacement {
  readonly band: number
  readonly x: number
  readonly y: number
  readonly z: number
  readonly rotationY: number
  readonly scaleX: number
  readonly scaleY: number
  readonly scaleZ: number
  readonly tintR: number
  readonly tintG: number
  readonly tintB: number
  readonly phase: number
}

/**
 * Pure deterministic crowd placement: same seed => identical placements.
 * Each band seats `crowdPerTier` spectators inside its tread bounds.
 */
export function computeCrowdPlacements(
  seed: number = arenaSeed("crowd"),
): CrowdPlacement[] {
  const rng = makeRng(seed)
  const perBand = ARENA_GEOMETRY_BUDGET.crowdPerTier
  const bandCount = ARENA_GEOMETRY_BUDGET.crowdTierCount
  const slot = (Math.PI * 2) / perBand
  const placements: CrowdPlacement[] = []
  for (let tier = 0; tier < bandCount; tier++) {
    const band = ARENA_SEATING_BANDS[tier % ARENA_SEATING_BANDS.length]
    if (!band) continue
    for (let i = 0; i < perBand; i++) {
      const angle = i * slot + (rng.next() - 0.5) * slot * 0.55
      const radius = band.crowdRadius + (rng.next() - 0.5) * 0.24
      const scaleX = 0.88 + rng.next() * 0.24
      const scaleY = 0.86 + rng.next() * 0.28
      const scaleZ = 0.88 + rng.next() * 0.24
      const rotationY = angle + Math.PI + (rng.next() - 0.5) * 0.5
      const brightness = 0.85 + rng.next() * 0.3
      const warm = (rng.next() - 0.5) * 0.34
      const tintR = Math.min(1.2, Math.max(0.75, brightness + warm))
      const tintG = Math.min(1.2, Math.max(0.75, brightness + warm * 0.2))
      const tintB = Math.min(1.2, Math.max(0.75, brightness - warm * 0.5))
      const phase = rng.next() * Math.PI * 2
      placements.push({
        band: band.index,
        x: Math.sin(angle) * radius,
        y: band.topY + ARENA_CROWD_CAPSULE.halfHeight * scaleY,
        z: Math.cos(angle) * radius,
        rotationY,
        scaleX,
        scaleY,
        scaleZ,
        tintR,
        tintG,
        tintB,
        phase,
      })
    }
  }
  return placements
}

export interface ArenaCrowdUniforms {
  readonly uArenaTime: { value: number }
  readonly uArenaSeed: { value: number }
  readonly uArenaAmplitude: { value: number }
  readonly uArenaPulse: { value: number }
}

/** Cached shader parameters shared by the material and time updater. */
export function createArenaCrowdMaterial(): THREE.MeshLambertMaterial {
  const uniforms: ArenaCrowdUniforms = {
    uArenaTime: { value: 0 },
    uArenaSeed: { value: ARENA_CROWD_SWAY.seed },
    uArenaAmplitude: { value: ARENA_CROWD_SWAY.amplitude },
    uArenaPulse: { value: 0 },
  }
  const material = new THREE.MeshLambertMaterial({
    color: ARENA_PALETTE.crowd,
  })
  material.userData.arenaCrowdUniforms = uniforms
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uArenaTime = uniforms.uArenaTime
    shader.uniforms.uArenaSeed = uniforms.uArenaSeed
    shader.uniforms.uArenaAmplitude = uniforms.uArenaAmplitude
    shader.uniforms.uArenaPulse = uniforms.uArenaPulse
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\n${ARENA_CROWD_VERTEX_HEADER}`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>${ARENA_CROWD_VERTEX_INJECTION}`,
      )
    shader.fragmentShader =
      ARENA_CROWD_FRAGMENT_HEADER +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>${ARENA_CROWD_FRAGMENT_INJECTION}`,
      )
  }
  material.customProgramCacheKey = () => ARENA_CROWD_SHADER_KEY
  return material
}

/** Concatenate indexed/non-indexed parts into one BufferGeometry (one draw). */
function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map((part) => {
    if (!part.index) return part
    const flattened = part.toNonIndexed()
    part.dispose()
    return flattened
  })
  let total = 0
  for (const part of flat) total += part.getAttribute("position").count
  const position = new Float32Array(total * 3)
  const normal = new Float32Array(total * 3)
  const uv = new Float32Array(total * 2)
  let offset = 0
  for (const part of flat) {
    const p = part.getAttribute("position") as THREE.BufferAttribute
    const n = part.getAttribute("normal") as THREE.BufferAttribute
    const u = part.getAttribute("uv") as THREE.BufferAttribute
    position.set(p.array as Float32Array, offset * 3)
    normal.set(n.array as Float32Array, offset * 3)
    uv.set(u.array as Float32Array, offset * 2)
    offset += p.count
    part.dispose()
  }
  const merged = new THREE.BufferGeometry()
  merged.setAttribute("position", new THREE.BufferAttribute(position, 3))
  merged.setAttribute("normal", new THREE.BufferAttribute(normal, 3))
  merged.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
  return merged
}

/**
 * One merged head+torso silhouette for a spectator: a narrower rounded
 * torso and a distinct spherical head, both inside the capsule envelope so
 * placement, lift and shader sway stay unchanged. Two parts, one draw call.
 */
export function createCrowdSilhouetteGeometry(): THREE.BufferGeometry {
  const radius = ARENA_CROWD_CAPSULE.radius * 0.9
  const length = ARENA_CROWD_CAPSULE.length * 0.62
  const torso = new THREE.CapsuleGeometry(
    radius,
    length,
    2,
    ARENA_GEOMETRY_BUDGET.crowdCapsuleSegments,
  )
  torso.translate(0, -ARENA_CROWD_CAPSULE.halfHeight + radius + length / 2, 0)
  const headRadius = ARENA_CROWD_CAPSULE.radius * 0.72
  const head = new THREE.SphereGeometry(
    headRadius,
    ARENA_GEOMETRY_BUDGET.crowdCapsuleSegments + 2,
    6,
  )
  head.translate(0, ARENA_CROWD_CAPSULE.halfHeight - headRadius, 0)
  return mergeParts([torso, head])
}

/** Build the single instanced crowd mesh for all seating bands. */
export function createArenaCrowd(): THREE.InstancedMesh {
  const placements = computeCrowdPlacements()
  const count = arenaCrowdCapacity()
  const geometry = createCrowdSilhouetteGeometry()
  const crowd = new THREE.InstancedMesh(
    geometry,
    createArenaCrowdMaterial(),
    count,
  )
  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const quaternion = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const euler = new THREE.Euler()
  const color = new THREE.Color()
  const phases = new Float32Array(count)

  for (let i = 0; i < count; i++) {
    const p = placements[i]
    if (!p) break
    position.set(p.x, p.y, p.z)
    euler.set(0, p.rotationY, 0)
    quaternion.setFromEuler(euler)
    scale.set(p.scaleX, p.scaleY, p.scaleZ)
    matrix.compose(position, quaternion, scale)
    crowd.setMatrixAt(i, matrix)
    color.setRGB(p.tintR, p.tintG, p.tintB)
    crowd.setColorAt(i, color)
    phases[i] = p.phase
  }
  const phaseAttribute = new THREE.InstancedBufferAttribute(phases, 1)
  phaseAttribute.setUsage(THREE.StaticDrawUsage)
  geometry.setAttribute("aCrowdPhase", phaseAttribute)
  crowd.instanceMatrix.needsUpdate = true
  if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true
  crowd.frustumCulled = false
  crowd.name = "arena-crowd"
  crowd.userData.arenaRole = "crowd"
  return crowd
}

/**
 * Drive the crowd sway uniform from the shared arena clock. Reduced motion
 * or a non-finite time is a no-op, keeping the last stable pose.
 */
export function setArenaCrowdTime(
  crowd: THREE.InstancedMesh,
  time: number,
  reducedMotion = false,
): void {
  if (reducedMotion || !Number.isFinite(time)) return
  const material = crowd.material
  if (!(material instanceof THREE.MeshLambertMaterial)) return
  const uniforms = material.userData.arenaCrowdUniforms as
    | ArenaCrowdUniforms
    | undefined
  if (uniforms) uniforms.uArenaTime.value = time
}

/**
 * Drive the restrained crowd energy pulse uniform (0..1). Reduced motion or
 * non-finite input settles the ripple back to zero (no glow stuck on).
 */
export function setArenaCrowdPulse(
  crowd: THREE.InstancedMesh,
  energy: number,
  reducedMotion = false,
): void {
  const material = crowd.material
  if (!(material instanceof THREE.MeshLambertMaterial)) return
  const uniforms = material.userData.arenaCrowdUniforms as
    | ArenaCrowdUniforms
    | undefined
  if (!uniforms) return
  const next =
    reducedMotion || !Number.isFinite(energy)
      ? 0
      : Math.min(1, Math.max(0, energy))
  uniforms.uArenaPulse.value = next
}
