import {
  CARE_AP_COST,
  type CareAction,
  type CareResult,
  type GameState,
  type TrainingProgram,
} from "@apex/sim"
import { RETIRE_VERB } from "../graduation/copy"
import { icons } from "../ui/icons"
import { button, crest } from "../ui/kit"
import { REJECTION_COPY, trainButtonLabel } from "./copy"
import { shellIcons } from "./icons"
import type { PickerRowRefs } from "./picker"
import { buildTrainingPicker } from "./picker"
import { allPrimariesCapped } from "./programs"

export type { PickerRowRefs } from "./picker"

/** Care actions in ribbon order, with their coach labels and glyphs. */
const ACTIONS: Array<{ action: CareAction; label: string; glyph: string }> = [
  { action: "feed", label: "Feed", glyph: icons.feed },
  { action: "rest", label: "Rest", glyph: icons.rest },
  { action: "treat", label: "Treat", glyph: icons.treat },
  { action: "play", label: "Play", glyph: icons.play },
]

/** The AP cost line shared by care and training, so the badge and the inline
 * read can never disagree. */
const AP_COST_LINE = `${CARE_AP_COST} AP`

/**
 * A care button's visible read from its sim dry-run (FR-1): its state, cost,
 * and — when blocked — the reason, all in one line of text. The reason is the
 * same coach copy the tooltip uses; the line makes it readable on touch.
 */
export function careButtonLine(result: CareResult): string {
  if (result.ok) return `Ready · ${AP_COST_LINE}`
  return `Unavailable · ${AP_COST_LINE} · ${REJECTION_COPY[result.reason]}`
}

/** Why the train control is available or closed, as pure data. */
export interface TrainButtonState {
  disabled: boolean
  /** Tooltip reason when disabled (kit tooltip), null when enabled. */
  reason: string | null
  /** The button's own label: it names the assigned program. */
  label: string
  /** The AP badge, or null once a program is set — a re-point is free. */
  cost: string | null
  focus: boolean
  /** The same state, cost and reason as visible inline text (FR-2). */
  line: string
}

/**
 * Train-button availability: disabled only when nothing is possible. An
 * assigned program keeps it enabled at 0 AP, because a same-day swap is free,
 * and the AP badge drops away in the same breath so the button never implies
 * a second cost.
 */
export function trainButtonState(
  creature: NonNullable<GameState["creature"]>,
  actionPoints: number,
): TrainButtonState {
  const program = creature.trainingProgram
  const focus = program !== null
  const label = trainButtonLabel(program)
  if (allPrimariesCapped(creature)) {
    return {
      disabled: true,
      reason: "Nothing left to train for now.",
      label,
      cost: null,
      focus,
      line: `Unavailable · ${AP_COST_LINE} · Nothing left to train for now.`,
    }
  }
  if (actionPoints === 0 && !program) {
    return {
      disabled: true,
      reason: REJECTION_COPY["no-ap"],
      label,
      cost: null,
      focus,
      line: `Unavailable · ${AP_COST_LINE} · ${REJECTION_COPY["no-ap"]}`,
    }
  }
  return {
    disabled: false,
    reason: null,
    label,
    cost: program === null ? AP_COST_LINE : null,
    focus,
    line:
      program === null ? `Ready · ${AP_COST_LINE}` : "Ready · Free re-point",
  }
}

/** The Compass Ribbon's elements the daily update writes into. */
export interface CommandDockRefs {
  root: HTMLElement
  /** The ribbon partner plate: toggles the partner folio. */
  partnerSegment: HTMLButtonElement
  partnerCrest: HTMLElement
  partnerMeta: HTMLElement
  partnerName: HTMLElement
  /** The care action row (hidden before a partner exists). */
  dockRow: HTMLElement
  actionButtons: Array<{
    button: HTMLButtonElement
    action: CareAction
    /** The visible state/cost/reason line under the label. */
    state: HTMLElement
  }>
  /** The train control (the element hidden before a partner exists). */
  dockTrain: HTMLElement
  trainButton: HTMLButtonElement
  trainName: HTMLElement | null
  trainCost: HTMLElement | null
  /** The train button's visible state/cost/reason line. */
  trainState: HTMLElement
  /** Screen-reader program meta (kept for the dock's existing contract). */
  dockHeadMeta: HTMLElement
  picker: HTMLElement
  pickerRows: PickerRowRefs[]
  advance: HTMLButtonElement
  advanceLabel: HTMLElement | null
  /** Graduation send-off container + chip (shown only when eligible). */
  dockGraduate: HTMLElement
  graduateChip: HTMLButtonElement
}

/** The always-visible second line a care button uses for its state and cost. */
function buttonStateLine(): HTMLElement {
  const line = document.createElement("span")
  line.className = "kit-button-state"
  return line
}

/**
 * The unified bottom Compass Ribbon (Espresso): partner plate, care actions,
 * tonight's training summary, graduation entry, the inline program picker
 * and the Advance Day CTA, in that frozen order. Care/pick clicks call the
 * given handlers; partner/folio, picker keyboard rules and focus belong to
 * the shell.
 */
