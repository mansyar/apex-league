/**
 * Pure decision tables and generated browser actions for the spar-arena
 * scenario (Phase 3): the real Spar chip, the setup modal with its sticky
 * Start footer, arming a different tactic plus a coach's note, the bout, and
 * the real in-battle exit back to the ranch.
 *
 * The geometry decisions stay shape-based: `spar-probe.js` reports what is
 * visible and hit-testable, and these functions decide whether that is
 * enough. Generated actions are written to disk and run with
 * `run-code --filename` so the Windows cmd shim never sees a page-sized
 * argument. Nothing here imports the client or reaches into the save.
 */

export interface SparRect {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly width: number
  readonly height: number
}

/** One tactic or coach's-note button, as the probe saw it. */
export interface SparChoice {
  readonly label: string
  readonly on: boolean
  readonly visible: boolean
  readonly hit: boolean
}

/** One fighter plate in the broadcast HUD. */
export interface SparPlate {
  readonly side: string
  readonly visible: boolean
  readonly rect: SparRect
}

export interface SparObservation {
  readonly arena: boolean
  readonly overlayOpen: boolean
  readonly panelVisible: boolean
  readonly dialogLabel: string
  readonly ariaModal: boolean
  readonly focusInPanel: boolean
  readonly footerVisible: boolean
  readonly footerRect: SparRect
  readonly startVisible: boolean
  readonly startHit: boolean
  readonly startRect: SparRect
  readonly summary: string
  readonly tactics: readonly SparChoice[]
  readonly rules: readonly SparChoice[]
  readonly hudVisible: boolean
  readonly hudRect: SparRect
  readonly plates: readonly SparPlate[]
  readonly exitVisible: boolean
  readonly exitHit: boolean
  readonly exitRect: SparRect
  readonly fastVisible: boolean
  readonly fastPressed: boolean
  readonly chipsVisible: boolean
  readonly calloutVisible: boolean
  readonly returnFocusLabel: string
  readonly ranchHudVisible: boolean
  readonly overflow: boolean
  readonly viewport: { readonly width: number; readonly height: number }
}

/** The armed tactic's label, or "" when the row is not armed exactly once. */
export function armedLabel(state: SparObservation): string {
  const armed = state.tactics.filter((choice) => choice.on)
  return armed.length === 1 ? (armed[0]?.label ?? "") : ""
}

/** The active coach's note, or "" when the row is not armed exactly once. */
export function ruleLabel(state: SparObservation): string {
  const armed = state.rules.filter((choice) => choice.on)
  return armed.length === 1 ? (armed[0]?.label ?? "") : ""
}

function inBounds(
  rect: SparRect,
  viewport: { readonly width: number; readonly height: number },
): boolean {
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.left >= -1 &&
    rect.top >= -1 &&
    rect.right <= viewport.width + 1 &&
    rect.bottom <= viewport.height + 1
  )
}

/** Assert the setup modal: one armed tactic, a sticky footer that names it. */
export function setupViolations(state: SparObservation): string[] {
  const found: string[] = []
  if (!state.overlayOpen) found.push("the Spar setup modal did not open")
  if (!state.panelVisible) found.push("the Spar panel is not visible")
  if (!state.dialogLabel) found.push("the Spar modal has no accessible label")
  if (!state.ariaModal) found.push("the Spar modal did not declare aria-modal")
  if (!state.focusInPanel) found.push("focus did not enter the Spar panel")
  if (!state.footerVisible) found.push("the sticky Start footer is not visible")
  if (!state.startVisible) {
    found.push("the Start bout control is not visible")
  }
  if (!state.startHit) {
    found.push("the Start bout control is not hit-testable")
  }
  if (!inBounds(state.startRect, state.viewport)) {
    found.push("the Start bout control is offscreen")
  }
  const armed = armedLabel(state)
  if (!armed) {
    found.push("the setup did not open with exactly one armed tactic")
  } else if (!state.summary.includes(armed)) {
    found.push("the sticky footer does not name the armed tactic")
  }
  if (!state.summary.trim()) found.push("the sticky footer has no summary")
  if (state.overflow) found.push("horizontal overflow in the Spar setup")
  return found
}

/**
 * Assert the arming taps: a different tactic replaced the default, a real
 * coach's note became active, and the footer re-named both.
 */
