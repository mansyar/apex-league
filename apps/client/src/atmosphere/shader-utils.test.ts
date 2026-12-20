import { describe, expect, test } from "bun:test"
import {
  ATMOSPHERE_GLSL,
  DITHER_GLSL,
  FBM_GLSL,
  formatGlslFloat,
  HASH_GLSL,
  VALUE_NOISE_GLSL,
} from "./shader-utils"

describe("formatGlslFloat", () => {
  test("always emits a decimal point", () => {
    expect(formatGlslFloat(0)).toBe("0.000000")
    expect(formatGlslFloat(1)).toBe("1.000000")
    expect(formatGlslFloat(0.5)).toBe("0.500000")
  })

  test("non-finite input formats as zero", () => {
    expect(formatGlslFloat(Number.NaN)).toBe("0.000000")
    expect(formatGlslFloat(Number.POSITIVE_INFINITY)).toBe("0.000000")
  })
})

describe("atmosphere GLSL snippets", () => {
  test("every snippet is non-empty and declares its entry point", () => {
    expect(HASH_GLSL).toContain("float atmosphereHash12(vec2 p)")
    expect(VALUE_NOISE_GLSL).toContain("float atmosphereNoise(vec2 p)")
    expect(FBM_GLSL).toContain("float atmosphereFbm(vec2 p, int octaves)")
    expect(DITHER_GLSL).toContain("float atmosphereDither(vec2 fragCoord)")
  })

  test("the composed snippet contains all parts in dependency order", () => {
    expect(ATMOSPHERE_GLSL).toBe(
      [HASH_GLSL, VALUE_NOISE_GLSL, FBM_GLSL, DITHER_GLSL].join("\n"),
    )
    const iHash = ATMOSPHERE_GLSL.indexOf("atmosphereHash12(vec2 p) {")
    const iNoise = ATMOSPHERE_GLSL.indexOf("atmosphereNoise(vec2 p) {")
    const iFbm = ATMOSPHERE_GLSL.indexOf("atmosphereFbm(vec2 p, int octaves) {")
    const iDither = ATMOSPHERE_GLSL.indexOf(
      "atmosphereDither(vec2 fragCoord) {",
    )
    expect(iHash).toBeGreaterThanOrEqual(0)
    expect(iHash).toBeLessThan(iNoise)
    expect(iNoise).toBeLessThan(iFbm)
    expect(iFbm).toBeLessThan(iDither)
  })

  test("fbm builds on the noise and hash (no unresolved calls)", () => {
    expect(FBM_GLSL).toContain("atmosphereNoise(p)")
    expect(VALUE_NOISE_GLSL).toContain("atmosphereHash12(i)")
  })
})
