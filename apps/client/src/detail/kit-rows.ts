/**
 * The Moves page's six pool rows for the creature-detail modal (moved out of
 * creature-detail.ts to keep that module under the 12,288 B cap): each row
 * shows the element crest, the move's name and its power/accuracy/cooldown
 * reading (from the sim's catalog), and its state — equipped moves read
 * "Equipped", known moves read "Learned", and locked ones carry their gate in
 * the picker's own language so a coach can map one to the other.
 */
import {
  type Creature,
  defaultLoadout,
  getMove,
  getSpecies,
  knownMoves,
  requiredTierDays,
} from "@apex/sim"
import { EQUIPPED_LABEL } from "../spar/loadout-vm"
import { crest } from "../ui/kit"

export function kitRows(creature: Creature): HTMLElement[] {
  const species = getSpecies(creature.speciesId)
  if (!species) return []
  const known = new Set(knownMoves(creature, species))
  const equipped = new Set(
    creature.loadout ?? defaultLoadout(creature, species),
  )
  return species.kit.map((id, index) => {
    const move = getMove(id)
    const row = document.createElement("div")
    row.className = "detail-kit-row"
    const body = document.createElement("div")
    body.className = "detail-kit-body"
    const name = document.createElement("span")
    name.className = "detail-kit-name"
    name.textContent = move?.displayName ?? id
    const meta = document.createElement("span")
    meta.className = "detail-kit-meta"
    if (move) {
      meta.textContent = `PWR ${move.power} · ACC ${move.accuracy}% · CD ${move.cooldown}`
    }
    body.append(name, meta)
    const state = document.createElement("span")
    state.className = "detail-kit-state"
    if (equipped.has(id)) {
      state.textContent = EQUIPPED_LABEL
      state.dataset.state = "equipped"
    } else if (known.has(id)) {
      state.textContent = "Learned"
      state.dataset.state = "known"
    } else {
      const remaining =
        requiredTierDays(index, creature.stage) - creature.trainingDays
      const spell = remaining === 1 ? "day" : "days"
      state.textContent =
        index === 2 && creature.stage === "baby"
          ? `${remaining} ${spell}, or evolve`
          : `${remaining} ${spell}`
      state.dataset.state = "locked"
    }
    row.append(crest(creature.element), body, state)
    return row
  })
}
