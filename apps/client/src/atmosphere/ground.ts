import * as THREE from "three"
import { ATMOSPHERE_HORIZON } from "./palette"
import { FBM_GLSL, HASH_GLSL, VALUE_NOISE_GLSL } from "./shader-utils"

/**
 * The ranch ground: a LIT stylized disc so the real sun shadow and the
 * built-in ranch fog keep working exactly as before.
 *
 * `MeshLambertMaterial` + `onBeforeCompile` injects deterministic
 * world-space multi-scale noise (large terrain patches, mid moss
 * variation, fine grain) into the diffuse color. The detail is a pure
 * function of world XZ — static, no time uniform, no crawling, no
 * tiling texture. The far rim tints toward the horizon/fog color so
 * the ground dissolves into the sky dome with no seam.
 *
 * The grounding blob is a soft radial contact shadow layered over the
 * real sun shadow: a transparent disc at y≈0.02 driven per frame from
 * the pet group's live position and (cached-base × live-scale)
 * footprint, so it tracks movement and evolution growth.
 */

/** Deep shadowed moss — the darkest terrain stop. */
export const GROUND_DEEP_MOSS = 0x1f2f20
/** Mid moss — the ranch's long-standing ground tone, kept as a stop. */
export const GROUND_MOSS = 0x3a4d34
/** Sunlit lush olive where the mid-scale moss noise pools. */
export const GROUND_LUSH = 0x5f7434
/** Warm ember-lit dry earth patches, complementing the bold sky. */
export const GROUND_DRY_EARTH = 0x9c7a44
/**
 * Far-rim tint: exactly the horizon/fog seam color — the ground rim
 * IS this color well before the disc edge, so ground → fog → sky is
 * one continuous ember band.
 */
export const GROUND_HORIZON = ATMOSPHERE_HORIZON

/** The ground palette as fresh THREE.Color instances (linear working space). */
export function groundColors(): {
  deep: THREE.Color
  moss: THREE.Color
  lush: THREE.Color
  dry: THREE.Color
  horizon: THREE.Color
} {
  return {
    deep: new THREE.Color(GROUND_DEEP_MOSS),
    moss: new THREE.Color(GROUND_MOSS),
    lush: new THREE.Color(GROUND_LUSH),
    dry: new THREE.Color(GROUND_DRY_EARTH),
    horizon: new THREE.Color(GROUND_HORIZON),
  }
}

/** Vertex injection: world position of the fragment, computed after begin_vertex. */
export const GROUND_VERTEX_INJECTION = /* glsl */ `
  vGroundWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
`

/**
 * Fragment injection (runs at `color_fragment`): multi-scale
 * world-space moss/terrain variation over the palette stops, fine
 * grain, and the distance rim fade into the horizon tint. Static —
 * no uTime anywhere.
 */
export const GROUND_FRAGMENT_INJECTION = /* glsl */ `
  {
    vec2 groundXZ = vGroundWorldPos.xz;
    float terrainLarge = atmosphereFbm(groundXZ * 0.045, 4);
    float terrainDry = atmosphereFbm(groundXZ * 0.06 + vec2(4.7, 2.3), 3);
    float mossMid = atmosphereFbm(groundXZ * 0.32 + vec2(11.3, 7.9), 4);
    float grain = atmosphereNoise(groundXZ * 1.7);
    vec3 groundCol = mix(uGroundDeep, uGroundMoss, smoothstep(0.28, 0.72, terrainLarge));
    groundCol = mix(groundCol, uGroundLush, smoothstep(0.38, 0.78, mossMid) * 0.55);
    groundCol = mix(groundCol, uGroundDry, smoothstep(0.60, 0.82, terrainDry) * 0.65);
    groundCol *= 0.90 + 0.20 * grain;
    float rimFade = smoothstep(12.0, 30.0, length(groundXZ));
    groundCol = mix(groundCol, uGroundHorizon, rimFade);
    diffuseColor.rgb = groundCol;
  }
`

const GROUND_FRAGMENT_HEADER = /* glsl */ `
varying vec3 vGroundWorldPos;
uniform vec3 uGroundDeep;
uniform vec3 uGroundMoss;
uniform vec3 uGroundLush;
uniform vec3 uGroundDry;
uniform vec3 uGroundHorizon;
${HASH_GLSL}
${VALUE_NOISE_GLSL}
${FBM_GLSL}
`

/**
 * The lit ranch-ground material: Lambert (real sun shadows + built-in
 * fog keep working) with the world-space stylized detail injected.
 */
