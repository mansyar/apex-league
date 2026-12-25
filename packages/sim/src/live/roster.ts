/**
 * Pure live-match fighter builder (FR-2, AC-2): converts a validated
 * `Creature` into the authoritative `BattleSide` and the wire
 * `LiveFighterCast`. Reuses `effectiveStats`, `knownMoves`, `defaultLoadout`,
 * and `getSpecies`; zero DOM, clock, or I/O.
 */

import type { BattleSide } from "../battle"
import { BASIC_MOVE } from "../battle/moves"
import { type Creature, effectiveStats } from "../creature"
import { defaultLoadout, knownMoves, MAX_LOADOUT } from "../loadout"
import { getSpecies, type SpeciesDef } from "../species"
import { type LiveFighterCast, MAX_NAME_CHARS, type SeatIndex } from "./types"

/** Server-authoritative simulation side paired with its client casting payload. */
export interface LiveFighter {
  readonly side: BattleSide
  readonly cast: LiveFighterCast
}

/**
 * Deterministic unsigned 32-bit visual seed derived from trainer and species
 * (and optional room code / seat) so both clients render identical creatures
 * without adding a persisted seed field to `Creature`.
 */
export function liveFighterSeed(
  trainerId: string,
  speciesId: string,
  code?: string,
  seat?: SeatIndex,
): number {
  const input =
    code === undefined
      ? `${trainerId}:${speciesId}`
      : `${trainerId}:${speciesId}:${code}:${seat ?? 0}`
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

function isLegalLoadout(
  loadout: readonly string[],
  known: ReadonlySet<string>,
): boolean {
  if (loadout.length < 2 || loadout.length > MAX_LOADOUT) return false
  const seen = new Set<string>()
  for (const id of loadout) {
    if (id === BASIC_MOVE.id || seen.has(id) || !known.has(id)) return false
    seen.add(id)
  }
  return true
}

function resolveLiveLoadout(
  creature: Readonly<Creature>,
  species: SpeciesDef,
): string[] {
  const chosen = creature.loadout
  if (Array.isArray(chosen)) {
    const known = new Set(knownMoves(creature, species))
    if (isLegalLoadout(chosen, known)) return [...chosen]
  }
  return [...defaultLoadout(creature, species)]
}

function resolveDisplayName(
  creature: Readonly<Creature>,
  species: SpeciesDef,
): string {
  const trimmed = creature.name.trim().slice(0, MAX_NAME_CHARS)
  return trimmed.length > 0 ? trimmed : species.displayName
}

/**
 * Build both the headless `BattleSide` and wire `LiveFighterCast` for one
 * validated `Creature`. Throws if `creature.speciesId` is unknown.
 */
export function buildLiveFighter(
  creature: Readonly<Creature>,
  trainerId: string,
  seed: number,
): LiveFighter {
  const species = getSpecies(creature.speciesId)
  if (!species) throw new Error(`Unknown species: ${creature.speciesId}`)
  const name = resolveDisplayName(creature, species)
  const castSeed = seed >>> 0
  const side: BattleSide = {
    name,
    id: trainerId,
    element: creature.element,
    affinity: creature.affinity,
    stats: effectiveStats(creature),
    kit: resolveLiveLoadout(creature, species),
    tactic: "balanced",
    temperament: species.temperament,
    ...(creature.branch !== null ? { branch: creature.branch } : {}),
  }
  const cast: LiveFighterCast = {
    trainerId,
    name,
    speciesId: creature.speciesId,
    archetypeId: species.archetypeId,
    element: creature.element,
    stage: creature.stage,
    branch: creature.branch,
    seed: castSeed,
    affinity: creature.affinity,
  }
  return { side, cast }
}
