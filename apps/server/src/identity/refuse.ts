import type { Database } from "bun:sqlite"
import { claimTrainer, findTrainer } from "./trainer"

export type Refusal = { status: 401 | 404 | 409; body: Record<string, unknown> }

/** The single failure shape for `claim`. Wrong passphrase, no passphrase and no
 * such trainer all return exactly this, so the endpoint cannot enumerate ids. */
export const CLAIM_REJECTED = { ok: false } as const

export type RefusePassphraseOptions = {
  /** Include `field: "passphrase"` on the 409 body. Saves and ghosts do;
   * leaderboard does not, and that shape must stay unchanged. */
  includeField?: boolean
}

/**
 * Whether `passphrase` unlocks this trainer's protected resource.
 *
 * Unlike `refuseClaim`, these three refusals are distinct: 404 for an id that
 * was never issued, 409 for a trainer that has not set a passphrase, 401 for a
 * wrong one. The verification itself is still `claimTrainer`, so the
 * constant-time comparison is not re-implemented, and not weakened.
 */
export async function refusePassphrase(
  db: Database,
  trainerId: string,
  passphrase: string,
  { includeField = true }: RefusePassphraseOptions = {},
): Promise<Refusal | undefined> {
  const trainer = findTrainer(db, trainerId)
  if (!trainer) return { status: 404, body: { error: "trainer_not_found" } }
  if (!trainer.hasPassphrase) {
    return {
      status: 409,
      body: includeField
        ? { error: "passphrase_required", field: "passphrase" }
        : { error: "passphrase_required" },
    }
  }
  if (!(await claimTrainer(db, trainerId, passphrase))) {
    return { status: 401, body: { error: "wrong_passphrase" } }
  }
  return undefined
}

/** `claim` collapses every failure to `CLAIM_REJECTED` so ids cannot be probed. */
export async function refuseClaim(
  db: Database,
  trainerId: string,
  passphrase: string,
): Promise<typeof CLAIM_REJECTED | undefined> {
  return (await claimTrainer(db, trainerId, passphrase))
    ? undefined
    : CLAIM_REJECTED
}
