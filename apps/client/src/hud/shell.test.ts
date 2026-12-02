/**
 * Dock hierarchy contract (FR-5): grouping and emphasis may clarify the
 * primary/secondary split, but the action order is frozen. The dock and shell
 * are DOM builders with no unit-scale fake in this repo, so these tests pin
 * the contract at the source seam: append order, divider CSS, and the live
 * status role on the summary that sits beside the CTA.
 */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const style = readFileSync(join(import.meta.dir, "..", "ranch.css"), "utf8")
const dock = readFileSync(join(import.meta.dir, "dock.ts"), "utf8")
const shell = readFileSync(join(import.meta.dir, "shell.ts"), "utf8")
const rescue = readFileSync(join(import.meta.dir, "focus-rescue.ts"), "utf8")
const overflowSource = readFileSync(
  join(import.meta.dir, "overflow.ts"),
  "utf8",
)

describe("dock hierarchy — grouping with frozen order (FR-5)", () => {
  test("care and training are divided without moving any action", () => {
    expect(dock).toContain(
      "root.append(dockHead, dockRow, dockTrain, dockGraduate, picker, advance)",
    )
    expect(style).toMatch(/\.command-dock \.dock-train\s*\{[^}]*border-top/)
    expect(style).toMatch(/\.advance-summary\s*\{[^}]*border-top/)
  })

  test("the Advance CTA stays the only solid-accent primary", () => {
    expect(style).toMatch(
      /\.command-dock \.kit-cta\s*\{[^}]*background:\s*var\(--accent\)/,
    )
    expect(style).toMatch(
      /\.dock-row \.kit-button[\s\S]*?background:\s*rgb\(255 236 200 \/ 0\.04\)/,
    )
  })

  test("the summary sits beside the CTA with a live status role", () => {
    expect(shell).toContain("cluster.append(advanceSummary)")
    expect(shell).toContain('className = "advance-summary"')
    expect(shell).toContain('setAttribute("role", "status")')
  })
})

/**
 * Mobile hit-layer contract (NFR-2 / AC-5). These are source-seam assertions:
 * layout and click receipt are proven by the real browser matrix, while these
 * pin the two CSS declarations that make those hits possible.
 */
describe("mobile HUD hit layer (NFR-2, AC-5)", () => {
  test("the phone stack is assigned to the bottom grid row", () => {
    expect(style).toMatch(/\.hud-stack \{[^}]*grid-area: stack/)
  })

  test("the base command dock owns its own pointer events", () => {
    expect(style).toMatch(/\.command-dock \{[^}]*pointer-events: auto/)
  })
})

/**
 * Phase 2 integration contract. The shell is a DOM builder with no fake in
 * this repo, so these tests pin the wiring at the source seam: one accordion
 * controller owns all three panels, one sync writes their classes/ARIA, and
 * every handler routes a transition through that controller (FR-1..FR-5).
 */
