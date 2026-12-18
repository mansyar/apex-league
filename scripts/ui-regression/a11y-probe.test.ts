/**
 * Structural guards for the rendered collector. The probe runs inside the page
 * as one bare expression, so a browser-free unit test cannot execute it; these
 * assertions pin the two branches that silently produced an empty audit.
 */

import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"

const probe = readFileSync(new URL("./a11y-probe.ts", import.meta.url), "utf8")

describe("rendered probe contract", () => {
  test("handles a style rule before recursing into cssRules", () => {
    const selectorBranch = probe.indexOf(
      'typeof styleRule.selectorText === "string"',
    )
    const recursion = probe.indexOf(
      "for (const child of Array.from(nested)) collectRule(child)",
    )
    expect(selectorBranch).toBeGreaterThan(-1)
    expect(recursion).toBeGreaterThan(selectorBranch)
  })

  test("reports an unsupported selector instead of matching it", () => {
    expect(probe).toContain('skipRule(selector, "unsupported pseudo-class")')
  })

  test("reads gradient fills, not only background-color", () => {
    expect(probe).toContain("style.backgroundImage")
    expect(probe).toContain("flatLayerColor")
    expect(probe).toContain("unresolved background layer")
  })

  test("parses the colour serialisation color-mix() resolves to", () => {
    expect(probe).toContain("srgb")
  })
})
