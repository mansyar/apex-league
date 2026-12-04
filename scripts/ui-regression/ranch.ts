/**
 * Pure decision tables and generated browser actions for the mature-ranch,
 * accordion and modal scenarios.
 *
 * The geometry assertions are deliberately shape-based: the page probe
 * reports what is visible and hit-testable, and these functions decide whether
 * that is enough. Keeping the decisions here lets the RED tests pin the
 * contract without opening a browser, while the generated scripts stay small
 * files on disk (`run-code --filename` survives the Windows cmd shim).
 */

/** The three mutually exclusive mobile surfaces. */
export type PanelKey = "creature" | "overflow" | "dock"

export const PANEL_KEYS: readonly PanelKey[] = ["creature", "overflow", "dock"]

/**
 * How long a cup step waits for the next screen after the coach CTA. Locally a
 * paced-then-fast bout lands far inside 60 s; a two-core CI runner plays the
 * same frames about three times slower, so the bound is widened for the same
 * runner-scale reason as `BOUT_TIMEOUT_MS`. It only bounds the wait — a step
 * that never arrives is still a failure.
 */
export const CUP_RESULT_TIMEOUT_MS = 120_000

const TOGGLES: Record<PanelKey, string> = {
  creature: ".creature-plate .collapse-toggle",
  overflow: ".overflow-toggle",
  dock: ".dock-head",
}

/** All six opening orders in a stable lexicographic sequence. */
export function openingOrders(): PanelKey[][] {
  const orders: PanelKey[][] = []
  for (const first of PANEL_KEYS) {
    for (const second of PANEL_KEYS) {
      for (const third of PANEL_KEYS) {
        if (first === second || first === third || second === third) continue
        orders.push([first, second, third])
      }
    }
  }
  return orders
}

export interface PanelRect {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly width: number
  readonly height: number
}

export interface PanelView {
  readonly open: boolean
  readonly visible: boolean
  readonly hit: boolean
  readonly rect: PanelRect
  readonly toggleVisible: boolean
  readonly toggleHit: boolean
  readonly toggleFocused: boolean
  readonly focusInside: boolean
}

export interface PanelObservation {
  readonly target: PanelKey
  readonly panels: Record<PanelKey, PanelView>
  readonly pickerVisible: boolean
  readonly focusHidden: boolean
  readonly overflow: boolean
  readonly viewport: { readonly width: number; readonly height: number }
  readonly calloutVisible?: boolean
}

/** A visible onboarding hint at a named transition in a scenario. */
export interface HintObservation {
  readonly stage: string
  readonly visible: boolean
}

/** Batched observations from one real-click opening-order run. */
export interface MatrixRow {
  readonly order: readonly PanelKey[]
  readonly opens: readonly PanelObservation[]
  readonly close: PanelObservation
}

export interface MatrixRun {
  readonly rows: readonly MatrixRow[]
  readonly failed: string | null
}

export interface OrderRow {
  readonly order: readonly PanelKey[]
  readonly finalOpen: PanelKey | null
  readonly steps: readonly string[]
  readonly pickerVisible: boolean
  readonly overflow: boolean
}

export interface ModalObservation {
  readonly open: boolean
  readonly label: string | null
  readonly ariaModal: boolean
  readonly focusInModal: boolean
  readonly focusHidden: boolean
  readonly focusLabel: string
  readonly backgroundCount: number
  readonly inertCount: number
  readonly ariaHiddenCount: number
  readonly restoredCount: number
  readonly scrimHit: boolean
  readonly invokerLabel: string | null
  readonly returnFocusLabel: string | null
}

export interface RanchObservation {
  readonly starterOverlay: boolean
  readonly day: number | null
  readonly cupCycles: number
  readonly cupEntered: boolean
  readonly giftPending: boolean
  readonly stableBefore: number
  readonly stableAfter: number
  readonly hatchClicked: boolean
  readonly giftCleared: boolean
  readonly stage: string | null
  readonly generation: number
  readonly lineageVisible: boolean
  readonly hudNodes: number
  readonly graduateVisible: boolean
  readonly calloutVisible?: boolean
  readonly blocker: string | null
  readonly tier?: string
  readonly cupOpen?: boolean
  readonly cupScreen?: string | null
  readonly cupReady?: boolean
  readonly rewardText?: readonly string[]
  readonly stableCount?: number
}

/** Assert one open step of an opening order. */
export function panelStepViolations(
  state: PanelObservation,
  mobile: boolean,
): string[] {
  const found: string[] = []
  const target = state.panels[state.target]
  if (!target.open) found.push(`${state.target} panel did not open`)
  if (mobile) {
    for (const key of PANEL_KEYS) {
      if (key !== state.target && state.panels[key].open) {
        found.push(`${key} panel stayed open alongside ${state.target}`)
      }
    }
  }
  if (!target.visible) found.push(`${state.target} panel is not visible`)
  if (!target.hit) found.push(`${state.target} panel is not hit-testable`)
  if (!target.toggleVisible) {
    found.push(`${state.target} toggle is not visible`)
  }
  if (!target.toggleHit)
    found.push(`${state.target} toggle is not hit-testable`)
  const { width } = state.viewport
  if (
    target.rect.left < -1 ||
    target.rect.top < -1 ||
    target.rect.right > width + 1
  ) {
    const { left, top, right, bottom } = target.rect
    found.push(
      `${state.target} panel is offscreen (${left.toFixed(1)},${top.toFixed(1)}` +
        ` → ${right.toFixed(1)},${bottom.toFixed(1)} in ${width}x${state.viewport.height})`,
    )
  }
  if (mobile && (target.rect.width < 40 || target.rect.height < 40)) {
    found.push(`${state.target} panel is too small for touch`)
  }
  if (state.overflow)
    found.push(`horizontal overflow while ${state.target} was open`)
  return found
}

/** Assert the closing gesture: cleanup, visible focus and no hidden trap. */
export function panelCloseViolations(
  state: PanelObservation,
  mobile: boolean,
): string[] {
  const found: string[] = []
  const target = state.panels[state.target]
  if (target.open) found.push(`${state.target} panel did not close`)
  if (mobile && state.target === "dock" && state.pickerVisible) {
    found.push("the training picker stayed open after Actions closed")
  }
  if (state.focusHidden) found.push("focus remained on a CSS-hidden control")
  if (target.toggleVisible && !target.toggleFocused) {
    found.push("the visible toggle did not keep focus after close")
  }
  return found
}

