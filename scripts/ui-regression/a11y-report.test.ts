import { describe, expect, test } from "bun:test"
import {
  A11Y_SCHEMA,
  type A11yCell,
  type A11yPair,
  a11yProbeViolations,
  a11yViolations,
  pairStatus,
  renderAudit,
  summarizeAudit,
} from "./a11y-report"

function pair(overrides: Partial<A11yPair> = {}): A11yPair {
  return {
    selector: ".hud-name",
    surface: ".ranch",
    text: "Bramble",
    color: "rgb(240, 240, 240)",
    background: "rgb(20, 24, 32)",
    ratio: 7.2,
    fontSize: 16,
    fontWeight: 400,
    large: false,
    disabled: false,
    state: "default",
    count: 3,
    ...overrides,
  }
}

function cell(overrides: Partial<A11yCell> = {}): A11yCell {
  return {
    scenario: "starter-ranch",
    viewport: "desktop",
    pairs: [],
    ...overrides,
  }
}

describe("audit fixture", () => {
  const input = {
    schema: A11Y_SCHEMA,
    skippedRules: [
      ".a:hover — unsupported pseudo-class",
      ".b:hover — unresolved color",
    ],
    results: [
      cell({
        pairs: [
          pair(),
          pair({ selector: ".hud-cost", ratio: 3.9, count: 2 }),
          pair({
            selector: ".hud-cost",
            ratio: 2,
            disabled: true,
            count: 1,
          }),
          pair({
            selector: ".hud-large",
            ratio: 3.2,
            fontSize: 26,
            fontWeight: 700,
            large: true,
            count: 1,
          }),
          pair({
            selector: ".hud-mystery",
            ratio: Number.NaN,
            count: 1,
          }),
        ],
      }),
      cell({
        viewport: "phone-portrait",
        pairs: [
          pair({
            surface: ".train-picker",
            selector: "button:nth-of-type(2)",
            state: "hover",
            ratio: 2.4,
            count: 1,
          }),
        ],
      }),
    ],
  }

  test("summarises every pair, including exempt and unmeasured", () => {
    expect(summarizeAudit(input)).toEqual({
      pairs: 6,
      pass: 2,
      fail: 2,
      exempt: 1,
      unmeasured: 1,
      skippedRules: 2,
    })
  })

  test("classifies disabled pairs as exempt before looking at the ratio", () => {
    expect(pairStatus(pair({ disabled: true, ratio: 1 }))).toBe("exempt")
    expect(pairStatus(pair({ ratio: 3 }))).toBe("fail")
    expect(pairStatus(pair({ ratio: 4.5 }))).toBe("pass")
    expect(pairStatus(pair({ large: true, ratio: 3 }))).toBe("pass")
    expect(pairStatus(pair({ large: true, ratio: 2.99 }))).toBe("fail")
    expect(pairStatus(pair({ ratio: Number.NaN }))).toBe("unmeasured")
  })

  test("renders the summary and one row per surface/selector/state", () => {
    const markdown = renderAudit(input)
    expect(markdown).toContain("# Accessibility contrast audit")
    expect(markdown).toContain("| Pairs | 6 |")
    expect(markdown).toContain("| Pass | 2 |")
    expect(markdown).toContain("| Fail | 2 |")
    expect(markdown).toContain("| Exempt (WCAG 1.4.3 disabled) | 1 |")
    expect(markdown).toContain("| Unmeasured | 1 |")
    expect(markdown).toContain("| Skipped rules | 2 |")

    const rows = markdown.split("\n").filter((line) => line.startsWith("| ."))
    expect(rows).toHaveLength(5)
    expect(rows[0]).toContain("| .ranch | .hud-cost | default | fail | 3.90")
    expect(rows[1]).toContain(
      "| .ranch | .hud-large | default | pass | 3.20 | 3.0",
    )
    expect(rows[2]).toContain(
      "| .ranch | .hud-mystery | default | unmeasured | —",
    )
    expect(rows[3]).toContain(
      "| .ranch | .hud-name | default | pass | 7.20 | 4.5",
    )
    expect(rows[4]).toContain(
      "| .train-picker | button:nth-of-type(2) | hover | fail | 2.40",
    )
  })

  test("names the failing viewports and folds counts per group", () => {
    const markdown = renderAudit({
      schema: A11Y_SCHEMA,
      results: [
        cell({
          pairs: [pair({ selector: ".hud-cost", ratio: 3.8, count: 2 })],
        }),
        cell({
          viewport: "phone-portrait",
          pairs: [pair({ selector: ".hud-cost", ratio: 3.9, count: 4 })],
        }),
      ],
    })
    const row = markdown
      .split("\n")
      .find((line) => line.includes("| .hud-cost |"))
    expect(row).toContain("| desktop, phone-portrait |")
    expect(row).toContain("| 6 |")
  })

  test("escapes pipes in selectors so the table cannot break", () => {
    const markdown = renderAudit({
      schema: A11Y_SCHEMA,
      results: [
        cell({ pairs: [pair({ selector: '.weird|name[data-x="a|b"]' })] }),
      ],
    })
    expect(markdown).toContain('.weird\\|name[data-x="a\\|b"]')
  })

  test("renders an empty matrix without inventing a pass", () => {
    const markdown = renderAudit({ schema: A11Y_SCHEMA, results: [] })
    expect(markdown).toContain("| Pairs | 0 |")
    expect(markdown).toContain("| Pass | 0 |")
    expect(markdown).toContain("| Fail | 0 |")
  })
})

