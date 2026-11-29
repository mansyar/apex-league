/**
 * The three ranch panels as one mobile accordion. Phone and short-landscape
 * tiers keep at most one of creature/More/Actions open; outside those tiers
 * the panels stay independent and the controller forces nothing. The shell
 * hands this its `HudViewState`, so a transition lands on the same object the
 * render pass reads — no DOM lookups, no persistence, no dependencies.
 */

/** The two enforcing mobile tiers plus the independent desktop/tablet tier. */
export type PanelTier = "phone" | "short-landscape" | "independent"

/** One of the three mutually-exclusive mobile surfaces. */
export type Panel = "creature" | "overflow" | "dock"

/** The four view fields the controller touches (names match `HudViewState`). */
export interface PanelState {
  creatureOpen: boolean
  overflowOpen: boolean
  dockOpen: boolean
  pickerOpen: boolean
}

export interface PanelAccordion {
  /** The shared state object, mutated in place. */
  readonly state: PanelState
  /** Open one panel; in a mobile tier the other two close. */
  open(panel: Panel): void
  /** Close one panel; closing Actions also clears its training picker. */
  close(panel: Panel): void
  /** Adopt a viewport tier, reconciling only when entering a mobile tier. */
  setTier(tier: PanelTier): void
}

export function isMobileTier(tier: PanelTier): boolean {
  return tier === "phone" || tier === "short-landscape"
}

/**
 * A change that starts or ends in a mobile tier keeps the current panels and
 * dock session. Only independent → independent may re-derive the width default.
 */
export function preservesAcrossTierChange(
  previous: PanelTier,
  next: PanelTier,
): boolean {
  return isMobileTier(previous) || isMobileTier(next)
}

/** Highest priority first: Actions wins an initialization or entry conflict. */
const PRIORITY: readonly Panel[] = ["dock", "creature", "overflow"]

const OPEN_FIELD: Record<Panel, keyof PanelState> = {
  creature: "creatureOpen",
  overflow: "overflowOpen",
  dock: "dockOpen",
}

export function createPanelAccordion(
  state: PanelState,
  tier: PanelTier,
): PanelAccordion {
  let currentTier = tier

  /**
   * Keep the highest-priority open panel in a mobile tier. A dock that closes
   * here takes its picker with it, so a reload never strands picker state.
   */
  function reconcile(): void {
    if (!isMobileTier(currentTier)) return
    const dockWasOpen = state.dockOpen
    const winner = PRIORITY.find((panel) => state[OPEN_FIELD[panel]])
    for (const panel of PRIORITY) {
      state[OPEN_FIELD[panel]] = panel === winner
    }
    if (dockWasOpen && !state.dockOpen) state.pickerOpen = false
  }

  reconcile()

  return {
    state,
    open(panel) {
      if (!isMobileTier(currentTier)) {
        state[OPEN_FIELD[panel]] = true
        return
      }
      const dockWasOpen = state.dockOpen
      for (const candidate of PRIORITY) {
        state[OPEN_FIELD[candidate]] = candidate === panel
      }
      // Re-opening an already-open dock leaves its picker alone.
      if (dockWasOpen && !state.dockOpen) state.pickerOpen = false
    },
    close(panel) {
      state[OPEN_FIELD[panel]] = false
      // The picker lives inside the dock, so any dock close clears it.
      if (panel === "dock") state.pickerOpen = false
    },
    setTier(next) {
      currentTier = next
      reconcile()
    },
  }
}