/** Assert that each requested order converged on exactly one open panel. */
export function orderMatrixViolations(rows: readonly OrderRow[]): string[] {
  const found: string[] = []
  const expected = openingOrders()
  if (rows.length < expected.length) {
    found.push(`${expected.length - rows.length} opening orders missing`)
  }
  if (rows.length > expected.length) {
    found.push(`${rows.length - expected.length} extra opening orders`)
  }
  expected.forEach((order, index) => {
    const row = rows[index]
    if (!row) return
    const name = order.join(" > ")
    if (row.order.join(">") !== order.join(">")) {
      found.push(
        `opening order ${index + 1} was ${row.order.join(" > ")}, expected ${name}`,
      )
    }
    if (row.finalOpen !== order[order.length - 1]) {
      found.push(`opening order ${name} did not converge on one panel`)
    }
    for (const step of row.steps) found.push(step)
    if (row.pickerVisible) {
      found.push("the training picker stayed open after Actions closed")
    }
    if (row.overflow) found.push("horizontal overflow during an opening order")
  })
  return found
}

/** The tutorial callout covers controls until its real Got it button is tapped. */
export function calloutViolations(
  states: readonly HintObservation[],
): string[] {
  return states
    .filter((state) => state.visible)
    .map((state) => `a tutorial callout was visible after ${state.stage}`)
}

/**
 * Convert one batched real-click matrix into the same row assertions the
 * per-step runner used, so batching never drops a panel or focus check.
 */
export function batchedOrderViolations(
  run: MatrixRun,
  mobile: boolean,
): string[] {
  const found: string[] = []
  if (run.failed) found.push(run.failed)
  const rows: OrderRow[] = []
  for (const row of run.rows) {
    const steps: string[] = []
    for (const observation of row.opens) {
      steps.push(...panelStepViolations(observation, mobile))
      if (observation.calloutVisible) {
        steps.push("a tutorial callout was visible during an opening order")
      }
    }
    steps.push(...panelCloseViolations(row.close, mobile))
    if (row.close.calloutVisible) {
      steps.push("a tutorial callout was visible during an opening order")
    }
    const last = row.opens[row.opens.length - 1]
    const openKeys = last
      ? PANEL_KEYS.filter((key) => last.panels[key].open)
      : []
    rows.push({
      order: row.order,
      finalOpen: openKeys.length === 1 ? (openKeys[0] ?? null) : null,
      steps,
      pickerVisible: row.close.pickerVisible,
      overflow:
        row.opens.some((observation) => observation.overflow) ||
        row.close.overflow,
    })
  }
  found.push(...orderMatrixViolations(rows))
  return found
}

/** Assert focus entry and real background isolation of the Spar modal. */
export function modalOpenViolations(state: ModalObservation): string[] {
  const found: string[] = []
  if (!state.open) found.push("the ranch modal did not open")
  if (!state.label) found.push("the ranch modal has no accessible label")
  if (!state.ariaModal) found.push("the ranch modal did not declare aria-modal")
  if (!state.focusInModal) found.push("focus did not enter the ranch modal")
  if (state.focusHidden) {
    found.push("focus remained on a CSS-hidden control in the modal")
  }
  if (!state.scrimHit)
    found.push("the scrim did not intercept background clicks")
  if (state.backgroundCount < 1) {
    found.push("no isolated background siblings behind the modal")
  }
  if (state.inertCount !== state.backgroundCount) {
    found.push("background siblings are not inert behind the modal")
  }
  if (state.ariaHiddenCount !== state.backgroundCount) {
    found.push("background siblings are not aria-hidden behind the modal")
  }
  return found
}

/** Assert Escape/scrim close and focus return to the invoking control. */
export function modalCloseViolations(
  state: ModalObservation,
  invoker: string,
): string[] {
  const found: string[] = []
  if (state.open) found.push("the ranch modal did not close")
  if (state.focusHidden) {
    found.push("focus remained on a CSS-hidden control after close")
  }
  if (state.restoredCount !== state.backgroundCount) {
    found.push("the modal background was not restored after close")
  }
  const canonical = (value: string): string =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
  const returned = canonical(state.returnFocusLabel ?? "")
  const expected = canonical(invoker)
  const token = expected.split(" ")[0] ?? expected
  if (!returned || !token || !returned.includes(token)) {
    found.push(`focus did not return to the ${invoker.split("\n")[0]} invoker`)
  }
  return found
}

/** Assert a real cup-day gift was hatched and the ranch grew past the starter. */
export function matureViolations(state: RanchObservation): string[] {
  const found: string[] = []
  if (state.starterOverlay) found.push("the starter overlay is still open")
  if (state.day === null || state.day < 7) {
    found.push("the ranch did not reach cup day 7")
  }
  if (!state.cupEntered) {
    found.push("the day-7 cup could not be entered through the cup chip")
  }
  if (state.cupCycles < 1) found.push("no real cup bracket was played")
  if (state.blocker) found.push(`scenario blocker: ${state.blocker}`)
  if (!state.giftPending) {
    found.push(
      `no pending league gift after ${state.cupCycles} real cup cycles`,
    )
  }
  if (!state.hatchClicked) {
    found.push("the real Hatch the egg control was not clicked")
  }
  if (state.stableAfter <= state.stableBefore) {
    found.push("hatching did not add a pet to the stable")
  }
  if (!state.giftCleared)
    found.push("the gift is still pending after the hatch")
  if (!state.stage) found.push("no creature stage label in the mature ranch")
  if (!state.lineageVisible) found.push("the lineage plate is not visible")
  if (state.hudNodes < 20) found.push("the mature ranch content did not grow")
  return found
}

/** Every generated script name used by the runner. */
export type ActionName =
  | "dismiss-hints"
  | "advance-to-cup"
  | "assign-training"
  | "daily-routine"
  | `advance-days-${1 | 2 | 3 | 4 | 5 | 6 | 7}`
  | "accordion-orders"
  | "advance-day"
  | "panel-open-creature"
  | "panel-open-overflow"
  | "panel-open-dock"
  | "panel-close-creature"
  | "panel-close-overflow"
  | "panel-close-dock"
  | "enter-cup"
  | "cup-bracket-go"
  | "cup-coach-go"
  | "cup-speed"
  | "cup-back"
  | "play-cup"
  | "play-full-cup"
  | "open-gift"
  | "hatch-gift"
  | "open-stable"
  | "open-lineage"
  | "open-hall"
  | "open-settings"
  | "open-reset"
  | "open-handbook"
  | "open-detail"
  | "open-spar"
  | "open-picker"
  | "click-scrim"
  | "focus-swap"
  | "focus-hidden-control"

