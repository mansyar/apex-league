import { makeRng } from "@apex/voxel"
import * as THREE from "three"
import { arenaSeed } from "./params"

/**
 * Procedural venue atmosphere: low-alpha haze shell around the seating
 * tiers, soft warm light cones under the roof fixtures, and sparse seeded
 * dust motes drifting on the shared arena clock. Every element is
 * texture-free, depth-tested and opacity-bounded so fighters, floor paint
 * and FX decals stay readable from every viewport. Reduced motion freezes
 * drift (the static haze and motes stay visible); blend controls visibility
 * and intensity together with the arena set.
 */

/** Tuned arena fog distances: deeper venue haze on the stands/dome only. */
export const ARENA_FOG_NEAR = 21
export const ARENA_FOG_FAR = 43

export const ARENA_HAZE_FOG = Object.freeze({
  near: ARENA_FOG_NEAR,
  far: ARENA_FOG_FAR,
} as const)

export const ARENA_HAZE = Object.freeze({
  hideThreshold: 0.001,
  shellBottomY: 3.1,
  shellTopY: 8.55,
  shellBottomRadius: 14.7,
  shellTopRadius: 16.2,
  shellSegments: 32,
  shellOpacity: 0.16,
  coneCount: 6,
  coneRadius: 14.6,
  coneBottomY: 1.35,
  coneTopY: 8.35,
  coneBottomRadius: 1.5,
  coneOpacity: 0.085,
  moteCount: 96,
  moteMinRadius: 8.8,
  moteMaxRadius: 15.6,
  moteMinY: 0.8,
  moteMaxY: 8.2,
  moteOpacity: 0.36,
  motePointScale: 46,
} as const)

export const ARENA_HAZE_SHELL_VERTEX = /* glsl */ `
uniform float uTime;
varying vec3 vHazeWorld;
varying float vHazeHeight;
void main() {
  vec3 p = position;
  p.x += sin(position.y * 0.72 + uTime * 0.12) * 0.1;
  p.z += cos(position.y * 0.61 - uTime * 0.1) * 0.1;
  vHazeHeight = uv.y;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vHazeWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const ARENA_HAZE_SHELL_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uBlend;
uniform float uTime;
varying vec3 vHazeWorld;
varying float vHazeHeight;
void main() {
  if (uBlend <= 0.0) discard;
  float drift = 0.5 + 0.5 * sin(
    vHazeWorld.x * 0.31 + vHazeWorld.z * 0.23 + uTime * 0.1 +
    sin(vHazeWorld.z * 0.27 - uTime * 0.07)
  );
  float bands = 0.5 + 0.5 * sin(vHazeWorld.y * 1.4 + vHazeWorld.x * 0.12 - uTime * 0.08);
  float density = 0.55 + 0.45 * drift * bands;
  float vertical = smoothstep(0.0, 0.22, vHazeHeight) *
    (1.0 - smoothstep(0.78, 1.0, vHazeHeight));
  float alpha = uOpacity * uBlend * density * vertical * 0.62;
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(uColor, min(alpha, uOpacity));
}
`

export const ARENA_HAZE_CONE_VERTEX = /* glsl */ `
varying vec3 vHazeWorld;
varying float vConeHeight;
varying float vConeAngle;
void main() {
  vec3 transformed = position;
  #ifdef USE_INSTANCING
    transformed = (instanceMatrix * vec4(transformed, 1.0)).xyz;
  #endif
  vec4 world = modelMatrix * vec4(transformed, 1.0);
  vHazeWorld = world.xyz;
  vConeHeight = uv.y;
  vConeAngle = atan(position.x, position.z);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const ARENA_HAZE_CONE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uBlend;
uniform float uTime;
varying vec3 vHazeWorld;
varying float vConeHeight;
varying float vConeAngle;
void main() {
  if (uBlend <= 0.0) discard;
  float softBottom = smoothstep(0.0, 0.2, vConeHeight);
  float softTop = 1.0 - smoothstep(0.72, 1.0, vConeHeight);
  float streak = 0.62 + 0.38 * sin(vConeAngle * 7.0 + vHazeWorld.y * 0.8 + uTime * 0.15);
  float shimmer = 0.8 + 0.2 * sin(uTime * 0.45 + vConeAngle * 2.0);
  float alpha = uOpacity * uBlend * softBottom * softTop * streak * shimmer;
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(uColor, min(alpha, uOpacity));
}
`

