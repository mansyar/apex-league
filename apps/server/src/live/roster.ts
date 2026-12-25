/**
 * Server-authoritative live roster loader (FR-3, AC-3).
 *
 * Reads a trainer's cloud save via `readSave`, migrates and validates it in
 * memory via `@apex/sim`, and builds the authoritative `{ side, cast }` pair
 * without ever throwing or mutating the stored database row.
 */

import type { Database } from "bun:sqlite"
import {
  buildLiveFighter,
  isValidSaveState,
  LIVE_ERROR_CODES,
  type LiveFighter,
  liveFighterSeed,
  migrate,
  type SeatIndex,
} from "@apex/sim"
import { readSave } from "../saves/store"

export type RosterFailureCode =
  | typeof LIVE_ERROR_CODES.noSave
  | typeof LIVE_ERROR_CODES.invalidSave

export type RosterResult =
  | { readonly ok: true; readonly fighter: LiveFighter }
  | { readonly ok: false; readonly code: RosterFailureCode }

export interface RosterContext {
  readonly code: string
  readonly seat: SeatIndex
}

export type RosterLoader = (
  trainerId: string,
  context: RosterContext,
) => RosterResult

/**
 * Resolve one trainer's active cloud-saved creature into a `LiveFighter`.
 * Missing rows return `no_save`; corrupt JSON, failed migration or shape
 * checks, missing active creatures, and unknown species return `invalid_save`.
 */
export function loadFighterFromDb(
  db: Database,
  trainerId: string,
  context: RosterContext,
): RosterResult {
  const row = readSave(db, trainerId)
  if (!row) return { ok: false, code: LIVE_ERROR_CODES.noSave }
  try {
    const parsed: unknown = JSON.parse(row.payload)
    const data = migrate(parsed)
    if (!isValidSaveState(data.state)) {
      return { ok: false, code: LIVE_ERROR_CODES.invalidSave }
    }
    const creature = data.state.creature
    if (creature === null) {
      return { ok: false, code: LIVE_ERROR_CODES.invalidSave }
    }
    const seed = liveFighterSeed(
      trainerId,
      creature.speciesId,
      context.code,
      context.seat,
    )
    return { ok: true, fighter: buildLiveFighter(creature, trainerId, seed) }
  } catch {
    return { ok: false, code: LIVE_ERROR_CODES.invalidSave }
  }
}

/** Bind a `RosterLoader` to one SQLite database handle. */
export function dbRosterLoader(db: Database): RosterLoader {
  return (trainerId, context) => loadFighterFromDb(db, trainerId, context)
}
