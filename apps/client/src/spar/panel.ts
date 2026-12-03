/**
 * The spar screen build (spar_modules split): the chip, the panel and its
 * rows, the fight chrome. Moved verbatim out of createSpar — same elements,
 * same classes, same append order. The behaviour (session wiring, the fight
 * and the open/close path) stays in spar.ts.
 */

import type { DoctrineId, RuleId } from "@apex/sim"
import { RULE_IDS, RULE_LABELS } from "@apex/sim"
import {
  buildChoiceRow,
  buildDoctrineRow,
  buildPlaybackPill,
  type ChoiceButton,
  renderSpeedButton,
} from "../battleUI"
import { REJECTION_COPY } from "../hud/copy"
import { icons } from "../ui/icons"
import { chipButton, crest } from "../ui/kit"
import { DOCTRINE_LABELS, DOCTRINE_PREVIEWS } from "./copy"
import type { SparPanelRefs } from "./types"

/**
 * FR-4: the spar chip's visible state. The broadcast sub already carries the
 * cost ("Free match · no AP"); the state line adds readiness and, when there
 * is no partner, the same verbatim rejection copy the dock uses (RM-18 owns
 * wording).
 */
export function sparChipState(hasPartner: boolean): string {
  return hasPartner ? "Ready" : `Unavailable · ${REJECTION_COPY["no-creature"]}`
}

/** Paint the chip's state line and its machine-readable mirror. */
export function syncSparChip(
  button: HTMLButtonElement,
  line: HTMLElement,
  hasPartner: boolean,
): void {
  line.textContent = sparChipState(hasPartner)
  button.dataset.chipState = hasPartner ? "ready" : "unavailable"
}

/** The rule row's values: no note, or exactly one of the four (FR-13). */
const RULE_CHOICES = ["none", ...RULE_IDS] as const
export type RuleChoice = (typeof RULE_CHOICES)[number]

/**
 * The setup seam spar.ts hands the panel: arming and rule picks are separate
 * from the one launch entry, and the live reads let Phase 2's sticky footer
 * name the armed tactic and active rule. Tactic/rule/kit taps never launch —
 * only `launch` starts a bout.
 */
export interface SparSetupSeam {
  /** A tactic tap arms a selection; it must never start a bout (FR-1). */
  arm: (doctrine: DoctrineId) => void
  /** The coach's note selection (null = no note). */
  pickRule: (rule: RuleId | null) => void
  /** The single launch entry; the Phase 2 footer's Start button calls it. */
  launch: () => void
  /** Live read of the armed tactic (Press until a tap re-arms). */
  armed: () => DoctrineId
  /** Live read of the active rule (null = no note). */
  rule: () => RuleId | null
}

/** Panel refs plus the launch/readout surfaces the sticky footer consumes. */
export interface SparPanelSetupRefs extends SparPanelRefs {
  /** The one launch entry Phase 2 wires the Start button to. */
  launch: () => void
  /** Live read of the armed tactic for the footer summary. */
  armed: () => DoctrineId
  /** Live read of the active rule for the footer summary. */
  rule: () => RuleId | null
  /** The rules row's buttons, for the footer readout and tests. */
  ruleButtons: ChoiceButton<RuleChoice>[]
  /** The sticky footer holding the summary and the one launch control. */
  startFooter: HTMLElement
  startSummary: HTMLElement
  startButton: HTMLButtonElement
  /** Re-name the armed tactic / note after a fresh setup re-arms Press. */
  syncStartFooter: () => void
  /** The chip's inline state/reason line (FR-4). */
  sparState: HTMLElement
  pauseButton: HTMLButtonElement
}

