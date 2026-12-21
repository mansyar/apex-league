import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { EffectLoop, HitStop } from "../loop"
import {
  advanceShaderTime,
  EMPTY_CLOCK_OPTIONS,
  FULL_CLOCK_OPTIONS,
  REDUCED_CLOCK_OPTIONS,
  SHADER_TIME_SCALE,
  ShaderClock,
  setFxMaterialTime,
  shaderTimeFrozen,
} from "./clock"

function materialWithTime(time = 0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: time } },
  })
}

function makeClock() {
  let t = 0
  let pending: ((time: number) => void) | null = null
  return {
    now: () => t,
    advance(ms: number) {
      t += ms
    },
    schedule(cb: (time: number) => void): number {
      pending = cb
      return 7
    },
    cancel(id: number) {
      if (id === 7) pending = null
    },
    frame() {
      const cb = pending
      pending = null
      cb?.(t)
    },
    hasPending: () => pending !== null,
  }
}

describe("advanceShaderTime", () => {
  test("advances seconds from valid positive ms deltas", () => {
    expect(SHADER_TIME_SCALE).toBe(0.001)
    expect(advanceShaderTime(0, 16)).toBeCloseTo(0.016, 6)
    expect(advanceShaderTime(0.5, 250)).toBeCloseTo(0.75, 6)
  })

  test("ignores non-finite, zero and negative deltas", () => {
    expect(advanceShaderTime(0.25, 0)).toBe(0.25)
    expect(advanceShaderTime(0.25, -16)).toBe(0.25)
    expect(advanceShaderTime(0.25, Number.NaN)).toBe(0.25)
    expect(advanceShaderTime(0.25, Number.POSITIVE_INFINITY)).toBe(0.25)
    expect(advanceShaderTime(0.25, Number.NEGATIVE_INFINITY)).toBe(0.25)
  })

  test("sanitizes a non-finite current time to zero", () => {
    expect(advanceShaderTime(Number.NaN, 16)).toBeCloseTo(0.016, 6)
    expect(advanceShaderTime(-2, 16)).toBeCloseTo(0.016, 6)
  })

  test("freezes under hit-stop, pause and reduced motion flags", () => {
    expect(shaderTimeFrozen()).toBe(false)
    expect(shaderTimeFrozen({ frozen: true })).toBe(true)
    expect(shaderTimeFrozen({ paused: true })).toBe(true)
    expect(shaderTimeFrozen({ reducedMotion: true })).toBe(true)
    expect(advanceShaderTime(0.4, 100, { frozen: true })).toBe(0.4)
    expect(advanceShaderTime(0.4, 100, { paused: true })).toBe(0.4)
    expect(advanceShaderTime(0.4, 100, { reducedMotion: true })).toBe(0.4)
  })

  test("exports frozen reusable option constants with matching behavior", () => {
    expect(Object.isFrozen(EMPTY_CLOCK_OPTIONS)).toBe(true)
    expect(Object.isFrozen(FULL_CLOCK_OPTIONS)).toBe(true)
    expect(Object.isFrozen(REDUCED_CLOCK_OPTIONS)).toBe(true)
    expect(shaderTimeFrozen()).toBe(false)
    expect(shaderTimeFrozen(EMPTY_CLOCK_OPTIONS)).toBe(false)
    expect(shaderTimeFrozen(FULL_CLOCK_OPTIONS)).toBe(false)
    expect(shaderTimeFrozen(REDUCED_CLOCK_OPTIONS)).toBe(true)
    expect(advanceShaderTime(0, 100, FULL_CLOCK_OPTIONS)).toBeCloseTo(0.1, 6)
    expect(advanceShaderTime(0, 100, EMPTY_CLOCK_OPTIONS)).toBeCloseTo(0.1, 6)
    expect(advanceShaderTime(0, 100, REDUCED_CLOCK_OPTIONS)).toBe(0)
    const clock = new ShaderClock()
    expect(clock.advance(100, REDUCED_CLOCK_OPTIONS)).toBe(0)
    expect(clock.advance(100, FULL_CLOCK_OPTIONS)).toBeCloseTo(0.1, 6)
    expect(clock.advance(100)).toBeCloseTo(0.2, 6)
  })
})