const CLOSE_OTHERS = (target: PanelKey): string =>
  [
    "  const panels = {",
    '    creature: ".creature-plate",',
    '    overflow: ".hud-overflow",',
    '    dock: ".command-dock",',
    "  }",
    "  const toggles = {",
    `    creature: "${TOGGLES.creature}",`,
    `    overflow: "${TOGGLES.overflow}",`,
    `    dock: "${TOGGLES.dock}",`,
    "  }",
    "  for (const key of Object.keys(panels)) {",
    `    if (key === "${target}") continue`,
    "    const toggle = page.locator(toggles[key])",
    "    if (await toggle.count() === 0 || !(await toggle.isVisible())) continue",
    '    if ((await toggle.getAttribute("aria-expanded")) !== "true") continue',
    "    await toggle.click()",
    "    await page.waitForFunction(",
    "      (selector) => {",
    "        const node = document.querySelector(selector)",
    '        return !node || node.getAttribute("aria-expanded") !== "true"',
    "      },",
    "      toggles[key],",
    "      { timeout: 3000 },",
    "    )",
    "  }",
  ].join("\n")

function panelOpenSource(target: PanelKey): string {
  return [
    "async (page) => {",
    CLOSE_OTHERS(target),
    `  const toggle = page.locator("${TOGGLES[target]}")`,
    "  if (await toggle.count() === 0 || !(await toggle.isVisible())) {",
    `    return { clicked: false, reason: "${target} toggle is not visible" }`,
    "  }",
    '  if ((await toggle.getAttribute("aria-expanded")) !== "true") {',
    "    await toggle.click()",
    "    await page.waitForFunction(",
    "      (selector) =>",
    '        document.querySelector(selector)?.getAttribute("aria-expanded") === "true",',
    `      "${TOGGLES[target]}",`,
    "      { timeout: 3000 },",
    "    )",
    "  }",
    "  return { clicked: true }",
    "}",
    "",
  ].join("\n")
}

function panelCloseSource(target: PanelKey): string {
  return [
    "async (page) => {",
    `  const toggle = page.locator("${TOGGLES[target]}")`,
    "  if (await toggle.count() === 0 || !(await toggle.isVisible())) {",
    `    return { clicked: false, reason: "${target} toggle is not visible" }`,
    "  }",
    '  if ((await toggle.getAttribute("aria-expanded")) === "true") {',
    "    await toggle.click()",
    "    await page.waitForFunction(",
    "      (selector) =>",
    '        document.querySelector(selector)?.getAttribute("aria-expanded") !== "true",',
    `      "${TOGGLES[target]}",`,
    "      { timeout: 3000 },",
    "    )",
    "  }",
    "  return { clicked: true }",
    "}",
    "",
  ].join("\n")
}

function clickLabelSource(selector: string, label: string): string {
  return [
    "async (page) => {",
    `  const controls = page.locator(${JSON.stringify(selector)})`,
    `  const wanted = ${JSON.stringify(label)}.toLowerCase()`,
    "  const count = await controls.count()",
    "  for (let index = 0; index < count; index += 1) {",
    "    const control = controls.nth(index)",
    "    if (!(await control.isVisible())) continue",
    "    const text = (await control.innerText()).trim()",
    "    if (wanted && !text.toLowerCase().includes(wanted)) continue",
    "    const box = await control.boundingBox()",
    "    if (!box || box.width <= 0 || box.height <= 0) continue",
    "    await control.click()",
    "    return { label: text, clicked: true }",
    "  }",
    '  return { label: "", clicked: false }',
    "}",
    "",
  ].join("\n")
}

/**
 * Open More, prove focus landed inside it, then click only the dock head. The
 * accordion - not the harness - has to close More and rescue focus, and the
 * return value carries the precondition so the runner can require it.
 */
const FOCUS_SWAP = [
  "async (page) => {",
  '  const more = page.locator(".overflow-toggle")',
  '  const dock = page.locator(".dock-head")',
  "  if (await more.count() === 0 || !(await more.isVisible())) {",
  '    return { clicked: false, reason: "the More toggle is not visible" }',
  "  }",
  '  if ((await more.getAttribute("aria-expanded")) !== "true") {',
  "    await more.click()",
  "  }",
  "  await page.waitForFunction(",
  '    () => document.querySelector(".overflow-toggle")?.getAttribute("aria-expanded") === "true",',
  "    null,",
  "    { timeout: 5000 },",
  "  )",
  "  const before = await page.evaluate(() => {",
  '    const panel = document.querySelector(".hud-overflow")',
  "    const active = document.activeElement",
  "    return {",
  "      inside: Boolean(panel && active && panel.contains(active)),",
  '      label: active ? (active.textContent ?? "").trim().slice(0, 40) : "",',
  "    }",
  "  })",
  "  if (await dock.count() === 0 || !(await dock.isVisible())) {",
  '    return { clicked: false, focusInsideBefore: before.inside, reason: "the Actions head is not visible" }',
  "  }",
  "  // A real click would focus the dock head itself and hide the stand-in",
  "  // evidence; dispatch the same bubbled event without moving focus.",
  "  await page.evaluate(() => {",
  '    const head = document.querySelector(".dock-head")',
  "    if (!head) return",
  '    head.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }))',
  "  })",
  "  await page.waitForFunction(",
  '    () => document.querySelector(".overflow-toggle")?.getAttribute("aria-expanded") !== "true",',
  "    null,",
  "    { timeout: 5000 },",
  "  ).catch(() => undefined)",
  "  const after = await page.evaluate(() => {",
  '    const panel = document.querySelector(".hud-overflow")',
  "    const active = document.activeElement",
  "    return {",
  '      overflowOpen: document.querySelector(".overflow-toggle")?.getAttribute("aria-expanded") === "true",',
  '      dockOpen: document.querySelector(".dock-head")?.getAttribute("aria-expanded") === "true",',
  "      focusHidden: !active || active.getClientRects().length === 0,",
  "      focusOnBody: !active || active === document.body,",
  "      survivorVisible: Boolean(",
  "        active &&",
  "          active !== document.body &&",
  "          active.getClientRects().length > 0 &&",
  '          getComputedStyle(active).visibility !== "hidden" &&',
  "          !(panel && panel.contains(active)),",
  "      ),",
  "      survivorFocusable: Boolean(",
  "        active &&",
  "          active !== document.body &&",
  '          typeof active.matches === "function" &&',
  '          active.matches("a[href], button, input, select, textarea, [tabindex]"),',
  "      ),",
  "    }",
  "  })",
  "  return {",
  "    clicked: true,",
  "    focusInsideBefore: before.inside,",
  "    focusLabel: before.label,",
  "    ...after,",
  "  }",
  "}",
  "",
].join("\n")

