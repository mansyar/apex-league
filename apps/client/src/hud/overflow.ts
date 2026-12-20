import { chip, plate } from "../ui/kit"
import { shellIcons } from "./icons"
import type { HudViewState } from "./types"

/** The ranch rail overflow: one More rail entry plus the popover the gift
 * and composition-root chips (Cloud, Boards, Live) fold behind. */
export interface OverflowRefs {
  toggle: HTMLButtonElement
  panel: HTMLElement
  /** Re-check whether the More entry has anything behind it. */
  refresh: () => void
}

/** Build the toggle and its (initially shut) panel; the caller seats the
 * folded chips inside the panel. State lives on the HUD view next to the
 * other collapse states. */
export function buildOverflow(): OverflowRefs {
  const toggle = chip({
    label: "More",
    glyph: shellIcons.more,
    variant: "dim",
  })
  toggle.classList.add("overflow-toggle", "rail-entry")
  toggle.title = "More ranch options"
  toggle.setAttribute("aria-expanded", "false")
  toggle.setAttribute("aria-controls", "hud-overflow-panel")
  const panel = plate({ className: "hud-overflow" })
  panel.id = "hud-overflow-panel"
  panel.classList.add("is-hidden")
  return { toggle, panel, refresh: () => {} }
}

/** The seats the caller folds into the panel plus the rail it mounts in. */
export interface OverflowSeats {
  giftChip: HTMLButtonElement
  extraChips: HTMLElement[]
  mount: HTMLElement
}

/** Shell-owned callbacks: the toggle and Escape route through the accordion. */
export interface OverflowActions {
  onToggle(): void
  onEscape(): void
}

/** The DOM seam the shell calls after every controller transition. */
export interface OverflowController {
  apply(focusPanel: boolean): void
}

/**
 * Seat the folded chips in the panel, mount the panel beside the rail's
 * More entry, and wire the toggle + Escape discipline. The panel floats
 * below the rail; when nothing is folded behind More (no gift waiting and
 * no cloud/live/boards chips on this build), the entry hides itself.
 */
export function assembleOverflow(
  overflow: OverflowRefs,
  view: HudViewState,
  seats: OverflowSeats,
  actions: OverflowActions,
): OverflowController {
  const apply = (focusPanel: boolean): void => {
    overflow.toggle.setAttribute("aria-expanded", String(view.overflowOpen))
    overflow.panel.classList.toggle("is-hidden", !view.overflowOpen)
    if (focusPanel && view.overflowOpen) {
      overflow.panel.querySelector("button")?.focus()
    }
  }
  overflow.panel.append(seats.giftChip, ...seats.extraChips)
  seats.mount.append(overflow.panel)
  const refresh = (): void => {
    const hasItems =
      seats.extraChips.length > 0 ||
      !seats.giftChip.classList.contains("is-hidden")
    overflow.toggle.classList.toggle("is-hidden", !hasItems)
    if (!hasItems && view.overflowOpen) {
      view.overflowOpen = false
      apply(false)
    }
  }
  overflow.refresh = refresh
  overflow.toggle.addEventListener("click", () => actions.onToggle())
  overflow.panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") actions.onEscape()
  })
  apply(false)
  refresh()
  return { apply }
}
