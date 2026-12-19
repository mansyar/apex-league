import { describe, expect, test } from "bun:test"
import { RANCH_SKY } from "../environment"
import {
  ATMOSPHERE_HORIZON,
  glslVec3,
  skyColor,
  SUN_POSITION,
  sunDirection,
} from "./palette"

describe("atmosphere palette seam contract", () => {
  test("the horizon stop IS RANCH_SKY (the locked fog seam color)", () => {
    expect(ATMOSPHERE_HORIZON).toBe(RANCH_SKY)
    expect(ATMOSPHERE_HORIZON).toBe(0xd98c4a)
  })

  test("skyColor(horizon) displays as exactly the RANCH_SKY hex bytes", () => {
    const c = skyColor(RANCH_SKY)
    // three's sRGB conversion is approximate (~1e-5), so byte-exactness
    // is asserted at 4-decimal precision — far tighter than visibility.
    const expectByte = (component: number, byte: number) =>
      expect(component).toBeCloseTo(byte / 255, 4)
    expectByte(c.r, 0xd9)
    expectByte(c.g, 0x8c)
    expectByte(c.b, 0x4a)
  })
})

describe("sunDirection", () => {
  test("matches the (4, 6, 2) ranch sun position, normalized", () => {
    const d = sunDirection()
    const len = Math.hypot(...SUN_POSITION)
    expect(SUN_POSITION).toEqual([4, 6, 2])
    expect(d.x).toBeCloseTo(4 / len, 12)
    expect(d.y).toBeCloseTo(6 / len, 12)
    expect(d.z).toBeCloseTo(2 / len, 12)
    expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 12)
  })
})

describe("glslVec3", () => {
  test("pure red formats as an exact unit vec3 literal", () => {
    expect(glslVec3(0xff0000)).toBe("vec3(1.000000, 0.000000, 0.000000)")
  })

  test("black formats as a zero vec3 literal", () => {
    expect(glslVec3(0x000000)).toBe("vec3(0.000000, 0.000000, 0.000000)")
  })

  test("is deterministic for the same hex", () => {
    expect(glslVec3(ATMOSPHERE_HORIZON)).toBe(glslVec3(ATMOSPHERE_HORIZON))
    expect(glslVec3(0xd98c4a)).toContain("vec3(0.85")
  })
})