/**
 * Open the creature plate and the Actions dock without the harness's
 * close-others step, then focus the plate's rename button - a control the phone
 * tier hides once it folds the plate. A later resize must rescue focus from it.
 */
const FOCUS_HIDDEN_CONTROL = [
  "async (page) => {",
  "  // Bubbled events open both desktop surfaces without moving focus.",
  "  await page.evaluate(async () => {",
  "    const click = (selector) => {",
  "      const node = document.querySelector(selector)",
  "      if (!node) return false",
  '      if (node.getAttribute("aria-expanded") !== "true") {',
  '        node.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }))',
  "      }",
  "      return true",
  "    }",
  '    click(".creature-plate .collapse-toggle")',
  '    click(".dock-head")',
  "  })",
  "  await page.waitForFunction(",
  "    () =>",
  '      document.querySelector(".creature-plate .collapse-toggle")?.getAttribute("aria-expanded") === "true" &&',
  '      document.querySelector(".dock-head")?.getAttribute("aria-expanded") === "true",',
  "    null,",
  "    { timeout: 5000 },",
  "  )",
  "  const result = await page.evaluate(() => {",
  '    const button = document.querySelector(".creature-plate .rename-button")',
  '    if (!button) return { focused: false, visible: false, label: "" }',
  "    button.focus()",
  "    const active = document.activeElement",
  "    const box = button.getBoundingClientRect()",
  "    return {",
  "      focused: active === button,",
  "      visible: box.width > 0 && box.height > 0,",
  '      label: (button.getAttribute("aria-label") ?? button.textContent ?? "")',
  "        .trim()",
  "        .slice(0, 40),",
  "    }",
  "  })",
  "  return {",
  "    focused: result.focused,",
  "    visible: result.visible,",
  "    label: result.label,",
  "  }",
  "}",
  "",
].join("\n")

function revealMoreSource(source: string): string {
  return source.replace(
    "  const controls =",
    [
      '  const more = page.locator(".overflow-toggle")',
      '  if (await more.count() > 0 && await more.isVisible() && (await more.getAttribute("aria-expanded")) !== "true") {',
      "    await more.click()",
      "  }",
      "  const controls =",
    ].join("\n"),
  )
}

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

const ADVANCE_TO_CUP = `async (page) => {
  const day = async () => await page.evaluate(() => {
    const text = (document.querySelector(".score-day-num")?.textContent ?? "").trim()
    return text && Number.isFinite(Number(text)) ? Number(text) : null
  })
  const start = await day()
  let advances = 0
  for (; advances < 8; advances += 1) {
    const current = await day()
    if (current === null) {
      return { day: null, advances, failed: "no visible day number in the score bug" }
    }
    if (start !== null && current % 7 === 0 && current > start) break
    const dock = page.locator(".command-dock .dock-head")
    let dockVisible = await dock.count() > 0 && await dock.isVisible()
    if (!dockVisible) {
      const creature = page.locator(".creature-plate .collapse-toggle")
      if (
        await creature.count() > 0 &&
        await creature.isVisible() &&
        (await creature.getAttribute("aria-expanded")) === "true"
      ) {
        await creature.click()
        await page.waitForFunction(() => {
          const node = document.querySelector(".creature-plate .collapse-toggle")
          return node?.getAttribute("aria-expanded") !== "true"
        }, null, { timeout: 3000 })
        dockVisible = await dock.isVisible()
      }
    }
    if (!dockVisible) {
      return { day: current, advances, failed: "the Actions dock could not be reached to advance the day" }
    }
    if ((await dock.getAttribute("aria-expanded")) !== "true") {
      await dock.click()
      await page.waitForFunction(() => {
        const node = document.querySelector(".command-dock .dock-head")
        return node?.getAttribute("aria-expanded") === "true"
      }, null, { timeout: 3000 })
    }
    const ctas = page.locator(".command-dock .kit-cta")
    const count = await ctas.count()
    let clicked = false
    for (let index = 0; index < count; index += 1) {
      const cta = ctas.nth(index)
      if (!(await cta.isVisible())) continue
      const label = (await cta.innerText()).trim()
      const wanted = label.toLowerCase()
    if (!wanted.includes("advance day") && !wanted.includes("continue past cup")) continue
      const box = await cta.boundingBox()
      if (!box || box.width <= 0 || box.height <= 0) continue
      await cta.click()
      clicked = true
      break
    }
    if (!clicked) {
      return { day: current, advances, failed: "the visible Advance Day control could not be clicked" }
    }
    await dismissCallout()
    await page.waitForFunction((before) => {
      const text = (document.querySelector(".score-day-num")?.textContent ?? "").trim()
      const value = text && Number.isFinite(Number(text)) ? Number(text) : null
      return value !== null && value > before
    }, current, { timeout: 5000 })
    await dismissCallout()
  }
  return { day: await day(), advances, failed: null }
}

`

const ASSIGN_TRAINING = `async (page) => {
  const train = page.locator(".dock-train button").first()
  if ((await train.count()) === 0 || !(await train.isVisible())) {
    return { assigned: false, failed: "the training control is not visible" }
  }
  await train.click()
  await page.waitForFunction(() => {
    return Array.from(document.querySelectorAll(".train-entry")).some((node) => {
      const rect = node.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0 && !node.hasAttribute("disabled")
    })
  }, null, { timeout: 5000 })
  const preferred = page.locator('.train-entry[data-program="ring"]:not([disabled])')
  const fallback = page.locator(".train-entry:not([disabled])")
  const target = (await preferred.count()) > 0 ? preferred.first() : fallback.first()
  if ((await target.count()) === 0) {
    return { assigned: false, failed: "no pickable training program" }
  }
  const program = await target.getAttribute("data-program")
  await target.click()
  await page.waitForFunction((program) => {
    const node = document.querySelector('.train-entry[data-program="' + program + '"]')
    return node?.getAttribute("aria-checked") === "true"
  }, program, { timeout: 5000 })
  await page.waitForFunction(() => {
    const node = document.querySelector(".train-picker")
    return !node || node.style.display === "none" || node.getClientRects().length === 0
  }, null, { timeout: 3000 })
  return { assigned: true, program }
}

`

