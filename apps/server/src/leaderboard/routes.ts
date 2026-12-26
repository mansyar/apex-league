import type { Database } from "bun:sqlite"
import { Elysia } from "elysia"
import { field } from "../http/body"
import { isPageError, pageMeta, parsePageWindow } from "../http/pagination"
import { normalizeName } from "../identity/name"
import { refusePassphrase } from "../identity/refuse"
import { isLeaderboardCategory, isPlausibleScore } from "./categories"
import { countBoard, readBoard, submitScore } from "./store"
import { verifyScoreAgainstSave } from "./verify"

/**
 * The leaderboard HTTP surface. Submits are writes on one trainer's rows, so
 * they authenticate exactly like save pushes: an unknown id is a 404, a
 * trainer with no passphrase is a 409, a wrong one a 401. Pre-auth validation
 * checks field shape and static plausibility caps before Argon2; post-auth
 * verification checks the claim against the trainer's stored cloud save
 * (409 `no_save`/`invalid_save`, 400 `score_mismatch`), leaving the last valid
 * entry untouched. The board itself is public — any device can read the
 * top-100, no passphrase needed.
 */

export function leaderboardRoutes({ db }: { db: Database }) {
  return new Elysia()
    .post("/trainers/:id/scores", async ({ body, params, set }) => {
      const passphrase = field(body, "passphrase")
      if (typeof passphrase !== "string" || passphrase.length === 0) {
        set.status = 400
        return { error: "invalid_passphrase", field: "passphrase" }
      }
      const category = field(body, "category")
      if (!isLeaderboardCategory(category)) {
        set.status = 400
        return { error: "invalid_category", field: "category" }
      }
      const value = field(body, "value")
      if (!isPlausibleScore(category, value)) {
        set.status = 400
        return { error: "invalid_value", field: "value" }
      }
      const name = normalizeName(field(body, "name"))
      if (name === null) {
        set.status = 400
        return { error: "invalid_name", field: "name" }
      }

      const refusal = await refusePassphrase(db, params.id, passphrase, {
        includeField: false,
      })
      if (refusal) {
        set.status = refusal.status
        return refusal.body
      }
      const verified = verifyScoreAgainstSave(db, params.id, category, value)
      if (!verified.ok) {
        set.status = verified.status
        return verified.body
      }
      return submitScore(db, params.id, category, value, name)
    })
    .get("/leaderboard/:category", ({ params, query, set }) => {
      if (!isLeaderboardCategory(params.category)) {
        set.status = 400
        return { error: "invalid_category", field: "category" }
      }
      const window = parsePageWindow(query)
      if (isPageError(window)) {
        set.status = 400
        return window
      }
      const total = countBoard(db, params.category)
      const entries = readBoard(
        db,
        params.category,
        window.limit,
        window.offset,
      )
      return {
        category: params.category,
        ...pageMeta(window, entries.length, total),
        entries,
      }
    })
}
