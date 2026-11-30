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
  readonly backgroundInert: boolean
  readonly scrimHit: boolean
  readonly invokerLabel: string | null
  readonly returnFocusLabel: string | null
}

export interface RanchObservation {
  readonly starterOverlay: boolean
  readonly day: number | null
  readonly stage: string | null
  readonly generation: number
  readonly lineageVisible: boolean
  readonly hudNodes: number
  readonly graduateVisible: boolean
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
  if (!target.toggleHit) found.push(`${state.target} toggle is not hit-testable`)
  const { width } = state.viewport
  if (
    target.rect.left < -1 ||
    target.rect.top < -1 ||
    target.rect.right > width + 1
  ) {
    found.push(`${state.target} panel is offscreen`)
  }
  if (mobile && (target.rect.width < 40 || target.rect.height < 40)) {
    found.push(`${state.target} panel is too small for touch`)
  }
  if (state.overflow) found.push(`horizontal overflow while ${state.target} was open`)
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
      found.push(`opening order ${index + 1} was ${row.order.join(" > ")}, expected ${name}`)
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

/** Assert focus entry and effective background inertness of a ranch modal. */
export function modalOpenViolations(state: ModalObservation): string[] {
  const found: string[] = []
  if (!state.open) found.push("the ranch modal did not open")
  if (!state.label) found.push("the ranch modal has no accessible label")
  if (!state.ariaModal) found.push("the ranch modal did not declare aria-modal")
  if (!state.focusInModal) found.push("focus did not enter the ranch modal")
  if (state.focusHidden) {
    found.push("focus remained on a CSS-hidden control in the modal")
  }
  if (!state.scrimHit) found.push("the scrim did not intercept background clicks")
  if (!state.backgroundInert) {
    found.push("the background was not inert behind the modal")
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
  const returned = (state.returnFocusLabel ?? "").toLowerCase()
  const expected = invoker.toLowerCase()
  if (
    returned !== expected &&
    !returned.includes(expected) &&
    !expected.includes(returned)
  ) {
    found.push(`focus did not return to the ${invoker} invoker`)
  }
  return found
}

/** Assert the advanced ranch really grew past the starter state. */
export function matureViolations(state: RanchObservation): string[] {
  const found: string[] = []
  if (state.starterOverlay) found.push("the starter overlay is still open")
  if (state.day === null || state.day < 4) {
    found.push("the ranch did not advance past the starter day")
  }
  if (!state.stage) found.push("no creature stage label in the mature ranch")
  if (!state.lineageVisible) found.push("the lineage plate is not visible")
  if (state.hudNodes < 20) found.push("the mature ranch content did not grow")
  return found
}

/** Every generated script name used by the runner. */
export type ActionName =
  | "advance-day"
  | "panel-open-creature"
  | "panel-open-overflow"
  | "panel-open-dock"
  | "panel-close-creature"
  | "panel-close-overflow"
  | "panel-close-dock"
  | "open-stable"
  | "open-picker"
  | "click-scrim"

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
    "    await page.waitForTimeout(80)",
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
    "  await toggle.click()",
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
    "  await toggle.click()",
    "  return { clicked: true }",
    "}",
    "",
  ].join("\n")
}

const SOURCES: Record<ActionName, string> = {
  "advance-day": [
    "async (page) => {",
    '  const ctas = page.locator(".command-dock .kit-cta")',
    "  const count = await ctas.count()",
    "  for (let index = 0; index < count; index += 1) {",
    "    const cta = ctas.nth(index)",
    "    if (!(await cta.isVisible())) continue",
    "    const label = (await cta.innerText()).trim()",
    '    if (!label.includes("Advance Day")) continue',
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
  "open-stable": [
    "async (page) => {",
    '  const more = page.locator(".overflow-toggle")',
    '  if (await more.count() > 0 && await more.isVisible() && (await more.getAttribute("aria-expanded")) !== "true") {',
    "    await more.click()",
    "  }",
    '  const chips = page.locator(".hud-overflow .kit-chip")',
    "  const count = await chips.count()",
    "  for (let index = 0; index < count; index += 1) {",
    "    const chip = chips.nth(index)",
    "    if (!(await chip.isVisible())) continue",
    "    const label = (await chip.innerText()).trim()",
    '    if (!label.includes("Stable")) continue',
    "    const box = await chip.boundingBox()",
    "    if (!box || box.width <= 0 || box.height <= 0) continue",
    "    await chip.click()",
    "    return { label }",
    "  }",
    '  return { label: "" }',
    "}",
    "",
  ].join("\n"),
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
  return SOURCES[name]
}