export const ARENA_HAZE_MOTE_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uPointScale;
attribute vec4 aHazeMote;
attribute float aHazeSize;
varying float vMoteAlpha;
varying float vMoteFade;
void main() {
  float phase = aHazeMote.x;
  float amp = aHazeMote.y;
  float speed = aHazeMote.z;
  float twinkleSpeed = aHazeMote.w;
  vec3 p = position;
  p.x += sin(uTime * speed + phase) * amp;
  p.y += sin(uTime * speed * 0.81 + phase * 1.7) * amp * 0.55;
  p.z += cos(uTime * speed * 0.93 + phase * 0.63) * amp;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float dist = max(-mv.z, 0.1);
  vMoteAlpha = 0.55 + 0.45 * sin(uTime * twinkleSpeed + phase * 2.39);
  vMoteFade = 1.0 - smoothstep(18.0, 38.0, dist);
  gl_PointSize = clamp(aHazeSize * uPointScale / dist, 1.0, 5.0);
  gl_Position = projectionMatrix * mv;
}
`

export const ARENA_HAZE_MOTE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uBlend;
varying float vMoteAlpha;
varying float vMoteFade;
void main() {
  if (uBlend <= 0.0) discard;
  vec2 pc = gl_PointCoord - 0.5;
  float d = length(pc) * 2.0;
  float falloff = 1.0 - smoothstep(0.1, 1.0, d);
  float alpha = uOpacity * uBlend * vMoteAlpha * vMoteFade * pow(falloff, 1.7);
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(uColor, min(alpha, uOpacity));
}
`

export interface ArenaHazeMotePlacement {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly phase: number
  readonly driftAmp: number
  readonly driftSpeed: number
  readonly twinkleSpeed: number
  readonly size: number
}

/** Pure deterministic mote placement: same seed => identical drift cloud. */
export function computeArenaHazeMotes(
  seed: number = arenaSeed("haze-motes"),
): ArenaHazeMotePlacement[] {
  const rng = makeRng(seed)
  const out: ArenaHazeMotePlacement[] = []
  const minR2 = ARENA_HAZE.moteMinRadius ** 2
  const maxR2 = ARENA_HAZE.moteMaxRadius ** 2
  for (let i = 0; i < ARENA_HAZE.moteCount; i++) {
    const angle = rng.next() * Math.PI * 2
    const radius = Math.sqrt(minR2 + rng.next() * (maxR2 - minR2))
    out.push({
      x: Math.cos(angle) * radius,
      y:
        ARENA_HAZE.moteMinY +
        rng.next() * (ARENA_HAZE.moteMaxY - ARENA_HAZE.moteMinY),
      z: Math.sin(angle) * radius,
      phase: rng.next() * Math.PI * 2,
      driftAmp: 0.16 + rng.next() * 0.42,
      driftSpeed: 0.05 + rng.next() * 0.1,
      twinkleSpeed: 0.45 + rng.next() * 1.35,
      size: 0.55 + rng.next() * 0.85,
    })
  }
  return out
}

/** Deterministic fixture-cone placements around the light-bank ring. */
export function computeArenaHazeCones(): Array<{
  readonly x: number
  readonly y: number
  readonly z: number
}> {
  const count = ARENA_HAZE.coneCount
  const centerY = (ARENA_HAZE.coneBottomY + ARENA_HAZE.coneTopY) / 2
  const out: Array<{ x: number; y: number; z: number }> = []
  for (let i = 0; i < count; i++) {
    const angle = ((i + 0.5) / count) * Math.PI * 2
    out.push({
      x: Math.sin(angle) * ARENA_HAZE.coneRadius,
      y: centerY,
      z: Math.cos(angle) * ARENA_HAZE.coneRadius,
    })
  }
  return out
}

/** Same hide rule as the arena set's blend threshold. */
export function isArenaHazeVisibleForBlend(blend: number): boolean {
  return Number.isFinite(blend) && blend > ARENA_HAZE.hideThreshold
}

interface HazeUniforms {
  readonly uTime: { value: number }
  readonly uBlend: { value: number }
}

function hazyMaterial(
  params: THREE.ShaderMaterialParameters,
  uniforms: HazeUniforms,
): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    ...params,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  })
  material.userData.arenaHazeUniforms = uniforms
  return material
}

function makeShell(): THREE.Mesh {
  const height = ARENA_HAZE.shellTopY - ARENA_HAZE.shellBottomY
  const geometry = new THREE.CylinderGeometry(
    ARENA_HAZE.shellTopRadius,
    ARENA_HAZE.shellBottomRadius,
    height,
    ARENA_HAZE.shellSegments,
    4,
    true,
  )
  const uniforms: HazeUniforms = { uTime: { value: 0 }, uBlend: { value: 0 } }
  const material = hazyMaterial(
    {
      uniforms: {
        ...uniforms,
        uColor: { value: new THREE.Color(0xcfd9e8) },
        uOpacity: { value: ARENA_HAZE.shellOpacity },
      },
      vertexShader: ARENA_HAZE_SHELL_VERTEX,
      fragmentShader: ARENA_HAZE_SHELL_FRAGMENT,
      side: THREE.BackSide,
    },
    uniforms,
  )
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.y = (ARENA_HAZE.shellTopY + ARENA_HAZE.shellBottomY) / 2
  mesh.renderOrder = 1
  mesh.frustumCulled = false
  mesh.name = "arena-haze-shell"
  mesh.userData.arenaRole = "haze"
  return mesh
}

