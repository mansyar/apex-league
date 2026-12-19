import * as THREE from "three"
import { makeRng } from "@apex/voxel"
import { RANCH_BLEND_HIDE_THRESHOLD } from "./ground"
import { skyColor } from "./palette"

/**
 * Luminous pollen/dust motes drifting through the ranch: one
 * THREE.Points draw with deterministic seeded base positions in a
 * ranch volume, GPU drift/shimmer from the shared atmosphere clock.
 *
 * Count is a fixed exported constant — full density on every viewport.
 * Drift is a bounded per-particle sin/cos wander (phase attribute), so
 * motes stay in their sunlit volume forever, and shimmer is an
 * alpha/size pulsation. The sprite is a soft radial falloff computed
 * in the fragment shader — no texture assets. `uTime` freezes under
 * reduced motion, which freezes drift and shimmer jump-free.
 *
 * Points ShaderMaterials do not receive scene fog, so the vertex
 * shader applies a manual distance fade instead (noted, deliberate).
 */

/** Fixed mote count on desktop and phone alike (FR-6 full density). */
export const POLLEN_COUNT = 900
/** Default placement seed (scene setup always uses it). */
export const POLLEN_SEED = 20261221
/** Ranch volume radius the base positions scatter inside. */
export const POLLEN_RADIUS = 12
/** Base height band above the ground. */
export const POLLEN_MIN_Y = 0.3
export const POLLEN_MAX_Y = 3.5
/** Warm ember-gold mote color (display space, like the sky stops). */
export const POLLEN_COLOR = 0xffc96b
/** Peak shimmer alpha — low, so motes never obscure the creature. */
export const POLLEN_PEAK_ALPHA = 0.5
/** Point-size scale: size(px) ≈ aSize × uPointScale / distance. */
export const POLLEN_POINT_SCALE = 54

export interface PollenPlacement {
  readonly x: number
  readonly y: number
  readonly z: number
  /** Per-particle phase (radians) for drift + shimmer. */
  readonly phase: number
  /** Bounded wander amplitude in world units. */
  readonly driftAmp: number
  /** Drift angular speed (rad/s, slow). */
  readonly driftSpeed: number
  /** Shimmer angular speed (rad/s). */
  readonly twinkleSpeed: number
  /** Relative point size factor. */
  readonly size: number
}

/**
 * Pure deterministic placement: same seed ⇒ identical motes. Exactly
 * POLLEN_COUNT base positions inside the ranch volume band.
 */
export function computePollenPlacements(
  seed: number = POLLEN_SEED,
): PollenPlacement[] {
  const rng = makeRng(seed)
  const placements: PollenPlacement[] = []
  for (let i = 0; i < POLLEN_COUNT; i++) {
    const angle = rng.next() * Math.PI * 2
    const radius = POLLEN_RADIUS * Math.sqrt(rng.next())
    placements.push({
      x: Math.cos(angle) * radius,
      y: POLLEN_MIN_Y + rng.next() * (POLLEN_MAX_Y - POLLEN_MIN_Y),
      z: Math.sin(angle) * radius,
      phase: rng.next() * Math.PI * 2,
      driftAmp: 0.25 + rng.next() * 0.5,
      driftSpeed: 0.06 + rng.next() * 0.14,
      twinkleSpeed: 0.5 + rng.next() * 1.6,
      size: 0.6 + rng.next() * 0.9,
    })
  }
  return placements
}

/** Ranch-blend visibility rule for pollen (same threshold as sky/ground). */
export function isPollenVisibleForBlend(blend: number): boolean {
  return Number.isFinite(blend) && blend > RANCH_BLEND_HIDE_THRESHOLD
}

export const POLLEN_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uPointScale;
attribute vec4 aPollen;
attribute float aSize;
varying float vAlpha;
varying float vFade;
void main() {
  float phase = aPollen.x;
  float amp = aPollen.y;
  float driftSpeed = aPollen.z;
  float twinkleSpeed = aPollen.w;
  vec3 p = position;
  p.x += sin(uTime * driftSpeed + phase) * amp;
  p.y += sin(uTime * driftSpeed * 0.83 + phase * 1.71) * amp * 0.45;
  p.z += cos(uTime * driftSpeed * 0.91 + phase * 0.63) * amp;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float dist = max(-mv.z, 0.1);
  float twinkle = 0.55 + 0.45 * sin(uTime * twinkleSpeed + phase * 2.39);
  vAlpha = twinkle;
  // Manual distance fade in lieu of scene fog (ShaderMaterial points
  // do not get fog chunks): motes dissolve toward the horizon.
  vFade = 1.0 - smoothstep(12.0, 30.0, dist);
  gl_PointSize = clamp(aSize * uPointScale / dist, 1.0, 12.0);
  gl_Position = projectionMatrix * mv;
}
`

export const POLLEN_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
varying float vAlpha;
varying float vFade;
void main() {
  vec2 pc = gl_PointCoord - 0.5;
  float d = length(pc) * 2.0;
  float falloff = 1.0 - smoothstep(0.1, 1.0, d);
  float alpha = uAlpha * vAlpha * vFade * pow(falloff, 1.8);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(uColor, alpha);
}
`

/**
 * The ranch pollen cloud (named "ranch-pollen"): additive soft motes,
 * depth-tested but never depth-writing, so they glow over the ranch
 * without ever hiding the creature behind an opaque sprite.
 */
export function createRanchPollen(
  seed: number = POLLEN_SEED,
): THREE.Points {
  const placements = computePollenPlacements(seed)
  const positions = new Float32Array(POLLEN_COUNT * 3)
  const pollenData = new Float32Array(POLLEN_COUNT * 4)
  const sizes = new Float32Array(POLLEN_COUNT)
  placements.forEach((p, i) => {
    positions.set([p.x, p.y, p.z], i * 3)
    pollenData.set(
      [p.phase, p.driftAmp, p.driftSpeed, p.twinkleSpeed],
      i * 4,
    )
    sizes[i] = p.size
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(positions, 3),
  )
  geometry.setAttribute("aPollen", new THREE.BufferAttribute(pollenData, 4))
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1))

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: skyColor(POLLEN_COLOR) },
      uAlpha: { value: POLLEN_PEAK_ALPHA },
      uPointScale: { value: POLLEN_POINT_SCALE },
    },
    vertexShader: POLLEN_VERTEX_SHADER,
    fragmentShader: POLLEN_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  })
  const points = new THREE.Points(geometry, material)
  points.name = "ranch-pollen"
  points.frustumCulled = false
  points.renderOrder = 2
  return points
}

/** Drive the pollen clock from the atmosphere controller (frozen ⇒ still). */
export function setPollenTime(points: THREE.Points, time: number): void {
  const material = points.material as THREE.ShaderMaterial
  const uniform = material.uniforms?.uTime
  if (uniform && Number.isFinite(time)) uniform.value = time
}

/**
 * Free pollen GPU resources. Explicit because `disposeObject3D` only
 * frees Meshes — a Points object's geometry/material would leak if
 * scene disposal relied on the traversal alone.
 */
export function disposePollen(points: THREE.Points): void {
  points.geometry.dispose()
  const material = points.material as THREE.Material | THREE.Material[]
  if (Array.isArray(material)) {
    for (const m of material) m.dispose()
  } else {
    material.dispose()
  }
}