const DAILY_ROUTINE = `async (page) => {
  await dismissCallout()
  const readDay = async () => await page.evaluate(() => {
    const text = (document.querySelector(".score-day-num")?.textContent ?? "").trim()
    return text && Number.isFinite(Number(text)) ? Number(text) : null
  })
  const before = await readDay()
  if (before === null) {
    return { day: null, cared: 0, failed: "no visible day number in the score bug" }
  }
  const dock = page.locator(".command-dock .dock-head")
  let dockVisible = await dock.count() > 0 && await dock.isVisible()
  if (!dockVisible) {
    const creature = page.locator(".creature-plate .collapse-toggle")
    if (
      await creature.count() > 0 &&
      await creature.isVisible() &&
      (await creature.getAttribute("aria-expanded")) === "true"
    ) {
      await creature.click()
      await page.waitForFunction(() => {
        const node = document.querySelector(".creature-plate .collapse-toggle")
        return node?.getAttribute("aria-expanded") !== "true"
      }, null, { timeout: 3000 })
      dockVisible = await dock.isVisible()
    }
  }
  if (!dockVisible) {
    return { day: before, cared: 0, failed: "the Actions dock could not be reached" }
  }
  if ((await dock.getAttribute("aria-expanded")) !== "true") {
    await dock.click()
    await page.waitForFunction(() => {
      const node = document.querySelector(".command-dock .dock-head")
      return node?.getAttribute("aria-expanded") === "true"
    }, null, { timeout: 3000 })
  }
  const train = page.locator(".command-dock .dock-train .kit-button").first()
  if (
    await train.count() > 0 &&
    await train.isVisible() &&
    (await train.getAttribute("aria-disabled")) !== "true" &&
    !(await train.isDisabled())
  ) {
    await train.click()
    await page.waitForFunction(() => {
      return Array.from(document.querySelectorAll(".train-entry")).some((node) => {
        return node.getClientRects().length > 0 && node.getAttribute("aria-disabled") !== "true"
      })
    }, null, { timeout: 3000 })
    const rows = page.locator(".train-entry")
    let target = null
    for (let index = 0; index < (await rows.count()); index += 1) {
      const row = rows.nth(index)
      if (!(await row.isVisible())) continue
      if (await row.isDisabled()) continue
      if ((await row.getAttribute("aria-disabled")) === "true") continue
      const program = await row.getAttribute("data-program")
      if (!target || program === "ring") target = row
      if (program === "ring") break
    }
    if (target) {
      await target.click()
      await page.waitForFunction(() => {
        const open = Array.from(document.querySelectorAll(".train-entry")).some(
          (node) => node.getClientRects().length > 0,
        )
        const picked = document.querySelector('.train-entry[aria-checked="true"]')
        return !open || Boolean(picked)
      }, null, { timeout: 3000 })
    } else {
      await page.keyboard.press("Escape")
    }
  }
  const labels = ["treat", "feed", "play", "rest"]
  const buttons = page.locator(".command-dock .dock-row button")
  const count = await buttons.count()
  let cared = 0
  for (const label of labels) {
    if (cared >= 3) break
    for (let index = 0; index < count; index += 1) {
      const button = buttons.nth(index)
      if (!(await button.isVisible())) continue
      const name = (await button.locator(".kit-button-name").innerText()).trim().toLowerCase()
      if (name !== label) continue
      const state = await button.locator(".kit-button-state").innerText()
      if (!state.startsWith("Ready")) continue
      await button.click()
      cared += 1
      break
    }
  }
  await dismissCallout()
  const ctas = page.locator(".command-dock .kit-cta")
  const ctaCount = await ctas.count()
  let clicked = false
  for (let index = 0; index < ctaCount; index += 1) {
    const cta = ctas.nth(index)
    if (!(await cta.isVisible())) continue
    const label = (await cta.innerText()).trim()
    const wanted = label.toLowerCase()
    if (!wanted.includes("advance day") && !wanted.includes("continue past cup")) continue
    const box = await cta.boundingBox()
    if (!box || box.width <= 0 || box.height <= 0) continue
    await cta.click()
    clicked = true
    break
  }
  if (!clicked) {
    return { day: before, cared, failed: "the visible Advance Day control could not be clicked" }
  }
  await dismissCallout()
  await page.waitForFunction((seen) => {
    const text = (document.querySelector(".score-day-num")?.textContent ?? "").trim()
    const value = text && Number.isFinite(Number(text)) ? Number(text) : null
    return value !== null && value > seen
  }, before, { timeout: 5000 })
  await dismissCallout()
  return { day: await readDay(), cared, failed: null }
}

`

/** The single-day body, reused by the multi-day batch below. */
const DAILY_BODY = DAILY_ROUTINE.slice(
  "async (page) => {".length,
  DAILY_ROUTINE.lastIndexOf("}"),
)

/**
 * A batch of consecutive cared days in one browser round trip. Each call to
 * `runDay` is the same real gesture sequence the single-day action uses, so
 * batching only removes CLI round trips, never a player-facing step.
 */
function advanceDaysSource(days: number): string {
  return `async (page) => {
  const steps = []
  const runDay = async () => {${DAILY_BODY}}
  for (let step = 0; step < ${days}; step += 1) {
    const result = await runDay()
    steps.push(result)
    if (result.failed) {
      return { day: result.day, cared: 0, failed: result.failed }
    }
  }
  const last = steps[steps.length - 1]
  return {
    day: last ? last.day : null,
    cared: steps.reduce((total, step) => total + (step.cared ?? 0), 0),
    failed: null,
  }
}

`
}

