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
import type { UploadTracker } from "./upload-tracker"

/** What a sign-in / create-trainer upload attempted, and whether it settled. */
export interface UploadOutcome {
  /** Whether a valid local payload was actually sent. */
  attempted: boolean
  /** Whether the push settled without a transport/API failure. */
  settled: boolean
  /** The payload that was attempted, for parking on retry (F1). */
  payload: string | null
}

const NOTHING: UploadOutcome = {
  attempted: false,
  settled: false,
  payload: null,
}

export interface SyncUploader {
  /** Push one payload from the autosave queue; resolves whether it settled. */
  pushNow(payload: string, guard?: () => boolean): Promise<boolean>
  /** Upload this device's save for sign-in / create-trainer. */
  uploadLocal(): Promise<UploadOutcome>
  /** Upload the pending authoritative import against a known cloud stamp. */
  uploadPending(cloudSavedAt: number | null): Promise<UploadOutcome>
}

/**
 * A first sign-in / create-trainer upload: settle to synced when there is
 * nothing to send, otherwise park a failed payload so Retry sends it (F1).
 */
export async function uploadInitial(
  uploader: SyncUploader,
  uploads: UploadTracker,
  setStatus: (status: CloudStatus) => void,
  now: () => number,
): Promise<void> {
  const token = uploads.bump()
  const uploaded = await uploader.uploadLocal()
  if (!uploaded.attempted) {
    setStatus({ kind: "synced", at: now() })
    return
  }
  if (!uploaded.settled && uploaded.payload !== null)
    uploads.failed(uploaded.payload, token)
}

export function createUploader(deps: {
  api: CloudApi
  storage: SaveAdapter
  credentials: () => TrainerCredentials | null
  setStatus: (status: CloudStatus) => void
  /** Called with the accepted outbound payload when the server stores a push. */
  onStored: (outbound: string) => void
  /** Flush the parked ghost after a save push attempt. */
  afterUpload: () => void
}): SyncUploader {
  const { api, storage, credentials, setStatus, onStored, afterUpload } = deps

  async function pushOrdered(
    payload: string,
    creds: TrainerCredentials,
    cloudSavedAt: number | null,
    pending: boolean,
    publish: (status: CloudStatus) => void = setStatus,
    isCurrent: () => boolean = () => true,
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
      publish(statusForFailure(result))
      afterUpload()
      return false
    }
    if (!result.value.stored) {
      // The server kept its own copy: a pending import is still not accepted.
      publish({ kind: "ahead" })
      afterUpload()
      return true
    }
    if (pending) clearPendingImport(storage)
    // The receipt's `winner` is "incoming" | "stored", never a clock, so the
    // synced stamp is the ordering actually sent with the payload.
    publish({ kind: "synced", at: ordering })
    // Guard against trainer switches or newer pushes completing during await:
    // never submit stale scores or attribute them to another trainer.
    if (credentials()?.id === creds.id && isCurrent()) {
      onStored(outbound)
    }
    afterUpload()
    return true
  }

  return {
    async pushNow(payload, guard) {
      const creds = credentials()
      if (creds === null || savedAtOf(payload) === null) return false
      // An older attempt superseded by a newer payload may not move status:
      // its failure would regress what the newer attempt already reported.
      const isCurrent = guard ?? (() => true)
      const publish = guard
        ? (next: CloudStatus) => {
            if (guard()) setStatus(next)
          }
        : setStatus
      if (readPendingImport(storage) === null) {
        return await pushOrdered(
          payload,
          creds,
          null,
          false,
          publish,
          isCurrent,
        )
      }
      // Pull first: only the stored record's stamp can order the import above
      // it. An unreachable or refused pull keeps the authority pending.
      const pulled = await api.pull(creds.id, creds.passphrase)
      if (!pulled.ok && pulled.reason !== "not-found") {
        publish(statusForFailure(pulled))
        afterUpload()
        return false
      }
      const cloudSavedAt = pulled.ok ? pulled.value.savedAt : null
      return await pushOrdered(
        payload,
        creds,
        cloudSavedAt,
        true,
        publish,
        isCurrent,
      )
    },

    async uploadLocal() {
      const creds = credentials()
      const payload = storage.getItem(SAVE_KEY)
      if (creds === null || payload === null) return NOTHING
      if (savedAtOf(payload) === null) return NOTHING
      const pending = readPendingImport(storage) !== null
      const settled = await pushOrdered(payload, creds, null, pending)
      return { attempted: true, settled, payload }
    },

    async uploadPending(cloudSavedAt) {
      const creds = credentials()
      const payload = storage.getItem(SAVE_KEY)
      if (creds === null || payload === null) return NOTHING
      if (savedAtOf(payload) === null) return NOTHING
      const settled = await pushOrdered(payload, creds, cloudSavedAt, true)
      return { attempted: true, settled, payload }
    },
  }
}