export function createRanchGroundMaterial(): THREE.MeshLambertMaterial {
  const colors = groundColors()
  const material = new THREE.MeshLambertMaterial({ color: GROUND_MOSS })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGroundDeep = { value: colors.deep }
    shader.uniforms.uGroundMoss = { value: colors.moss }
    shader.uniforms.uGroundLush = { value: colors.lush }
    shader.uniforms.uGroundDry = { value: colors.dry }
    shader.uniforms.uGroundHorizon = { value: colors.horizon }
    shader.vertexShader =
      "varying vec3 vGroundWorldPos;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>${GROUND_VERTEX_INJECTION}`,
      )
    shader.fragmentShader =
      GROUND_FRAGMENT_HEADER +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>${GROUND_FRAGMENT_INJECTION}`,
      )
  }
  material.customProgramCacheKey = () => "ranch-ground-lambert-v1"
  return material
}

/**
 * The ranch ground disc (named "ranch-ground"), same geometry and
 * shadow contract as the flat disc it replaces.
 */
export function createRanchGround(): THREE.Mesh {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(40, 64),
    createRanchGroundMaterial(),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  ground.name = "ranch-ground"
  return ground
}

// ---------------------------------------------------------------------------
// Creature grounding blob

/** Blob height above the ground disc (above ground, below the creature). */
export const GROUNDING_Y = 0.02
/** Peak blob alpha at the contact center — soft, never a hard disc. */
export const GROUNDING_PEAK_ALPHA = 0.38
/** Blob radius per unit of creature footprint radius. */
export const GROUNDING_RADIUS_FACTOR = 1.4
/** Smallest blob radius (world units) — sanity floor for tiny rigs. */
export const GROUNDING_MIN_RADIUS = 0.35
/** Largest blob radius (world units) — sanity cap for huge rigs. */
export const GROUNDING_MAX_RADIUS = 4.5
/** Footprint radius assumed when a measurement is degenerate. */
export const GROUNDING_DEFAULT_FOOTPRINT = 0.55
/** Ranch blend at/below which ranch-set pieces hide (matches ground). */
export const RANCH_BLEND_HIDE_THRESHOLD = 0.001

export interface GroundingPlacement {
  readonly x: number
  readonly z: number
  readonly y: number
  /** Uniform XZ scale for the unit-radius blob geometry (= radius). */
  readonly scale: number
  readonly radius: number
  readonly visible: boolean
}

/** Mutable counterpart of {@link GroundingPlacement} for zero-allocation hot paths. */
export interface GroundingPlacementScratch {
  x: number
  z: number
  y: number
  scale: number
  radius: number
  visible: boolean
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback
}

/**
 * Zero-allocation grounding math: writes the same placement
 * {@link computeGrounding} would return into the caller-owned
 * scratch object and returns it (same object, every call).
 */
export function computeGroundingInto(
  out: GroundingPlacementScratch,
  x: number,
  z: number,
  footprintRadius: number,
  blend = 1,
): GroundingPlacementScratch {
  const raw =
    Number.isFinite(footprintRadius) && footprintRadius > 0
      ? footprintRadius * GROUNDING_RADIUS_FACTOR
      : GROUNDING_DEFAULT_FOOTPRINT * GROUNDING_RADIUS_FACTOR
  const radius = Math.min(
    GROUNDING_MAX_RADIUS,
    Math.max(GROUNDING_MIN_RADIUS, raw),
  )
  out.x = finiteOr(x, 0)
  out.z = finiteOr(z, 0)
  out.y = GROUNDING_Y
  out.scale = radius
  out.radius = radius
  out.visible = Number.isFinite(blend) && blend > RANCH_BLEND_HIDE_THRESHOLD
  return out
}

/**
 * Pure grounding math: pet XZ follows exactly, blob radius is
 * proportional to the footprint and clamped sane, and the blob is
 * visible only above the ranch-blend hide threshold (same rule as
 * the ground disc — hidden in the arena).
 */
export function computeGrounding(
  petXZ: { readonly x: number; readonly z: number },
  footprintRadius: number,
  blend = 1,
): GroundingPlacement {
  return computeGroundingInto(
    { x: 0, z: 0, y: 0, scale: 0, radius: 0, visible: false },
    petXZ.x,
    petXZ.z,
    footprintRadius,
    blend,
  )
}

/**
 * One-time footprint measure for a freshly mounted rig: widest
 * ground span / 2, normalized back to unit holder scale. Callers
 * cache this per rig and multiply by the live holder scale each
 * frame — no per-frame Box3 cost, and evolution growth (the holder
 * scale ladder) tracks through automatically.
 */
export function measureBaseFootprintRadius(group: THREE.Object3D): number {
  const box = new THREE.Box3().setFromObject(group)
  const size = box.getSize(new THREE.Vector3())
  const holderScale =
    Number.isFinite(group.scale.x) && group.scale.x > 0 ? group.scale.x : 1
  const radius = Math.max(size.x, size.z) / 2 / holderScale
  return Number.isFinite(radius) && radius > 0
    ? radius
    : GROUNDING_DEFAULT_FOOTPRINT
}

const BLOB_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const BLOB_FRAGMENT_SHADER = /* glsl */ `
varying vec2 vUv;
uniform float uAlpha;
uniform vec3 uColor;
void main() {
  float r = length(vUv - 0.5) * 2.0;
  float falloff = smoothstep(1.0, 0.0, r);
  float alpha = uAlpha * pow(falloff, 1.6);
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(uColor, alpha);
}
`

/**
 * The soft radial contact blob (named "ranch-grounding-blob"):
 * transparent unit disc, radial alpha falloff, no depth write,
 * rendered above the ground. Drive it with {@link applyGrounding}.
 */
export function createGroundingBlob(): THREE.Mesh {
  const geometry = new THREE.CircleGeometry(1, 48)
  geometry.rotateX(-Math.PI / 2)
  const blob = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: {
        uAlpha: { value: GROUNDING_PEAK_ALPHA },
        uColor: { value: new THREE.Color(0x0a0d08) },
      },
      vertexShader: BLOB_VERTEX_SHADER,
      fragmentShader: BLOB_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    }),
  )
  blob.name = "ranch-grounding-blob"
  blob.renderOrder = 1
  blob.position.y = GROUNDING_Y
  blob.visible = false
  return blob
}

/** Place/scale/show a grounding blob from a computed placement. */
export function applyGrounding(
  blob: THREE.Mesh,
  placement: GroundingPlacement,
): void {
  blob.position.set(placement.x, placement.y, placement.z)
  blob.scale.set(placement.scale, 1, placement.scale)
  blob.visible = placement.visible
}
