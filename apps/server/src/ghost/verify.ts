import { type GhostBundle, SIM_VERSION, verifyGhostBundle } from "@apex/sim"

/**
 * The upload trust gate after shape, size, name and passphrase checks. A
 * bundle pinned to this build's `SIM_VERSION` must replay to the same winner
 * and byte-identical event log as `@apex/sim`; malformed data that makes the
 * replay throw is unverifiable rather than a 500. Any other version stays
 * shape/size-only so a newer client can still store and list its ghosts.
 */
export function isSimVerifiedGhost(value: unknown): boolean {
  if (
    typeof value !== "object" ||
    value === null ||
    (value as { simVersion?: unknown }).simVersion !== SIM_VERSION
  ) {
    return true
  }
  try {
    return verifyGhostBundle(value as GhostBundle)
  } catch {
    return false
  }
}