describe("ShaderClock", () => {
  test("advances, freezes and resumes from the same phase without snap", () => {
    const clock = new ShaderClock()
    expect(clock.advance(100)).toBeCloseTo(0.1, 6)
    expect(clock.advance(50)).toBeCloseTo(0.15, 6)
    expect(clock.advance(1000, { frozen: true })).toBeCloseTo(0.15, 6)
    expect(clock.advance(500, { paused: true })).toBeCloseTo(0.15, 6)
    expect(clock.advance(16.7)).toBeCloseTo(0.1667, 4)
    expect(clock.advance(-16)).toBeCloseTo(0.1667, 4)
    expect(clock.advance(Number.NaN)).toBeCloseTo(0.1667, 4)
    expect(clock.time).toBeCloseTo(0.1667, 4)
    clock.reset()
    expect(clock.time).toBe(0)
  })

  test("syncs uTime into materials and ignores invalid times", () => {
    const clock = new ShaderClock()
    clock.advance(125)
    const material = materialWithTime()
    expect(clock.apply(material)).toBeCloseTo(0.125, 6)
    expect(material.uniforms.uTime?.value).toBeCloseTo(0.125, 6)
    expect(setFxMaterialTime(material, Number.NaN)).toBeCloseTo(0.125, 6)
    expect(setFxMaterialTime(material, -1)).toBeCloseTo(0.125, 6)
    const missing = new THREE.ShaderMaterial({ uniforms: {} })
    expect(setFxMaterialTime(missing, 1)).toBe(0)
    const other = materialWithTime()
    clock.applyAll([material, other])
    expect(other.uniforms.uTime?.value).toBeCloseTo(0.125, 6)
  })
})

describe("shader clock tied to EffectLoop", () => {
  test("advances from the loop's frame deltas", () => {
    const fake = makeClock()
    const shader = new ShaderClock()
    const loop = new EffectLoop(
      () => false,
      fake.now,
      fake.schedule,
      fake.cancel,
    )
    loop.add((dtMs) => {
      shader.advance(dtMs)
      return true
    })
    fake.advance(16)
    fake.frame()
    expect(shader.time).toBeCloseTo(0.016, 6)
    fake.advance(16)
    fake.frame()
    expect(shader.time).toBeCloseTo(0.032, 6)
    loop.stop()
  })

  test("hit-stop freezes shader time and unfreezes without a jump", () => {
    const fake = makeClock()
    const hitStop = new HitStop(fake.now)
    const shader = new ShaderClock()
    const loop = new EffectLoop(
      () => hitStop.active(),
      fake.now,
      fake.schedule,
      fake.cancel,
    )
    loop.add((dtMs) => {
      shader.advance(dtMs, { frozen: hitStop.active() })
      return true
    })
    fake.advance(16)
    fake.frame()
    expect(shader.time).toBeCloseTo(0.016, 6)
    // trigger was at 16ms, so the 90ms window runs until 106ms.
    expect(hitStop.trigger(4)).toBe(true)
    fake.advance(16)
    fake.frame()
    fake.advance(16)
    fake.frame()
    expect(shader.time).toBeCloseTo(0.016, 6)
    // First unfrozen frame at 108ms: 60ms since the last tick (48ms), not
    // the entire frozen span.
    fake.advance(60)
    fake.frame()
    expect(shader.time).toBeCloseTo(0.076, 6)
    fake.advance(16)
    fake.frame()
    expect(shader.time).toBeCloseTo(0.092, 6)
    loop.stop()
  })

  test("pause holds shader time and resume re-anchors without snap", () => {
    const fake = makeClock()
    const shader = new ShaderClock()
    const loop = new EffectLoop(
      () => false,
      fake.now,
      fake.schedule,
      fake.cancel,
    )
    loop.add((dtMs) => {
      shader.advance(dtMs)
      return true
    })
    fake.advance(16)
    fake.frame()
    expect(shader.time).toBeCloseTo(0.016, 6)
    loop.pause()
    expect(fake.hasPending()).toBe(false)
    fake.advance(5000)
    expect(shader.time).toBeCloseTo(0.016, 6)
    loop.resume()
    expect(fake.hasPending()).toBe(true)
    fake.advance(16)
    fake.frame()
    expect(shader.time).toBeCloseTo(0.032, 6)
    loop.stop()
  })

  test("reduced motion holds shader time and resumes from the same phase", () => {
    const fake = makeClock()
    const shader = new ShaderClock()
    let reducedMotion = false
    const loop = new EffectLoop(
      () => false,
      fake.now,
      fake.schedule,
      fake.cancel,
    )
    loop.add((dtMs) => {
      shader.advance(dtMs, { reducedMotion })
      return true
    })
    fake.advance(16)
    fake.frame()
    expect(shader.time).toBeCloseTo(0.016, 6)
    reducedMotion = true
    fake.advance(16)
    fake.frame()
    fake.advance(16)
    fake.frame()
    expect(shader.time).toBeCloseTo(0.016, 6)
    reducedMotion = false
    fake.advance(16)
    fake.frame()
    expect(shader.time).toBeCloseTo(0.032, 6)
    loop.stop()
  })
})