const ACCORDION_ORDERS = `async (page) => {
  const observe = async (target) => await page.evaluate((target) => {
    const one = (selector) => document.querySelector(selector)
    const all = (selector) => Array.from(document.querySelectorAll(selector))
    const rectOf = (node) => {
      if (!node) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }
      const rect = node.getBoundingClientRect()
      return {
        left: Math.round(rect.left), top: Math.round(rect.top),
        right: Math.round(rect.right), bottom: Math.round(rect.bottom),
        width: Math.round(rect.width), height: Math.round(rect.height),
      }
    }
    const visible = (node) => {
      if (!node) return false
      const rect = node.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0 && getComputedStyle(node).display !== "none"
    }
    const hit = (node) => {
      if (!node || !visible(node)) return false
      const rect = node.getBoundingClientRect()
      const top = document.elementFromPoint(
        rect.left + Math.min(8, rect.width / 2),
        rect.top + Math.min(8, rect.height / 2),
      )
      return Boolean(top && (top === node || node.contains(top)))
    }
    const view = (rootSelector, toggleSelector, isOpen) => {
      const root = one(rootSelector)
      const toggle = one(toggleSelector)
      let bodyHit = false
      if (visible(root)) {
        for (const button of all(rootSelector + " button")) {
          if (hit(button)) { bodyHit = true; break }
        }
      }
      const active = document.activeElement
      return {
        open: Boolean(root && isOpen(root)),
        visible: visible(root),
        hit: bodyHit,
        rect: rectOf(root),
        toggleVisible: visible(toggle),
        toggleHit: hit(toggle),
        toggleFocused: Boolean(toggle && active === toggle),
        focusInside: Boolean(root && active && root.contains(active)),
      }
    }
    const doc = document.documentElement
    const active = document.activeElement
    return {
      target,
      panels: {
        creature: view(".creature-plate", ".creature-plate .collapse-toggle", (root) => !root.classList.contains("is-collapsed")),
        overflow: view(".hud-overflow", ".overflow-toggle", (root) => !root.classList.contains("is-hidden")),
        dock: view(".command-dock", ".dock-head", (root) => !root.classList.contains("is-collapsed")),
      },
      pickerVisible: visible(one(".train-picker")),
      focusHidden: Boolean(active && active !== document.body && active.getClientRects().length === 0),
      overflow: doc.scrollWidth > doc.clientWidth + 1,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      calloutVisible: visible(one(".hud-callout")),
    }
  }, target)
  const toggles = {
    creature: ".creature-plate .collapse-toggle",
    overflow: ".overflow-toggle",
    dock: ".dock-head",
  }
  const roots = {
    creature: ".creature-plate",
    overflow: ".hud-overflow",
    dock: ".command-dock",
  }
  const openToggle = async (key) => {
    const toggle = page.locator(toggles[key])
    if (await toggle.count() === 0 || !(await toggle.isVisible())) return false
    if (await toggle.getAttribute("aria-expanded") !== "true") {
      await toggle.click()
      // aria-expanded flips at the start of the CSS transition, so sampling the
      // panel right away reads a half-slid rect on a slow runner. Wait (bounded)
      // for the opened panel to be laid out inside the viewport; if it never is,
      // fall through and let the step assertion name it precisely.
      await page
        .waitForFunction((args) => {
          const toggle = document.querySelector(args.toggle)
          if (toggle?.getAttribute("aria-expanded") !== "true") return false
          const root = document.querySelector(args.root)
          if (!root) return false
          const rect = root.getBoundingClientRect()
          const inside = rect.left >= -1 && rect.top >= -1 &&
            rect.right <= window.innerWidth + 1
          if (!inside) return false
          // aria-expanded flips at the start of the slide, so require the same
          // rect on two consecutive frames: a panel still travelling is not
          // yet the panel the step is asserting.
          const key = [
            Math.round(rect.left),
            Math.round(rect.top),
            Math.round(rect.right),
            Math.round(rect.bottom),
          ].join(",")
          const settled = window.__panelRect === key
          window.__panelRect = key
          return settled
        }, { toggle: toggles[key], root: roots[key] }, { timeout: 20000 })
        .then(() => true)
        .catch(() => false)
    }
    return true
  }
  const closeToggle = async (key) => {
    const toggle = page.locator(toggles[key])
    if (await toggle.count() === 0 || !(await toggle.isVisible())) return false
    if (await toggle.getAttribute("aria-expanded") === "true") {
      await toggle.click()
      await page.waitForFunction((selector) => {
        const node = document.querySelector(selector)
        return !node || node.getAttribute("aria-expanded") !== "true"
      }, toggles[key], { timeout: 3000 })
    }
    return true
  }
  const closeOthers = async (target) => {
    for (const key of Object.keys(toggles)) {
      if (key === target) continue
      await closeToggle(key)
    }
  }
  const orders = [
    ["creature", "overflow", "dock"],
    ["creature", "dock", "overflow"],
    ["overflow", "creature", "dock"],
    ["overflow", "dock", "creature"],
    ["dock", "creature", "overflow"],
    ["dock", "overflow", "creature"],
  ]
  const rows = []
  for (const order of orders) {
    const opens = []
    for (const key of order) {
      await dismissCallout()
      await closeOthers(key)
      if (!(await openToggle(key))) return { rows, failed: key + " toggle is not visible" }
      opens.push(await observe(key))
      if (key === "dock") {
        const train = page.locator(".dock-train .kit-button")
        if (await train.count() > 0 && await train.isVisible()) {
          await train.click()
          await page.waitForFunction(() => {
            const picker = document.querySelector(".train-picker")
            return Boolean(picker && picker.style.display !== "none")
          }, null, { timeout: 3000 })
        }
      }
      await dismissCallout()
    }
    const last = order[order.length - 1]
    if (!(await closeToggle(last))) return { rows, failed: last + " toggle could not be closed" }
    await page.waitForFunction((selector) =>
      document.querySelector(selector)?.getAttribute("aria-expanded") !== "true",
      toggles[last], { timeout: 3000 })
    await dismissCallout()
    rows.push({ order, opens, close: await observe(last) })
  }
  return { rows, failed: null }
}

`

