import type { ActionOutcome } from "./actions"
import type { UiProbe } from "./probe"
import type { ViewportSpec } from "./run-matrix"

export function layoutViolations(state: UiProbe, spec: ViewportSpec): string[] {
  const found: string[] = []
  const actual = `${state.viewport.width}x${state.viewport.height}`
  const expected = `${spec.width}x${spec.height}`
  if (actual !== expected) {
    found.push(`viewport ${actual}, expected ${expected}`)
  }
  if (state.layout.horizontalOverflow) {
    found.push(
      `horizontal overflow: scrollWidth ${state.layout.scrollWidth} > clientWidth ${state.layout.clientWidth}`,
    )
  }
  if (spec.touch && (!state.media.coarsePointer || !state.media.noHover)) {
    found.push("touch emulation was not active (pointer/hover media)")
  }
  if (!spec.touch && state.media.coarsePointer) {
    found.push("desktop run unexpectedly had a coarse pointer")
  }
  return found
}

export function pickerViolations(state: UiProbe, spec: ViewportSpec): string[] {
  const visible = state.starter.cards.filter((card) => card.visible)
  if (visible.length === 0) {
    return ["no visible starter card in the draft picker"]
  }
  const usable = visible.filter(
    (card) =>
      card.hitTestable &&
      (!spec.touch || (card.width >= 40 && card.height >= 40)),
  )
  if (usable.length === 0) return ["no hit-testable starter card"]
  return []
}

export function careViolations(state: UiProbe, spec: ViewportSpec): string[] {
  const found: string[] = []
  if (state.dock.expanded !== "true") found.push("the action dock did not open")
  const ready = state.dock.care.filter((control) => control.ready)
  if (ready.length === 0) found.push("no ready care action after drafting")
  const usable = ready.filter(
    (control) =>
      control.hitTestable &&
      (!spec.touch || (control.width >= 40 && control.height >= 40)),
  )
  if (usable.length === 0) found.push("no hit-testable ready care action")
  if (state.ap.total === 0 || state.ap.filled >= state.ap.total) {
    found.push("the care action did not spend an AP")
  }
  return found
}

/** A phone panel swap must not keep focus inside the panel it just hid. */
export function focusSwapViolations(state: {
  readonly focusInsideBefore: boolean
  readonly overflowOpen: boolean
  readonly dockOpen: boolean
  readonly focusHidden: boolean
  readonly focusOnBody: boolean
  readonly survivorVisible: boolean
  readonly survivorFocusable: boolean
}): string[] {
  const found: string[] = []
  if (!state.focusInsideBefore) {
    found.push("focus was not inside More before Actions opened")
  }
  if (state.overflowOpen) found.push("More stayed open when Actions opened")
  if (!state.dockOpen) {
    found.push("Actions did not open when it replaced More")
  }
  if (state.focusHidden) {
    found.push(
      "focus remained on a CSS-hidden control after Actions replaced More",
    )
  }
  if (state.focusOnBody) {
    found.push("focus fell back to the document body after the swap")
  }
  if (!state.survivorVisible) {
    found.push("focus did not survive on a visible control after the swap")
  }
  if (!state.survivorFocusable) {
    found.push("focus survived on a non-focusable element after the swap")
  }
  return found
}

/** A viewport round trip must land on the requested width with focus intact. */
export function tierRoundTripViolations(state: {
  readonly width: number
  readonly expectedWidth: number
  readonly focusHidden: boolean
  readonly focusOnBody: boolean
  readonly survivorVisible: boolean
  readonly survivorFocusable: boolean
}): string[] {
  const found: string[] = []
  if (state.width !== state.expectedWidth) {
    found.push(
      `the viewport stayed at ${state.width}px instead of ${state.expectedWidth}px after the tier round trip`,
    )
  }
  if (state.focusHidden) {
    found.push("focus stayed on a CSS-hidden control after the tier round trip")
  }
  if (state.focusOnBody) {
    found.push("focus fell back to the document body after the tier round trip")
  }
  if (!state.survivorVisible || !state.survivorFocusable) {
    found.push(
      "focus did not move to a visible focusable control after the tier round trip",
    )
  }
  return found
}

/**
 * The focused control is only hidden once the phone tier stops laying its plate
 * out. A folded class alone is not proof: the plate's head row stays laid out
 * when collapsed, so the guard reads the painted box too.
 */
export function foldViolations(panel: {
  readonly open: boolean
  readonly visible: boolean
}): string[] {
  if (panel.open || panel.visible) {
    return [
      "the phone tier kept the focused panel laid out, so the hidden-focus case was not exercised",
    ]
  }
  return []
}

/** Turn a focus-swap outcome into violations, naming a failed action once. */
export function swapViolations(outcome: ActionOutcome): string[] {
  if (outcome.failed) return [`focus swap could not run: ${outcome.failed}`]
  if (outcome.clicked === false) {
    return [`focus swap could not run: ${outcome.reason ?? "unknown reason"}`]
  }
  return focusSwapViolations({
    focusInsideBefore: outcome.focusInsideBefore ?? false,
    overflowOpen: outcome.overflowOpen ?? true,
    dockOpen: outcome.dockOpen ?? false,
    focusHidden: outcome.focusHidden ?? true,
    focusOnBody: outcome.focusOnBody ?? true,
    survivorVisible: outcome.survivorVisible ?? false,
    survivorFocusable: outcome.survivorFocusable ?? false,
  })
}
