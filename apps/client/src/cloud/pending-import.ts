/**
 * Pending-import authority (FR-3, NFR-1, NFR-5, AC-3).
 *
 * A signed-in import is authoritative local data until the cloud accepts the
 * imported lineage or the player signs out. That authority lives in its own
 * storage entry, beside the save and credentials and never inside the save
 * schema (NFR-1): a shared save file must not carry sync bookkeeping, and
 * clearing a marker must never touch the ranch. Anything malformed or
 * unreadable reads as absent, so a corrupt sidecar can never stop boot.
 */
import type { SaveAdapter } from "@apex/sim"

/** The sidecar entry: distinct from `SAVE_KEY` and the trainer credentials. */
export const PENDING_IMPORT_KEY = "apex.import-pending"

export interface PendingImport {
  /** The import's stamped time, kept for diagnostics only. */
  savedAt: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** The stored authority marker, or null when none (or malformed) is stored. */
export function readPendingImport(storage: SaveAdapter): PendingImport | null {
  try {
    const raw = storage.getItem(PENDING_IMPORT_KEY)
    if (raw === null) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return null
    const at = parsed.savedAt
    if (typeof at !== "number" || !Number.isFinite(at)) return null
    return { savedAt: at }
  } catch {
    return null
  }
}

/** Persist authority. `false` when storage refused the write (quota). */
export function writePendingImport(
  storage: SaveAdapter,
  pending: PendingImport,
): boolean {
  try {
    storage.setItem(PENDING_IMPORT_KEY, JSON.stringify(pending))
    return true
  } catch {
    return false
  }
}

/** Clear authority (cloud acceptance or sign-out). Never throws. */
export function clearPendingImport(storage: SaveAdapter): void {
  try {
    storage.removeItem(PENDING_IMPORT_KEY)
  } catch {
    // Authority absent is the goal; a refused clear must not break sign-out.
  }
}
