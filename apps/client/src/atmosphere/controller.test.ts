import { describe, expect, test } from "bun:test"
import { AtmosphereController } from "./controller"

describe("AtmosphereController time", () => {
  test("starts at zero and accumulates dt", () => {
    const c = new AtmosphereController()
    expect(c.time).toBe(0)
    expect(c.update(0.5, false)).toBe(0.5)
    expect(c.update(0.25, false)).toBe(0.75)
    expect(c.time).toBe(0.75)
  })

  test("reduced motion freezes time bit-identical across updates", () => {
    const c = new AtmosphereController()
    c.update(1.25, false)
    const frozen = c.time
    for (let i = 0; i < 10; i++) c.update(0.1, true)
    // Object.is-level equality: the accumulated float is untouched.
    expect(Object.is(c.time, frozen)).toBe(true)
    expect(c.update(0.1, true)).toBe(frozen)
  })

  test("resuming after a freeze continues from the frozen time (jump-free)", () => {
    const c = new AtmosphereController()
    c.update(2, false)
    c.update(5, true) // frozen span — must not bank time
    expect(c.time).toBe(2)
    // First live frame after the toggle adds only its own dt.
    expect(c.update(0.016, false)).toBeCloseTo(2.016, 12)
  })

  test("negative dt clamps to a no-op", () => {
    const c = new AtmosphereController()
    c.update(1, false)
    expect(c.update(-3, false)).toBe(1)
    expect(c.time).toBe(1)
  })

  test("non-finite dt clamps to a no-op", () => {
    const c = new AtmosphereController()
    c.update(1, false)
    expect(c.update(Number.NaN, false)).toBe(1)
    expect(c.update(Number.POSITIVE_INFINITY, false)).toBe(1)
    expect(c.update(Number.NEGATIVE_INFINITY, false)).toBe(1)
  })

  test("zero dt leaves time unchanged", () => {
    const c = new AtmosphereController()
    c.update(1, false)
    expect(c.update(0, false)).toBe(1)
  })
})

describe("AtmosphereController blend", () => {
  test("defaults to full ranch blend and clamps to 0..1", () => {
    const c = new AtmosphereController()
    expect(c.blend).toBe(1)
    c.setBlend(0.5)
    expect(c.blend).toBe(0.5)
    c.setBlend(2)
    expect(c.blend).toBe(1)
    c.setBlend(-1)
    expect(c.blend).toBe(0)
  })

  test("non-finite blend reads as 0", () => {
    const c = new AtmosphereController()
    c.setBlend(Number.NaN)
    expect(c.blend).toBe(0)
    c.setBlend(Number.POSITIVE_INFINITY)
    expect(c.blend).toBe(0)
  })
})