describe("cell contrast violations", () => {
  test("names a body pair below WCAG AA", () => {
    expect(
      a11yViolations([pair({ selector: ".hud-cost", ratio: 3.9 })]),
    ).toEqual([".hud-cost [default] 3.90:1 < 4.5:1"])
  })

  test("accepts a pair at or above its threshold", () => {
    expect(a11yViolations([pair({ ratio: 4.5 })])).toEqual([])
    expect(a11yViolations([pair({ ratio: 7.2 })])).toEqual([])
  })

  test("keeps disabled rows exempt from the assertion", () => {
    expect(
      a11yViolations([pair({ ratio: 2, disabled: true, state: "default" })]),
    ).toEqual([])
  })

  test("asserts large text against the 3:1 threshold", () => {
    expect(
      a11yViolations([pair({ large: true, ratio: 3.2, fontSize: 26 })]),
    ).toEqual([])
    expect(
      a11yViolations([pair({ large: true, ratio: 2.9, fontSize: 26 })]),
    ).toEqual([".hud-name [default] 2.90:1 < 3.0:1"])
  })

  test("does not assert unmeasured rows", () => {
    expect(
      a11yViolations([
        pair({ ratio: Number.NaN }),
        pair({ selector: ".hud-zero", ratio: 0 }),
      ]),
    ).toEqual([])
  })

  test("is deterministic and de-duplicated", () => {
    const pairs = [
      pair({ selector: ".b", ratio: 2 }),
      pair({ selector: ".a", ratio: 3 }),
      pair({ selector: ".b", ratio: 2 }),
    ]
    expect(a11yViolations(pairs)).toEqual([
      ".a [default] 3.00:1 < 4.5:1",
      ".b [default] 2.00:1 < 4.5:1",
    ])
    expect(a11yViolations([...pairs].reverse())).toEqual(a11yViolations(pairs))
  })

  test("seeded 3.0 on a 4.5 threshold is a failure", () => {
    const seeded = pair({ selector: ".hud-seeded", ratio: 3, large: false })
    expect(pairStatus(seeded)).toBe("fail")
    expect(a11yViolations([seeded])).toEqual([
      ".hud-seeded [default] 3.00:1 < 4.5:1",
    ])
  })
})

describe("probe crash sentinel", () => {
  test("fails the cell when the collector crashed", () => {
    expect(
      a11yProbeViolations({
        pairs: [],
        skippedRules: [],
        error: "page.evaluate: not a function",
      }),
    ).toEqual(["a11y probe failed: page.evaluate: not a function"])
  })

  test("keeps pair failures and the sentinel together", () => {
    expect(
      a11yProbeViolations({
        pairs: [pair({ selector: ".hud-cost", ratio: 3.9 })],
        skippedRules: [],
        error: "timeout",
      }),
    ).toEqual([
      ".hud-cost [default] 3.90:1 < 4.5:1",
      "a11y probe failed: timeout",
    ])
  })

  test("a clean probe adds no sentinel", () => {
    expect(
      a11yProbeViolations({ pairs: [pair()], skippedRules: [], error: null }),
    ).toEqual([])
  })
})
