import * as THREE from "three"
import type { EffectComposer } from "three/addons/postprocessing/EffectComposer.js"
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js"

/**
 * Arena-only cinematic grade: cool teal shadows / warm amber highlights,
 * gentle contrast/saturation lift, deeper soft vignette and very fine
 * deterministic grain. Runs as a custom ShaderPass after bloom in the
 * existing composer; uBlend crossfades it with the arena swap and disables
 * the pass at zero so ranch/plain rendering is untouched. If the composer
 * is unavailable or the pass fails to build, attachArenaGrade returns null
 * and the existing bloom/plain render path survives.
 */

export const ARENA_GRADE_HIDE_THRESHOLD = 0.001

export const ARENA_GRADE = Object.freeze({
  shadowTint: Object.freeze({ r: 0.84, g: 1.02, b: 1.13 }),
  highlightTint: Object.freeze({ r: 1.13, g: 1.02, b: 0.82 }),
  contrast: 0.085,
  saturation: 0.12,
  vignette: 0.36,
  vignettePulseLift: 0.05,
  grain: 0.014,
  grainFramesPerSecond: 24,
  splitScale: 0.85,
} as const)

export const ARENA_GRADE_SHADER_KEY = "arena-grade-v1"

export const ARENA_GRADE_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const ARENA_GRADE_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uBlend;
uniform float uTime;
uniform float uPulse;
uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;
uniform float uContrast;
uniform float uSaturation;
uniform float uVignette;
uniform float uVignettePulseLift;
uniform float uGrain;
uniform float uGrainRate;
uniform float uSplitScale;
varying vec2 vUv;

float arenaGradeHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec4 source = texture2D(tDiffuse, vUv);
  float blend = clamp(uBlend, 0.0, 1.0);
  if (blend <= 0.0) {
    gl_FragColor = source;
    return;
  }
  vec3 color = max(source.rgb, vec3(0.0));
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  float page = clamp(uPulse, 0.0, 1.0);

  // Teal shadows / amber highlights; mid-luma stays close to neutral.
  float shadowWeight = 1.0 - smoothstep(0.0, 0.55, luma);
  float highlightWeight = smoothstep(0.45, 1.0, luma);
  vec3 graded = color;
  graded *= mix(vec3(1.0), uShadowTint, shadowWeight * uSplitScale);
  graded *= mix(
    vec3(1.0),
    uHighlightTint,
    highlightWeight * (uSplitScale + page * 0.08)
  );

  // Gentle contrast + saturation lift.
  graded = (graded - 0.5) * (1.0 + uContrast) + 0.5;
  float gradedLuma = dot(graded, vec3(0.2126, 0.7152, 0.0722));
  graded = mix(vec3(gradedLuma), graded, 1.0 + uSaturation);

  // Deeper soft vignette, slightly tightened by a live venue pulse.
  float vignette = smoothstep(0.3, 0.78, length((vUv - 0.5) * 1.18));
  graded *= 1.0 - vignette * (uVignette + page * uVignettePulseLift);

  // Very fine deterministic grain, quantized to a 24 fps repeatable frame.
  float frame = floor(uTime * uGrainRate);
  float grain = arenaGradeHash(
    gl_FragCoord.xy + vec2(frame * 17.0, frame * 31.0)
  ) - 0.5;
  graded += grain * uGrain;

  vec3 result = mix(source.rgb, clamp(graded, 0.0, 1.0), blend);
  gl_FragColor = vec4(result, source.a);
}
`

export interface ArenaGradeUniforms {
  readonly tDiffuse: { value: THREE.Texture | null }
  readonly uBlend: { value: number }
  readonly uTime: { value: number }
  readonly uPulse: { value: number }
  readonly uShadowTint: { value: THREE.Vector3 }
  readonly uHighlightTint: { value: THREE.Vector3 }
  readonly uContrast: { value: number }
  readonly uSaturation: { value: number }
  readonly uVignette: { value: number }
  readonly uVignettePulseLift: { value: number }
  readonly uGrain: { value: number }
  readonly uGrainRate: { value: number }
  readonly uSplitScale: { value: number }
}

export interface ArenaGrade {
  readonly pass: ShaderPass
  readonly uniforms: ArenaGradeUniforms
  /** Arena blend 0..1; disables the pass entirely while hidden. */
  setBlend(blend: number): void
  /** Shared clock + reduced motion + bounded pulse energy. */
  update(time: number, reducedMotion: boolean, pulseEnergy: number): void
  /** Dispose the pass material and fullscreen quad once. */
  dispose(): void
}

function clampBlend(blend: number): number {
  return Number.isFinite(blend) ? Math.min(1, Math.max(0, blend)) : 0
}

/** Build the arena-only grade pass (disabled until setBlend > 0). */
export function createArenaGrade(): ArenaGrade {
  const pass = new ShaderPass({
    name: ARENA_GRADE_SHADER_KEY,
    uniforms: {
      tDiffuse: { value: null },
      uBlend: { value: 0 },
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uShadowTint: {
        value: new THREE.Vector3(
          ARENA_GRADE.shadowTint.r,
          ARENA_GRADE.shadowTint.g,
          ARENA_GRADE.shadowTint.b,
        ),
      },
      uHighlightTint: {
        value: new THREE.Vector3(
          ARENA_GRADE.highlightTint.r,
          ARENA_GRADE.highlightTint.g,
          ARENA_GRADE.highlightTint.b,
        ),
      },
      uContrast: { value: ARENA_GRADE.contrast },
      uSaturation: { value: ARENA_GRADE.saturation },
      uVignette: { value: ARENA_GRADE.vignette },
      uVignettePulseLift: { value: ARENA_GRADE.vignettePulseLift },
      uGrain: { value: ARENA_GRADE.grain },
      uGrainRate: { value: ARENA_GRADE.grainFramesPerSecond },
      uSplitScale: { value: ARENA_GRADE.splitScale },
    },
    vertexShader: ARENA_GRADE_VERTEX_SHADER,
    fragmentShader: ARENA_GRADE_FRAGMENT_SHADER,
  })
  const uniforms = pass.uniforms as unknown as ArenaGradeUniforms
  pass.enabled = false
  let disposed = false

  const grade: ArenaGrade = {
    pass,
    uniforms,
    setBlend(blend) {
      const clamped = clampBlend(blend)
      uniforms.uBlend.value = clamped
      pass.enabled = clamped > ARENA_GRADE_HIDE_THRESHOLD
    },
    update(time, reducedMotion, pulseEnergy) {
      if (reducedMotion) {
        uniforms.uPulse.value = 0
      } else if (Number.isFinite(pulseEnergy)) {
        uniforms.uPulse.value = Math.min(1, Math.max(0, pulseEnergy))
      }
      if (!reducedMotion && Number.isFinite(time)) {
        uniforms.uTime.value = time
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      pass.enabled = false
      pass.dispose()
    },
  }
  grade.setBlend(0)
  return grade
}

/**
 * Insert the grade after existing passes (bloom) with an independent safe
 * fallback: a null composer returns null, and a factory/addPass failure
 * removes/disposes any partial pass so the existing chain stays intact.
 */
export function attachArenaGrade(
  composer: EffectComposer | null,
  create: () => ArenaGrade = createArenaGrade,
): ArenaGrade | null {
  if (!composer) return null
  let grade: ArenaGrade | null = null
  try {
    grade = create()
    composer.addPass(grade.pass)
    return grade
  } catch {
    if (grade) {
      try {
        composer.removePass(grade.pass)
      } catch {
        // Best-effort detach; disposal still releases the pass resources.
      }
      grade.dispose()
    }
    return null
  }
}
