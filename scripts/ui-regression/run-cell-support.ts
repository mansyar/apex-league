import {
  type ConsoleReport,
  isBrowserAborted,
  type RequestLine,
  statusOk,
} from "../smoke/smoke"
import type { ActionName, ActionOutcome } from "./actions"
import type { PageLike } from "./browser"
import type { UiProbe } from "./probe"
import type { ModalObservation, PanelKey, PanelObservation } from "./ranch"
import type { RanchProbe } from "./ranch-probe"
import type { RunResult } from "./report"
import type { ViewportSpec } from "./run-matrix"
import type { SparObservation } from "./spar"
import type { SparActionName } from "./spar-actions"

export interface Gathered {
  readonly probe: UiProbe
  readonly ranch: RanchProbe
  readonly console: ConsoleReport
  readonly requests: RequestLine[]
}

/** Shared cell state the per-scenario flows drive while a cell is open. */
export interface CellFlowContext {
  readonly spec: ViewportSpec
  readonly scenario: string
  requirePage(): PageLike
  probe(): Promise<UiProbe>
  ranchProbe(): Promise<RanchProbe>
  sparProbe(): Promise<SparObservation>
  runAction(name: ActionName): Promise<ActionOutcome>
  runSparAction(name: SparActionName): Promise<ActionOutcome>
  clearCallouts(stage: string): Promise<void>
  care(): Promise<void>
  sampleA11y(): Promise<void>
  shot(label: string): Promise<void>
  readonly scenarioFound: string[]
  readonly emit: (message: string) => void
}

export function toResult(
  spec: ViewportSpec,
  scenario: string,
  gathered: Gathered,
  found: string[],
  screenshot: string | null,
): RunResult {
  return {
    scenario,
    viewport: spec.name,
    pass: found.length === 0,
    violations: found,
    screenshot,
    console: {
      total: gathered.console.total,
      errors: gathered.console.errors,
      warnings: gathered.console.warnings,
      appWarnings: gathered.console.appWarnings,
      noiseWarnings: gathered.console.noiseWarnings,
    },
    requests: {
      total: gathered.requests.length,
      failed: gathered.requests.filter(
        (line) => !statusOk(line.status) && !isBrowserAborted(line),
      ).length,
      aborted: gathered.requests.filter((line) => isBrowserAborted(line))
        .length,
    },
    layout: {
      width: gathered.probe.viewport.width,
      height: gathered.probe.viewport.height,
      overflow: gathered.probe.layout.horizontalOverflow,
    },
    touch: spec.touch,
  }
}

export function emptyProbe(): UiProbe {
  return {
    title: "",
    bootPlate: true,
    starterOverlay: false,
    canvas: null,
    hudStack: false,
    hudNodes: 0,
    starter: { cards: [] },
    viewport: { width: 0, height: 0 },
    layout: { clientWidth: 0, scrollWidth: 0, horizontalOverflow: false },
    media: { coarsePointer: false, noHover: false },
    creature: { expanded: null },
    dock: { expanded: null, care: [] },
    ap: { total: 0, filled: 0 },
  }
}

export function emptyRanchProbe(): RanchProbe {
  const panel = () => ({
    open: false,
    visible: false,
    hit: false,
    rect: { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
    toggleVisible: false,
    toggleHit: false,
    toggleFocused: false,
    focusInside: false,
  })
  return {
    panels: { creature: panel(), overflow: panel(), dock: panel() },
    pickerVisible: false,
    focusHidden: false,
    focusLabel: "",
    focusOnBody: false,
    focusVisible: false,
    focusFocusable: false,
    modal: {
      open: false,
      label: null,
      ariaModal: false,
      focusInModal: false,
      focusHidden: false,
      focusLabel: "",
      scrimHit: false,
      backgroundCount: 0,
      inertCount: 0,
      ariaHiddenCount: 0,
      restoredCount: 0,
    },
    ranch: {
      starterOverlay: false,
      day: null,
      giftPending: false,
      stage: null,
      generation: 0,
      lineageVisible: false,
      hudNodes: 0,
      graduateVisible: false,
      calloutVisible: false,
      tier: "",
      cupOpen: false,
      cupScreen: null,
      cupReady: false,
      rewardText: [],
      stableCount: 0,
    },
    layout: { clientWidth: 0, scrollWidth: 0, horizontalOverflow: false },
    viewport: { width: 0, height: 0 },
  }
}

export function emptyResult(
  spec: ViewportSpec,
  scenario: string,
  reason: string,
): RunResult {
  return toResult(
    spec,
    scenario,
    {
      probe: emptyProbe(),
      ranch: emptyRanchProbe(),
      console: {
        total: 0,
        errors: 0,
        warnings: 0,
        appWarnings: 0,
        noiseWarnings: 0,
        lines: [],
      },
      requests: [],
    },
    [reason],
    null,
  )
}

export function panelObservation(
  state: RanchProbe,
  target: PanelKey,
): PanelObservation {
  return {
    target,
    panels: state.panels,
    pickerVisible: state.pickerVisible,
    focusHidden: state.focusHidden,
    overflow: state.layout.horizontalOverflow,
    viewport: state.viewport,
  }
}

export function modalObservation(state: RanchProbe): ModalObservation {
  return {
    open: state.modal.open,
    label: state.modal.label,
    ariaModal: state.modal.ariaModal,
    focusInModal: state.modal.focusInModal,
    focusHidden: state.modal.focusHidden || state.focusHidden,
    focusLabel: state.modal.focusLabel || state.focusLabel,
    backgroundCount: state.modal.backgroundCount,
    inertCount: state.modal.inertCount,
    ariaHiddenCount: state.modal.ariaHiddenCount,
    restoredCount: state.modal.restoredCount,
    scrimHit: state.modal.scrimHit,
    invokerLabel: null,
    returnFocusLabel: null,
  }
}