export function buildCommandDock(handlers: {
  onCare: (action: CareAction) => void
  /** A program picked from the inline picker (re-picking the set one clears). */
  onTrain: (program: TrainingProgram) => void
  /** Escape inside the picker: leave it, keep the ribbon in place. */
  onClosePicker: () => void
  onAdvanceDay: () => void
  /** Open the graduation send-off confirm (legacy track). */
  onGraduate: () => void
}): CommandDockRefs {
  const root = document.createElement("div")
  root.className = "compass-ribbon ribbon"

  const partnerSegment = document.createElement("button")
  partnerSegment.className = "pet-segment creature-head"
  partnerSegment.type = "button"
  partnerSegment.title = "Partner folio"
  partnerSegment.setAttribute("aria-expanded", "false")
  partnerSegment.setAttribute("aria-controls", "partner-folio")
  const partnerCrest = crest("fire")
  partnerCrest.classList.add("pet-flame")
  const partnerCopy = document.createElement("span")
  partnerCopy.className = "pet-copy"
  const partnerMeta = document.createElement("span")
  partnerMeta.className = "pet-kicker"
  partnerMeta.textContent = "Partner"
  const partnerName = document.createElement("span")
  partnerName.className = "pet-name"
  partnerCopy.append(partnerMeta, partnerName)
  const partnerChev = document.createElement("span")
  partnerChev.className = "pet-chevron"
  partnerChev.innerHTML = icons.chevron
  partnerSegment.append(partnerCrest, partnerCopy, partnerChev)

  const ribbonRule = document.createElement("span")
  ribbonRule.className = "ribbon-rule"
  ribbonRule.setAttribute("aria-hidden", "true")

  const dockRow = document.createElement("div")
  dockRow.className = "care-group ribbon-care"
  dockRow.setAttribute("role", "group")
  dockRow.setAttribute("aria-label", "Care actions")
  const actionButtons = ACTIONS.map(({ action, label, glyph }) => {
    const btn = button({
      label,
      glyph,
      cost: AP_COST_LINE,
      onClick: () => handlers.onCare(action),
    })
    btn.classList.add("care-btn")
    const state = buttonStateLine()
    btn.append(state)
    dockRow.append(btn)
    return { button: btn, action, state }
  })

  // The train control: kicker, program name, state/cost/reason line and the
  // inline picker popover. Opening the picker spends nothing.
  const trainButton = document.createElement("button")
  trainButton.type = "button"
  trainButton.className = "train-btn ribbon-train kit-button"
  trainButton.setAttribute("aria-expanded", "false")
  trainButton.setAttribute("aria-controls", "training-picker")
  const trainMark = document.createElement("span")
  trainMark.className = "train-mark kit-button-glyph"
  trainMark.innerHTML = icons.train
  const trainCopy = document.createElement("span")
  trainCopy.className = "train-copy"
  const trainKicker = document.createElement("span")
  trainKicker.className = "train-kicker"
  trainKicker.textContent = "Tonight's training"
  const trainName = document.createElement("span")
  trainName.className = "train-name kit-button-name"
  trainName.textContent = trainButtonLabel(null)
  const trainCost = document.createElement("span")
  trainCost.className = "kit-button-cost"
  trainCost.textContent = AP_COST_LINE
  const trainState = buttonStateLine()
  trainState.classList.add("train-state")
  trainCopy.append(trainKicker, trainName, trainCost, trainState)
  trainButton.append(trainMark, trainCopy)

  const dockHeadMeta = document.createElement("span")
  dockHeadMeta.className = "dock-head-meta kit-sr-only"
  const dockTrain = trainButton

  const dockGraduate = document.createElement("div")
  dockGraduate.className = "dock-graduate"
  dockGraduate.hidden = true
  const graduateChip = button({
    label: RETIRE_VERB,
    tag: "",
    onClick: () => handlers.onGraduate(),
  })
  dockGraduate.append(graduateChip)

  const { root: picker, rows: pickerRows } = buildTrainingPicker({
    onTrain: handlers.onTrain,
    onClosePicker: handlers.onClosePicker,
  })

  const advance = document.createElement("button")
  advance.type = "button"
  advance.className = "advance-btn kit-cta"
  advance.setAttribute("aria-label", "Advance Day")
  advance.addEventListener("click", handlers.onAdvanceDay)
  const advanceIcon = document.createElement("span")
  advanceIcon.className = "advance-icon"
  advanceIcon.innerHTML = shellIcons.sun
  const advanceCopy = document.createElement("span")
  advanceCopy.className = "advance-copy"
  const advanceSmall = document.createElement("small")
  advanceSmall.textContent = "Let the day settle"
  const advanceLabel = document.createElement("strong")
  advanceLabel.className = "kit-cta-label"
  advanceLabel.textContent = "Advance Day"
  advanceCopy.append(advanceSmall, advanceLabel)
  advance.append(advanceIcon, advanceCopy)

  root.append(
    partnerSegment,
    ribbonRule,
    dockRow,
    dockTrain,
    dockGraduate,
    advance,
    picker,
    dockHeadMeta,
  )
  return {
    root,
    partnerSegment,
    partnerCrest,
    partnerMeta,
    partnerName,
    dockRow,
    actionButtons,
    dockTrain,
    trainButton,
    trainName,
    trainCost,
    trainState,
    dockHeadMeta,
    picker,
    pickerRows,
    advance,
    advanceLabel,
    dockGraduate,
    graduateChip,
  }
}
