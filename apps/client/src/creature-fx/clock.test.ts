import { beforeEach, describe, expect, test } from "bun:test"
import { AtmosphereController } from "../atmosphere/controller"
import {
  CREATURE_FX_REDUCED_UNIFORM,
  CREATURE_FX_TIME_UNIFORM,
  createCreatureFxRigUniforms,
  resetCreatureFxClock,
  setCreatureFxClock,
} from "./clock"

describe("creature-fx shared clock (FR-6, AC-6)", () => {
  beforeEach(() => {
    resetCreatureFxClock()
  })

  test("rig uniforms are fresh per rig and inert by default", () => {
    const a = createCreatureFxRigUniforms()
    const b = createCreatureFxRigUniforms()
    expect(a.time).toBe(CREATURE_FX_TIME_UNIFORM)
    expect(a.reduced).toBe(CREATURE_FX_REDUCED_UNIFORM)
    expect(a.dissolve).not.toBe(b.dissolve)
    expect(a.reconstruct).not.toBe(b.reconstruct)
    expect(a.dissolve.value).toBe(0)
    expect(a.reconstruct.value).toBe(0)
    expect(a.time.value).toBe(0)
    expect(a.reduced.value).toBe(0)
  })

  test("drives time and reduced flags from valid clock updates", () => {
    setCreatureFxClock(1.25, false)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(1.25)
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(0)

    setCreatureFxClock(2.5, true)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(1.25)
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(1)

    setCreatureFxClock(3.75, false)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(3.75)
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(0)

    setCreatureFxClock(Number.NaN, false)
    setCreatureFxClock(-1, false)
    setCreatureFxClock(Number.POSITIVE_INFINITY, false)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(3.75)
  })

  test("atmosphere clock freezes bit-identically under reduced motion", () => {
    const atmosphere = new AtmosphereController()
    const step = (dt: number, reduced: boolean): number => {
      const time = atmosphere.update(dt, reduced)
      setCreatureFxClock(time, reduced)
      return time
    }
    expect(step(0.25, false)).toBe(0.25)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(0.25)
    expect(step(0.5, true)).toBe(0.25)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(0.25)
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(1)
    expect(step(0.5, true)).toBe(0.25)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(0.25)
    const after = step(0.016, false)
    expect(after).toBeGreaterThan(0.25)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(after)
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(0)
  })

  test("reset restores inert defaults", () => {
    setCreatureFxClock(4, true)
    resetCreatureFxClock()
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(0)
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(0)
  })
})
