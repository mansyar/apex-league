import { formatGlslFloat, HASH_GLSL } from "../atmosphere/shader-utils"
import { FRESNEL_GLSL } from "../fx/glsl/primitives"
import type { GildedLook, RgbTuple } from "./looks"

/**
 * Pure GLSL building blocks for the creature material FX. Everything here is
 * deterministic: no textures, no samplers, no wall clock (`uCreatureFxTime`
 * comes from the shared atmosphere clock) and no random source.
 */
export const CREATURE_FX_VERTEX_DECLARATION = "varying vec3 vCreatureFxLocal;\n"

/**
 * Captures the voxel-grid local position (1 unit = 1 voxel) after begin_vertex.
 * The inward normal bias keeps vertices sitting on integer cell faces off the
 * floor() boundary so both sides of a voxel face hash to the same cell.
 */
export const CREATURE_FX_VERTEX_INJECTION =
  "\n  vCreatureFxLocal = transformed - objectNormal * 0.01;\n"

/**
 * Shadow-pass (MeshDepthMaterial) mirror of the vertex hook. The stock depth
 * vertex shader has no beginnormal_vertex chunk, so it reads the same
 * object-space `normal` attribute directly; the bias matches the Lambert hook.
 */
export const CREATURE_FX_DEPTH_VERTEX_INJECTION =
  "\n  vCreatureFxLocal = transformed - normal * 0.01;\n"

export const CREATURE_FX_DISSOLVE_UNIFORMS = `uniform float uCreatureFxDissolve;
uniform float uCreatureFxReconstruct;
`

export const CREATURE_FX_SHARED_UNIFORMS = `uniform float uCreatureFxTime;
uniform float uCreatureFxReduced;
`

export const CREATURE_FX_DISSOLVE_FUNCTIONS = `float creatureFxErosionCut(float dissolve, float reconstruct) {
  return max(clamp(dissolve, 0.0, 1.0), clamp(reconstruct, 0.0, 1.0));
}

float creatureFxEdgeBand(float cellHash, float cut, float width) {
  return 1.0 - smoothstep(0.0, max(width, 0.001), cellHash - cut);
}
`

/**
 * Bypassed entirely while dissolve/reconstruct are both 0 (the inert default),
 * so the surviving look is the untouched stock Lambert shading. Once eroded,
 * low-hash voxels discard first and the first surviving voxel band lights up
 * with a warm Fresnel rim.
 */
export const CREATURE_FX_DISSOLVE_INJECTION = `
{
  float fxCut = creatureFxErosionCut(uCreatureFxDissolve, uCreatureFxReconstruct);
  if (fxCut > 0.0001) {
    float fxCell = creatureFxVoxelHash(vCreatureFxLocal);
    if (fxCell <= fxCut) discard;
    float fxEdge = creatureFxEdgeBand(fxCell, fxCut, creatureFxEdgeWidth);
    float fxRim = fxFresnel(normal, normalize(vViewPosition), 2.0);
    totalEmissiveRadiance += creatureFxEdgeColor * (fxEdge * (0.35 + 0.65 * fxRim) * creatureFxEdgeStrength);
  }
}
`

/** Discard low-hash voxels in the shadow pass, matching the Lambert dissolve. */
export const CREATURE_FX_DEPTH_DISCARD_INJECTION = `
{
  float fxCut = creatureFxErosionCut(uCreatureFxDissolve, uCreatureFxReconstruct);
  if (fxCut > 0.0001 && creatureFxVoxelHash(vCreatureFxLocal) <= fxCut) discard;
}
`

export const CREATURE_FX_SHIMMER_FUNCTIONS = `float creatureFxGlint(vec3 localPos, float time, float reduced) {
  float h = creatureFxVoxelHash(localPos);
  float mask = smoothstep(creatureFxGlintThreshold, 1.0, h);
  float wave = 0.5 + 0.5 * sin(h * 6.2831853 + time * creatureFxGlintSpeed);
  float twinkle = pow(wave, 7.0);
  return mask * twinkle * creatureFxGlintStrength * (1.0 - clamp(reduced, 0.0, 1.0));
}

float creatureFxSheen(vec3 normal, vec3 viewDir) {
  return fxFresnel(normal, viewDir, creatureFxSheenPower) * creatureFxSheenStrength;
}
`

