import { describe, expect, test } from "bun:test"
import {
  ARENA_AMBIENT_SPEED,
  ARENA_PULSE_CAP,
  ARENA_PULSE_DECAY_S,
  ARENA_PULSE_RETRIGGER_GAIN,
  ambientSway,
  arenaPulseGain,
  createArenaPulseState,
  stepArenaPulse,
  triggerArenaPulse,
} from "./pulse"

describe("arena pulse constants and fresh state", () => {
  test("exposes sane bounded envelope constants", () => {
    expect(ARENA_PULSE_CAP).toBe(1)
    expect(ARENA_PULSE_DECAY_S).toBeGreaterThan(0)
    expect(ARENA_PULSE_RETRIGGER_GAIN).toBeGreaterThan(0)
    expect(ARENA_PULSE_RETRIGGER_GAIN).toBeLessThan(1)
    expect(ARENA_AMBIENT_SPEED).toBeGreaterThan(0)
  })

  test("fresh state starts idle", () => {
    expect(createArenaPulseState()).toEqual({ energy: 0, age: 0 })
    expect(createArenaPulseState()).not.toBe(createArenaPulseState())
  })
})

describe("triggerArenaPulse retrigger and cap", () => {
  test("first trigger takes the clamped strength and resets age", () => {
    const state = { energy: 0, age: 3 }
    triggerArenaPulse(state, 0.6)
    expect(state.energy).toBeCloseTo(0.6, 6)
    expect(state.age).toBe(0)
  })

  test("retriggering adds a fraction of strength but never exceeds cap", () => {
    const state = createArenaPulseState()
    triggerArenaPulse(state, 0.6)
    triggerArenaPulse(state, 0.4)
    expect(state.energy).toBeCloseTo(0.6 + 0.4 * ARENA_PULSE_RETRIGGER_GAIN, 6)
    triggerArenaPulse(state, 1)
    triggerArenaPulse(state, 1)
    expect(state.energy).toBe(ARENA_PULSE_CAP)
    expect(state.energy).toBeLessThanOrEqual(ARENA_PULSE_CAP)
  })

  test("out-of-range and non-finite strengths clamp safely", () => {
    const state = createArenaPulseState()
    triggerArenaPulse(state, 2)
    expect(state.energy).toBe(ARENA_PULSE_CAP)
    triggerArenaPulse(state, -5)
    expect(state.energy).toBe(ARENA_PULSE_CAP)
    const idle = createArenaPulseState()
    triggerArenaPulse(idle, Number.NaN)
    expect(idle.energy).toBe(0)
    triggerArenaPulse(idle, -1)
    expect(idle.energy).toBe(0)
  })
})

describe("stepArenaPulse decay and clock freeze", () => {
  test("energy decays linearly to zero over the decay window", () => {
    const state = createArenaPulseState()
    triggerArenaPulse(state, 1)
    stepArenaPulse(state, ARENA_PULSE_DECAY_S / 2)
    expect(state.energy).toBeCloseTo(0.5, 6)
    expect(state.age).toBeCloseTo(ARENA_PULSE_DECAY_S / 2, 6)
    stepArenaPulse(state, ARENA_PULSE_DECAY_S)
    expect(state.energy).toBe(0)
  })

  test("non-positive or non-finite dt freezes the state", () => {
    const state = { energy: 0.75, age: 0.2 }
    const snapshot = { ...state }
    stepArenaPulse(state, 0)
    stepArenaPulse(state, -1)
    stepArenaPulse(state, Number.NaN)
    stepArenaPulse(state, Number.POSITIVE_INFINITY)
    expect(state).toEqual(snapshot)
  })

  test("partial-step decay never dips below zero", () => {
    const state = createArenaPulseState()
    triggerArenaPulse(state, 0.3)
    stepArenaPulse(state, 5)
    expect(state.energy).toBe(0)
    stepArenaPulse(state, 5)
    expect(state.energy).toBe(0)
  })
})

describe("reduced-motion gating", () => {
  test("triggers are suppressed to zero under reduced motion", () => {
    const state = createArenaPulseState()
    triggerArenaPulse(state, 0.8, true)
    expect(state).toEqual({ energy: 0, age: 0 })
    const alreadyHot = { energy: 0.9, age: 0.1 }
    triggerArenaPulse(alreadyHot, 0.5, true)
    expect(alreadyHot).toEqual({ energy: 0, age: 0 })
  })

  test("stepping zeroes energy immediately under reduced motion", () => {
    const state = createArenaPulseState()
    triggerArenaPulse(state, 1)
    stepArenaPulse(state, 0, true)
    expect(state).toEqual({ energy: 0, age: 0 })
  })

  test("pulse gain stays exactly 1 under reduced motion", () => {
    const state = { energy: 1, age: 0 }
    expect(arenaPulseGain(state, true)).toBe(1)
    expect(arenaPulseGain(state, false)).toBeCloseTo(
      1 + ARENA_PULSE_RETRIGGER_GAIN,
      6,
    )
    expect(arenaPulseGain(createArenaPulseState())).toBe(1)
  })
})

describe("ambient sway", () => {
  test("stays within 0..1 and repeats deterministically", () => {
    for (let i = 0; i < 200; i++) {
      const value = ambientSway(i * 0.37, i * 0.11)
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(1)
      expect(ambientSway(i * 0.37, i * 0.11)).toBe(value)
    }
  })

  test("phase-shifted wave is periodic and non-finite inputs fall back", () => {
    const period = (Math.PI * 2) / ARENA_AMBIENT_SPEED
    expect(ambientSway(1.25, 0.4)).toBeCloseTo(
      ambientSway(1.25 + period, 0.4),
      6,
    )
    expect(ambientSway(Number.NaN)).toBe(0.5)
    expect(ambientSway(1, Number.POSITIVE_INFINITY)).toBe(0.5)
  })
})
