/**
 * Pure leaderboard score derivation shared between client and server.
 *
 * Counts all four board categories straight from a `GameState` without I/O or
 * mutation, sanitizing missing, negative, or non-integer values to 0:
 * - cups: the `cupsWon` tally.
 * - ladder: accumulated `ladder.points`.
 * - ap: lifetime AP invested in training (`trainingDays` across the active
 *   creature and the waiting stable).
 * - collection: distinct `speciesId|stage|branch` keys across the active
 *   creature, stable, and Hall of Fame (retired records are always
 *   `"champion"`).
 */
import type { GameState } from "./state"

export type LeaderboardCategory = "cups" | "ladder" | "ap" | "collection"

export type LeaderboardScores = Record<LeaderboardCategory, number>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** A board count: a non-negative integer, or 0 for anything else. */
function countOf(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : 0
}

/** One collection identity: species + stage + form. */
function collectionKey(
  speciesId: unknown,
  stage: unknown,
  branch: unknown,
): string | null {
  if (typeof speciesId !== "string" || speciesId.length === 0) return null
  const stagePart = typeof stage === "string" ? stage : ""
  const branchPart = typeof branch === "string" ? branch : ""
  return `${speciesId}|${stagePart}|${branchPart}`
}

/** Lifetime AP invested in training: active pet plus the waiting stable. */
function trainingAp(state: GameState): number {
  const pets: unknown[] = [
    state.creature,
    ...(Array.isArray(state.stable) ? state.stable : []),
  ]
  let total = 0
  for (const pet of pets) {
    if (!isRecord(pet)) continue
    total += countOf(pet.trainingDays)
  }
  return total
}

/**
 * Breadth of the collection: distinct species + stage + form across the
 * active pet, the stable, and the Hall of Fame. A retired career is always a
 * champion of its archived branch.
 */
function collectionBreadth(state: GameState): number {
  const keys = new Set<string>()
  const consider = (
    speciesId: unknown,
    stage: unknown,
    branch: unknown,
  ): void => {
    const key = collectionKey(speciesId, stage, branch)
    if (key !== null) keys.add(key)
  }
  if (isRecord(state.creature)) {
    consider(
      state.creature.speciesId,
      state.creature.stage,
      state.creature.branch,
    )
  }
  if (Array.isArray(state.stable)) {
    for (const pet of state.stable) {
      if (!isRecord(pet)) continue
      consider(pet.speciesId, pet.stage, pet.branch)
    }
  }
  const hallOfFame = isRecord(state.lineage) ? state.lineage.hallOfFame : null
  if (Array.isArray(hallOfFame)) {
    for (const record of hallOfFame) {
      if (!isRecord(record)) continue
      consider(record.speciesId, "champion", record.branch)
    }
  }
  return keys.size
}

/** Derive all four leaderboard category totals from a game state. */
export function deriveLeaderboardScores(state: GameState): LeaderboardScores {
  const ladderPoints = isRecord(state.ladder) ? countOf(state.ladder.points) : 0
  return {
    cups: countOf(state.cupsWon),
    ladder: ladderPoints,
    ap: trainingAp(state),
    collection: collectionBreadth(state),
  }
}
