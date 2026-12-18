/**
 * Pure decision tables for the mature-ranch, accordion and modal scenarios.
 *
 * The geometry assertions are deliberately shape-based: the page probe
 * reports what is visible and hit-testable, and these functions decide whether
 * that is enough. Keeping the decisions here lets the RED tests pin the
 * contract without opening a browser. Browser actions live in `actions.ts`.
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
