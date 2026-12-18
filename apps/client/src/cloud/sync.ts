/**
 * The sync coordinator (FR-4, FR-5, FR-7, FR-8, AC-4, AC-5, AC-7, AC-8).
 *
 * It owns the one cloud conversation the client has: a single pull at boot,
 * a guarded adoption, the first-sign-in upload, and the debounced push that
 * rides behind the local autosave. It never blocks a day — entries return
 * immediately or resolve a status, never throw — and the read path stays
 * local (`getItem` is still local storage).
 *
 * Adoption is one-way and guarded (FR-7, AC-7): a cloud copy is only
 * adopted when strictly newer, and a local ranch uploads only when the
 * trainer has no cloud save. Signing in beside an existing cloud save
 * changes nothing on either side.
 *
 * A pending import (FR-3, AC-3) outranks the cloud: while its sidecar marker
 * exists this device never adopts a cloud copy, however new its stamp, and
 * every upload orders itself above the stored cloud record until the server
 * accepts the imported lineage.
 */
import type { SaveAdapter, SaveData } from "@apex/sim"
import type { ApiFailure, CloudApi, SaveRecord } from "./api"
import { MIN_PASSPHRASE_LENGTH } from "./config"
import {
  clearCredentials,
  readCredentials,
  type TrainerCredentials,
  writeCredentials,
} from "./credentials"
import { createGhostSubmitter } from "./ghosts"
import {
  clearOrphanPending,
  clearPendingImport,
  readPendingImport,
} from "./pending-import"
import { createPushQueue, type PushQueue } from "./push-queue"
import { queueDepth } from "./queue-depth"
import { reconcileRecord } from "./reconcile"
import { fingerprint } from "./save-payload"
import { createScoreSubmitter } from "./scores"
import { type CloudStatus, type SignInResult, statusForFailure } from "./status"
import { createUploader, uploadInitial } from "./sync-upload"
import { createUploadTracker } from "./upload-tracker"

export type { CloudStatus, SignInFailure, SignInResult } from "./status"

export interface CloudSync {
  /** The boot pull. Resolves when the conversation ends; never awaited by boot. */
  start(): Promise<void>
  signIn(id: string, passphrase: string): Promise<SignInResult>
  createTrainer(name: string, passphrase: string): Promise<SignInResult>
  signOut(): void
  /** A local save write, from the adapter seam. */
  noteLocalWrite(payload: string): void
  /** Retry the last failed cloud step once; repeated calls share one attempt. */
  retry(): Promise<void>
  /** Queue a cup-winning ghost; the next push flushes it after the save. */
  queueGhost(bundle: unknown): void
  /** Unsent work: the debounced save (0/1) plus the parked ghost (0/1). */
  queuedPushes(): number
  /** Where a newer cloud save goes. Set once, by the composition root. */
  adoptWith(adopt: (data: SaveData) => void): void
  subscribe(listener: (status: CloudStatus) => void): () => void
  status(): CloudStatus
}

