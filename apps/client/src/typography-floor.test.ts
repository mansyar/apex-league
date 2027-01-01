import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Static typography floor and mobile touch-target guard for the 17 in-scope
 * non-arena stylesheets (RM-42 / FR-1, FR-2, FR-3, AC-1, AC-2, AC-3).
 *
 * Checks:
 * - Zero `font-size` declarations below 11px (or 0.6875rem / 0.6875em at a
 *   16px root, including `clamp(...)` minimums).
 * - Mobile touch targets (`>= 44px` min-width/min-height or width/height) for
 *   `.rename-button`, `.folio-close`, `.hud-rail > .kit-chip`, and Compass
 *   Ribbon interactive controls at phone and short-landscape breakpoints.
 * - Zero `calc(100dvh - 540px)` popover caps and safe scrollable mobile
 *   `.pet-folio` / `.picker` / `.train-picker` height rules.
 */
const MIN_FONT_PX = 11
const ROOT_PX = 16
const MIN_TARGET_PX = 44
const SRC_DIR = import.meta.dir

const IN_SCOPE_STYLESHEETS = [
  "ranch.css",
  "ranch-responsive.css",
  "ranch-topbar.css",
  "ranch-overlays.css",
  "base.css",
  "spar-setup.css",
  "spar.css",
  "nursery.css",
  "graduation-ceremony.css",
  "graduation-details.css",
  "graduation-handbook.css",
  "graduation-responsive.css",
  "graduation-sheet.css",
  "cup-bracket.css",
  "cup-coaching.css",
  "cup-results.css",
  "mock.css",
] as const

type FontViolation = { file: string; line: number; value: string; px: number }

const TOKEN_MIN_FONT_PX: Readonly<Record<string, number>> = {
  "--kit-step--2": 10,
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (match) =>
    match.replace(/[^\n]/g, " "),
  )
}

function parseLengthPx(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase()
  const single = trimmed.match(/^([0-9]*\.?[0-9]+)(px|rem|em)$/)
  if (single?.[1] && single[2]) {
    const n = Number.parseFloat(single[1])
    return single[2] === "px" ? n : n * ROOT_PX
  }
  const clamp = trimmed.match(/^clamp\(\s*([0-9]*\.?[0-9]+)(px|rem|em)\s*,/)
  if (clamp?.[1] && clamp[2]) {
    const n = Number.parseFloat(clamp[1])
    return clamp[2] === "px" ? n : n * ROOT_PX
  }
  const varMatch = trimmed.match(/^var\(\s*(--[a-z0-9-]+)(?:\s*,[^)]*)?\)$/)
  if (varMatch?.[1] && varMatch[1] in TOKEN_MIN_FONT_PX) {
    return TOKEN_MIN_FONT_PX[varMatch[1]] ?? null
  }
  return null
}

function findFontViolations(file: string, css: string): FontViolation[] {
  const cleaned = stripComments(css)
  const violations: FontViolation[] = []
  const re = /font-size\s*:\s*([^;}]+)/gi
  for (const match of cleaned.matchAll(re)) {
    const raw = match[1]
    if (!raw) continue
    const value = raw.replace(/\s+/g, " ").trim()
    const px = parseLengthPx(value)
    if (px !== null && px < MIN_FONT_PX) {
      const idx = match.index ?? 0
      const line = cleaned.slice(0, idx).split("\n").length
      violations.push({ file, line, value, px })
    }
  }
  return violations
}

function extractMediaBlock(css: string, headerSubstring: string): string {
  const cleaned = stripComments(css)
  const start = cleaned.indexOf(headerSubstring)
  if (start === -1) return ""
  const open = cleaned.indexOf("{", start)
  if (open === -1) return ""
  let depth = 0
  for (let i = open; i < cleaned.length; i += 1) {
    if (cleaned[i] === "{") depth += 1
    else if (cleaned[i] === "}") {
      depth -= 1
      if (depth === 0) return cleaned.slice(open + 1, i)
    }
  }
  return ""
}

function declarationsForSelector(block: string, selector: string): string[] {
  const matches: string[] = []
  const re = /([^{}]+)\{([^{}]*)\}/g
  for (const match of block.matchAll(re)) {
    const rawSelectors = match[1]
    const body = match[2]
    if (!rawSelectors || body === undefined) continue
    const selectors = rawSelectors
      .split(",")
      .map((s) => s.trim().replace(/\s+/g, " "))
    if (selectors.includes(selector.trim().replace(/\s+/g, " "))) {
      matches.push(body)
    }
  }
  return matches
}

