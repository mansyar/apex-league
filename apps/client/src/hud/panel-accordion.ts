/**
 * The three ranch popovers as one mobile accordion. Phone and short-landscape
 * tiers keep at most one of folio/picker/More open; outside those tiers the
 * panels stay independent and the controller forces nothing. The shell hands
 * this its `HudViewState`, so a transition lands on the same object the render
 * pass reads — no DOM lookups, no persistence, no dependencies.
 */

/** The two enforcing mobile tiers plus the independent desktop/tablet tier. */
export type PanelTier = "phone" | "short-landscape" | "independent"

/** One of the three mutually-exclusive mobile surfaces. */
export type Panel = "folio" | "picker" | "overflow"

/** The three view fields the controller touches (names match `HudViewState`). */
export interface PanelState {
  folioOpen: boolean
  pickerOpen: boolean
  overflowOpen: boolean
}

export interface PanelAccordion {
  /** The shared state object, mutated in place. */
  readonly state: PanelState
  /** Open one panel; in a mobile tier the other two close. */
  open(panel: Panel): void
  /** Close one panel. */
  close(panel: Panel): void
  /** Adopt a viewport tier, reconciling only when entering a mobile tier. */
  setTier(tier: PanelTier): void
}

export function isMobileTier(tier: PanelTier): boolean {
  return tier === "phone" || tier === "short-landscape"
}

/**
 * A change that starts or ends in a mobile tier keeps the current panels.
 * Only independent → independent may re-derive the width default.
 */
export function preservesAcrossTierChange(
  previous: PanelTier,
  next: PanelTier,
): boolean {
  return isMobileTier(previous) || isMobileTier(next)
}

/** Highest priority first: the picker wins an initialization or conflict. */
const PRIORITY: readonly Panel[] = ["picker", "folio", "overflow"]

const OPEN_FIELD: Record<Panel, keyof PanelState> = {
  folio: "folioOpen",
  picker: "pickerOpen",
  overflow: "overflowOpen",
}

export function createPanelAccordion(
  state: PanelState,
  tier: PanelTier,
): PanelAccordion {
  let currentTier = tier

  /** Keep the highest-priority open panel in a mobile tier. */
  function reconcile(): void {
    if (!isMobileTier(currentTier)) return
    const winner = PRIORITY.find((panel) => state[OPEN_FIELD[panel]])
    for (const panel of PRIORITY) {
      state[OPEN_FIELD[panel]] = panel === winner
    }
  }

  reconcile()

  return {
    state,
    open(panel) {
      if (!isMobileTier(currentTier)) {
        state[OPEN_FIELD[panel]] = true
        return
      }
      for (const candidate of PRIORITY) {
        state[OPEN_FIELD[candidate]] = candidate === panel
      }
    },
    close(panel) {
      state[OPEN_FIELD[panel]] = false
    },
    setTier(next) {
      currentTier = next
      reconcile()
    },
  }
}
