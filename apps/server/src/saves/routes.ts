import type { Database } from "bun:sqlite"
import { Elysia } from "elysia"
import { field } from "../http/body"
import { enforceRateLimit, type RateLimiter } from "../http/rate-limit"
import { refusePassphrase } from "../identity/refuse"
import { isWithinPayloadLimit, MAX_PAYLOAD_BYTES } from "./limits"
import { pushSave, readDisplacedSave, readSave } from "./store"

/**
 * Where a pull carries its passphrase. A header rather than a query parameter:
 * a query string is recorded by every proxy, CDN and access log on the way
 * here, and NFR-3 says the passphrase is never logged. A push carries it in the
 * body, because a push already has one.
 */
export const PASSPHRASE_HEADER = "x-trainer-passphrase"

/**
 * The save surface: push, pull, and the copy the last conflict pushed aside.
 *
 * The payload is never inspected beyond its size. Not its `version`, not its
 * `state`, not whether it is JSON at all - the client owns that shape, and a
 * server that parsed it would have to migrate it, which NFR-1 forbids.
 */
export function saveRoutes({
  db,
  limiter,
}: {
  db: Database
  limiter: RateLimiter
}) {
  return new Elysia()
    .put(
      "/trainers/:id/save",
      async ({ body, params, request, server, set }) => {
        const limited = enforceRateLimit(limiter, request, server, set)
        if (limited) return limited
        const passphrase = field(body, "passphrase")
        if (typeof passphrase !== "string" || passphrase.length === 0) {
          set.status = 400
          return { error: "invalid_passphrase", field: "passphrase" }
        }

        const payload = field(body, "payload")
        if (typeof payload !== "string" || payload.length === 0) {
          set.status = 400
          return { error: "invalid_payload", field: "payload" }
        }

        const savedAt = field(body, "savedAt")
        if (typeof savedAt !== "number" || !Number.isInteger(savedAt)) {
          set.status = 400
          return { error: "invalid_saved_at", field: "savedAt" }
        }

        // Before the hash, not after: a body that cannot be stored should not
        // cost an Argon2 verification. Refusing here is what keeps the write
        // below from ever seeing a payload it would have to truncate.
        if (!isWithinPayloadLimit(payload)) {
          set.status = 413
          return {
            error: "payload_too_large",
            field: "payload",
            limitBytes: MAX_PAYLOAD_BYTES,
          }
        }

        const refusal = await refusePassphrase(db, params.id, passphrase)
        if (refusal) {
          set.status = refusal.status
          return refusal.body
        }

        // 200 whether or not anything was replaced. `stored: false` means "your
        // copy is older, keep playing on yours" - a normal outcome the client
        // must not treat as a failure, so it is not an error status.
        return pushSave(db, params.id, { payload, savedAt })
      },
    )
    .get("/trainers/:id/save", async ({ params, request, server, set }) => {
      const limited = enforceRateLimit(limiter, request, server, set)
      if (limited) return limited
      const passphrase = request.headers.get(PASSPHRASE_HEADER) ?? ""
      const refusal = await refusePassphrase(db, params.id, passphrase)
      if (refusal) {
        set.status = refusal.status
        return refusal.body
      }

      const save = readSave(db, params.id)
      if (!save) {
        set.status = 404
        return { error: "save_not_found" }
      }
      return save
    })
    .get(
      "/trainers/:id/save/displaced",
      async ({ params, request, server, set }) => {
        const limited = enforceRateLimit(limiter, request, server, set)
        if (limited) return limited
        const passphrase = request.headers.get(PASSPHRASE_HEADER) ?? ""
        const refusal = await refusePassphrase(db, params.id, passphrase)
        if (refusal) {
          set.status = refusal.status
          return refusal.body
        }

        const displaced = readDisplacedSave(db, params.id)
        if (!displaced) {
          set.status = 404
          return { error: "no_displaced_save" }
        }
        return displaced
      },
    )
}
