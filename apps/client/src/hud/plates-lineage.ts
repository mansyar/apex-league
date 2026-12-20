import { type GameState, lineagePrestige } from "@apex/sim"
import { HALL_OF_FAME } from "../graduation/copy"
import { icons } from "../ui/icons"
import { chip } from "../ui/kit"
import { familyName, romanNumeral } from "./copy"
import { shellIcons } from "./icons"
import { ladderRead, lineageMeta } from "./ladder-read"
import type { HudViewState } from "./types"

/** The identity/lineage elements the daily update writes into. */
export interface LineagePlateRefs {
  root: HTMLElement
  /** The always-visible summary row: the family name, lineage and standing. */
  summary: HTMLButtonElement
  familyEl: HTMLElement
  subEl: HTMLElement
  /** The collapsible detail: bloodline counters plus the Hall opener. */
  detail: HTMLElement
  metaEl: HTMLElement
  hallButton: HTMLButtonElement
}

/**
 * Top-left Trailkeeper identity: the sun sigil, the family name and the
 * lineage/league sub-line stay visible, while the bloodline counters and the
 * Hall of Fame opener fold behind the summary. One surface, two controls — a
 * nested button would be invalid, so the root is a header and the summary and
 * the Hall button are siblings.
 */
export function buildLineagePlate(): LineagePlateRefs {
  const root = document.createElement("header")
  root.className = "hud-identity identity"
  root.setAttribute("aria-label", "Lineage")
  const summary = document.createElement("button")
  summary.type = "button"
  summary.className = "identity-summary lineage-summary"
  summary.setAttribute("aria-expanded", "false")
  summary.setAttribute("aria-controls", "lineage-detail")
  const sigil = document.createElement("span")
  sigil.className = "sigil"
  sigil.setAttribute("aria-hidden", "true")
  sigil.innerHTML = shellIcons.sun
  const copy = document.createElement("span")
  copy.className = "identity-copy"
  const familyEl = document.createElement("span")
  familyEl.className = "identity-name lineage-family"
  const subEl = document.createElement("span")
  subEl.className = "identity-sub lineage-sub"
  copy.append(familyEl, subEl)
  const chev = document.createElement("span")
  chev.className = "collapse-chev"
  chev.innerHTML = icons.chevron
  summary.append(sigil, copy, chev)
  const detail = document.createElement("div")
  detail.className = "lineage-detail is-hidden"
  detail.id = "lineage-detail"
  const metaEl = document.createElement("span")
  metaEl.className = "lineage-meta"
  const hallButton = chip({ label: HALL_OF_FAME, variant: "dim" })
  hallButton.classList.add("lineage-hall")
  detail.append(metaEl, hallButton)
  root.append(summary, detail)
  return { root, summary, familyEl, subEl, detail, metaEl, hallButton }
}

/**
 * Wire the summary toggle, the detail Escape discipline, and the Hall of
 * Fame opener. State lives on the HUD view next to the other collapse
 * states; `onFoldChange` fires after every user-driven fold so an open
 * overflow panel can re-seat below the plate's new height.
 */
export function wireLineage(
  lineage: LineagePlateRefs,
  view: HudViewState,
  onOpenHallOfFame: () => void,
  onFoldChange?: () => void,
): void {
  const apply = (userDriven: boolean): void => {
    lineage.summary.setAttribute("aria-expanded", String(view.lineageOpen))
    lineage.detail.classList.toggle("is-hidden", !view.lineageOpen)
    if (userDriven) onFoldChange?.()
  }
  lineage.summary.addEventListener("click", () => {
    view.lineageOpen = !view.lineageOpen
    apply(true)
  })
  lineage.detail.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      view.lineageOpen = false
      apply(true)
      lineage.summary.focus()
    }
  })
  lineage.hallButton.addEventListener("click", onOpenHallOfFame)
  // Unhiding the plate (pre-starter → partner) restarts its settle
  // animation; the open panel re-seats when the plate lands, so the
  // measured seat never catches the mid-flight translated rect.
  lineage.root.addEventListener("animationend", () => onFoldChange?.())
  apply(false)
}

/**
 * Paint the family name, the lineage/league sub-line and the bloodline
 * counters, and fold the detail to the view's collapse state — so a re-render
 * never pops the detail the player just shut. Legacy (v10): the plate mirrors
 * the bloodline.
 */
export function paintLineage(
  lineage: LineagePlateRefs,
  state: GameState,
  lineageOpen: boolean,
): void {
  const creature = state.creature
  if (!creature) return
  lineage.familyEl.textContent = familyName(
    creature.name,
    state.lineage.generation,
  )
  const standing = ladderRead(state.ladder, state.legendTitles)
  lineage.subEl.textContent = `Lineage ${romanNumeral(state.lineage.generation + 1)} · ${standing.rank} · ${standing.points}`
  lineage.metaEl.textContent = lineageMeta(
    state.lineage.generation,
    lineagePrestige(state),
    state.cupsWon,
  )
  lineage.summary.setAttribute("aria-expanded", String(lineageOpen))
  lineage.detail.classList.toggle("is-hidden", !lineageOpen)
}
