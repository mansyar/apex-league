/**
 * Shared GLSL helpers for the atmosphere layer: deterministic hash,
 * value noise, fbm and an interleaved-gradient dither. Every string here
 * is a pure function of its inputs (no textures, no sin-based hash), so
 * the ranch sky — and later the ground detail — render identically on
 * every platform and frame.
 */

/** Format a number as a GLSL float literal (always carries a decimal point). */
export function formatGlslFloat(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  return safe.toFixed(6)
}

/**
 * Integer-free hash (Hoskins): frac-based mixing that avoids the GPU
 * precision pitfalls of sin hashes. Returns a deterministic 0..1.
 */
export const HASH_GLSL = /* glsl */ `
float atmosphereHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
`

/** Smooth value noise over the hash grid. */
export const VALUE_NOISE_GLSL = /* glsl */ `
float atmosphereNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = atmosphereHash12(i);
  float b = atmosphereHash12(i + vec2(1.0, 0.0));
  float c = atmosphereHash12(i + vec2(0.0, 1.0));
  float d = atmosphereHash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`

/** Rotated fbm over the value noise; `octaves` is clamped by the loop cap. */
export const FBM_GLSL = /* glsl */ `
float atmosphereFbm(vec2 p, int octaves) {
  float sum = 0.0;
  float amp = 0.5;
  float norm = 0.0;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 6; i++) {
    if (i >= octaves) break;
    sum += amp * atmosphereNoise(p);
    norm += amp;
    p = rot * p * 2.02 + vec2(3.7, 9.2);
    amp *= 0.5;
  }
  return sum / max(norm, 0.0001);
}
`

/**
 * Interleaved-gradient dither (Jimenez): a blue-noise-style pattern from
 * gl_FragCoord alone, breaking the banding a smooth sky gradient shows
 * on 8-bit framebuffers.
 */
export const DITHER_GLSL = /* glsl */ `
float atmosphereDither(vec2 fragCoord) {
  return fract(52.9829189 * fract(0.06711056 * fragCoord.x + 0.00583715 * fragCoord.y));
}
`

/** Every helper above in dependency order — the snippet shaders include. */
export const ATMOSPHERE_GLSL = [
  HASH_GLSL,
  VALUE_NOISE_GLSL,
  FBM_GLSL,
  DITHER_GLSL,
].join("\n")
