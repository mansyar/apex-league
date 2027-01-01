import {
  type CareResult,
  canGraduate,
  careAction,
  type GameState,
  type TrainingProgram,
} from "@apex/sim"
import { replay } from "../ui/kit"
import {
  dockHeadTraining,
  hatchDayStatusLine,
  REJECTION_COPY,
  stageLabel,
} from "./copy"
import { careButtonAriaLabel, trainButtonAriaLabel } from "./copy-care"
import {
  AP_COST_LINE,
  type CommandDockRefs,
  type TrainButtonState,
  trainButtonState,
} from "./dock"
import { conditionDelta, paintLineage, statCell } from "./plates"
import {
  paintBranchBadge,
  paintCrest,
  paintFormChip,
  speciesKickerText,
} from "./plates-creature"
import { paintScoreBug, type ScoreBugPaint } from "./plates-score"
import { programRows, rovingRow } from "./programs"
import { capturePrefChips } from "./settings"
import type { HudHints, HudShell } from "./types"

/**
 * Paint one care button's availability from the sim's dry-run `careAction`
 * result. Uses `aria-disabled="true"` (not native `disabled`) so touch, mouse,
 * and keyboard activations reach the whisper guard while preserving the
 * tooltip `dataset.reason` and WCAG 2.5.3 accessible label.
 */
export function paintCareControl(
  entry: Pick<CommandDockRefs["actionButtons"][number], "button" | "label">,
  result: CareResult,
): void {
  entry.button.disabled = false
  if (result.ok) {
    entry.button.removeAttribute("aria-disabled")
    entry.button.classList.remove("is-disabled")
    delete entry.button.dataset.reason
    entry.button.setAttribute(
      "aria-label",
      careButtonAriaLabel(entry.label, AP_COST_LINE),
    )
    return
  }
  const reason = REJECTION_COPY[result.reason]
  entry.button.setAttribute("aria-disabled", "true")
  entry.button.classList.add("is-disabled")
  entry.button.dataset.reason = reason
  entry.button.setAttribute(
    "aria-label",
    careButtonAriaLabel(entry.label, AP_COST_LINE, reason),
  )
}

/**
 * Paint one train-button state into the ribbon: the visible label, its
 * accessible name, the AP badge, and `aria-disabled` availability. The update
 * pass and the dock test drive this same paint, so the rendered name is what
 * is asserted.
 */
export function paintTrainControl(
  refs: Pick<CommandDockRefs, "trainButton" | "trainName" | "trainCost">,
  train: TrainButtonState,
): void {
  refs.trainButton.disabled = false
  refs.trainButton.classList.toggle("is-disabled", train.disabled)
  if (train.disabled) {
    refs.trainButton.setAttribute("aria-disabled", "true")
  } else {
    refs.trainButton.removeAttribute("aria-disabled")
  }
  if (train.reason === null) {
    delete refs.trainButton.dataset.reason
  } else {
    refs.trainButton.dataset.reason = train.reason
  }
  // The visible name drops the "Training: " prefix the accessible label keeps
  // (WCAG 2.5.3: the name still contains the visible program label).
  const visible = train.label.startsWith("Training: ")
    ? train.label.slice("Training: ".length)
    : train.label
  if (refs.trainName) refs.trainName.textContent = visible
  // The accessible name is written with the visible label, so it always
  // contains what the button says (WCAG 2.5.3) and still names the action.
  refs.trainButton.setAttribute(
    "aria-label",
    trainButtonAriaLabel(train.label, train.reason),
  )
  if (refs.trainCost) {
    refs.trainCost.textContent = train.cost ?? ""
    refs.trainCost.style.display = train.cost === null ? "none" : ""
  }
  refs.trainButton.classList.toggle("is-focus", train.focus)
}

/**
 * The HUD's update pass: one routine paint of the current state into the
 * identity, day/AP meter, folio and ribbon `shell` built. The one-update
 * bookkeeping (the AP spend flash, the climb announcement, the remembered
 * training focus) lives in this closure, and the onboarding callout is
 * `hints`' business — a dismissal still persists through the sim.
 */
