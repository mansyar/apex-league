/**
 * The Stable modal's DOM (stable & partner reserve FR-9), rebuilt in the
 * Espresso sheet layout: header (kicker/title/intro), waiting-pet rows with
 * the rename pencil and the bring-forward swap, the empty state, the refusal
 * note and the footer close. The decisions live in `./stable-copy.ts`; the
 * swap itself is the sim's (`bringToRanch`) via the handlers passed in.
 */

import type { GameState, RenameStableResult, StableReason } from "@apex/sim"
import { paintCrest } from "../hud/plates-creature"
import { buildStableRename } from "../stable-rename"
import { badge, crest, emptyState } from "../ui/kit"
import { closeModal, modalBackground, openModal } from "../ui/modal"
import { sheetFoot, sheetHead } from "./sheet"
import {
  STABLE_ACTION_LABEL,
  STABLE_EMPTY_COPY,
  STABLE_EMPTY_HINT,
  STABLE_INTRO,
  type StablePetRow,
  stableActionAriaLabel,
  stableRefusalCopy,
  stableRows,
} from "./stable-copy"

export interface StableModal {
  /** The modal root — append it to the HUD root once. Starts hidden. */
  root: HTMLElement
  /** Render from current state and show the stable. */
  open: (state: GameState) => void
  /** Hide the stable and hand focus back to whoever opened it. */
  close: () => void
}

export interface StableModalOptions {
  /**
   * Hand the ranch to a stashed pet. Returns the refusal reason, or null
   * when the swap went through.
   */
  onBringToRanch: (creatureId: string) => StableReason | null
  /**
   * Rename a pet waiting in the stable (the spec's edge case: the name
   * travels with the pet). The sim decides the name and the app commits it;
   * the modal repaints from the state that comes back.
   */
  onRename: (creatureId: string, name: string) => RenameStableResult
  /** The swap went through: the shell puts the keyboard back on the plate. */
  onSwapped: () => void
}

/** Build the stable modal: every waiting pet and its bring-forward swap. */
export function buildStableModal(options: StableModalOptions): StableModal {
  const root = document.createElement("div")
  root.className = "kit-modal stable-modal"
  root.classList.add("is-hidden")
  root.setAttribute("role", "dialog")
  root.setAttribute("aria-modal", "true")
  root.setAttribute("aria-label", "Stable")

  const box = document.createElement("div")
  box.className = "kit-plate kit-modal-box stable-box"

  const header = sheetHead({
    kicker: "Ranch",
    title: "Stable",
    headClass: "stable-head",
    subClass: "stable-intro sheet-sub",
  })
  header.sub.textContent = STABLE_INTRO
  header.head.append(badge("Waiting pets", "accent"))

  const list = document.createElement("div")
  list.className = "stable-list"

  const empty = emptyState(STABLE_EMPTY_COPY, {
    eyebrow: "Stable open",
    hint: STABLE_EMPTY_HINT,
    className: "stable-empty",
  })

  // A refused swap is coaching, not silence.
  const note = document.createElement("p")
  note.className = "stable-note"
  note.setAttribute("role", "status")
  note.textContent = ""

  const foot = sheetFoot()
  const close = document.createElement("button")
  close.className = "kit-button"
  close.type = "button"
  close.textContent = "Back to the ranch"
  foot.actions.append(close)

  box.append(header.head, list, empty, note, foot.foot)
  root.append(box)

  /** The swap button of the first row of the last paint. */
  let firstAction: HTMLButtonElement | null = null

  /** One waiting pet: crest, name, species, stage, age, the rename, the swap. */
  const petRow = (
    row: StablePetRow,
  ): { item: HTMLElement; action: HTMLButtonElement } => {
    const item = document.createElement("div")
    item.className = "stable-pet"

    const crestEl = crest(row.element)
    paintCrest(crestEl, row.element, row.affinity)

    const body = document.createElement("div")
    body.className = "stable-pet-body"
    // The name and the pencil that renames it share one line.
    const rename = buildStableRename({
      name: row.name,
      creatureId: row.id,
      onRename: options.onRename,
      onRefusal: (copy) => {
        note.textContent = copy
      },
      onRenamed: (state) => {
        paint(state)
        firstAction?.focus()
      },
    })
    const meta = document.createElement("span")
    meta.className = "stable-pet-meta"
    // The species only appears when the pet's own name does not already say
    // it — the row never repeats itself.
    if (row.species) {
      const species = document.createElement("span")
      species.className = "stable-pet-species"
      species.textContent = row.species
      meta.append(species)
    }
    const stage = document.createElement("span")
    stage.className = "stable-pet-stage"
    stage.textContent = row.stage
    const age = document.createElement("span")
    age.className = "stable-pet-age"
    age.textContent = row.age
    meta.append(stage, age)
    body.append(rename.row, meta)

    const action = document.createElement("button")
    action.className = "kit-button stable-pet-action"
    action.type = "button"
    action.textContent = STABLE_ACTION_LABEL
    // The visible label stays short; the accessible name says which pet.
    action.setAttribute("aria-label", stableActionAriaLabel(row.name))
    action.addEventListener("click", () => bring(row.id))

    item.append(crestEl, body, action)
    return { item, action }
  }

  /** Repaint the list from the state: the stable's contents can change. */
  const paint = (state: GameState): void => {
    const rows = stableRows(state)
    const built = rows.map((row) => petRow(row))
    firstAction = built[0]?.action ?? null
    list.replaceChildren(...built.map((row) => row.item))
    empty.hidden = rows.length > 0
    note.textContent = ""
    foot.micro.textContent =
      rows.length === 0
        ? ""
        : `${rows.length} partner${rows.length === 1 ? "" : "s"} waiting`
  }

  // Open/close, trap, scrim, Escape, return-focus and isolation: ui/modal.
  const closeNow = (): void => {
    closeModal(root)
  }

  /** The swap: the app runs it, the sim decides, the modal reports. */
  const bring = (creatureId: string): void => {
    const refusal = options.onBringToRanch(creatureId)
    if (refusal) {
      note.textContent = stableRefusalCopy(refusal)
      return
    }
    // A commit, not a dismissal: the handoff target takes focus itself.
    closeModal(root, { returnFocus: false })
    options.onSwapped()
  }

  close.addEventListener("click", closeNow)

  return {
    root,
    open: (state) => {
      paint(state)
      openModal(root, {
        box,
        initialFocus: firstAction ?? close,
        background: modalBackground(root),
      })
    },
    close: closeNow,
  }
}