const PLAY_CUP = `async (page) => {
  let occlusion = null
  const clickLabel = async (selector, label) => {
    // A cup screen renders before its CTA is laid out, so waiting for the
    // selector alone races the animation; wait until a labelled node really has
    // a box before touching it.
    const ready = await page
      .waitForFunction((args) => {
        const nodes = Array.from(document.querySelectorAll(args.selector))
        return nodes.some((node) => {
          const box = node.getBoundingClientRect()
          if (box.width <= 0 || box.height <= 0) return false
          const style = getComputedStyle(node)
          if (style.visibility === "hidden" || style.display === "none") return false
          return (node.textContent ?? "").trim().toLowerCase().includes(args.label)
        })
      }, { selector, label: label.toLowerCase() }, { timeout: 10000 })
      .then(() => true)
      .catch(() => false)
    if (!ready) {
      const seen = await page.evaluate((target) => {
        return Array.from(document.querySelectorAll(target))
          .map((node) => {
            const box = node.getBoundingClientRect()
            const text = (node.textContent ?? "").trim().slice(0, 24)
            return \`\${Math.round(box.width)}x\${Math.round(box.height)} "\${text}"\`
          })
          .slice(0, 4)
          .join(" | ")
      }, selector)
      occlusion = \`the \${label} control never became visible (\${seen || "no node"})\`
      return false
    }
    // A cup screen re-renders between the visibility check and the click, and a
    // loaded runner can do it repeatedly, so retry against a deadline instead of
    // counting frames: only a control that never settles is a failure.
    const deadline = Date.now() + 30000
    let first = true
    while (Date.now() < deadline) {
      if (!first) {
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))))
      }
      first = false
      let retry = false
      const nodes = page.locator(selector)
      const count = await nodes.count()
      for (let index = 0; index < count; index += 1) {
        const node = nodes.nth(index)
        if (!(await node.isVisible())) continue
        const text = (await node.innerText()).trim().toLowerCase()
        if (!text.includes(label.toLowerCase())) continue
        try {
          await node.click({ timeout: 5000 })
          return true
        } catch {
          // No forced click: if the control is covered, say what covers it —
          // unless the cover is the previous cup screen still dismissing, in
          // which case wait for it to stop intercepting and try again.
          const box = await node.boundingBox()
          if (!box) {
            retry = true
            break
          }
          const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
          const hit = await page.evaluate((point) => {
            const node = document.elementFromPoint(point.x, point.y)
            if (!node) return { name: "nothing", inCup: false }
            const name = String(node.getAttribute("class") ?? "").split(" ")[0]
            return {
              name: \`\${node.tagName.toLowerCase()}\${name ? "." + name : ""}\`,
              inCup: Boolean(node.closest(".cup-overlay")),
            }
          }, point)
          if (hit.inCup) {
            await page
              .waitForFunction((point) => {
                const node = document.elementFromPoint(point.x, point.y)
                return !(node && node.closest(".cup-overlay"))
              }, point, { timeout: 5000 })
              .then(() => true)
              .catch(() => false)
            retry = true
            break
          }
          occlusion = \`the \${label} control was occluded by \${hit.name}\`
          return false
        }
      }
      if (retry) continue
    }
    occlusion = \`the \${label} control never settled for a click\`
    return false
  }
  const failed = (state, message) => ({
    played: false,
    screen: state,
    failed: occlusion ?? message,
  })
  const screen = async () => await page.evaluate(() => {
    const shown = (selector) => {
      const node = document.querySelector(selector)
      return Boolean(node && !node.classList.contains("is-hidden"))
    }
    if (!shown(".cup-overlay")) return "ranch"
    if (shown(".cup-screen-results")) return "results"
    if (shown(".cup-screen-coach")) return "coach"
    if (shown(".cup-screen-bracket")) return "bracket"
    return "overlay"
  })
  const overlayOpen = await page
    .locator(".cup-overlay:not(.is-hidden)")
    .isVisible()
  if (!overlayOpen) {
    const dock = page.locator(".command-dock .dock-head")
    if (
      await dock.count() > 0 &&
      await dock.isVisible() &&
      (await dock.getAttribute("aria-expanded")) === "true"
    ) {
      await dock.click()
      await page.waitForFunction(() => {
        const node = document.querySelector(".command-dock .dock-head")
        return node?.getAttribute("aria-expanded") !== "true"
      }, null, { timeout: 5000 })
    }
  }
  if (!overlayOpen && !(await clickLabel(".cup-button", "enter cup"))) {
    return failed("ranch", "the cup chip could not be clicked")
  }
  await page.waitForFunction(() => {
    const overlay = document.querySelector(".cup-overlay")
    return Boolean(overlay && !overlay.classList.contains("is-hidden"))
  }, null, { timeout: 15000 })
  const state = await screen()
  if (state === "results") {
    await clickLabel(".cup-screen-results:not(.is-hidden) .cup-cta-go", "back to the ranch")
    await page.waitForFunction(() => {
      const node = document.querySelector(".cup-overlay")
      return !node || node.classList.contains("is-hidden") || getComputedStyle(node).display === "none"
    }, null, { timeout: 15000 })
    return { played: true, screen: "done", failed: null }
  }
  if (state === "bracket") {
    if (!(await clickLabel(".cup-cta-go", "step into the arena"))) {
      if (await clickLabel(".cup-cta-go", "back to the ranch")) {
        await page.waitForFunction(() => {
          const node = document.querySelector(".cup-overlay")
          return !node || node.classList.contains("is-hidden") || getComputedStyle(node).display === "none"
        }, null, { timeout: 15000 })
        return { played: true, screen: "done", failed: null }
      }
      return failed(state, "the visible bracket CTA could not be clicked")
    }
    await page.waitForFunction(() => {
      const shown = (selector) => {
        const node = document.querySelector(selector)
        return Boolean(node && !node.classList.contains("is-hidden"))
      }
      return shown(".cup-screen-coach") || shown(".cup-screen-results")
    }, null, { timeout: 15000 })
    return { played: true, screen: await screen(), failed: null }
  }
  if (state === "coach") {
    if (!(await clickLabel(".cup-cta-go", "step into the arena"))) {
      return failed(state, "the visible coach CTA could not be clicked")
    }
    const speed = page.locator(".cup-battle-chips:not(.is-hidden) .cup-speed")
    let speedMissed = false
    // The pill can re-render between reads, so every read is bounded and a
    // vanished pill reads as "no pill" rather than a 30 s locator timeout.
    const pressed = async () => {
      if (await speed.count() === 0) return null
      try {
        return await speed.first().getAttribute("aria-pressed", { timeout: 2000 })
      } catch {
        return null
      }
    }
    if (await speed.count() > 0 && await speed.isVisible()) {
      // The pill is a two-way toggle and publishes its state: aria-pressed
      // true means the run is already fast ("Normal speed" is the way back).
      // Counting taps would flip parity, so converge instead, bounded per try
      // because a slow runner may never see it "stable". A miss is cosmetic -
      // the bout still has to finish inside the cup wait below.
      for (let tap = 0; tap < 4; tap += 1) {
        if (await pressed() === "true") break
        try {
          await speed.first().click({ timeout: 5000 })
        } catch {
          speedMissed = true
          break
        }
      }
      if (await pressed() !== "true") speedMissed = true
    }
    await page.waitForFunction(() => {
      const shown = (selector) => {
        const node = document.querySelector(selector)
        return Boolean(node && !node.classList.contains("is-hidden"))
      }
      return shown(".cup-screen-bracket") || shown(".cup-screen-results")
    }, null, { timeout: ${CUP_RESULT_TIMEOUT_MS} })
    return { played: true, screen: await screen(), failed: null, speedMissed }
  }
  return { played: false, screen: state, failed: "no cup CTA was visible" }
}

`

/** One cup step body, reused by the full-cup batch below. */
const PLAY_BODY = PLAY_CUP.slice(
  "async (page) => {".length,
  PLAY_CUP.lastIndexOf("}"),
)

/**
 * A whole cup in one browser round trip: the same real CTA clicks, repeated
 * until the results Back control returns to the ranch. Batching only removes
 * CLI restarts between steps.
 */
