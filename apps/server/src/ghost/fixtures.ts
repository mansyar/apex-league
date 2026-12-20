/**
 * One valid current-version ghost bundle for tests, built through the real
 * simulator code so it passes `verifyGhostBundle`. The pin is then exercised
 * exactly as production uploads are. Every test clones what it mutates — the
 * factory returns a fresh object per call.
 */
import {
  advanceDay,
  buildGhostBundle,
  CONDITION_START,
  chooseStarter,
  createInitialState,
  defaultLoadout,
  type GhostBundle,
  getSpecies,
  resolvePlayerMatch,
  startCupSession,
} from "@apex/sim"
import type { GhostPreview } from "./preview"

let cached: GhostBundle | null = null

function currentBundle(): GhostBundle {
  if (cached) return cached
  let state = advanceDay(chooseStarter(createInitialState(), "fire_drake", 42))
  while (state.day < 7) state = advanceDay(state)
  const creature = state.creature
  if (!creature) throw new Error("fixture state has no creature")
  const rested = { ...creature, conditions: { ...CONDITION_START } }
  const species = getSpecies(rested.speciesId)
  if (!species) throw new Error("fixture creature has no species")
  const loadout = defaultLoadout(rested, species)
  let session = startCupSession(rested, 7, 17)
  for (let round = 1; round <= 3; round += 1) {
    session = resolvePlayerMatch(session, loadout, "balanced").session
  }
  const bundle = buildGhostBundle(session)
  if (!bundle) throw new Error("fixture cup did not crown a champion")
  cached = bundle
  return bundle
}

export function validGhostBundle(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(currentBundle())) as Record<string, unknown>
}

/** The compact preview row the board should serve for that bundle. */
export function validGhostPreview(seed?: number): GhostPreview {
  const bundle = currentBundle()
  return {
    simVersion: bundle.simVersion,
    seed: seed ?? bundle.seed,
    day: bundle.day,
    round: bundle.round,
    player: {
      name: bundle.player.name,
      element: bundle.player.element,
      kit: [...bundle.player.kit],
    },
  }
}