export function armViolations(
  before: SparObservation,
  after: SparObservation,
  tactic: string,
  rule: string,
): string[] {
  const found: string[] = []
  const armed = armedLabel(after)
  if (!tactic) found.push("the tapped tactic has no label")
  if (!rule || rule === "No note") {
    found.push("no coach's note could be picked")
  }
  if (armedLabel(before) === armed) {
    found.push(
      `the ${tactic || "tapped"} tactic did not replace the armed tactic`,
    )
  }
  if (tactic && armed !== tactic) {
    found.push(
      `the tapped tactic did not arm (the row reads ${armed || "nothing"})`,
    )
  }
  if (rule && rule !== "No note" && ruleLabel(after) !== rule) {
    found.push("the picked coach's note did not become active")
  }
  if (tactic && !after.summary.includes(tactic)) {
    found.push("the sticky footer does not name the newly armed tactic")
  }
  if (rule && rule !== "No note" && !after.summary.includes(rule)) {
    found.push("the sticky footer does not name the coach's note")
  }
  if (after.summary === before.summary) {
    found.push("the sticky footer did not change after arming")
  }
  if (after.overflow) found.push("horizontal overflow after arming")
  return found
}

/** Assert the arena HUD and its fit inside the viewport. */
export function arenaViolations(state: SparObservation): string[] {
  const found: string[] = []
  if (!state.arena) found.push("#app did not enter the arena")
  if (!state.hudVisible) found.push("the battle HUD did not render")
  if (
    state.hudVisible &&
    (state.hudRect.width < 1 || state.hudRect.height < 1)
  ) {
    found.push("the battle HUD has no size")
  }
  const plates = state.plates.filter((plate) => plate.visible)
  if (plates.length !== 2) {
    found.push("the battle HUD did not show both fighter plates")
  }
  for (const plate of plates) {
    if (!inBounds(plate.rect, state.viewport)) {
      found.push(`the ${plate.side} fighter plate is offscreen`)
    }
  }
  if (state.overflow) found.push("horizontal overflow in the arena")
  return found
}

/** Assert the real in-battle exit is visible, hit-testable and in bounds. */
export function exitViolations(state: SparObservation): string[] {
  const found: string[] = []
  if (!state.exitVisible) {
    found.push("the in-battle Back to the ranch control did not appear")
  }
  if (!state.exitHit) {
    found.push("the in-battle Back to the ranch control is not hit-testable")
  }
  if (!inBounds(state.exitRect, state.viewport)) {
    found.push("the in-battle Back to the ranch control is offscreen")
  }
  return found
}

/** Assert the exit really returned to the ranch, not a hidden arena. */
export function returnViolations(state: SparObservation): string[] {
  const found: string[] = []
  if (state.arena) {
    found.push("#app stayed in the arena after Back to the ranch")
  }
  if (state.overlayOpen) {
    found.push("the Spar overlay stayed open after Back to the ranch")
  }
  if (!state.ranchHudVisible) {
    found.push("the ranch HUD did not come back after the bout")
  }
  if (state.overflow) {
    found.push("horizontal overflow after returning to the ranch")
  }
  return found
}

/** Every generated script name the spar scenario uses. */
export type SparActionName =
  | "spar-arm"
  | "spar-rule"
  | "spar-start"
  | "spar-speed"
  | "spar-exit"

export const SPAR_ACTIONS: readonly SparActionName[] = [
  "spar-arm",
  "spar-rule",
  "spar-start",
  "spar-speed",
  "spar-exit",
]

/** Prepend a real Got it tap to every generated control gesture. */
const DISMISS_CALLOUT = [
  "  const dismissCallout = async () => {",
  '    const ok = page.locator(".hud-callout button")',
  "    for (let attempt = 0; attempt < 4; attempt += 1) {",
  "      if (await ok.count() === 0 || !(await ok.first().isVisible())) return",
  "      await ok.first().click()",
  "      await page.waitForFunction(() => {",
  '        const node = document.querySelector(".hud-callout")',
  '        return !node || node.style.display === "none" || node.getClientRects().length === 0',
  "      }, null, { timeout: 3000 })",
  "    }",
  "  }",
  "  await dismissCallout()",
].join("\n")

/**
 * Arm the first tactic that is not already lit. The row is scrolled to the
 * middle of the scrollport first so the sticky footer cannot sit over the
 * button the player is tapping.
 */
