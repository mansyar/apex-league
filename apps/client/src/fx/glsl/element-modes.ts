/**
 * Element shader grammar: one pattern mode per canonical element plus a
 * neutral fallback. Colors come from the existing element/tint pipeline
 * (`elementColor` over the single-sourced element hues); the grammar only
 * owns motion/pattern constants and the deterministic GLSL pattern body.
 */

import * as THREE from "three"
import { elementColor } from "../../move-fx/looks"

export type FxElementMode =
  | "fire"
  | "water"
  | "plant"
  | "electric"
  | "earth"
  | "wind"
  | "neutral"

/** Fixed order and dispatch indices (also the uniform `uMode` values). */
export const FX_ELEMENT_MODE_ORDER: readonly FxElementMode[] = [
  "fire",
  "water",
  "plant",
  "electric",
  "earth",
  "wind",
  "neutral",
]

export interface FxModeGrammar {
  readonly mode: FxElementMode
  readonly index: number
  /** Hue shift in degrees for the mode's accent highlight. */
  readonly accentHueShift: number
  /** Flow phase speed (units per second) for trails and rings. */
  readonly flowSpeed: number
  /** Pulse rate (radians per second) for breathing highlights. */
  readonly pulseSpeed: number
  /** Complete GLSL definition of `float fxModePattern(vec2, float, float)`. */
  readonly pattern: string
}

const FIRE_PATTERN = /* glsl */ `
float fxModePattern(vec2 uv, float time, float seed) {
  vec2 p = uv * 3.2 + vec2(seed * 3.1, -time * 0.35);
  float veins = fxRidgePattern(p, time, seed);
  float flicker = 0.75 + 0.25 * fxPulse(time, 7.0, seed);
  float ember = fxMotePattern(uv, time, seed) * 0.35;
  return clamp(veins * flicker + ember, 0.0, 1.0);
}
`

const WATER_PATTERN = /* glsl */ `
float fxModePattern(vec2 uv, float time, float seed) {
  float ripples = fxRadialPattern(uv, time * 1.4, seed);
  vec2 p = uv * 4.0 + vec2(time * 0.18, -time * 0.12);
  float caustic = 1.0 - smoothstep(0.0, 0.28, abs(atmosphereNoise(p) - 0.5));
  return clamp(ripples * 0.68 + caustic * 0.32, 0.0, 1.0);
}
`

const PLANT_PATTERN = /* glsl */ `
float fxModePattern(vec2 uv, float time, float seed) {
  float growth = fxMotePattern(uv, time * 1.1, seed);
  float leaf = fxRidgePattern(fxRotate(uv, 0.6), time * 0.5, seed);
  float sway = 0.65 + 0.35 * fxPulse(time, 1.6, seed);
  return clamp((growth * 0.55 + leaf * 0.45) * sway, 0.0, 1.0);
}
`

const ELECTRIC_PATTERN = /* glsl */ `
float fxModePattern(vec2 uv, float time, float seed) {
  float stepTime = floor(time * 12.0);
  float jitter = (atmosphereHash12(vec2(stepTime, seed * 13.0)) - 0.5) * 0.35;
  vec2 p = uv + vec2(jitter, 0.0);
  float arc = abs(sin(p.x * 16.0 + p.y * 5.0 + seed * 4.0));
  float bolt = 1.0 - smoothstep(0.0, 0.16, abs(p.y - jitter * 0.4));
  float flicker = 0.65 + 0.35 * atmosphereHash12(vec2(stepTime, 3.0));
  return clamp((arc * 0.35 + bolt * 0.75) * flicker, 0.0, 1.0);
}
`

const EARTH_PATTERN = /* glsl */ `
float fxModePattern(vec2 uv, float time, float seed) {
  float cracks = fxCrackPattern(uv, seed);
  float grit = atmosphereHash12(floor(uv * 24.0 + seed * 31.0));
  float settle = 1.0 - 0.12 * fxPulse(time, 1.1, seed);
  return clamp((cracks * 0.72 + grit * 0.28) * settle, 0.0, 1.0);
}
`

const WIND_PATTERN = /* glsl */ `
float fxModePattern(vec2 uv, float time, float seed) {
  vec2 p = fxRotate(uv, time * 0.6 + seed * 6.2831853);
  float r = length(p);
  float swirl = 0.5 + 0.5 * sin(atan(p.y, p.x) * 3.0 + r * 9.0 - time * 2.4);
  float streak = smoothstep(0.55, 0.95, swirl);
  return clamp(streak * (1.0 - smoothstep(0.3, 1.15, r)), 0.0, 1.0);
}
`

const NEUTRAL_PATTERN = /* glsl */ `
float fxModePattern(vec2 uv, float time, float seed) {
  float pulse = 0.35 + 0.4 * fxPulse(time, 1.6, seed);
  float rings = fxRadialPattern(uv, time * 0.7, seed);
  float core = 1.0 - smoothstep(0.35, 1.1, length(uv));
  return clamp(pulse * core + rings * 0.2, 0.0, 1.0);
}
`

function grammar(
  mode: FxElementMode,
  index: number,
  accentHueShift: number,
  flowSpeed: number,
  pulseSpeed: number,
  pattern: string,
): FxModeGrammar {
  return { mode, index, accentHueShift, flowSpeed, pulseSpeed, pattern }
}

/** The six element grammars plus the neutral fallback. */
export const FX_ELEMENT_MODES: Record<FxElementMode, FxModeGrammar> = {
  fire: grammar("fire", 0, -14, 1.1, 6.5, FIRE_PATTERN),
  water: grammar("water", 1, 10, 0.85, 2.4, WATER_PATTERN),
  plant: grammar("plant", 2, -8, 0.7, 1.8, PLANT_PATTERN),
  electric: grammar("electric", 3, 16, 1.6, 12.0, ELECTRIC_PATTERN),
  earth: grammar("earth", 4, -6, 0.35, 1.2, EARTH_PATTERN),
  wind: grammar("wind", 5, 12, 1.9, 3.0, WIND_PATTERN),
  neutral: grammar("neutral", 6, 0, 0.5, 1.6, NEUTRAL_PATTERN),
}

const ELEMENT_MODE_MAP: ReadonlyMap<string, FxElementMode> = new Map(
  FX_ELEMENT_MODE_ORDER.filter((mode) => mode !== "neutral").map((mode) => [
    mode,
    mode,
  ]),
)

/** Resolve an element id to its shader mode; unknown/missing -> neutral. */
export function resolveFxMode(element: string | undefined): FxElementMode {
  if (element === undefined) return "neutral"
  return ELEMENT_MODE_MAP.get(element) ?? "neutral"
}

export interface FxPalette {
  /** Element identity color from the existing element pipeline. */
  readonly color: THREE.Color
  /** Resolved primary color: tint override when present, else `color`. */
  readonly tint: THREE.Color
  /** Mode-shifted highlight derived from the resolved primary color. */
  readonly accent: THREE.Color
}

/** Resolve the shader palette from the existing element + tint pipeline. */
export function resolveFxPalette(
  element: string | undefined,
  tint: string | undefined,
  mode: FxElementMode,
): FxPalette {
  const color = new THREE.Color(elementColor(element))
  const resolved = tint === undefined ? color.clone() : new THREE.Color(tint)
  const shift = FX_ELEMENT_MODES[mode].accentHueShift / 360
  const accent = resolved.clone().offsetHSL(shift, 0, 0.14)
  return { color, tint: resolved, accent }
}
