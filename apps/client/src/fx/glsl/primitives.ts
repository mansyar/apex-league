/**
 * Shared inline GLSL primitives for the elemental FX layer.
 *
 * Every snippet is deterministic and pure GLSL string composition: no
 * textures, no sampler lookups, and no wall-clock input. The hash/noise
 * helpers are reused verbatim from the atmosphere layer so both layers
 * share one platform-stable noise definition.
 */

import {
  formatGlslFloat,
  HASH_GLSL,
  VALUE_NOISE_GLSL,
} from "../../atmosphere/shader-utils"

export { formatGlslFloat }

/** Edge-on Fresnel falloff for lit cores and orbs. */
export const FRESNEL_GLSL = /* glsl */ `
float fxFresnel(vec3 normal, vec3 viewDir, float power) {
  float facing = clamp(dot(normalize(normal), normalize(viewDir)), 0.0, 1.0);
  return pow(1.0 - facing, max(power, 0.001));
}
`

/** 2D rotation, flow phase/band and pulse helpers for streaming effects. */
export const FLOW_GLSL = /* glsl */ `
vec2 fxRotate(vec2 p, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return mat2(c, -s, s, c) * p;
}

float fxFlowPhase(vec2 uv, float time, float speed, float seed) {
  return fract(uv.x + uv.y * 0.5 - time * speed + seed * 0.618034);
}

float fxFlowBand(float phase, float width) {
  float edge = max(width, 0.001);
  return smoothstep(0.0, edge, phase) * (1.0 - smoothstep(1.0 - edge, 1.0, phase));
}

float fxPulse(float time, float speed, float seed) {
  return 0.5 + 0.5 * sin(time * speed + seed * 6.2831853);
}
`

/** Radial ring and disc masks for impact rings and floor decals. */
export const RING_GLSL = /* glsl */ `
float fxRingBand(float radius, float center, float width) {
  return 1.0 - smoothstep(0.0, max(width, 0.001), abs(radius - center));
}

float fxRingMask(vec2 uv, float center, float width) {
  return fxRingBand(length(uv), center, width);
}

float fxDiscMask(vec2 uv, float radius, float feather) {
  float outer = max(radius, 0.001);
  float inner = max(radius - feather, 0.0);
  return 1.0 - smoothstep(inner, outer, length(uv));
}
`

/** Generic pattern utilities built on the shared atmosphere noise. */
export const PATTERN_GLSL = /* glsl */ `
float fxRadialPattern(vec2 uv, float time, float seed) {
  float r = length(uv);
  float wave = 0.5 + 0.5 * sin(r * 11.0 - time * 1.8 + seed * 6.2831853);
  return clamp(wave * (1.0 - smoothstep(0.25, 1.15, r)), 0.0, 1.0);
}

float fxRidgePattern(vec2 uv, float time, float seed) {
  vec2 p = uv * 3.4 + vec2(seed * 5.1, -time * 0.45);
  float n = atmosphereNoise(p) * 0.65 + atmosphereNoise(p * 2.07 + 4.7) * 0.35;
  return 1.0 - smoothstep(0.0, 0.16, abs(n - 0.5));
}

float fxCrackPattern(vec2 uv, float seed) {
  vec2 p = uv * 4.2 + vec2(seed * 3.7, seed * 1.9);
  float n = atmosphereNoise(p);
  return 1.0 - smoothstep(0.0, 0.09, abs(n - 0.5));
}

float fxMotePattern(vec2 uv, float time, float seed) {
  vec2 p = uv * 4.0 + vec2(0.0, time * 0.25);
  float cells = atmosphereHash12(floor(p * 2.0 + seed * 9.0));
  return smoothstep(0.45, 0.92, 0.5 + 0.5 * sin(time * 1.4 + cells * 6.2831853));
}
`

/** Every primitive in dependency order: hash/noise first, helpers after. */
export const FX_PRIMITIVES_GLSL = [
  HASH_GLSL,
  VALUE_NOISE_GLSL,
  FRESNEL_GLSL,
  FLOW_GLSL,
  RING_GLSL,
  PATTERN_GLSL,
].join("\n")

/** Finite per-spawn seed variants; keeps the material cache bounded. */
export const FX_SEED_VARIANTS = 8

/** Quantize any seed into a deterministic finite cache key (0..7). */
export function fxSeedVariant(seed: number | undefined): number {
  if (seed === undefined || !Number.isFinite(seed)) return 0
  const whole = Math.floor(seed)
  return ((whole % FX_SEED_VARIANTS) + FX_SEED_VARIANTS) % FX_SEED_VARIANTS
}
