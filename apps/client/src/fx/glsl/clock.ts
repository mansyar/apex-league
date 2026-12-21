/**
 * Shader clock + freeze helpers tied to `EffectLoop`.
 *
 * Effect time is kept in seconds and advanced only from valid positive
 * frame deltas. Non-finite or negative deltas are ignored (time never
 * rewinds), and time holds still while hit-stop, pause, or reduced motion
 * freezes the effect. Because frozen frames leave the accumulator untouched,
 * resuming continues from the same phase with no jump when the next normal
 * delta arrives (EffectLoop already re-anchors after hit-stop/pause).
 */

import type * as THREE from "three"

export interface ShaderClockOptions {
  /** Hit-stop is holding the frame. */
  readonly frozen?: boolean
  /** The effect loop is paused (hidden tab). */
  readonly paused?: boolean
  /** Reduced-motion preference suppresses shader animation. */
  readonly reducedMotion?: boolean
}

/** Reusable frozen option sets so effect loops never allocate per frame. */
export const EMPTY_CLOCK_OPTIONS: ShaderClockOptions = Object.freeze({})
export const FULL_CLOCK_OPTIONS: ShaderClockOptions = Object.freeze({
  reducedMotion: false,
})
export const REDUCED_CLOCK_OPTIONS: ShaderClockOptions = Object.freeze({
  reducedMotion: true,
})

/** Milliseconds -> seconds. */
export const SHADER_TIME_SCALE = 0.001

/** True when any freeze flag asks the shader clock to hold still. */
export function shaderTimeFrozen(
  options: ShaderClockOptions = EMPTY_CLOCK_OPTIONS,
): boolean {
  return (
    options.frozen === true ||
    options.paused === true ||
    options.reducedMotion === true
  )
}

/** Pure time step: advance only on valid positive dt while unfrozen. */
export function advanceShaderTime(
  current: number,
  dtMs: number,
  options: ShaderClockOptions = EMPTY_CLOCK_OPTIONS,
): number {
  const safeCurrent = Number.isFinite(current) && current > 0 ? current : 0
  if (shaderTimeFrozen(options)) return safeCurrent
  if (!Number.isFinite(dtMs) || dtMs <= 0) return safeCurrent
  return safeCurrent + dtMs * SHADER_TIME_SCALE
}

/** Write a finite non-negative time into a material's `uTime` uniform. */
export function setFxMaterialTime(
  material: THREE.ShaderMaterial,
  time: number,
): number {
  const uniform = material.uniforms?.uTime
  if (uniform === undefined) return 0
  if (Number.isFinite(time) && time >= 0) uniform.value = time
  return typeof uniform.value === "number" && Number.isFinite(uniform.value)
    ? uniform.value
    : 0
}

/** Mutable accumulated shader clock shared by an effect subsystem. */
export class ShaderClock {
  private accumulated = 0

  get time(): number {
    return this.accumulated
  }

  /** Advance from an EffectLoop dt (ms); returns the new time in seconds. */
  advance(
    dtMs: number,
    options: ShaderClockOptions = EMPTY_CLOCK_OPTIONS,
  ): number {
    this.accumulated = advanceShaderTime(this.accumulated, dtMs, options)
    return this.accumulated
  }

  reset(): void {
    this.accumulated = 0
  }

  /** Sync the clock into one material's `uTime` uniform. */
  apply(material: THREE.ShaderMaterial): number {
    return setFxMaterialTime(material, this.accumulated)
  }

  /** Sync the clock into a layer's material collection. */
  applyAll(materials: Iterable<THREE.ShaderMaterial>): void {
    for (const material of materials) {
      setFxMaterialTime(material, this.accumulated)
    }
  }
}
