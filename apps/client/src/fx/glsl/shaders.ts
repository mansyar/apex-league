/**
 * Inline GLSL shader builders for the elemental FX material kinds.
 *
 * Every shader is assembled from the shared primitives (hash/noise reused
 * from the atmosphere layer), one element grammar pattern, and a per-kind
 * body. The assembled source is a pure function of (kind, mode), so the
 * material cache can compile each finite variant exactly once.
 */

import { formatGlslFloat } from "../../atmosphere/shader-utils"
import { FX_ELEMENT_MODES, type FxElementMode } from "./element-modes"
import { FX_PRIMITIVES_GLSL } from "./primitives"

export type FxMaterialKind = "core" | "trail" | "ring" | "decal" | "orb"

export const FX_MATERIAL_KINDS: readonly FxMaterialKind[] = [
  "core",
  "trail",
  "ring",
  "decal",
  "orb",
]

export const FX_VERTEX_SHADER = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
}
`

const KIND_BODIES: Record<FxMaterialKind, string> = {
  core: /* glsl */ `
void main() {
  vec2 centered = vUv - 0.5;
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vViewDir);
  float fresnel = fxFresnel(n, v, 2.2);
  float pattern = fxModePattern(centered, uTime, uSeed);
  float core = fxRadialMask(centered, 0.5, 0.28);
  float edge = clamp(fresnel * 0.8 + pattern * 0.25, 0.0, 1.0);
  vec3 col = mix(uTint, uAccent, edge);
  col += uAccent * pow(fresnel, 3.0) * 0.9;
  float alpha = clamp((0.35 + fresnel * 0.55 + pattern * 0.2) * core, 0.0, 1.0);
  gl_FragColor = vec4(col * uIntensity, alpha);
}
`,
  orb: /* glsl */ `
void main() {
  vec2 centered = vUv - 0.5;
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vViewDir);
  float fresnel = fxFresnel(n, v, 1.8);
  float pattern = fxModePattern(centered * 1.6, uTime, uSeed);
  float pulse = 0.85 + 0.15 * fxPulse(uTime, FX_PULSE_SPEED, uSeed);
  float edge = clamp(fresnel * 0.6 + pattern * 0.4, 0.0, 1.0);
  vec3 col = mix(uTint, uAccent, edge);
  col += uAccent * fresnel * 0.6;
  float alpha = clamp(0.45 + fresnel * 0.55, 0.0, 1.0);
  gl_FragColor = vec4(col * uIntensity * pulse, alpha);
}
`,
  trail: /* glsl */ `
void main() {
  vec2 centered = vUv - 0.5;
  float phase = fxFlowPhase(vUv, uTime, FX_FLOW_SPEED, uSeed);
  float band = fxFlowBand(phase, 0.22);
  float pattern = fxModePattern(centered, uTime, uSeed);
  float taper = 1.0 - smoothstep(0.35, 1.0, vUv.y);
  float pulse = 0.85 + 0.15 * fxPulse(uTime, FX_PULSE_SPEED, uSeed);
  float mixAmount = clamp(band * 0.65 + pattern * 0.35, 0.0, 1.0);
  vec3 col = mix(uTint, uAccent, mixAmount);
  float alpha = clamp((band * 0.55 + pattern * 0.45) * taper * pulse * uProgress, 0.0, 1.0);
  gl_FragColor = vec4(col * uIntensity, alpha);
}
`,
  ring: /* glsl */ `
void main() {
  vec2 centered = (vUv - 0.5) * 2.0;
  float progress = clamp(uProgress, 0.0, 1.0);
  float radius = mix(0.32, 0.94, progress);
  float ring = fxRingMask(centered, radius, 0.14);
  float pattern = fxModePattern(centered * 0.75, uTime, uSeed);
  float fade = 1.0 - smoothstep(0.72, 1.0, progress);
  float edge = clamp(ring * 0.75 + pattern * 0.25, 0.0, 1.0);
  vec3 col = mix(uTint, uAccent, edge);
  float alpha = clamp(ring * (0.65 + pattern * 0.35) * fade, 0.0, 1.0);
  gl_FragColor = vec4(col * uIntensity, alpha);
}
`,
  decal: /* glsl */ `
void main() {
  vec2 centered = (vUv - 0.5) * 2.0;
  float pattern = fxModePattern(centered * 0.85, uTime, uSeed);
  float disc = fxDiscMask(centered, 0.92, 0.3);
  float halo = fxRingMask(centered, 0.78, 0.1);
  float ringMix = clamp(uRing, 0.0, 1.0);
  float diskShape = disc * (0.45 + pattern * 0.55);
  float ringShape = halo * (0.7 + pattern * 0.3);
  float shape = mix(diskShape, ringShape, ringMix);
  float settle = 1.0 - smoothstep(0.85, 1.0, clamp(uProgress, 0.0, 1.0));
  float edge = clamp(pattern * 0.6 + halo * 0.4, 0.0, 1.0);
  vec3 col = mix(uTint, uAccent, edge);
  gl_FragColor = vec4(col, clamp(shape * settle * uIntensity, 0.0, 1.0));
}
`,
}

const FRAGMENT_HEADER = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uTint;
uniform vec3 uAccent;
uniform float uMode;
uniform float uSeed;
uniform float uIntensity;
uniform float uProgress;
uniform float uRing;
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec2 vUv;
`

/** Build the deterministic fragment shader for one kind + element mode. */
export function fxFragmentShader(
  kind: FxMaterialKind,
  mode: FxElementMode,
): string {
  const grammar = FX_ELEMENT_MODES[mode]
  const constants = [
    `const float FX_FLOW_SPEED = ${formatGlslFloat(grammar.flowSpeed)};`,
    `const float FX_PULSE_SPEED = ${formatGlslFloat(grammar.pulseSpeed)};`,
    `const float FX_MODE_INDEX = ${formatGlslFloat(grammar.index)};`,
  ].join("\n")
  return [
    FRAGMENT_HEADER,
    constants,
    FX_PRIMITIVES_GLSL,
    grammar.pattern,
    KIND_BODIES[kind],
  ].join("\n")
}
