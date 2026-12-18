/**
 * The guarded cloud-copy reconcile step (FR-4, FR-6, FR-7, AC-4, AC-7).
 *
 * Kept apart from the coordinator so the sync module stays within its byte
 * cap; the coordinator still owns the conversation and hands this the live
 * storage, adoption callback, and status sink for each pull result.
 */
import {
  inspectSaveImport,
  loadSave,
  type SaveAdapter,
  type SaveData,
} from "@apex/sim"
import type { SaveRecord } from "./api"
import { readPendingImport } from "./pending-import"
import { fingerprint } from "./save-payload"
import type { CloudStatus } from "./status"

export interface ReconcileDeps {
  record: SaveRecord
  storage: SaveAdapter
  adopt: ((data: SaveData) => void) | null
  setStatus: (status: CloudStatus) => void
  setAdoptedEcho: (echo: string | null) => void
}

/** Adopt `record` when it is strictly newer than what is on this device. */
export function reconcileRecord(deps: ReconcileDeps): void {
  const { record, storage, adopt, setStatus, setAdoptedEcho } = deps
  if (readPendingImport(storage) !== null) {
    // A signed-in import is authoritative until the cloud accepts it: no
    // cloud copy is adopted, however newer (or future) its stamp.
    setStatus({ kind: "pending" })
    return
  }
  const inspected = inspectSaveImport(record.payload)
  if (!inspected.ok) {
    // A future build's save is stored opaquely by the server (NFR-1): this
    // client refuses it and keeps its own ranch, never downgrading it.
    setStatus({
      kind: inspected.reason === "future-version" ? "ahead" : "unreadable",
    })
    return
  }
  const local = loadSave(storage)
  if (local !== null && local.savedAt >= record.savedAt) {
    // This device is level or ahead: nothing to adopt, and nothing to push
    // yet — the next autosave is what carries the newer copy up.
    setStatus(
      local.savedAt === record.savedAt
        ? { kind: "synced", at: record.savedAt }
        : { kind: "pending" },
    )
    return
  }
  setAdoptedEcho(fingerprint(record.payload))
  adopt?.(inspected.data)
  setStatus({ kind: "synced", at: record.savedAt })
}
