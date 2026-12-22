/**
 * v26 → v27 (arena spectator track, FR-3/FR-4): the arena camera preference
 * widens from two modes to three. Existing saves keep their chosen camera
 * ("cinematic" or "broadcast") and every other field forwards untouched —
 * only the fresh-save default changes to "spectator". No field is added,
 * rewritten, or dropped, so the step is non-destructive and linear.
 */
import { validateStateShape } from "./common"

export function migrateFromV26(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  validateStateShape(raw, 26)
  return { ...raw, version: 27 }
}
