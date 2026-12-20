import type { Database } from "bun:sqlite"
import { Elysia } from "elysia"
import { field } from "../http/body"
import { isPageError, pageMeta, parsePageWindow } from "../http/pagination"
import { enforceRateLimit, type RateLimiter } from "../http/rate-limit"
import { normalizeName } from "../identity/name"
import { refusePassphrase } from "../identity/refuse"
import { isPlausibleGhost, isWithinGhostLimit, MAX_GHOST_BYTES } from "./caps"
import {
  countGhostBoard,
  readGhost,
  readGhostBoard,
  submitGhost,
} from "./store"
import { isSimVerifiedGhost } from "./verify"

/**
 * Parses a stored ghost back into a bundle. The payload left here through
 * `JSON.stringify` on the upload path, so this restores exactly that shape;
 * the column is still opaque text the store never inspects.
 */
function revive(payload: string): unknown {
  return JSON.parse(payload)
}

/**
 * The ghost surface: upload one trainer's best, download one ghost, read the
 * top-100 board. The upload validates shape, size and name before the
 * passphrase check — a body that cannot be stored should not cost an Argon2
 * verification. After valid auth a current-version bundle must replay
 * identically through `@apex/sim`; non-current versions stay shape/size-only
 * for forward compatibility. Every rejection names a field, never a value:
 * the payload is far too large to echo and carries another trainer's winning
 * team.
 */
export function ghostRoutes({
  db,
  limiter,
}: {
  db: Database
  limiter: RateLimiter
}) {
  return new Elysia()
    .put(
      "/trainers/:id/ghost",
      async ({ body, params, request, server, set }) => {
        const limited = enforceRateLimit(limiter, request, server, set)
        if (limited) return limited
        const passphrase = field(body, "passphrase")
        if (typeof passphrase !== "string" || passphrase.length === 0) {
          set.status = 400
          return { error: "invalid_passphrase", field: "passphrase" }
        }

        const ghost = field(body, "ghost")
        if (!isPlausibleGhost(ghost)) {
          set.status = 400
          return { error: "invalid_ghost", field: "ghost" }
        }

        if (!isWithinGhostLimit(ghost)) {
          set.status = 413
          return {
            error: "ghost_too_large",
            field: "ghost",
            limitBytes: MAX_GHOST_BYTES,
          }
        }

        const name = normalizeName(field(body, "name"))
        if (name === null) {
          set.status = 400
          return { error: "invalid_name", field: "name" }
        }

        const refusal = await refusePassphrase(db, params.id, passphrase)
        if (refusal) {
          set.status = refusal.status
          return refusal.body
        }

        if (!isSimVerifiedGhost(ghost)) {
          set.status = 400
          return { error: "invalid_ghost", field: "ghost" }
        }

        return submitGhost(db, params.id, JSON.stringify(ghost), name)
      },
    )
    .get("/trainers/:id/ghost", ({ params, set }) => {
      const stored = readGhost(db, params.id)
      if (!stored) {
        set.status = 404
        return { error: "ghost_not_found" }
      }
      return {
        trainerId: params.id,
        name: stored.name,
        updatedAt: stored.updatedAt,
        ghost: revive(stored.payload),
      }
    })
    .get("/ghosts", ({ query, set }) => {
      const window = parsePageWindow(query)
      if (isPageError(window)) {
        set.status = 400
        return window
      }
      const total = countGhostBoard(db)
      const rows = readGhostBoard(db, window.limit, window.offset)
      return {
        ...pageMeta(window, rows.length, total),
        entries: rows.map((row) => ({
          rank: row.rank,
          trainerId: row.trainerId,
          name: row.name,
          updatedAt: row.updatedAt,
          ghost: row.ghost,
        })),
      }
    })
}
