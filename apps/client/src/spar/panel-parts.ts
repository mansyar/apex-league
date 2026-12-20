/**
 * The spar screen build (spar_modules split, Espresso Trailkeeper Phase 4):
 * the chip, the sheet (head, two-column body and sticky footer) and the fight
 * chrome. The behaviour (session wiring, the fight and the open/close path)
 * stays in spar.ts; this module is the DOM builder. Re-exported by panel.ts.
 */

import type { DoctrineId, RuleId } from "@apex/sim"
import { RULE_IDS, RULE_LABELS } from "@apex/sim"
import {
  buildChoiceRow,
  buildDoctrineRow,
  type ChoiceButton,
} from "../battleUI"
import { REJECTION_COPY } from "../hud/copy"
import { icons } from "../ui/icons"
import { chipButton, crest } from "../ui/kit"
import { DOCTRINE_LABELS, DOCTRINE_PREVIEWS } from "./copy"
import { buildFightChrome } from "./panel-chrome"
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

/** Small helper for the sheet's static titles and copy lines. */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/** One titled Espresso panel card. */
function sparCard(
  title: string,
  note = "",
): {
  card: HTMLElement
  body: HTMLElement
} {
  const card = el("section", "spar-card-panel")
  const head = el("div", "spar-panel-head")
  head.append(el("h3", "spar-panel-title", title))
  if (note !== "") head.append(el("span", "spar-panel-note", note))
  const body = el("div", "spar-card-body")
  card.append(head, body)
  return { card, body }
}

/** Build the spar's DOM and hand back its writable surfaces. */
export function buildSparPanel(
  root: HTMLElement,
  seam: SparSetupSeam,
): SparPanelSetupRefs {
  // Top-right spar chip: its own control, separate from the care cluster.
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

  // Center overlay sheet, hidden until the whistle. It is a labelled dialog
  // from birth; the shared modal helper owns the `is-hidden` fold from here.
  const overlay = document.createElement("div")
  overlay.className = "spar-overlay is-hidden"
  overlay.setAttribute("role", "dialog")
  overlay.setAttribute("aria-modal", "true")

  const panel = el("div", "spar-panel kit-plate")

  const headingId = "spar-heading"
  const head = el("div", "spar-head")
  const heading = el("h2", "spar-heading", "Sparring")
  heading.setAttribute("id", headingId)
  overlay.setAttribute("aria-labelledby", headingId)
  const kicker = el("div", "spar-kicker")
  kicker.append(el("span", "spar-kicker-label", "Spar"))
  kicker.append(el("span", "spar-kicker-chip", "Free match · no AP"))
  const sub = el(
    "p",
    "spar-sub",
    "Tune your kit and approach before the bout. Nothing carries over to the cup ladder.",
  )
  const headCopy = el("div", "spar-head-copy")
  headCopy.append(kicker, heading, sub)
  // Always-available exit on the pre-fight panel: a compact X icon button
  // pinned to the sheet's top-right corner.
  const panelClose = el("button", "spar-panel-close kit-chip is-dim")
  panelClose.type = "button"
  panelClose.setAttribute("aria-label", "Close sparring")
  panelClose.innerHTML = icons.close
  head.append(headCopy, panelClose)

  const intro = el("div", "spar-intro")

  const body = el("div", "spar-body")
  const grid = el("div", "spar-grid")
  const leftCol = el("div", "spar-col spar-col-left")
  const rightCol = el("div", "spar-col spar-col-right")

  // The rival panel: crest/name, detail line, scouting readout.
  const rivalPanel = sparCard("The rival")
  const rivalRow = el("div", "spar-rival")
  const rivalCrest = crest("fire")
  rivalCrest.classList.add("spar-rival-crest")
  const rivalName = el("span", "spar-rival-name")
  rivalRow.append(rivalCrest, rivalName)
  const rivalDetail = el("div", "spar-detail")
  const rivalCard = el("div", "spar-card")
  rivalPanel.body.append(rivalRow, rivalDetail, rivalCard)

  // Your partner panel: name, stats, form line.
  const ownedPanel = sparCard("Your partner")
  const ownedCard = el("div", "spar-card")
  ownedPanel.body.append(ownedCard)

  // Your kit panel: gate progress, kit picker, reset.
  const kitPanel = sparCard("Your kit")
  const progress = el("div", "spar-progress")
  const loadoutRow = el("div", "spar-loadout-row")
  const loadoutLabel = el("span", "spar-loadout-label", "Moves")
  const kitStrip = el("div", "spar-kit")
  const kitHint = el("span", "spar-loadout-hint")
  const resetPill = el("button", "spar-kit-reset", "Reset kit")
  resetPill.type = "button"
  loadoutRow.append(loadoutLabel, kitStrip, resetPill, kitHint)
  kitPanel.body.append(progress, loadoutRow)
  leftCol.append(rivalPanel.card, ownedPanel.card, kitPanel.card)

  // Doctrine cards (four positioning plans, Press armed by default).
  const doctrinePanel = sparCard("Doctrine", "How your partner fights")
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
  doctrinePanel.body.append(tactics)

  // The coach's note (FR-13): exactly one rule, or none. The row is a plain
  // selector; the note itself is read by the sim's controller on every
  // cadence, and the HUD names it on the plate when it fires.
  const notePanel = sparCard("Coach's note", "Optional rule")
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
  notePanel.body.append(rules)
  rightCol.append(doctrinePanel.card, notePanel.card)

  grid.append(leftCol, rightCol)
  body.append(grid)

  // Sticky Start footer: a plain summary of the armed tactic and the active
  // note, plus the only control that launches a bout. Row picks arm only, so
  // the summary is re-named from the seam's live reads on every tap.
  const startSummary = el("span", "spar-start-summary")
  const startButton = el(
    "button",
    "spar-start kit-chip is-accent",
    "Start bout",
  )
  startButton.type = "button"
  startButton.addEventListener("click", () => seam.launch())
  const startFooter = el("div", "spar-start-footer")
  startFooter.append(startSummary, startButton)

  const refreshStartFooter = (): void => {
    const rule = seam.rule()
    startSummary.textContent = `${DOCTRINE_LABELS[seam.armed()]} · ${
      rule === null ? "No note" : RULE_LABELS[rule]
    }`
  }
  refreshStartFooter()

  const {
    fastButton,
    pauseButton,
    replayButton,
    logBox,
    logToggle,
    log,
    close,
    chips,
  } = buildFightChrome()

  panel.append(head, intro, body, startFooter)
  overlay.append(panel, chips)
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