function makeCones(): THREE.InstancedMesh {
  const height = ARENA_HAZE.coneTopY - ARENA_HAZE.coneBottomY
  const geometry = new THREE.ConeGeometry(
    ARENA_HAZE.coneBottomRadius,
    height,
    10,
    1,
    true,
  )
  const uniforms: HazeUniforms = { uTime: { value: 0 }, uBlend: { value: 0 } }
  const material = hazyMaterial(
    {
      uniforms: {
        ...uniforms,
        uColor: { value: new THREE.Color(0xffe3ae) },
        uOpacity: { value: ARENA_HAZE.coneOpacity },
      },
      vertexShader: ARENA_HAZE_CONE_VERTEX,
      fragmentShader: ARENA_HAZE_CONE_FRAGMENT,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    },
    uniforms,
  )
  const cones = new THREE.InstancedMesh(
    geometry,
    material,
    ARENA_HAZE.coneCount,
  )
  const matrix = new THREE.Matrix4()
  computeArenaHazeCones().forEach((p, i) => {
    matrix.makeTranslation(p.x, p.y, p.z)
    cones.setMatrixAt(i, matrix)
  })
  cones.instanceMatrix.needsUpdate = true
  cones.renderOrder = 1
  cones.frustumCulled = false
  cones.name = "arena-haze-cones"
  cones.userData.arenaRole = "haze"
  return cones
}

function makeMotes(): THREE.Points {
  const placements = computeArenaHazeMotes()
  const count = ARENA_HAZE.moteCount
  const positions = new Float32Array(count * 3)
  const data = new Float32Array(count * 4)
  const sizes = new Float32Array(count)
  placements.forEach((p, i) => {
    positions.set([p.x, p.y, p.z], i * 3)
    data.set([p.phase, p.driftAmp, p.driftSpeed, p.twinkleSpeed], i * 4)
    sizes[i] = p.size
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute("aHazeMote", new THREE.BufferAttribute(data, 4))
  geometry.setAttribute("aHazeSize", new THREE.BufferAttribute(sizes, 1))
  const uniforms: HazeUniforms = { uTime: { value: 0 }, uBlend: { value: 0 } }
  const material = hazyMaterial(
    {
      uniforms: {
        ...uniforms,
        uColor: { value: new THREE.Color(0xe6e9f2) },
        uOpacity: { value: ARENA_HAZE.moteOpacity },
        uPointScale: { value: ARENA_HAZE.motePointScale },
      },
      vertexShader: ARENA_HAZE_MOTE_VERTEX,
      fragmentShader: ARENA_HAZE_MOTE_FRAGMENT,
      blending: THREE.AdditiveBlending,
    },
    uniforms,
  )
  const points = new THREE.Points(geometry, material)
  points.renderOrder = 2
  points.frustumCulled = false
  points.name = "arena-haze-motes"
  points.userData.arenaRole = "haze"
  return points
}

function disposeMaterial(material: THREE.Material | THREE.Material[]): void {
  if (Array.isArray(material)) {
    for (const m of material) m.dispose()
  } else {
    material.dispose()
  }
}

export interface ArenaHaze {
  readonly shell: THREE.Mesh
  readonly cones: THREE.InstancedMesh
  readonly motes: THREE.Points
  readonly objects: readonly THREE.Object3D[]
  /** Blend visibility + shader intensity, clamped to 0..1. */
  setBlend(blend: number): void
  /** Advance drift uniforms on the shared clock; reduced/non-finite freeze. */
  update(time: number, reducedMotion?: boolean): void
  /** Dispose all haze geometries/materials once (idempotent). */
  dispose(): void
}

/** Build the venue haze shell, light cones and dust motes. */
export function createArenaHaze(): ArenaHaze {
  const shell = makeShell()
  const cones = makeCones()
  const motes = makeMotes()
  const objects: readonly THREE.Object3D[] = [shell, cones, motes]
  const materials: THREE.ShaderMaterial[] = [
    shell.material as THREE.ShaderMaterial,
    cones.material as THREE.ShaderMaterial,
    motes.material as THREE.ShaderMaterial,
  ]
  let disposed = false
  const haze: ArenaHaze = {
    shell,
    cones,
    motes,
    objects,
    setBlend(k) {
      if (disposed) return
      const blend = Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 0
      const visible = blend > ARENA_HAZE.hideThreshold
      shell.visible = visible
      cones.visible = visible
      motes.visible = visible
      for (const material of materials) {
        const uniforms = material.userData.arenaHazeUniforms as
          | HazeUniforms
          | undefined
        if (uniforms) uniforms.uBlend.value = blend
      }
    },
    update(time, reducedMotion = false) {
      if (disposed) return
      if (reducedMotion || !Number.isFinite(time)) return
      for (const material of materials) {
        const uniforms = material.userData.arenaHazeUniforms as
          | HazeUniforms
          | undefined
        if (uniforms) uniforms.uTime.value = time
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      shell.geometry.dispose()
      cones.geometry.dispose()
      motes.geometry.dispose()
      for (const material of materials) disposeMaterial(material)
      shell.removeFromParent()
      cones.removeFromParent()
      motes.removeFromParent()
    },
  }
  haze.setBlend(0)
  return haze
}
