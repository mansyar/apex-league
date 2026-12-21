import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { ELEMENT_COLOR_FALLBACK, elementColor } from "../../move-fx/looks"
import { EARTH_DUST_TINT } from "../../move-fx/moves/fallback"
import {
  FX_ELEMENT_MODE_ORDER,
  FX_ELEMENT_MODES,
  type FxElementMode,
  resolveFxMode,
  resolveFxPalette,
} from "./element-modes"

const ELEMENTS: readonly FxElementMode[] = [
  "fire",
  "water",
  "plant",
  "electric",
  "earth",
  "wind",
]

describe("element shader modes", () => {
  test("defines the six elements in fixed order plus the neutral fallback", () => {
    expect(FX_ELEMENT_MODE_ORDER).toEqual([
      "fire",
      "water",
      "plant",
      "electric",
      "earth",
      "wind",
      "neutral",
    ])
    expect(
      FX_ELEMENT_MODE_ORDER.map((mode) => FX_ELEMENT_MODES[mode].index),
    ).toEqual([0, 1, 2, 3, 4, 5, 6])
  })

  test("all six element modes resolve to themselves", () => {
    for (const element of ELEMENTS) {
      expect(resolveFxMode(element)).toBe(element)
    }
  })

  test("unknown or missing elements resolve to the neutral fallback", () => {
    expect(resolveFxMode(undefined)).toBe("neutral")
    expect(resolveFxMode("")).toBe("neutral")
    expect(resolveFxMode("shadow")).toBe("neutral")
    expect(resolveFxMode("constructor")).toBe("neutral")
    expect(resolveFxMode("__proto__")).toBe("neutral")
  })

  test("each mode has a distinct GLSL pattern and finite motion grammar", () => {
    const patterns = new Set<string>()
    for (const mode of FX_ELEMENT_MODE_ORDER) {
      const grammar = FX_ELEMENT_MODES[mode]
      expect(grammar.mode).toBe(mode)
      expect(grammar.pattern).toContain(
        "float fxModePattern(vec2 uv, float time, float seed)",
      )
      expect(Number.isFinite(grammar.accentHueShift)).toBe(true)
      expect(grammar.flowSpeed).toBeGreaterThan(0)
      expect(grammar.pulseSpeed).toBeGreaterThan(0)
      patterns.add(grammar.pattern)
    }
    expect(patterns.size).toBe(FX_ELEMENT_MODE_ORDER.length)
  })

  test("patterns are deterministic strings per mode", () => {
    expect(FX_ELEMENT_MODES.fire.pattern).toBe(FX_ELEMENT_MODES.fire.pattern)
    expect(FX_ELEMENT_MODES.fire.pattern).not.toBe(
      FX_ELEMENT_MODES.water.pattern,
    )
    expect(FX_ELEMENT_MODES.neutral.pattern).not.toBe(
      FX_ELEMENT_MODES.earth.pattern,
    )
  })
})

describe("element palette derivation", () => {
  test("colors come from the existing elementColor pipeline", () => {
    for (const element of ELEMENTS) {
      const palette = resolveFxPalette(element, undefined, element)
      const expected = new THREE.Color(elementColor(element))
      expect(palette.color.getHexString()).toBe(expected.getHexString())
      expect(palette.tint.getHexString()).toBe(expected.getHexString())
      expect(Number.isFinite(palette.accent.r)).toBe(true)
      expect(Number.isFinite(palette.accent.g)).toBe(true)
      expect(Number.isFinite(palette.accent.b)).toBe(true)
    }
  })

  test("missing element uses the existing neutral fallback color", () => {
    const palette = resolveFxPalette(undefined, undefined, "neutral")
    expect(palette.color.getHexString()).toBe(
      new THREE.Color(ELEMENT_COLOR_FALLBACK).getHexString(),
    )
    expect(palette.tint.getHexString()).toBe(palette.color.getHexString())
  })

  test("unknown element keeps the fallback hue via elementColor", () => {
    const palette = resolveFxPalette("shadow", undefined, "neutral")
    expect(palette.color.getHexString()).toBe(
      new THREE.Color(elementColor("shadow")).getHexString(),
    )
  })

  test("tint overrides honor EARTH_DUST_TINT while keeping element identity", () => {
    const palette = resolveFxPalette("earth", EARTH_DUST_TINT, "earth")
    expect(palette.color.getHexString()).toBe(
      new THREE.Color(elementColor("earth")).getHexString(),
    )
    expect(palette.tint.getHexString()).toBe(
      new THREE.Color(EARTH_DUST_TINT).getHexString(),
    )
    const expectedAccent = new THREE.Color(EARTH_DUST_TINT).offsetHSL(
      FX_ELEMENT_MODES.earth.accentHueShift / 360,
      0,
      0.14,
    )
    expect(palette.accent.getHexString()).toBe(expectedAccent.getHexString())
  })

  test("tint overrides also apply to unknown elements in neutral mode", () => {
    const palette = resolveFxPalette("shadow", EARTH_DUST_TINT, "neutral")
    expect(palette.tint.getHexString()).toBe(
      new THREE.Color(EARTH_DUST_TINT).getHexString(),
    )
    expect(palette.color.getHexString()).toBe(
      new THREE.Color(elementColor("shadow")).getHexString(),
    )
  })
})