const SPAR_ARM = `async (page) => {
  const tactics = page.locator(".spar-tactic")
  const count = await tactics.count()
  for (let index = 0; index < count; index += 1) {
    const tactic = tactics.nth(index)
    if (!(await tactic.isVisible())) continue
    if (await tactic.evaluate((node) => node.classList.contains("on"))) continue
    const label = ((await tactic.locator(".spar-tactic-label").innerText()) || "").trim()
    await tactic.evaluate((node) => node.scrollIntoView({ block: "center" }))
    const handle = await tactic.elementHandle()
    await tactic.click()
    await page.waitForFunction(
      (node) => Boolean(node && node.classList.contains("on")),
      handle,
      { timeout: 3000 },
    )
    return { clicked: true, label }
  }
  return { clicked: false, label: "", reason: "no other tactic could be armed" }
}

`

/** Pick the first real coach's note; "No note" stays the unarmed default. */
const SPAR_RULE = `async (page) => {
  const rules = page.locator(".spar-rule")
  const count = await rules.count()
  for (let index = 0; index < count; index += 1) {
    const rule = rules.nth(index)
    if (!(await rule.isVisible())) continue
    if (await rule.evaluate((node) => node.classList.contains("on"))) continue
    const label = ((await rule.innerText()) || "").trim()
    if (!label || label === "No note") continue
    await rule.evaluate((node) => node.scrollIntoView({ block: "center" }))
    const handle = await rule.elementHandle()
    await rule.click()
    await page.waitForFunction(
      (node) => Boolean(node && node.classList.contains("on")),
      handle,
      { timeout: 3000 },
    )
    return { clicked: true, label }
  }
  return { clicked: false, label: "", reason: "no coach's note could be picked" }
}

`

/** The one launch control: click Start and wait for the arena shell. */
const SPAR_START = `async (page) => {
  const start = page.locator(".spar-start")
  if ((await start.count()) === 0 || !(await start.isVisible())) {
    return { clicked: false, reason: "the Start bout control is not visible" }
  }
  await start.click()
  await page.waitForFunction(() => {
    const app = document.querySelector("#app")
    return Boolean(app && app.classList.contains("app-in-arena") && document.querySelector(".battle-hud"))
  }, null, { timeout: 15000 })
  return { clicked: true, label: "Start bout" }
}

`

/** Fast-forward the paced bout; the pill is only shown on that path. */
const SPAR_SPEED = `async (page) => {
  try {
    await page.waitForSelector(".spar-fast", { state: "visible", timeout: 10000 })
  } catch {
    // Reduced-motion runs play instantly and never show the pill.
  }
  const fast = page.locator(".spar-fast")
  if ((await fast.count()) === 0 || !(await fast.isVisible())) {
    return { clicked: false, reason: "the fast-forward control is not visible" }
  }
  try {
    if (
      (await fast.getAttribute("aria-pressed", { timeout: 2000 })) !== "true"
    ) {
      await fast.click({ timeout: 5000 })
    }
  } catch {
    // The pill re-renders as the bout advances; a miss only leaves the bout
    // paced, which the run still finishes, so it must not fail the cell.
    return { clicked: false, reason: "the fast-forward control did not settle" }
  }
  return { clicked: true, label: (await fast.innerText()).trim() }
}

`

/** The real in-battle exit: Back to the ranch, then the arena class drops. */
const SPAR_EXIT = `async (page) => {
  const close = page.locator(".spar-close")
  if ((await close.count()) === 0 || !(await close.isVisible())) {
    return { clicked: false, reason: "the Back to the ranch control is not visible" }
  }
  await close.click()
  await page.waitForFunction(() => {
    const app = document.querySelector("#app")
    return Boolean(app && !app.classList.contains("app-in-arena"))
  }, null, { timeout: 15000 })
  return { clicked: true, label: "Back to the ranch" }
}

`

const SOURCES: Record<SparActionName, string> = {
  "spar-arm": SPAR_ARM,
  "spar-rule": SPAR_RULE,
  "spar-start": SPAR_START,
  "spar-speed": SPAR_SPEED,
  "spar-exit": SPAR_EXIT,
}

/** The source of one generated spar action file. */
export function sparActionSource(name: SparActionName): string {
  return SOURCES[name].replace(
    "async (page) => {",
    `async (page) => {\n${DISMISS_CALLOUT}`,
  )
}
