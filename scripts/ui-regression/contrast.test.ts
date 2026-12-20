import { describe, expect, test } from "bun:test"
import {
  AA_BODY,
  AA_LARGE,
  BLACK,
  colorToCss,
  composite,
  contrastRatio,
  isLargeText,
  measureContrast,
  parseColor,
  requiredRatio,
  WHITE,
} from "./contrast"

describe("colour parsing", () => {
  test("reads rgb() and rgba() with or without spaces", () => {
    expect(parseColor("rgb(255, 255, 255)")).toEqual(WHITE)
    expect(parseColor("rgba(10,20,30,0.5)")).toEqual({
      r: 10,
      g: 20,
      b: 30,
      a: 0.5,
    })
    expect(parseColor("rgb(100% 0% 0%)")).toEqual({ r: 255, g: 0, b: 0, a: 1 })
  })

  test("reads every hex length and transparent", () => {
    expect(parseColor("#fff")).toEqual(WHITE)
    expect(parseColor("#0f0")).toEqual({ r: 0, g: 255, b: 0, a: 1 })
    expect(parseColor("#112233")).toEqual({ r: 17, g: 34, b: 51, a: 1 })
    expect(parseColor("#11223344")).toEqual({
      r: 17,
      g: 34,
      b: 51,
      a: 0.267,
    })
    expect(parseColor("transparent")).toEqual({ r: 0, g: 0, b: 0, a: 0 })
  })

  test("returns null for a value it cannot resolve", () => {
    expect(parseColor("var(--espresso-mist)")).toBeNull()
    expect(parseColor("currentColor")).toBeNull()
    expect(parseColor("#12")).toBeNull()
    expect(parseColor("rgb(1, 2)")).toBeNull()
    expect(parseColor("")).toBeNull()
  })

  test("serialises a canonical css colour", () => {
    const parsed = parseColor("rgba(10, 20, 30, 0.5)")
    expect(parsed).not.toBeNull()
    if (parsed) expect(colorToCss(parsed)).toBe("rgba(10, 20, 30, 0.5)")
    expect(colorToCss(parseColor("#0f0") ?? BLACK)).toBe("rgb(0, 255, 0)")
  })
})

describe("alpha compositing", () => {
  test("an opaque foreground replaces the background", () => {
    expect(composite(BLACK, WHITE)).toEqual(BLACK)
  })

  test("a transparent foreground leaves the background untouched", () => {
    expect(composite({ r: 0, g: 0, b: 0, a: 0 }, WHITE)).toEqual(WHITE)
  })

  test("half black over white lands on mid grey", () => {
    expect(composite({ r: 0, g: 0, b: 0, a: 0.5 }, WHITE)).toEqual({
      r: 128,
      g: 128,
      b: 128,
      a: 1,
    })
  })
})

describe("WCAG contrast", () => {
  test("black on white is the maximum 21:1", () => {
    expect(contrastRatio(BLACK, WHITE)).toBeCloseTo(21, 5)
  })

  test("pins the known #767676 and #777777 boundaries on white", () => {
    const pass = parseColor("#767676")
    const fail = parseColor("#777777")
    expect(pass).not.toBeNull()
    expect(fail).not.toBeNull()
    if (!pass || !fail) return
    expect(contrastRatio(pass, WHITE)).toBeCloseTo(4.54, 2)
    expect(contrastRatio(pass, WHITE)).toBeGreaterThanOrEqual(AA_BODY)
    expect(contrastRatio(fail, WHITE)).toBeCloseTo(4.48, 2)
    expect(contrastRatio(fail, WHITE)).toBeLessThan(AA_BODY)
  })

  test("composites a translucent foreground before measuring", () => {
    const measured = measureContrast({ r: 0, g: 0, b: 0, a: 0.5 }, WHITE)
    expect(colorToCss(measured.color)).toBe("rgb(128, 128, 128)")
    expect(measured.ratio).toBeCloseTo(3.95, 1)
    expect(measured.ratio).toBeLessThan(AA_BODY)
  })

  test("keeps the worse scene composite for a translucent panel", () => {
    const panel = parseColor("rgba(255, 255, 255, 0.5)")
    expect(panel).not.toBeNull()
    if (!panel) return
    const onBlack = measureContrast(BLACK, panel)
    const onWhite = measureContrast(WHITE, panel)
    expect(colorToCss(onBlack.background)).toBe("rgb(128, 128, 128)")
    expect(onBlack.ratio).toBeCloseTo(5.32, 1)
    expect(onWhite.background).toEqual(WHITE)
    expect(onWhite.ratio).toBeCloseTo(1, 5)
  })

  test("a dark translucent panel is judged against a bright scene too", () => {
    const panel = parseColor("rgba(0, 0, 0, 0.5)")
    expect(panel).not.toBeNull()
    if (!panel) return
    const measured = measureContrast(WHITE, panel)
    expect(colorToCss(measured.background)).toBe("rgb(128, 128, 128)")
    expect(measured.ratio).toBeCloseTo(3.95, 1)
  })
})

describe("AA thresholds", () => {
  test("encodes body and large-text ratios", () => {
    expect(AA_BODY).toBe(4.5)
    expect(AA_LARGE).toBe(3)
    expect(requiredRatio(false)).toBe(4.5)
    expect(requiredRatio(true)).toBe(3)
  })

  test("Espresso palette pairs meet AA on the base surfaces", () => {
    const checks: Array<[string, string, string, number]> = [
      ["ivory on surface", "#f5ecdf", "#18110c", AA_BODY],
      ["mist on surface", "#cdc0ae", "#18110c", AA_BODY],
      ["muted on surface", "#a59786", "#18110c", AA_BODY],
      ["gold on surface", "#ecc488", "#18110c", AA_BODY],
      ["gold-bright on deep", "#ffdfa6", "#0c0806", AA_BODY],
      ["moss on surface", "#a9b58e", "#18110c", AA_BODY],
      ["ember on surface", "#e88a64", "#18110c", AA_BODY],
      ["deep on gold", "#0c0806", "#ecc488", AA_BODY],
      ["soft on gold", "#2b1f15", "#ecc488", AA_BODY],
      ["muted on soft", "#a59786", "#2b1f15", AA_BODY],
    ]
    for (const [name, foreground, background, minimum] of checks) {
      const fg = parseColor(foreground)
      const bg = parseColor(background)
      expect(fg).not.toBeNull()
      expect(bg).not.toBeNull()
      if (!fg || !bg) continue
      const ratio = contrastRatio(fg, bg)
      expect(ratio, `${name} contrast`).toBeGreaterThanOrEqual(minimum)
    }
  })

  test("applies the WCAG large-text rule at its boundaries", () => {
    expect(isLargeText(24, 400)).toBe(true)
    expect(isLargeText(23.99, 400)).toBe(false)
    expect(isLargeText(18.66, 700)).toBe(true)
    expect(isLargeText(18.66, 600)).toBe(false)
    expect(isLargeText(18.65, 700)).toBe(false)
    expect(isLargeText(19, 700)).toBe(true)
    expect(isLargeText(Number.NaN, 700)).toBe(false)
  })
})
