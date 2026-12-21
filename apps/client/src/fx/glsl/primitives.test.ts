import { describe, expect, test } from "bun:test"
import { HASH_GLSL, VALUE_NOISE_GLSL } from "../../atmosphere/shader-utils"
import {
  FLOW_GLSL,
  FRESNEL_GLSL,
  FX_PRIMITIVES_GLSL,
  FX_SEED_VARIANTS,
  fxSeedVariant,
  PATTERN_GLSL,
  RING_GLSL,
} from "./primitives"

describe("FX GLSL primitives", () => {
  test("every snippet is non-empty and declares its entry points", () => {
    expect(FRESNEL_GLSL).toContain("float fxFresnel(vec3 normal, vec3 viewDir")
    expect(FLOW_GLSL).toContain("float fxFlowPhase(vec2 uv, float time")
    expect(FLOW_GLSL).toContain("float fxFlowBand(float phase, float width)")
    expect(FLOW_GLSL).toContain("vec2 fxRotate(vec2 p, float angle)")
    expect(RING_GLSL).toContain("float fxRingBand(float radius")
    expect(RING_GLSL).toContain("float fxRingMask(vec2 uv")
    expect(RING_GLSL).toContain("float fxDiscMask(vec2 uv")
    expect(PATTERN_GLSL).toContain("float fxRadialPattern(vec2 uv")
    expect(PATTERN_GLSL).toContain("float fxRidgePattern(vec2 uv")
    expect(PATTERN_GLSL).toContain("float fxCrackPattern(vec2 uv")
    expect(PATTERN_GLSL).toContain("float fxMotePattern(vec2 uv")
  })

  test("reuses the atmosphere hash and noise definitions in dependency order", () => {
    expect(FX_PRIMITIVES_GLSL).toBe(
      [
        HASH_GLSL,
        VALUE_NOISE_GLSL,
        FRESNEL_GLSL,
        FLOW_GLSL,
        RING_GLSL,
        PATTERN_GLSL,
      ].join("\n"),
    )
    const iHash = FX_PRIMITIVES_GLSL.indexOf("float atmosphereHash12(vec2 p)")
    const iNoise = FX_PRIMITIVES_GLSL.indexOf("float atmosphereNoise(vec2 p)")
    const iFresnel = FX_PRIMITIVES_GLSL.indexOf("float fxFresnel(")
    const iFlow = FX_PRIMITIVES_GLSL.indexOf("float fxFlowPhase(")
    const iRing = FX_PRIMITIVES_GLSL.indexOf("float fxRingBand(")
    const iPattern = FX_PRIMITIVES_GLSL.indexOf("float fxRadialPattern(")
    expect(iHash).toBeGreaterThanOrEqual(0)
    expect(iHash).toBeLessThan(iNoise)
    expect(iNoise).toBeLessThan(iFresnel)
    expect(iFresnel).toBeLessThan(iFlow)
    expect(iFlow).toBeLessThan(iRing)
    expect(iRing).toBeLessThan(iPattern)
  })

  test("primitives are deterministic and texture-free", () => {
    expect(FX_PRIMITIVES_GLSL).toBe(
      [
        HASH_GLSL,
        VALUE_NOISE_GLSL,
        FRESNEL_GLSL,
        FLOW_GLSL,
        RING_GLSL,
        PATTERN_GLSL,
      ].join("\n"),
    )
    expect(FX_PRIMITIVES_GLSL).not.toContain("sampler2D")
    expect(FX_PRIMITIVES_GLSL).not.toContain("texture2D")
  })
})

describe("fxSeedVariant", () => {
  test("quantizes seeds into a finite bounded range", () => {
    expect(FX_SEED_VARIANTS).toBe(8)
    expect(fxSeedVariant(undefined)).toBe(0)
    expect(fxSeedVariant(Number.NaN)).toBe(0)
    expect(fxSeedVariant(Number.POSITIVE_INFINITY)).toBe(0)
    expect(fxSeedVariant(0)).toBe(0)
    expect(fxSeedVariant(7)).toBe(7)
    expect(fxSeedVariant(8)).toBe(0)
    expect(fxSeedVariant(19)).toBe(3)
    expect(fxSeedVariant(1.9)).toBe(1)
    expect(fxSeedVariant(-1)).toBe(7)
  })
})
