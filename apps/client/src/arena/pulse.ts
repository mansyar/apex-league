/**
 * Pure arena ambient and pulse envelope math: no three.js objects in or
 * out, numbers only, so the feel is pinned without a renderer.
 *
 * The venue pulse is a single decaying energy envelope retriggered by
 * impacts. Reduced-motion mode gates it to zero so crowd/venue pulses
 * never animate for users who ask for stillness.
 */

/** Peak energy the pulse envelope may hold (range 0..1). */
export const ARENA_PULSE_CAP = 1.0

/** Seconds for a full-energy pulse to decay back to zero. */
export const ARENA_PULSE_DECAY_S = 0.9

/** Fraction of a retrigger's strength added to the live envelope. */
export const ARENA_PULSE_RETRIGGER_GAIN = 0.5

/** Angular speed (rad/s) of the slow ambient crowd sway. */
export const ARENA_AMBIENT_SPEED = 0.35

export interface ArenaPulseState {
  /** Current envelope energy, always within 0..ARENA_PULSE_CAP. */
  energy: number
  /** Accumulated seconds since the last trigger. */
  age: number
}

/** Fresh idle pulse state (no energy, age zero). */
export function createArenaPulseState(): ArenaPulseState {
  return { energy: 0, age: 0 }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

/**
 * Retrigger the pulse with a strength in 0..1 (non-finite clamps to 0).
 * A fresh pulse takes the strength; retriggering an active pulse adds a
 * fraction of the new strength and caps at ARENA_PULSE_CAP. Age restarts
 * from zero. Reduced motion forces the envelope to zero.
 */
export function triggerArenaPulse(
  state: ArenaPulseState,
  strength: number,
  reducedMotion = false,
): ArenaPulseState {
  if (reducedMotion) {
    state.energy = 0
    state.age = 0
    return state
  }
  const s = clamp01(strength)
  if (s <= 0) return state
  const next =
    state.energy > 0 ? state.energy + s * ARENA_PULSE_RETRIGGER_GAIN : s
  state.energy = Math.min(ARENA_PULSE_CAP, next)
  state.age = 0
  return state
}

/**
 * Advance the pulse by dt seconds. Non-positive or non-finite dt freezes
 * the state bit-identically (matching the atmosphere clock contract).
 * Otherwise energy decays linearly to zero at full scale over
 * ARENA_PULSE_DECAY_S. Reduced motion zeroes the state immediately.
 */
export function stepArenaPulse(
  state: ArenaPulseState,
  dt: number,
  reducedMotion = false,
): ArenaPulseState {
  if (reducedMotion) {
    state.energy = 0
    state.age = 0
    return state
  }
  if (!Number.isFinite(dt) || dt <= 0) return state
  state.age += dt
  if (state.energy > 0) {
    const drop = clamp01(dt / ARENA_PULSE_DECAY_S) * ARENA_PULSE_CAP
    state.energy = Math.max(0, state.energy - drop)
  }
  return state
}

/** Slow ambient sway wave in 0..1 for crowd/venue idle motion. */
export function ambientSway(timeSeconds: number, phase = 0): number {
  if (!Number.isFinite(timeSeconds) || !Number.isFinite(phase)) return 0.5
  return 0.5 + 0.5 * Math.sin(timeSeconds * ARENA_AMBIENT_SPEED + phase)
}

/**
 * Reduced-motion-gated pulse gain around 1: 1 at rest, rising by
 * ARENA_PULSE_RETRIGGER_GAIN-scale energy when an impact lands.
 */
export function arenaPulseGain(
  state: ArenaPulseState,
  reducedMotion = false,
): number {
  if (reducedMotion) return 1
  return 1 + clamp01(state.energy) * ARENA_PULSE_RETRIGGER_GAIN
}