/** Build the spar's DOM and hand back its writable surfaces. */
export function buildSparPanel(
  root: HTMLElement,
  seam: SparSetupSeam,
): SparPanelSetupRefs {
  // Top-right spar chip: its own control, separate from the care cluster.
  // Kit chip with the mock's title/sub text stack.
  const { button: sparButton } = chipButton({
    glyph: icons.spar,
    title: "Spar",
    sub: "Free match · no AP",
  })
  sparButton.className = "spar-button kit-chip"
  const sparState = document.createElement("span")
  sparState.className = "kit-chip-state"
  sparButton.append(sparState)
  syncSparChip(sparButton, sparState, true)
  // spar.ts owns the authoritative `disabled` flag; the chip mirrors it so
  // its inline read never disagrees with a gated launch. No sim wiring moves.
  if (typeof MutationObserver !== "undefined") {
    new MutationObserver(() => {
      syncSparChip(sparButton, sparState, !sparButton.disabled)
    }).observe(sparButton, { attributes: true, attributeFilter: ["disabled"] })
  }
  root.append(sparButton)

  // Center overlay panel, hidden until the whistle. It is a labelled dialog
  // from birth; the shared modal helper owns the `is-hidden` fold from here.
  const overlay = document.createElement("div")
  overlay.className = "spar-overlay is-hidden"
  overlay.setAttribute("role", "dialog")
  overlay.setAttribute("aria-modal", "true")

  const panel = document.createElement("div")
  panel.className = "spar-panel kit-plate"

  const headingId = "spar-heading"
  const heading = document.createElement("div")
  heading.className = "spar-heading"
  heading.setAttribute("id", headingId)
  overlay.setAttribute("aria-labelledby", headingId)
  heading.textContent = "Sparring"

  const intro = document.createElement("div")
  intro.className = "spar-intro"

  const rivalRow = document.createElement("div")
  rivalRow.className = "spar-rival"
  const rivalName = document.createElement("span")
  rivalName.className = "spar-rival-name"
  const rivalCrest = crest("fire")
  rivalRow.append(rivalName, rivalCrest)

  const rivalDetail = document.createElement("div")
  rivalDetail.className = "spar-detail"

  // Kit-gate progress (FR5): the next locked tier and its remaining days.
  const progress = document.createElement("div")
  progress.className = "spar-progress"

  const cards = document.createElement("div")
  cards.className = "spar-cards"
  const ownedCard = document.createElement("div")
  ownedCard.className = "spar-card"
  const rivalCard = document.createElement("div")
  rivalCard.className = "spar-card"
  cards.append(ownedCard, rivalCard)

  // Loadout row (FR5): the kit picker feeding this spar through setLoadout.
  const loadoutRow = document.createElement("div")
  loadoutRow.className = "spar-loadout-row"
  const loadoutLabel = document.createElement("span")
  loadoutLabel.className = "spar-loadout-label"
  loadoutLabel.textContent = "Kit"
  const kitStrip = document.createElement("div")
  kitStrip.className = "spar-kit"
  const kitHint = document.createElement("span")
  kitHint.className = "spar-loadout-hint"
  const resetPill = document.createElement("button")
  resetPill.className = "spar-kit-reset"
  resetPill.type = "button"
  resetPill.textContent = "Reset kit"
  loadoutRow.append(loadoutLabel, kitStrip, resetPill, kitHint)

  // Sticky Start footer (FR-3): a plain summary of the armed tactic and the
  // active note, plus the only control that launches a bout. Row picks arm
  // only, so the summary is re-named from the seam's live reads on every tap.
  const startSummary = document.createElement("span")
  startSummary.className = "spar-start-summary"
  const startButton = document.createElement("button")
  startButton.className = "spar-start kit-chip is-accent"
  startButton.type = "button"
  startButton.textContent = "Start bout"
  startButton.addEventListener("click", () => seam.launch())
  const startFooter = document.createElement("div")
  startFooter.className = "spar-start-footer"
  startFooter.append(startSummary, startButton)

  const refreshStartFooter = (): void => {
    const rule = seam.rule()
    startSummary.textContent = `${DOCTRINE_LABELS[seam.armed()]} · ${
      rule === null ? "No note" : RULE_LABELS[rule]
    }`
  }
  refreshStartFooter()

  const { row: tactics, buttons: doctrineButtons } = buildDoctrineRow({
    rowClass: "spar-tactics",
    describe: (doctrine) => ({
      label: DOCTRINE_LABELS[doctrine],
      preview: DOCTRINE_PREVIEWS[doctrine],
      labelClass: "spar-tactic-label",
      previewClass: "spar-preview",
    }),
    // The row factory owns the .on highlight: a tap re-arms visibly and a
    // fresh setup opens with Press lit (FR-1, FR-2). The pick only arms; the
    // fight starts from the launch seam, never from a tactic tap.
    classes: { base: "spar-tactic kit-line", on: "on" },
    initialOn: "press",
    onPick: (doctrine) => {
      seam.arm(doctrine)
      refreshStartFooter()
    },
  })

  // The coach's note (FR-13): exactly one rule, or none. The row is a plain
  // selector; the note itself is read by the sim's controller on every
  // cadence, and the HUD names it on the plate when it fires.
  const { row: rules, buttons: ruleButtons } = buildChoiceRow<RuleChoice>({
    rowClass: "spar-rules",
    values: RULE_CHOICES,
    describe: (rule) => ({
      label: rule === "none" ? "No note" : RULE_LABELS[rule],
    }),
    classes: { base: "spar-rule kit-line", on: "on" },
    initialOn: "none",
    onPick: (rule) => {
      seam.pickRule(rule === "none" ? null : rule)
      refreshStartFooter()
    },
  })

  const fastButton = document.createElement("button")
  fastButton.className = "spar-fast kit-line"
  fastButton.type = "button"
  renderSpeedButton(fastButton, "paced")
  fastButton.style.display = "none"

  // The shared pause pill (FR-1); spar.ts binds it to the session presenter.
  const pauseButton = buildPlaybackPill("Pause", "spar-pause kit-line")

  // One general replay control: the reduced-motion slow pass for every finish.
  const replayButton = buildPlaybackPill("Replay", "spar-replay kit-line")
  replayButton.style.display = "none"

  // Secondary log (Phase D): the battle-HUD announcer carries the live
  // line, so the full log demotes to a compact collapsible box — closed
  // by default, opens on demand, still records every event.
  const logBox = document.createElement("div")
  logBox.className = "spar-logbox kit-line"
  const logToggle = document.createElement("button")
  logToggle.className = "spar-log-toggle"
  logToggle.type = "button"
  logToggle.textContent = "Battle log"
  logToggle.setAttribute("aria-expanded", "false")
  const log = document.createElement("div")
  log.className = "spar-log"
  log.hidden = true
  logBox.append(logToggle, log)

  const close = document.createElement("button")
  close.className = "spar-close kit-chip is-accent"
  close.type = "button"
  close.textContent = "Back to the ranch"
  close.style.display = "none"

  // Always-available exit on the pre-fight panel: a compact X chip pinned
  // to the panel's top-right corner. Hiding the panel (battle start)
  // hides it with the rest of the panel contents.
  const panelClose = document.createElement("button")
  panelClose.className = "spar-panel-close kit-chip is-dim"
  panelClose.type = "button"
  panelClose.setAttribute("aria-label", "Close sparring")
  panelClose.innerHTML = icons.close

  panel.append(
    panelClose,
    heading,
    intro,
    rivalRow,
    rivalDetail,
    progress,
    cards,
    loadoutRow,
    tactics,
    rules,
    startFooter,
  )
  overlay.append(panel)

  // Fight chrome (Phase D broadcast rework): while the panel is hidden the
  // arena plays full-bleed and these chips are the only controls left.
  const chips = document.createElement("div")
  chips.className = "spar-chips"
  chips.style.display = "none"
  chips.append(pauseButton, fastButton, replayButton, logBox, close)
  overlay.append(chips)
  root.append(overlay)

  return {
    sparButton,
    sparState,
    overlay,
    panel,
    heading,
    intro,
    rivalName,
    rivalCrest,
    rivalDetail,
    progress,
    ownedCard,
    rivalCard,
    loadoutRow,
    kitStrip,
    kitHint,
    resetPill,
    tactics,
    doctrineButtons,
    fastButton,
    replayButton,
    pauseButton,
    logBox,
    logToggle,
    log,
    close,
    panelClose,
    chips,
    ruleButtons,
    startFooter,
    startSummary,
    startButton,
    syncStartFooter: refreshStartFooter,
    launch: seam.launch,
    armed: seam.armed,
    rule: seam.rule,
  }
}

/**
 * The spar opens on an existing #app root, so the modal background must be
 * read at open time: every other app child is inert while the dialog shows.
 */
export function sparModalBackground(
  root: HTMLElement,
  overlay: HTMLElement,
): HTMLElement[] {
  return Array.from(root.children).filter(
    (child): child is HTMLElement => child !== overlay,
  )
}