/** Additive gilded sheen + twinkle, after opaque_fragment so fog/tonemap stay intact. */
export const CREATURE_FX_SHIMMER_INJECTION = `
{
  vec3 fxNormal = normalize(normal);
  vec3 fxView = normalize(vViewPosition);
  float fxSheen = creatureFxSheen(fxNormal, fxView);
  float fxGlint = creatureFxGlint(vCreatureFxLocal, uCreatureFxTime, uCreatureFxReduced);
  gl_FragColor.rgb += creatureFxSheenColor * fxSheen + creatureFxGlintColor * fxGlint;
}
`

function vec3Literal(color: RgbTuple): string {
  return `vec3(${color.map(formatGlslFloat).join(", ")})`
}

function floatLiteral(value: number): string {
  return formatGlslFloat(value)
}

const CREATURE_FX_VOXEL_HASH_GLSL = `
${HASH_GLSL}
float creatureFxVoxelHash(vec3 localPos) {
  vec3 cell = floor(localPos);
  vec2 p = cell.xy + vec2(cell.z * 17.0, cell.z * 31.0);
  float a = atmosphereHash12(p);
  float b = atmosphereHash12(p + vec2(41.0, 7.0));
  return fract(a * 0.65 + b * 0.35 + cell.z * 0.137);
}`

/** Deterministic GLSL header + look constants for one mapped rarity look. */
export function creatureFxFragmentHeader(look: GildedLook): string {
  return `// creature-fx ${look.id} v1 — procedural, no textures
${CREATURE_FX_SHARED_UNIFORMS}${CREATURE_FX_DISSOLVE_UNIFORMS}${CREATURE_FX_VERTEX_DECLARATION}
const vec3 creatureFxGlintColor = ${vec3Literal(look.glintColor)};
const vec3 creatureFxSheenColor = ${vec3Literal(look.sheenColor)};
const vec3 creatureFxEdgeColor = ${vec3Literal(look.edgeColor)};
const float creatureFxGlintStrength = ${floatLiteral(look.glintStrength)};
const float creatureFxGlintSpeed = ${floatLiteral(look.glintSpeed)};
const float creatureFxGlintThreshold = ${floatLiteral(look.glintThreshold)};
const float creatureFxSheenStrength = ${floatLiteral(look.sheenStrength)};
const float creatureFxSheenPower = ${floatLiteral(look.sheenPower)};
const float creatureFxEdgeStrength = ${floatLiteral(look.edgeStrength)};
const float creatureFxEdgeWidth = ${floatLiteral(look.edgeWidth)};

${CREATURE_FX_VOXEL_HASH_GLSL}
${FRESNEL_GLSL}
${CREATURE_FX_DISSOLVE_FUNCTIONS}${CREATURE_FX_SHIMMER_FUNCTIONS}`
}

/**
 * Minimal header for the depth-only shadow material: the same uniforms, voxel
 * hash and erosion cut, with no colour/Fresnel/shimmer inputs.
 */
export function creatureFxDepthFragmentHeader(): string {
  return `// creature-fx depth v1 — shadow-pass erosion, no textures
${CREATURE_FX_DISSOLVE_UNIFORMS}${CREATURE_FX_VERTEX_DECLARATION}
${CREATURE_FX_VOXEL_HASH_GLSL}
${CREATURE_FX_DISSOLVE_FUNCTIONS}`
}

/** JS mirror of the GLSL hash for deterministic cell-level unit assertions. */
function fract(value: number): number {
  return value - Math.floor(value)
}

function hash12Cpu(x: number, y: number): number {
  let px = fract(x * 0.1031)
  let py = fract(y * 0.1031)
  let pz = fract(x * 0.1031)
  const d = px * (py + 33.33) + py * (pz + 33.33) + pz * (px + 33.33)
  px += d
  py += d
  pz += d
  return fract((px + py) * pz)
}

/** Hash one voxel-scale cell (grid coordinates); always finite in [0, 1). */
export function creatureFxVoxelHashCpu(
  x: number,
  y: number,
  z: number,
): number {
  const cx = Number.isFinite(x) ? Math.floor(x) : 0
  const cy = Number.isFinite(y) ? Math.floor(y) : 0
  const cz = Number.isFinite(z) ? Math.floor(z) : 0
  const px = cx + cz * 17
  const py = cy + cz * 31
  const a = hash12Cpu(px, py)
  const b = hash12Cpu(px + 41, py + 7)
  return fract(a * 0.65 + b * 0.35 + cz * 0.137)
}