const PLAY_FULL_CUP = `async (page) => {
  const runStep = async () => {${PLAY_BODY}}
  let last = null
  for (let step = 0; step < 16; step += 1) {
    last = await runStep()
    if (last.failed) return { played: false, screen: last.screen, failed: last.failed }
    if (last.screen === "done") return { played: true, screen: "done", failed: null }
  }
  return {
    played: false,
    screen: last ? last.screen : null,
    failed: "the cup did not finish within the step budget",
  }
}

`

const SOURCES: Record<ActionName, string> = {
  "dismiss-hints": `async (page) => {
${DISMISS_CALLOUT}
  return { dismissed: true }
}

`,
  "advance-to-cup": ADVANCE_TO_CUP,
  "assign-training": ASSIGN_TRAINING,
  "daily-routine": DAILY_ROUTINE,
  ...(Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 7].map((days) => [
      `advance-days-${days}`,
      advanceDaysSource(days),
    ]),
  ) as Record<`advance-days-${1 | 2 | 3 | 4 | 5 | 6 | 7}`, string>),
  "accordion-orders": ACCORDION_ORDERS,
  "advance-day": [
    "async (page) => {",
    '  const ctas = page.locator(".command-dock .kit-cta")',
    "  const count = await ctas.count()",
    "  for (let index = 0; index < count; index += 1) {",
    "    const cta = ctas.nth(index)",
    "    if (!(await cta.isVisible())) continue",
    "    const label = (await cta.innerText()).trim()",
    "    const wanted = label.toLowerCase()",
    '    if (!wanted.includes("advance day") && !wanted.includes("continue past cup")) continue',
    "    const box = await cta.boundingBox()",
    "    if (!box || box.width <= 0 || box.height <= 0) continue",
    "    await cta.click()",
    "    return { label }",
    "  }",
    '  return { label: "" }',
    "}",
    "",
  ].join("\n"),
  "panel-open-creature": panelOpenSource("creature"),
  "panel-open-overflow": panelOpenSource("overflow"),
  "panel-open-dock": panelOpenSource("dock"),
  "panel-close-creature": panelCloseSource("creature"),
  "panel-close-overflow": panelCloseSource("overflow"),
  "panel-close-dock": panelCloseSource("dock"),
  "focus-swap": FOCUS_SWAP,
  "focus-hidden-control": FOCUS_HIDDEN_CONTROL,
  "enter-cup": clickLabelSource(".cup-button", "Enter Cup"),
  "cup-bracket-go": clickLabelSource(
    ".cup-screen-bracket:not(.is-hidden) .cup-cta-go",
    "Step into the arena",
  ),
  "cup-coach-go": clickLabelSource(
    ".cup-screen-coach:not(.is-hidden) .cup-cta-go",
    "Step into the arena",
  ),
  "cup-speed": [
    "async (page) => {",
    '  const speed = page.locator(".cup-battle-chips:not(.is-hidden) .cup-speed")',
    "  if (await speed.count() === 0 || !(await speed.isVisible())) {",
    '    return { clicked: false, reason: "cup speed control is not visible" }',
    "  }",
    "  // aria-pressed true means the run is already fast; counting taps would",
    "  // flip parity. Converge instead, bounded per try for slow runners.",
    "  for (let tap = 0; tap < 4; tap += 1) {",
    '    if (await speed.getAttribute("aria-pressed") === "true") {',
    "      return { clicked: true, fast: true }",
    "    }",
    "    try {",
    "      await speed.click({ timeout: 5000 })",
    "    } catch {",
    '      return { clicked: false, reason: "cup speed control was not clickable" }',
    "    }",
    "  }",
    '  if (await speed.getAttribute("aria-pressed") === "true") {',
    "    return { clicked: true, fast: true }",
    "  }",
    '  return { clicked: false, reason: "cup speed control never reached fast" }',
    "}",
    "",
  ].join("\n"),
  "cup-back": clickLabelSource(
    ".cup-screen-results:not(.is-hidden) .cup-cta-go",
    "Back to the ranch",
  ),
  "play-cup": PLAY_CUP,
  "play-full-cup": PLAY_FULL_CUP,
  "open-gift": revealMoreSource(
    clickLabelSource(".hud-overflow .gift-chip, .gift-chip", ""),
  ),
  "open-stable": revealMoreSource(clickLabelSource(".stable-chip", "")),
  "open-lineage": `async (page) => {
  const summary = page.locator(".lineage-summary")
  if (await summary.count() > 0 && await summary.isVisible()) {
    if ((await summary.getAttribute("aria-expanded")) !== "true") {
      await summary.click()
    }
  }
  return { clicked: true }
}

`,
  "open-hall": clickLabelSource(".lineage-hall", ""),
  "open-settings": clickLabelSource(".settings-chip", ""),
  "open-reset": clickLabelSource(".new-game-chip", ""),
  "open-handbook": revealMoreSource(clickLabelSource(".handbook-chip", "")),
  "open-detail": `async (page) => {
  const head = page.locator("button.creature-head")
  if ((await head.count()) === 0 || !(await head.first().isVisible())) {
    return { clicked: false, reason: "the creature head is not visible" }
  }
  await head.first().click()
  return { clicked: true }
}
`,
  "hatch-gift": clickLabelSource(
    '.gift-box .kit-button, [aria-label="League Reward"] button',
    "Hatch the egg",
  ),
  "open-spar": revealMoreSource(
    clickLabelSource(".hud-overflow .spar-button, .spar-button", ""),
  ),
  "open-picker": [
    "async (page) => {",
    '  const train = page.locator(".dock-train .kit-button")',
    "  if (await train.count() === 0 || !(await train.isVisible())) {",
    '    return { clicked: false, reason: "train button is not visible" }',
    "  }",
    "  await train.click()",
    "  return { clicked: true }",
    "}",
    "",
  ].join("\n"),
  "click-scrim": [
    "async (page) => {",
    "  const box = page.viewportSize()",
    "  const x = Math.min(6, (box?.width ?? 100) - 1)",
    "  const y = Math.min(6, (box?.height ?? 100) - 1)",
    "  await page.mouse.click(x, y)",
    "  return { x, y }",
    "}",
    "",
  ].join("\n"),
}

/** The source of one generated action file. */
export function actionSource(name: ActionName): string {
  const source = SOURCES[name]
  if (name === "dismiss-hints") return source
  return source.replace(
    "async (page) => {",
    `async (page) => {\n${DISMISS_CALLOUT}`,
  )
}
