/**
 * The upload side of the cloud conversation (FR-4, FR-5, FR-7, FR-3).
 *
 * A pending import is authoritative local data: while its sidecar marker is
 * stored, every upload pulls first and orders the push above the stored cloud
 * `savedAt` (the server's only ordering authority), then clears the marker
 * only once the server accepts the imported lineage. Offline or rejected
 * uploads leave the marker in place so local stays authoritative.
 */
import { SAVE_KEY, type SaveAdapter } from "@apex/sim"
import type { CloudApi } from "./api"
import type { TrainerCredentials } from "./credentials"
import { clearPendingImport, readPendingImport } from "./pending-import"
import { payloadAt, savedAtOf } from "./save-payload"
import { type CloudStatus, statusForFailure } from "./status"

export interface SyncUploader {
  /** Push one payload from the autosave queue; resolves whether it settled. */
  pushNow(payload: string): Promise<boolean>
  /** Upload this device's save for sign-in / create-trainer. */
  uploadLocal(): Promise<boolean>
  /** Upload the pending authoritative import against a known cloud stamp. */
  uploadPending(cloudSavedAt: number | null): Promise<boolean>
}

export function createUploader(deps: {
  api: CloudApi
  storage: SaveAdapter
  credentials: () => TrainerCredentials | null
  setStatus: (status: CloudStatus) => void
  /** Flush the parked ghost after a save push attempt. */
  afterUpload: () => void
}): SyncUploader {
  const { api, storage, credentials, setStatus, afterUpload } = deps

  async function pushOrdered(
    payload: string,
    creds: TrainerCredentials,
    cloudSavedAt: number | null,
    pending: boolean,
  ): Promise<boolean> {
    const base = savedAtOf(payload)
    if (base === null) return false
    const ordering =
      cloudSavedAt === null ? base : Math.max(base, cloudSavedAt + 1)
    const outbound = ordering === base ? payload : payloadAt(payload, ordering)
    if (outbound === null) return false
    const result = await api.push(
      creds.id,
      creds.passphrase,
      outbound,
      ordering,
    )
    if (!result.ok) {
      setStatus(statusForFailure(result))
      afterUpload()
      return false
    }
    if (!result.value.stored) {
      // The server kept its own copy: a pending import is still not accepted.
      setStatus({ kind: "ahead" })
      afterUpload()
      return true
    }
    if (pending) clearPendingImport(storage)
    // The receipt's `winner` is "incoming" | "stored", never a clock, so the
    // synced stamp is the ordering actually sent with the payload.
    setStatus({ kind: "synced", at: ordering })
    afterUpload()
    return true
  }

  return {
    async pushNow(payload) {
      const creds = credentials()
      if (creds === null || savedAtOf(payload) === null) return false
      if (readPendingImport(storage) === null) {
        return await pushOrdered(payload, creds, null, false)
      }
      // Pull first: only the stored record's stamp can order the import above
      // it. An unreachable or refused pull keeps the authority pending.
      const pulled = await api.pull(creds.id, creds.passphrase)
      if (!pulled.ok && pulled.reason !== "not-found") {
        setStatus(statusForFailure(pulled))
        afterUpload()
        return false
      }
      const cloudSavedAt = pulled.ok ? pulled.value.savedAt : null
      return await pushOrdered(payload, creds, cloudSavedAt, true)
    },

    async uploadLocal() {
      const creds = credentials()
      const payload = storage.getItem(SAVE_KEY)
      if (creds === null || payload === null) return false
      if (savedAtOf(payload) === null) return false
      const pending = readPendingImport(storage) !== null
      await pushOrdered(payload, creds, null, pending)
      return true
    },

    async uploadPending(cloudSavedAt) {
      const creds = credentials()
      const payload = storage.getItem(SAVE_KEY)
      if (creds === null || payload === null) return false
      if (savedAtOf(payload) === null) return false
      await pushOrdered(payload, creds, cloudSavedAt, true)
      return true
    },
  }
}
