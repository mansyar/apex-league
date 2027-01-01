/**
 * Espresso shell contract (FR-2, FR-7): the Trailkeeper top bar and Compass
 * Ribbon keep the frozen interaction order and emphasis, one accordion owns
 * the three popovers, one sync writes their classes and ARIA, and focus is
 * rescued to a visible control when a panel closes.
 */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const style = readFileSync(join(import.meta.dir, "..", "ranch.css"), "utf8")
const responsiveStyle = readFileSync(
  join(import.meta.dir, "..", "ranch-responsive.css"),
  "utf8",
)
const dock = readFileSync(join(import.meta.dir, "dock.ts"), "utf8")
const shell = readFileSync(join(import.meta.dir, "shell.ts"), "utf8")
const rescue = readFileSync(join(import.meta.dir, "focus-rescue.ts"), "utf8")
const overflowSource = readFileSync(
  join(import.meta.dir, "overflow.ts"),
  "utf8",
)

describe("Compass Ribbon hierarchy — grouping with frozen order (FR-2)", () => {
  test("partner, care, training, graduate and Advance stay in order", () => {
    expect(dock).toMatch(
      /root\.append\(\s*partnerSegment,\s*ribbonRule,\s*dockRow,\s*dockTrain,\s*dockGraduate,\s*advance,\s*picker,\s*dockHeadMeta,/s,
    )
    expect(style).toMatch(
      /\.compass-ribbon \.care-btn \{[^}]*background: transparent/,
    )
    expect(style).toMatch(
      /\.compass-ribbon \.ribbon-train \{[^}]*background: transparent/,
    )
  })

  test("the Advance CTA stays the only solid-accent primary", () => {
    expect(style).toMatch(
      /\.compass-ribbon \.advance-btn \{[^}]*background: var\(--espresso-gold-gradient\)/,
    )
    expect(style).toMatch(
      /\.compass-ribbon \.care-btn \.kit-button-cost,[\s\S]*?\.compass-ribbon \.ribbon-train \.kit-button-cost \{[^}]*background: var\(--espresso-wash\)/,
    )
    expect(style).not.toMatch(
      /\.compass-ribbon \.care-btn \{[^}]*background: var\(--espresso-gold/,
    )
    expect(style).not.toMatch(
      /\.compass-ribbon \.ribbon-train \{[^}]*background: var\(--espresso-gold/,
    )
  })

  test("care and train omit wrapped state lines and keep touch cues across tiers", () => {
    expect(dock).not.toContain("kit-button-state")
    expect(style).not.toContain(".kit-button-state")
    expect(responsiveStyle).not.toContain(".kit-button-state")
    expect(style).toMatch(
      /\.compass-ribbon \.care-btn:hover:not\(\.is-disabled\):not\(\[aria-disabled="true"\]\)/,
    )
    expect(style).toMatch(
      /\.compass-ribbon\s+\.ribbon-train:hover:not\(\.is-disabled\):not\(\[aria-disabled="true"\]\)/,
    )
    expect(shell).toContain("guardBlockedTap(")
    expect(shell).toContain("whisper.say(message)")
  })

  test("the summary sits beside the ribbon as a styled live status plate", () => {
    expect(shell).toContain("cluster.append(advanceSummary)")
    expect(shell).toContain('className = "advance-summary"')
    expect(shell).toContain('setAttribute("role", "status")')
    expect(style).toMatch(
      /\.compass-ribbon \.advance-summary \{[^}]*position: absolute/,
    )
    expect(style).toMatch(
      /\.compass-ribbon \.advance-summary \{[^}]*border: 1px solid var\(--espresso-line-soft\)/,
    )
    expect(style).toContain(".advance-summary-chip")
    expect(style).toContain('.advance-summary-chip[data-tone="ok"]')
    expect(style).toContain('.advance-summary-chip[data-tone="warn"]')
  })
})

describe("Espresso shell structure (FR-2, FR-7)", () => {
  test("renders the identity, day/AP meter, rail and Compass Ribbon", () => {
    expect(shell).toContain("buildLineagePlate()")
    expect(shell).toContain("buildScoreBug()")
    expect(shell).toContain("buildCommandDock({")
    expect(shell).toContain("buildHandbookEntry")
    expect(shell).toContain("buildSettingsEntry")
    expect(shell).toContain("handbookChip, stableChip, settingsChip")
    expect(shell).toContain("overflow.toggle")
    expect(shell).toContain('className = "compass-wrap"')
    expect(style).toContain(".hud-identity")
    expect(style).toContain(".hud-day-meter")
    expect(style).toContain(".hud-rail")
    expect(style).toContain(".compass-ribbon")
    expect(style).toContain(".pet-folio")
    expect(style).toContain(".picker")
    expect(style).toContain(".hud-whisper")
  })

  test("phone and short-landscape stack the ribbon and float its popovers", () => {
    expect(style).toMatch(
      /\.compass-ribbon \{[^}]*display: grid;[\s\S]*?grid-template-areas:\s*"partner partner"\s*"care care"\s*"train advance"\s*"summary summary"/,
    )
    expect(style).toMatch(
      /@media \(max-width: 767\.98px\) \{[\s\S]*?\.pet-folio \{[^}]*position: absolute/,
    )
    expect(style).toMatch(
      /@media \(max-width: 767\.98px\) \{[\s\S]*?\.picker,?\s*\.train-picker \{[^}]*position: absolute/,
    )
    expect(style).toMatch(/\.pet-folio \{[^}]*bottom: calc\(100% \+ 12px\)/)
  })

  test("launchers sit below the rail rather than colliding with it", () => {
    expect(style).toMatch(/body \.spar-button \{[^}]*top: 86px/)
    expect(style).toMatch(/body \.cup-button \{[^}]*top: 148px/)
  })
})

/**
 * Mobile hit-layer contract. These are source-seam assertions: layout and
 * click receipt are proven by the real browser matrix, while these pin the
 * declarations that make those hits possible.
 */
describe("mobile HUD hit layer (FR-7)", () => {
  test("the compass wrapper passes pointers through to the scene", () => {
    expect(style).toMatch(/\.compass-wrap \{[^}]*pointer-events: none/)
    expect(style).toMatch(/\.compass-wrap > \* \{[^}]*pointer-events: auto/)
  })

  test("the ribbon owns its own pointer events", () => {
    expect(style).toMatch(
      /\.compass-ribbon \{[\s\S]*?backdrop-filter: blur\(16px\) saturate\(1\.1\)/,
    )
    expect(style).toMatch(/\.compass-wrap > \* \{[^}]*pointer-events: auto/)
    expect(dock).toContain('root.className = "compass-ribbon ribbon"')
  })
})

/**
 * Shell integration contract. The shell is a DOM builder with no fake in
 * this repo, so these tests pin the wiring at the source seam: one accordion
 * controller owns all three popovers, one sync writes their classes/ARIA, and
 * every handler routes a transition through that controller.
 */
describe("HUD accordion shell integration (FR-2, FR-7)", () => {
  test("one accordion is created from the view before any DOM sync", () => {
    expect(shell).toContain(
      "const accordion = createPanelAccordion(view, currentTier())",
    )
    expect(shell.match(/createPanelAccordion\(/g)?.length).toBe(1)
    expect(shell.indexOf("createPanelAccordion(view")).toBeLessThan(
      shell.indexOf("syncDom(false)"),
    )
  })

  test("a single sync writes all three panels' classes and ARIA", () => {
    expect(shell).toMatch(
      /function syncDom\(focusPanel: boolean\): void \{[\s\S]*?folio\.classList\.toggle\([\s\S]*?partnerSegment\.setAttribute\([\s\S]*?dock\.picker\.style\.display[\s\S]*?trainButton\.setAttribute\([\s\S]*?overflowController\.apply\(focusPanel\)/,
    )
    expect(shell.match(/setAttribute\("aria-expanded"/g)?.length).toBe(2)
    expect(shell.match(/\.classList\.toggle\("is-hidden"/g)?.length).toBe(1)
  })

  test("folio, picker and More route through the controller", () => {
    for (const call of [
      'accordion.open("folio")',
      'accordion.close("folio")',
      'accordion.open("overflow")',
      'accordion.close("overflow")',
      'accordion.open("picker")',
      'accordion.close("picker")',
    ]) {
      expect(shell).toContain(call)
    }
    expect(shell).not.toContain("view.folioOpen = !view.folioOpen")
    expect(shell).not.toContain("view.overflowOpen = !view.overflowOpen")
    expect(shell).not.toContain("view.pickerOpen = !view.pickerOpen")
    expect(shell).not.toContain("view.folioOpen = ")
    expect(shell).not.toContain("view.pickerOpen = ")
  })

  test("folio and picker close what the mockup folds", () => {
    expect(shell).toContain("// Partner plate toggles the folio")
    expect(shell).toContain('accordion.close("picker")')
    expect(shell).toContain('accordion.close("folio")')
    expect(shell).toContain("trainingWhisper(next)")
    expect(shell).toContain("advanceWhisper(current.day)")
  })

  test("More focus contracts and hidden-focus recovery are preserved", () => {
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
    expect(rescue).toContain(
      "active === surface.control && isVisible(surface.control)",
    )
    expect(rescue).toContain("if (stranded)")
    expect(rescue).toContain("(survivor ?? stranded).control.focus()")
  })

  test("hidden panel controls are not exempt from focus recovery (F2)", () => {
    expect(rescue).toContain("getClientRects().length")
    expect(rescue).toContain(
      'getComputedStyle(control).visibility !== "hidden"',
    )
    expect(rescue).toContain(
      "!(active === surface.control && isVisible(surface.control))",
    )
    expect(rescue).toContain("if (panelJustClosed) survivor?.control.focus()")
  })

  test("folio close, Escape and rename return focus to the trigger", () => {
    expect(shell).toContain("closeButton.addEventListener")
    expect(shell).toContain('event.key !== "Escape"')
    expect(shell).toContain("dock.partnerSegment.focus()")
    expect(shell).toContain("renameCancel.addEventListener")
    expect(shell).toContain("nameInput.addEventListener")
    expect(shell).toContain("closeRename(true)")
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
    expect(shell).toContain("accordion.setTier(nextTier)")
    expect(shell).toContain("let previousTier = currentTier()")
    expect(shell).toContain("previousTier = nextTier")
  })

  test("desktop stays independent — the controller is not forced", () => {
    expect(shell).toContain(': "independent"')
    expect(shell).not.toContain("accordion.setTier(phoneQuery.matches")
  })
})

describe("overflow apply/close seam (FR-2)", () => {
  test("overflow exposes apply and routes toggle/Escape through callbacks", () => {
    expect(overflowSource).toContain("export interface OverflowController")
    expect(overflowSource).toContain("apply(focusPanel: boolean): void")
    expect(overflowSource).toContain("return { apply }")
    expect(overflowSource).toContain("actions.onToggle()")
    expect(overflowSource).toContain("actions.onEscape()")
    expect(overflowSource).toContain(
      'overflow.panel.querySelector("button")?.focus()',
    )
  })

  test("More hides itself when no folded chip is waiting", () => {
    expect(overflowSource).toContain(
      'overflow.toggle.classList.toggle("is-hidden", !hasItems)',
    )
    expect(overflowSource).toContain("seats.extraChips.length > 0")
    expect(overflowSource).toContain('giftChip.classList.contains("is-hidden")')
  })
})