function maxDeclaredPx(
  decls: readonly string[],
  props: readonly string[],
): number {
  let max = 0
  for (const body of decls) {
    for (const prop of props) {
      const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([0-9.]+)px`, "gi")
      for (const m of body.matchAll(re)) {
        if (!m[1]) continue
        const val = Number.parseFloat(m[1])
        if (val > max) max = val
      }
    }
  }
  return max
}

describe("non-arena typography floor", () => {
  test("every in-scope stylesheet has zero font-size rules below 11px", () => {
    expect(IN_SCOPE_STYLESHEETS).toHaveLength(17)
    const violations = IN_SCOPE_STYLESHEETS.flatMap((file) => {
      const css = readFileSync(join(SRC_DIR, file), "utf8")
      return findFontViolations(file, css)
    })
    expect(violations).toEqual([])
  })

  test("parser flags sub-11px px, rem, em, and clamp minimums and accepts 11px+", () => {
    const fixture = [
      "/* font-size: 7px; ignored in comment */",
      ".a { font-size: 10.5px; }",
      ".b { font-size: 0.625rem; }",
      ".c { font-size: 0.5em; }",
      ".d { font-size: clamp(9px, 2vw, 14px); }",
      ".e { font-size: 11px; }",
      ".f { font-size: 0.6875rem; }",
      ".g { font-size: clamp(11px, 2vw, 16px); }",
    ].join("\n")
    expect(findFontViolations("fixture.css", fixture)).toEqual([
      { file: "fixture.css", line: 2, value: "10.5px", px: 10.5 },
      { file: "fixture.css", line: 3, value: "0.625rem", px: 10 },
      { file: "fixture.css", line: 4, value: "0.5em", px: 8 },
      { file: "fixture.css", line: 5, value: "clamp(9px, 2vw, 14px)", px: 9 },
    ])
  })

  test("parser flags multi-line font-size declarations and var(--kit-step--2)", () => {
    const fixture = [
      ".multi {",
      "  font-size:",
      "    9px;",
      "}",
      ".multi-clamp {",
      "  font-size: clamp(",
      "    9.5px,",
      "    2vw,",
      "    14px",
      "  );",
      "}",
      ".token {",
      "  font-size: var(--kit-step--2);",
      "}",
      ".safe-token {",
      "  font-size: var(--kit-step--1);",
      "}",
    ].join("\n")
    expect(findFontViolations("multiline.css", fixture)).toEqual([
      { file: "multiline.css", line: 2, value: "9px", px: 9 },
      {
        file: "multiline.css",
        line: 6,
        value: "clamp( 9.5px, 2vw, 14px )",
        px: 9.5,
      },
      { file: "multiline.css", line: 13, value: "var(--kit-step--2)", px: 10 },
    ])
  })

  test('kit-controls.css excludes .is-disabled and [aria-disabled="true"] from hover/active', () => {
    const css = stripComments(
      readFileSync(join(SRC_DIR, "ui", "kit-controls.css"), "utf8"),
    )
    expect(css).toMatch(
      /\.kit-button:hover:not\(:disabled\):not\(\.is-disabled\):not\(\s*\[aria-disabled="true"\]\s*\)/,
    )
    expect(css).toMatch(
      /\.kit-button:active:not\(:disabled\):not\(\.is-disabled\):not\(\s*\[aria-disabled="true"\]\s*\)/,
    )
  })
})

describe("mobile ranch touch targets and popover heights", () => {
  const mobileControls = [
    ".hud-rail > .kit-chip",
    ".pet-folio .rename-button",
    ".pet-folio .folio-close",
    ".compass-ribbon .pet-segment",
    ".compass-ribbon .care-btn",
    ".compass-ribbon .ribbon-train",
    ".compass-ribbon .advance-btn",
    ".compass-ribbon .dock-graduate .kit-button",
  ] as const

  test("phone tier enforces >= 44x44px on mobile ranch controls", () => {
    const css = readFileSync(join(SRC_DIR, "ranch-responsive.css"), "utf8")
    const phone = extractMediaBlock(css, "@media (max-width: 767.98px)")
    expect(phone.length).toBeGreaterThan(0)
    for (const selector of mobileControls) {
      const decls = declarationsForSelector(phone, selector)
      expect(
        decls.length,
        `missing phone rule for ${selector}`,
      ).toBeGreaterThan(0)
      expect(
        maxDeclaredPx(decls, ["min-width", "width"]),
        `phone width < ${MIN_TARGET_PX}px for ${selector}`,
      ).toBeGreaterThanOrEqual(MIN_TARGET_PX)
      expect(
        maxDeclaredPx(decls, ["min-height", "height"]),
        `phone height < ${MIN_TARGET_PX}px for ${selector}`,
      ).toBeGreaterThanOrEqual(MIN_TARGET_PX)
    }
  })

  test("short-landscape tier enforces >= 44x44px on mobile ranch controls", () => {
    const css = readFileSync(join(SRC_DIR, "ranch-responsive.css"), "utf8")
    const landscape = extractMediaBlock(
      css,
      "@media (orientation: landscape) and (max-height: 500px)",
    )
    expect(landscape.length).toBeGreaterThan(0)
    for (const selector of mobileControls) {
      const decls = declarationsForSelector(landscape, selector)
      expect(
        decls.length,
        `missing short-landscape rule for ${selector}`,
      ).toBeGreaterThan(0)
      expect(
        maxDeclaredPx(decls, ["min-width", "width"]),
        `landscape width < ${MIN_TARGET_PX}px for ${selector}`,
      ).toBeGreaterThanOrEqual(MIN_TARGET_PX)
      expect(
        maxDeclaredPx(decls, ["min-height", "height"]),
        `landscape height < ${MIN_TARGET_PX}px for ${selector}`,
      ).toBeGreaterThanOrEqual(MIN_TARGET_PX)
    }
  })

  test("base.css phone-tier icon buttons cover rename-button and folio-close at 44x44px", () => {
    const css = readFileSync(join(SRC_DIR, "base.css"), "utf8")
    const phone = extractMediaBlock(css, "@media (max-width: 479.98px)")
    for (const selector of ["button.rename-button", "button.folio-close"]) {
      const decls = declarationsForSelector(phone, selector)
      expect(decls.length).toBeGreaterThan(0)
      expect(maxDeclaredPx(decls, ["width"])).toBeGreaterThanOrEqual(
        MIN_TARGET_PX,
      )
      expect(maxDeclaredPx(decls, ["height"])).toBeGreaterThanOrEqual(
        MIN_TARGET_PX,
      )
    }
  })

  test("mobile popovers use clamped safe height clear of .cup-button and never bare calc(100dvh - 540px)", () => {
    for (const file of IN_SCOPE_STYLESHEETS) {
      const css = readFileSync(join(SRC_DIR, file), "utf8")
      expect(css, `${file} must not use calc(100dvh - 540px)`).not.toContain(
        "calc(100dvh - 540px)",
      )
    }
    const ranch = readFileSync(join(SRC_DIR, "ranch.css"), "utf8")
    const phone = extractMediaBlock(ranch, "@media (max-width: 767.98px)")
    for (const selector of [".pet-folio", ".picker", ".train-picker"]) {
      const decls = declarationsForSelector(phone, selector).join("\n")
      const clamped = decls.match(
        /max-height\s*:\s*clamp\(\s*(\d+)px\s*,\s*calc\(\s*100dvh\s*-\s*(\d+)px/,
      )
      expect(
        clamped,
        `missing clamped phone ${selector} max-height`,
      ).not.toBeNull()
      // Floor keeps short phones (>= 180px) usable instead of collapsing to 127px.
      expect(Number.parseInt(clamped?.[1] ?? "0", 10)).toBeGreaterThanOrEqual(
        180,
      )
      // Clearance keeps open popovers below .cup-button/.spar-button on 393x852.
      expect(Number.parseInt(clamped?.[2] ?? "0", 10)).toBeGreaterThanOrEqual(
        550,
      )
      expect(decls).toContain("var(--kit-safe-top)")
      expect(decls).toContain("var(--kit-safe-bottom)")
      expect(decls).toMatch(/overflow-y\s*:\s*auto/)
    }
  })
})
