/**
 * Explicit Live PvP opt-in (FR-5, AC-6): only a trimmed, case-insensitive
 * `1`, `true`, or `yes` enables the flag; everything else disables it, and a
 * missing/blank API origin hides Live even when the flag is truthy.
 */
import { describe, expect, test } from "bun:test"
import { livePvpEnabled, parseLivePvpFlag } from "./flag"

describe("parseLivePvpFlag", () => {
  const truthy = ["1", "true", "yes", "TRUE", "Yes", " 1 ", "\ttrue\n"]

  for (const raw of truthy) {
    test(`enables for ${JSON.stringify(raw)}`, () => {
      expect(parseLivePvpFlag(raw)).toBe(true)
    })
  }

  const falsy = [
    undefined,
    null,
    "",
    "   ",
    "0",
    " 0 ",
    "false",
    "FALSE",
    "  false  ",
    "no",
    "NO",
    " no ",
    "off",
    "on",
    "enabled",
    "truthy",
    "2",
    "truee",
  ]

  for (const raw of falsy) {
    test(`disables for ${JSON.stringify(raw)}`, () => {
      expect(parseLivePvpFlag(raw)).toBe(false)
    })
  }
})

describe("livePvpEnabled gating matrix", () => {
  test("requires the explicit flag alongside a non-empty API origin", () => {
    expect(livePvpEnabled("https://api.example", "1")).toBe(true)
    expect(livePvpEnabled("https://api.example", " yes ")).toBe(true)
    expect(livePvpEnabled("http://localhost:3457", "TRUE")).toBe(true)
    expect(livePvpEnabled("http://localhost:3457", " True ")).toBe(true)
  })

  test("missing or blank API origin hides Live even with a truthy flag", () => {
    expect(livePvpEnabled(null, "1")).toBe(false)
    expect(livePvpEnabled(undefined, "true")).toBe(false)
    expect(livePvpEnabled("", "yes")).toBe(false)
    expect(livePvpEnabled("   ", "1")).toBe(false)
  })

  test("missing or non-truthy flag hides Live even with an API origin", () => {
    expect(livePvpEnabled("https://api.example", undefined)).toBe(false)
    expect(livePvpEnabled("https://api.example", null)).toBe(false)
    expect(livePvpEnabled("https://api.example", "")).toBe(false)
    expect(livePvpEnabled("https://api.example", "   ")).toBe(false)
    expect(livePvpEnabled("https://api.example", "0")).toBe(false)
    expect(livePvpEnabled("https://api.example", "no")).toBe(false)
    expect(livePvpEnabled("https://api.example", "false")).toBe(false)
    expect(livePvpEnabled("https://api.example", "garbage")).toBe(false)
  })
})