export function createHudUpdate(
  shell: HudShell,
  hints: HudHints,
): (state: GameState) => void {
  const { view, refs } = shell
  const { scoreBug, creaturePlate, dock, settings, lineage, creatureDetail } =
    refs
  const {
    root: folio,
    speciesKicker,
    creatureName,
    stageTab,
    formChip,
    branchBadge,
    crestEl,
    renameButton,
    statCells,
    bars,
    statusTicker,
  } = creaturePlate
  const {
    root: dockPlate,
    partnerSegment,
    partnerCrest,
    partnerMeta,
    partnerName,
    dockRow,
    actionButtons,
    dockTrain,
    pickerRows,
    advanceLabel,
    dockGraduate,
    graduateChip,
    dockHeadMeta,
  } = dock
  const { motionChip, cameraChip, soundChip } = settings

  let lastProgram: TrainingProgram | null = null
  // Score-bug paint state: the AP flash, climb handoff, and pip list the
  // score owner module (hud/plates-score) carries between paints.
  const scorePaint: ScoreBugPaint = {
    prevAp: null,
    prevLadder: null,
    climbLine: null,
    apPips: scoreBug.apMeter.pips,
  }

  return (state: GameState): void => {
    view.current = state
    // Day/AP sun-path paints through its owner module (hud/plates-score);
    // the climb handoff banks onto the shared paint state for the status
    // line to consume below.
    paintScoreBug(scoreBug, advanceLabel, state, scorePaint)

    const creature = state.creature
    if (!creature) {
      // Pre-starter: the day/AP meter, identity-less rail and settings remain.
      folio.style.display = "none"
      partnerSegment.style.display = "none"
      dockRow.style.display = "none"
      dockTrain.style.display = "none"
      dockGraduate.hidden = true
      dockHeadMeta.textContent = ""
      lineage.root.style.display = "none"
      statusTicker.say("")
      capturePrefChips({ motionChip, cameraChip, soundChip }, state.settings)
      settings.setVolumes({
        music: state.settings.musicVolume,
        sfx: state.settings.sfxVolume,
      })
      return
    }
    capturePrefChips({ motionChip, cameraChip, soundChip }, state.settings)
    settings.setVolumes({
      music: state.settings.musicVolume,
      sfx: state.settings.sfxVolume,
    })
    folio.style.display = ""
    partnerSegment.style.display = ""
    dockRow.style.display = ""
    dockTrain.style.display = ""
    lineage.root.style.display = ""

    // Legacy (v10): the identity plate mirrors the bloodline, and the
    // graduation entry appears only when the sim says the champion is eligible.
    paintLineage(lineage, state, view.lineageOpen)
    const gradVerdict = canGraduate(state)
    dockGraduate.hidden = !gradVerdict.eligible
    graduateChip.disabled = !gradVerdict.eligible

    // The creature carries its own identity (the species catalog is only
    // for starter cards). FR-6: a drifted partner paints a dual crest.
    paintCrest(crestEl, creature.element, creature.affinity)
    paintCrest(partnerCrest, creature.element, creature.affinity)
    creatureName.textContent = creature.name
    partnerName.textContent = creature.name
    speciesKicker.textContent = speciesKickerText(creature)
    partnerMeta.textContent = `Partner · Mood ${creature.conditions.mood}`
    partnerSegment.setAttribute(
      "aria-label",
      `Partner folio — ${creature.name}, mood ${creature.conditions.mood}`,
    )
    // Rename is a day-phase affordance; mid-cup the pencil hides and an
    // open editor folds away (the sim would reject anyway).
    renameButton.style.display = state.phase === "cup" ? "none" : ""
    if (view.renaming && state.phase === "cup") shell.closeRename()

    // Onboarding callout: the first unseen hint whose moment is now.
    // Dismissal persists through the sim, so a hint never asks twice.
    hints.sync(state)
    stageTab.textContent = stageLabel(creature.stage)
    stageTab.className = "kit-badge"
    // Form chip: the tier word in text, the ATK consequence in its title.
    paintFormChip(formChip, creature)
    // Branch badge (FR-10): the earned form's label, hidden until the first
    // gate has resolved. Hue reinforces the label, never replaces it.
    paintBranchBadge(branchBadge, creature)

    // Stat row: name, total (rolled base + trained), bonus when above 0.
    for (const cell of statCells) {
      const { total, bonus } = statCell(creature, cell.key)
      cell.total.textContent = String(total)
      cell.bonus.textContent = bonus
    }

    // Train control: disabled only when nothing is possible. Its label names
    // the assigned program, and its AP badge drops once a program is set —
    // a same-day re-point is free, so the button must not imply a cost.
    paintTrainControl(dock, trainButtonState(creature, state.actionPoints))
    // The inline line carries the state even when the AP badge is gone: a
    // same-day re-point reads "Free re-point", a block reads its reason.
    dockHeadMeta.textContent = dockHeadTraining(creature.trainingProgram)

    // Program rows: the tradeoff in plain words, tonight's projection (or
    // the reason it will not pay), and the assigned check as text plus
    // `aria-checked` — never colour alone.
    const rows = programRows(creature)
    const rove = rovingRow(rows)
    dockPlate.dataset.picking = view.pickerOpen ? "true" : "false"
    for (const [index, row] of rows.entries()) {
      const ref = pickerRows.find((entry) => entry.id === row.id)
      if (!ref) continue
      ref.name.textContent = row.label
      ref.tradeoff.textContent = row.tradeoff
      ref.note.textContent = row.tonight
      ref.assigned.hidden = !row.assigned
      ref.button.disabled = row.disabled
      ref.button.classList.toggle("is-disabled", row.disabled)
      ref.button.classList.toggle("is-capped", row.capped)
      ref.button.classList.toggle("is-focus", row.assigned)
      ref.button.setAttribute("aria-checked", row.assigned ? "true" : "false")
      ref.button.tabIndex = index === rove ? 0 : -1
    }

    for (const bar of bars) {
      const v = creature.conditions[bar.key]
      bar.handle.set(v, 100)
      const { text } = conditionDelta(bar.prev, v)
      if (text !== null) {
        replay(bar.handle.fill, "is-flashing")
        bar.delta.textContent = text
        bar.delta.style.display = ""
        replay(bar.delta, "chip-pop")
      } else {
        bar.delta.style.display = "none"
      }
      bar.prev = v
      bar.handle.fill.classList.toggle("is-low", v <= 25)
    }
    // A ladder promotion outranks routine chatter for one update —
    // consumed here so the next routine line resumes the chain. (The
    // ticker holds its last line until the next update, so the promotion
    // stays visible after the cup overlay closes.)
    const climb = scorePaint.climbLine
    scorePaint.climbLine = null
    // FR-6: on a drifted hatch day the drift statement leads this pass —
    // element-independent, so flavor can never bury it. The graduation
    // announcement then composes the send-off and the drift beat.
    const line = hatchDayStatusLine(creature, state, lastProgram, climb)
    statusTicker.say(line)

    // Disabled states come from the sim itself — a dry-run careAction is
    // the single source of truth for why an action can't happen. Blocked
    // buttons stay aria-disabled so taps whisper the rejection reason.
    for (const entry of actionButtons) {
      paintCareControl(entry, careAction(state, entry.action))
    }

    // Remember the program across Advance Day so the morning result can
    // name the stat it sharpened.
    if (creature.trainingProgram) lastProgram = creature.trainingProgram

    // An open detail modal repaints its Growth section from this commit, so
    // a gate unlocked by the settlement lands without a reopen (FR-7).
    creatureDetail.sync(state)
  }
}
