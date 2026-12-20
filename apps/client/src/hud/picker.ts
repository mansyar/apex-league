import { TRAINING_PROGRAMS, type TrainingProgram } from "@apex/sim"
import { programTradeoff } from "./copy-care"
import { nextRowIndex } from "./programs"

/** One picker row's elements, in catalog order. */
export interface PickerRowRefs {
  button: HTMLButtonElement
  name: HTMLElement
  tradeoff: HTMLElement
  blurb: HTMLElement
  note: HTMLElement
  assigned: HTMLElement
  id: TrainingProgram
}

/** The training-picker popover and its four program radios. */
export interface TrainingPickerRefs {
  root: HTMLElement
  rows: PickerRowRefs[]
}

/** One picker row: name + assigned marker, tradeoff, blurb, tonight's line. */
function pickerRow(
  id: TrainingProgram,
  onPick: (program: TrainingProgram) => void,
): PickerRowRefs {
  const program = TRAINING_PROGRAMS.find((entry) => entry.id === id)
  const entry = document.createElement("button")
  entry.className = "program train-entry"
  entry.type = "button"
  entry.setAttribute("role", "radio")
  entry.setAttribute("aria-checked", "false")
  entry.tabIndex = -1
  entry.dataset.program = id
  if (program) entry.title = program.blurb
  const head = document.createElement("span")
  head.className = "train-entry-head"
  const name = document.createElement("span")
  name.className = "train-entry-name"
  const assigned = document.createElement("span")
  assigned.className = "train-assigned"
  assigned.textContent = "Assigned"
  assigned.hidden = true
  head.append(name, assigned)
  const tradeoff = document.createElement("span")
  tradeoff.className = "train-tradeoff"
  tradeoff.textContent = programTradeoff(id)
  // The catalog blurb reads inline (FR-16): the tradeoff says the numbers,
  // and this says the character — nothing key lives only in the tooltip.
  const blurb = document.createElement("span")
  blurb.className = "train-blurb"
  if (program) {
    entry.title = program.blurb
    blurb.textContent = program.blurb
  }
  const note = document.createElement("span")
  note.className = "train-note"
  entry.append(head, tradeoff, blurb, note)
  entry.addEventListener("click", () => onPick(id))
  return { button: entry, name, tradeoff, blurb, note, assigned, id }
}

/**
 * The Compass Ribbon's training popover: title, four catalog rows and the
 * roving-tabindex keyboard rules (arrows, Home/End, Escape returns control
 * to the ribbon trigger).
 */
export function buildTrainingPicker(handlers: {
  onTrain: (program: TrainingProgram) => void
  onClosePicker: () => void
}): TrainingPickerRefs {
  const root = document.createElement("div")
  root.className = "picker train-picker"
  root.id = "training-picker"
  root.style.display = "none"
  root.setAttribute("role", "radiogroup")
  root.setAttribute("aria-label", "Training program")

  const title = document.createElement("h3")
  title.className = "picker-title"
  title.textContent = "Tonight's training"
  const hint = document.createElement("span")
  hint.textContent = "Choose one"
  title.append(hint)

  const rows = TRAINING_PROGRAMS.map(({ id }) =>
    pickerRow(id, handlers.onTrain),
  )
  root.append(title, ...rows.map((row) => row.button))

  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault()
      handlers.onClosePicker()
      return
    }
    const buttons = rows.map((row) => row.button)
    let next = -1
    if (event.key === "Home")
      next = rows.findIndex((row) => !row.button.disabled)
    else if (event.key === "End") {
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        const row = rows[i]
        if (row && !row.button.disabled) {
          next = i
          break
        }
      }
    } else {
      const delta =
        event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0
      if (delta === 0) return
      const from = buttons.indexOf(document.activeElement as HTMLButtonElement)
      next = nextRowIndex(
        rows.map((row) => ({ disabled: row.button.disabled })),
        from,
        delta,
      )
    }
    if (next < 0) return
    event.preventDefault()
    for (const btn of buttons) btn.tabIndex = -1
    const target = buttons[next]
    if (!target) return
    target.tabIndex = 0
    target.focus()
  })

  return { root, rows }
}
