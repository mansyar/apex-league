/**
 * Cloud-save verification for leaderboard score submissions.
 *
 * Reads the trainer's stored cloud save via `readSave`, migrates and validates
 * it in memory through `@apex/sim`, and rejects claimed values above what the
 * save actually derives. Never throws, never mutates the stored row, and never
 * logs trainer data or save payloads.
 */

import type { Database } from "bun:sqlite"
import { deriveLeaderboardScores, isValidSaveState, migrate } from "@apex/sim"
import { readSave } from "../saves/store"
import type { LeaderboardCategory } from "./categories"

export type ScoreVerifyFailure =
  | {
      readonly ok: false
      readonly status: 409
      readonly body: {
        readonly error: "no_save" | "invalid_save"
        readonly field: "save"
      }
    }
  | {
      readonly ok: false
      readonly status: 400
      readonly body: {
        readonly error: "score_mismatch"
        readonly field: "value"
      }
    }

export type ScoreVerifyResult = { readonly ok: true } | ScoreVerifyFailure

/**
 * Verify a claimed leaderboard value against the trainer's server-held cloud
 * save. Claims in `[0, derived[category]]` pass so retries and renames remain
 * valid; missing or unmigratable/invalid saves fail closed with 409.
 */
export function verifyScoreAgainstSave(
  db: Database,
  trainerId: string,
  category: LeaderboardCategory,
  value: number,
): ScoreVerifyResult {
  const row = readSave(db, trainerId)
  if (!row) {
    return {
      ok: false,
      status: 409,
      body: { error: "no_save", field: "save" },
    }
  }
  try {
    const parsed: unknown = JSON.parse(row.payload)
    const data = migrate(parsed)
    if (!isValidSaveState(data.state)) {
      return {
        ok: false,
        status: 409,
        body: { error: "invalid_save", field: "save" },
      }
    }
    const derived = deriveLeaderboardScores(data.state)
    if (!Number.isInteger(value) || value < 0 || value > derived[category]) {
      return {
        ok: false,
        status: 400,
        body: { error: "score_mismatch", field: "value" },
      }
    }
    return { ok: true }
  } catch {
    return {
      ok: false,
      status: 409,
      body: { error: "invalid_save", field: "save" },
    }
  }
}
