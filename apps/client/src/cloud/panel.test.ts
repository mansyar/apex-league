/**
 * Trainer-cloud dialog contract (FR-4): the panel is unreachable in the
 * UI-regression build because `VITE_API_ORIGIN` is unset, so pin its dialog
 * wiring at the source seam instead of claiming a rendered measurement.
 */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const panel = readFileSync(join(import.meta.dir, "panel.ts"), "utf8")

describe("trainer cloud dialog contract", () => {
  test("is a named, modal, isolated dialog", () => {
    expect(panel).toContain('root.setAttribute("role", "dialog")')
    expect(panel).toContain('root.setAttribute("aria-modal", "true")')
    expect(panel).toContain('root.setAttribute("aria-label", "Trainer cloud")')
    expect(panel).toContain("background: modalBackground(root)")
  })
})