describe("HUD accordion shell integration (FR-1..FR-5)", () => {
  test("one accordion is created from the view before any DOM sync", () => {
    expect(shell).toContain(
      "const accordion = createPanelAccordion(view, currentTier())",
    )
    expect(shell.match(/createPanelAccordion\(/g)?.length).toBe(1)
    expect(shell.indexOf("createPanelAccordion(view")).toBeLessThan(
      shell.indexOf("syncDom(false)"),
    )
  })

  test("a single sync writes all three classes and ARIA surfaces", () => {
    expect(shell).toMatch(
      /function syncDom\(focusPanel: boolean\): void \{[\s\S]*?lowerThird\.classList\.toggle\([\s\S]*?collapseButton\.setAttribute\([\s\S]*?cluster\.classList\.toggle\([\s\S]*?dockHead\.setAttribute\([\s\S]*?overflowController\.apply\(focusPanel\)/,
    )
    expect(shell.match(/\.classList\.toggle\("is-collapsed"/g)?.length).toBe(2)
    expect(shell.match(/setAttribute\("aria-expanded"/g)?.length).toBe(2)
  })

  test("creature, More and Actions route through the controller", () => {
    for (const call of [
      'accordion.open("creature")',
      'accordion.close("creature")',
      'accordion.open("overflow")',
      'accordion.close("overflow")',
      'accordion.open("dock")',
      'accordion.close("dock")',
    ]) {
      expect(shell).toContain(call)
    }
    expect(shell).not.toContain("view.creatureOpen = !view.creatureOpen")
    expect(shell).not.toContain("view.overflowOpen = !view.overflowOpen")
    expect(shell).not.toContain("view.dockOpen = ")
    expect(overflowSource).not.toContain("view.overflowOpen =")
  })

  test("closing Actions clears the picker through the controller", () => {
    expect(shell).not.toContain("if (!view.dockOpen) view.pickerOpen = false")
    expect(shell).toContain('accordion.close("dock")')
  })

  test("More focus contracts and hidden-focus recovery are preserved", () => {
    // More asks for chip focus via transition's focusPanel flag, which the
    // one syncDom passes to the overflow controller.
    expect(shell).toContain(
      'transition(() => accordion.open("overflow"), true)',
    )
    expect(shell).toContain("overflowController.apply(focusPanel)")
    expect(shell).toContain("overflow.toggle.focus()")
    expect(shell).toContain("function keepFocusVisible")
    expect(shell).toContain("rescueFocus(")
    expect(rescue).toContain("document.activeElement")
    expect(shell.match(/keepFocusVisible\(/g)?.length).toBeGreaterThanOrEqual(2)
  })

  test("visible panel controls keep focus when their own panel closes (F1)", () => {
    // A collapse head stays visible at desktop widths; moving focus off it
    // would strand keyboard users on a control they did not activate.
    expect(rescue).toContain(
      "active === surface.control && isVisible(surface.control)",
    )
    expect(rescue).toContain("if (stranded)")
    expect(rescue).toContain("(survivor ?? stranded).control.focus()")
  })

  test("hidden panel controls are not exempt from focus recovery (F2)", () => {
    // The F1 identity exemption is valid only while the control still has
    // layout and is not CSS-hidden after reconciliation. A collapse control
    // inside a display:none creature plate must stay stranded so the survivor
    // fallback moves focus out of the hidden subtree (FR-3/AC-3).
    expect(rescue).toContain("getClientRects().length")
    expect(rescue).toContain(
      'getComputedStyle(control).visibility !== "hidden"',
    )
    expect(rescue).toContain(
      "!(active === surface.control && isVisible(surface.control))",
    )
    // A slow device can drop focus to <body> before the close handler runs.
    expect(rescue).toContain("if (panelJustClosed) survivor?.control.focus()")
  })

  test("viewport sync watches width tiers and short landscape", () => {
    expect(shell).toContain('window.matchMedia("(max-width: 767.98px)")')
    expect(shell).toContain('window.matchMedia("(max-width: 1023.98px)")')
    expect(shell).toContain(
      '"(orientation: landscape) and (max-height: 500px)"',
    )
    expect(shell).toContain(
      'shortLandscapeQuery.addEventListener("change", onViewportChange)',
    )
    expect(shell).toContain(
      'phoneQuery.addEventListener("change", onViewportChange)',
    )
    expect(shell).toContain("dockCollapse.onViewportChange(window.innerWidth)")
    expect(shell).toContain("accordion.setTier(nextTier)")
    expect(shell).not.toContain("=== wasOpen) return")
  })

  test("tier changes preserve panels/session unless both tiers are independent", () => {
    expect(shell).toContain("let previousTier = currentTier()")
    expect(shell).toContain("preservesAcrossTierChange(previousTier, nextTier)")
    expect(shell).toMatch(
      /if \(preservesAcrossTierChange\(previousTier, nextTier\)\) \{[\s\S]*?dockCollapse\.set\(view\.dockOpen\)[\s\S]*?\} else \{[\s\S]*?dockCollapse\.dockOpen\(\)/,
    )
    expect(shell).toContain("previousTier = nextTier")
    const viewportStart = shell.indexOf("function onViewportChange")
    expect(shell.indexOf("accordion.setTier(nextTier)")).toBeLessThan(
      shell.indexOf("syncDom(false)", viewportStart),
    )
  })

  test("controller-driven dock changes update the session", () => {
    expect(shell).toContain("dockCollapse.set(view.dockOpen)")
  })

  test("desktop stays independent — the controller is not forced", () => {
    expect(shell).toContain(': "independent"')
    expect(shell).not.toContain("accordion.setTier(phoneQuery.matches")
  })
})

describe("overflow apply/close seam (FR-3/FR-4)", () => {
  test("overflow exposes apply and routes toggle/Escape through callbacks", () => {
    expect(overflowSource).toContain("export interface OverflowController")
    expect(overflowSource).toContain("apply(focusPanel: boolean): void")
    expect(overflowSource).toContain("return { apply }")
    expect(overflowSource).toContain("actions.onToggle()")
    expect(overflowSource).toContain("actions.onEscape()")
    expect(overflowSource).toContain(
      'overflow.panel.querySelector("button")?.focus()',
    )
    expect(overflowSource).not.toContain("view.overflowOpen =")
  })
})
