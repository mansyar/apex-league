/**
 * Import write-through and authority (FR-2, FR-3, NFR-2, AC-2, AC-3).
 *
 * An accepted import is stamped with the current clock, never the file's
 * historical `savedAt`, and written through the cloud adapter when this
 * build has a cloud (local storage otherwise). Only after the write lands
 * does a signed-in import record pending-import authority: a failed write
 * leaves the prior save untouched and surfaces the existing notice.
 */
import { loadSave, type SaveAdapter, type SaveData, saveGame } from "@apex/sim"
import {
  buildImportModal,
  type ImportModalRefs,
  importSummary,
} from "../save-transfer"
import { readCredentials } from "./credentials"
import { writePendingImport } from "./pending-import"

export interface SaveImportDeps {
  /** Local storage, the same adapter the cloud sync reads. */
  storage: SaveAdapter
  /** The cloud seam when this build has one; null for local-only builds. */
  cloud: { adapter: SaveAdapter } | null
  /** The injected clock for the import stamp. */
  now: () => number
  onImported: () => void
  onFailed: () => void
}

/**
 * Apply an accepted save import. Returns whether the write landed; on
 * failure nothing is stamped or marked authoritative and `onFailed` runs.
 */
export function applySaveImport(data: SaveData, deps: SaveImportDeps): boolean {
  const savedAt = deps.now()
  const writer = deps.cloud?.adapter ?? deps.storage
  if (!saveGame(writer, data.state, savedAt, null)) {
    deps.onFailed()
    return false
  }
  // Signed-in imports are authoritative until the cloud accepts them (FR-3).
  if (deps.cloud !== null && readCredentials(deps.storage) !== null) {
    writePendingImport(deps.storage, { savedAt })
  }
  deps.onImported()
  return true
}

/** Browser wiring for the composition root: modal plus write-through flow. */
export function buildSaveImport(opts: {
  storage: SaveAdapter
  cloud: { adapter: SaveAdapter } | null
  onFailed: () => void
  now?: () => number
  onImported?: () => void
}): ImportModalRefs {
  return buildImportModal(
    (data) => {
      applySaveImport(data, {
        storage: opts.storage,
        cloud: opts.cloud,
        now: opts.now ?? (() => Date.now()),
        onImported: opts.onImported ?? (() => window.location.reload()),
        onFailed: opts.onFailed,
      })
    },
    {
      currentSummary: () => {
        const existing = loadSave(opts.storage)
        return existing === null ? null : importSummary(existing)
      },
    },
  )
}
