import type { Database } from "bun:sqlite"
import { Elysia } from "elysia"
import { field, hasField } from "../http/body"
import { enforceRateLimit, type RateLimiter } from "../http/rate-limit"
import { normalizeName } from "./name"
import { isPassphrase } from "./passphrase"
import { refuseClaim } from "./refuse"
import {
  claimTrainer,
  createTrainer,
  findTrainer,
  renameTrainer,
  replacePassphrase,
} from "./trainer"

/**
 * The identity surface. Four routes, and the only one a stranger can use as an
 * oracle - `claim` - answers every failure identically (see below).
 *
 * Error bodies name a field and never a value: an invalid passphrase must not be
 * echoed back, and a message that quoted the body would put the secret in the
 * response and, from there, in any proxy log that records bodies.
 */

const TRAINER_NOT_FOUND = { error: "trainer_not_found" } as const

export function identityRoutes({
  db,
  limiter,
}: {
  db: Database
  limiter: RateLimiter
}) {
  return (
    new Elysia()
      /**
       * Creates a trainer and returns only its id. A body is accepted and
       * ignored rather than rejected: an error naming an unknown field would
       * tell a caller which fields exist, and nothing in it is ever stored.
       */
      .post("/trainers", ({ request, server, set }) => {
        const limited = enforceRateLimit(limiter, request, server, set)
        if (limited) return limited
        set.status = 201
        return { id: createTrainer(db).id }
      })
      .get("/trainers/:id", ({ params, set }) => {
        const trainer = findTrainer(db, params.id)
        if (!trainer) {
          set.status = 404
          return TRAINER_NOT_FOUND
        }
        return trainer
      })
      .put("/trainers/:id", async ({ body, params, request, server, set }) => {
        const limited = enforceRateLimit(limiter, request, server, set)
        if (limited) return limited
        const trainer = findTrainer(db, params.id)
        if (!trainer) {
          set.status = 404
          return TRAINER_NOT_FOUND
        }

        const hasName = hasField(body, "name")
        const hasPassphrase = hasField(body, "passphrase")
        if (!hasName && !hasPassphrase) {
          set.status = 400
          return { error: "nothing_to_update" }
        }

        const name = normalizeName(field(body, "name"))
        if (hasName && name === null) {
          set.status = 400
          return { error: "invalid_name", field: "name" }
        }

        const passphrase = field(body, "passphrase")
        if (hasPassphrase && !isPassphrase(passphrase)) {
          set.status = 400
          return { error: "invalid_passphrase", field: "passphrase" }
        }

        if (trainer.hasPassphrase && (hasName || hasPassphrase)) {
          // A protected trainer may only be renamed or have its passphrase
          // replaced by whoever knows the current one. Without this, learning
          // an id would be enough to lock the owner out or overwrite their name.
          // A trainer with no passphrase keeps the unauthenticated flow, and any
          // supplied `currentPassphrase` is ignored rather than validated.
          const current = field(body, "currentPassphrase")
          if (
            typeof current !== "string" ||
            !(await claimTrainer(db, trainer.id, current))
          ) {
            set.status = 401
            return {
              error: "wrong_current_passphrase",
              field: "currentPassphrase",
            }
          }
        }

        if (name !== null) renameTrainer(db, trainer.id, name)
        if (isPassphrase(passphrase)) {
          await replacePassphrase(db, trainer.id, passphrase)
        }
        return findTrainer(db, trainer.id)
      })
      .post(
        "/trainers/:id/claim",
        async ({ body, params, request, server, set }) => {
          const limited = enforceRateLimit(limiter, request, server, set)
          if (limited) return limited
          const passphrase = field(body, "passphrase")
          if (typeof passphrase !== "string" || passphrase.length === 0) {
            // Decided before any lookup, so this 400 says nothing about whether
            // the trainer exists.
            set.status = 400
            return { error: "passphrase_required", field: "passphrase" }
          }

          const rejection = await refuseClaim(db, params.id, passphrase)
          if (rejection) {
            set.status = 401
            return rejection
          }
          return { ok: true }
        },
      )
  )
}
