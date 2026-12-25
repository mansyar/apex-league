/**
 * The Stable surface's pure decisions (stable & partner reserve FR-9): what a
 * stashed pet reads as (name, species, stage, its own age), what a refused
 * swap says, and when the chip shows — so unit tests can pin them without a
 * DOM. The DOM around them lives in `./stable-modal.ts` and `../stable.ts`.
 */

import {
  type Creature,
  type GameState,
  type StableReason,
  stablePetId,
} from "@apex/sim"
import { speciesDisplayName, stageLabel } from "../ui/labels"

/** One stashed pet, as the stable surfaces read it. */
export interface StablePetRow {
  /** The sim's slot id for this pet ("stable:0"). */
  id: string
  /** The pet's own name ("Rolo"). */
  name: string
  /**
   * The species' display name ("Storm Hound"), or null when the pet's name
   * already says it; a renamed pet ("Rolo") still needs to say what it is.
   */
  species: string | null
  /** The life-stage label ("Baby"). */
  stage: string
  /** The pet's own age, in days ("12 days"). */
  age: string
  /** The crest's element. */
  element: Creature["element"]
  /** The crest's secondary element, when the line drifted. */
  affinity: Creature["affinity"]
}

/**
 * A pet's age as the surfaces print it: "1 day", "12 days". The pet's own
 * age (save v23) — never the world day, which counts days the pet was not
 * alive for.
 */
export function ageLabel(ageDays: number): string {
  return `${ageDays} day${ageDays === 1 ? "" : "s"}`
}

/** Two labels that read the same, whatever their case. */
function saysSame(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

/** One stashed pet's row: name, species, stage and its own age. */
export function stableRow(pet: Creature, index: number): StablePetRow {
  const species = speciesDisplayName(pet.speciesId)
  return {
    id: stablePetId(index),
    name: pet.name,
    // Only when it says something the pet's own name does not.
    species: saysSame(species, pet.name) ? null : species,
    stage: stageLabel(pet.stage),
    age: ageLabel(pet.ageDays),
    element: pet.element,
    affinity: pet.affinity,
  }
}

/**
 * The meta line a waiting pet reads as: species (when it adds something),
 * stage and its own age. Both surfaces print this line, so it lives here.
 */
export function stableMeta(row: StablePetRow): string {
  const parts: string[] = []
  if (row.species) parts.push(row.species)
  parts.push(row.stage, row.age)
  return parts.join(" · ")
}

/** Every stashed pet, in stable order. */
export function stableRows(state: GameState): StablePetRow[] {
  return state.stable.map((pet, index) => stableRow(pet, index))
}

/** The stable's empty state — an open modal, never a blank panel. */
export const STABLE_EMPTY_COPY = "No pets in the stable yet."

/** Warm next-step hint shown under the empty stable message. */
export const STABLE_EMPTY_HINT =
  "Every extra partner waits here until you bring it forward."

/** The swap's verb pair (C-8): the intro and the row read the same two words. */
const BRING = "Bring"
const FORWARD = "forward"

/** The row action's name for the swap. */
export const STABLE_ACTION_LABEL = `${BRING} ${FORWARD}`

/** The intro's promise, which the row action matches. */
export const STABLE_INTRO = `Every pet you own but the one in the ranch waits here, frozen until you ${BRING.toLowerCase()} it ${FORWARD}.`

/** The accessible name still says which pet (NFR-5). */
export function stableActionAriaLabel(name: string): string {
  return `${BRING} ${name} ${FORWARD}`
}

/**
 * The chip is always there (FR-9): the stable is a place the player can look
 * even when it is empty, and the modal carries the empty state. A chip that
 * folds away would make that empty state unreachable.
 */
export function stableChipVisible(_state: GameState): boolean {
  return true
}

/**
 * The coaching line for a refused swap (FR-10): the day-phase lock reads as
 * coaching, never as a dead button.
 */
export function stableRefusalCopy(reason: StableReason): string {
  if (reason === "cup-phase") {
    return "The swap waits until the cup is done — the ranch stays as it is for now."
  }
  if (reason === "no-creature") {
    return "There is no partner in the ranch to swap with."
  }
  if (reason === "only-pet") {
    return "This is your only pet — there is nobody to wait in the stable."
  }
  return "That pet is no longer waiting — open the stable again."
}

/**
 * FR-4: the stable chip's inline read. It is always open; the counts are the
 * real stable contents, and a cup-phase lock reuses the modal's refusal copy
 * verbatim instead of inventing a second explanation.
 */
export function stableChipState(state: GameState): string {
  const waiting = state.stable.length
  const count =
    waiting === 0
      ? "Empty"
      : `${waiting} ${waiting === 1 ? "pet" : "pets"} waiting`
  const lock =
    state.phase === "cup" ? ` · ${stableRefusalCopy("cup-phase")}` : ""
  return `Open · ${count}${lock}`
}