export function createCloudSync(opts: {
  api: CloudApi
  storage: SaveAdapter
  now: () => number
  schedule: (fn: () => void, ms: number) => unknown
  cancel: (handle: unknown) => void
  debounceMs?: number
  capMs?: number
}): CloudSync {
  const { api, storage, now, schedule, cancel } = opts
  let credentials: TrainerCredentials | null = readCredentials(storage)
  let adopt: ((data: SaveData) => void) | null = null
  let started = false
  /** The content of the save the cloud just gave us: never echo it back. */
  let adoptedEcho: string | null = null
  /** The last local payload whose push failed; retry sends it again. */
  const uploads = createUploadTracker()
  let retrying: Promise<void> | null = null
  let status: CloudStatus = credentials
    ? { kind: "syncing" }
    : { kind: "signed-out" }
  const listeners: Array<(status: CloudStatus) => void> = []

  function setStatus(next: CloudStatus): void {
    status = next
    for (const listener of [...listeners]) listener(next)
  }

  function failureStatus(failure: { reason: ApiFailure }): void {
    setStatus(statusForFailure(failure))
  }

  /** Adopt `record` when it is strictly newer than what is on this device. */
  function reconcile(record: SaveRecord): void {
    reconcileRecord({
      record,
      storage,
      adopt,
      setStatus,
      setAdoptedEcho: (echo) => {
        adoptedEcho = echo
      },
    })
  }

  const scores = createScoreSubmitter({
    api,
    storage,
    credentials: () => credentials,
  })

  const ghosts = createGhostSubmitter({
    api,
    storage,
    credentials: () => credentials,
  })

  const uploader = createUploader({
    api,
    storage,
    credentials: () => credentials,
    setStatus,
    afterUpload: () => {
      ghosts.submitPending()
    },
  })

  const queue: PushQueue = createPushQueue({
    send: (payload) => {
      // The leaderboard submit rides next to the save push: same trigger,
      // fire-and-forget, and quiet by construction — it never throws and never
      // touches the status below, so a failed submit cannot move the save.
      scores.submitIfChanged(payload)
      const token = uploads.begin(payload)
      void uploader
        .pushNow(payload, () => uploads.isCurrent(token))
        .then((settled) => {
          if (settled) uploads.settled(payload, token)
        })
    },
    schedule,
    cancel,
    debounceMs: opts.debounceMs,
    capMs: opts.capMs,
  })

  function remember(next: TrainerCredentials): void {
    if (credentials?.id !== next.id) {
      // Trainer A's parked or queued work never follows into B (F4).
      queue.take()
      uploads.reset()
      adoptedEcho = null
    }
    credentials = next
    writeCredentials(storage, next)
  }

  /** Pull the cloud copy and reconcile it; shared by boot and retry. */
  async function bootPull(): Promise<void> {
    const creds = credentials
    if (creds === null) {
      setStatus({ kind: "signed-out" })
      return
    }
    clearOrphanPending(storage)
    setStatus({ kind: "syncing" })
    const result = await api.pull(creds.id, creds.passphrase)
    if (result.ok) {
      if (readPendingImport(storage) !== null) {
        const uploaded = await uploader.uploadPending(result.value.savedAt)
        if (!uploaded.attempted) setStatus({ kind: "pending" })
        return
      }
      reconcile(result.value)
      return
    }
    // No cloud save yet is not a failure: this device simply has the only
    // copy, and its next autosave will upload it.
    if (result.reason === "not-found") {
      if (readPendingImport(storage) !== null) {
        const uploaded = await uploader.uploadPending(null)
        if (uploaded.attempted) return
      }
      setStatus({ kind: "synced", at: now() })
      return
    }
    failureStatus(result)
  }

  /** One retry pass: pending authority or failed push first, then boot pull. */
  async function runRetry(): Promise<void> {
    const creds = credentials
    if (creds === null) {
      setStatus({ kind: "signed-out" })
      return
    }
    if (readPendingImport(storage) !== null) {
      // Drain stale work before bootPull re-orders the import itself (F3).
      queue.take()
      uploads.reset()
      await bootPull()
      return
    }
    const queued = queue.take()
    const payload = queued ?? uploads.current()
    if (payload === null) {
      await bootPull()
      return
    }
    const token = uploads.begin(payload)
    setStatus({ kind: "syncing" })
    const settled = await uploader.pushNow(payload, () =>
      uploads.isCurrent(token),
    )
    if (settled) {
      uploads.settled(payload, token)
      if (uploads.isCurrent(token) && status.kind === "syncing")
        setStatus({ kind: "error" })
      return
    }
    if (!uploads.failed(payload, token)) return
    if (status.kind === "syncing") setStatus({ kind: "error" })
  }

  return {
    adoptWith(next) {
      adopt = next
    },

    subscribe(listener) {
      listeners.push(listener)
      return () => {
        const at = listeners.indexOf(listener)
        if (at !== -1) listeners.splice(at, 1)
      }
    },

    status: () => status,

    async start() {
      if (started) return
      started = true
      await bootPull()
    },

    retry() {
      if (retrying !== null) return retrying
      retrying = runRetry().finally(() => {
        retrying = null
      })
      return retrying
    },

    async signIn(id, passphrase) {
      const trainerId = id.trim()
      if (trainerId.length === 0 || passphrase.length === 0) {
        return { ok: false, reason: "invalid" }
      }
      clearOrphanPending(storage)
      setStatus({ kind: "syncing" })
      const trainer = await api.getTrainer(trainerId)
      if (!trainer.ok) {
        failureStatus(trainer)
        return {
          ok: false,
          reason:
            trainer.reason === "not-found" ? "unknown-trainer" : "offline",
        }
      }
      if (!trainer.value.hasPassphrase) {
        setStatus({ kind: "locked" })
        return { ok: false, reason: "no-passphrase" }
      }
      const pull = await api.pull(trainerId, passphrase)
      if (pull.ok) {
        // An existing cloud save: adopt only if it is newer, and never push
        // this device's copy over it (AC-7).
        remember({
          id: trainerId,
          name: trainer.value.name,
          passphrase,
        })
        if (readPendingImport(storage) !== null) {
          const uploaded = await uploader.uploadPending(pull.value.savedAt)
          if (!uploaded.attempted) setStatus({ kind: "pending" })
          return { ok: true }
        }
        reconcile(pull.value)
        return { ok: true }
      }
      if (pull.reason === "not-found") {
        // First sign-in for this trainer: the ranch here becomes theirs.
        // With no local save yet there is nothing to upload — settle out of
        // "syncing" so the panel never reads stuck (AC-5's quiet note needs a
        // settled status underneath it).
        remember({ id: trainerId, name: trainer.value.name, passphrase })
        await uploadInitial(uploader, uploads, setStatus, now)
        return { ok: true }
      }
      if (pull.reason === "unauthorized") {
        setStatus({ kind: "locked" })
        return { ok: false, reason: "wrong-passphrase" }
      }
      if (pull.reason === "conflict") {
        setStatus({ kind: "locked" })
        return { ok: false, reason: "no-passphrase" }
      }
      failureStatus(pull)
      return { ok: false, reason: "offline" }
    },

    async createTrainer(name, passphrase) {
      if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
        return { ok: false, reason: "invalid" }
      }
      const trainerName = name.trim()
      setStatus({ kind: "syncing" })
      const created = await api.createTrainer()
      if (!created.ok) {
        failureStatus(created)
        return { ok: false, reason: "offline" }
      }
      const id = created.value.id
      const named = await api.updateTrainer(id, {
        name: trainerName,
        passphrase,
      })
      if (!named.ok) {
        failureStatus(named)
        return { ok: false, reason: "rejected" }
      }
      remember({ id, name: trainerName, passphrase })
      await uploadInitial(uploader, uploads, setStatus, now)
      return { ok: true }
    },

    signOut() {
      credentials = null
      queue.take()
      uploads.reset()
      adoptedEcho = null
      clearCredentials(storage)
      clearPendingImport(storage)
      setStatus({ kind: "signed-out" })
    },

    noteLocalWrite(payload) {
      if (credentials === null) return
      // The store re-persists an adopted save with a fresh stamp: that is the
      // same ranch we just received, so sending it back would bump the cloud
      // clock for no reason and could displace another device's copy.
      const content = fingerprint(payload)
      if (content !== null && content === adoptedEcho) return
      if (content !== null) adoptedEcho = null
      uploads.bump()
      queue.note(payload)
    },

    queueGhost(bundle: unknown) {
      ghosts.queueGhost(bundle)
    },

    queuedPushes() {
      // The queue sentence reads in words beside the status (FR-14).
      return queueDepth(queue, storage)
    },
  }
}
