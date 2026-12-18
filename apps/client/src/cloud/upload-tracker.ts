/**
 * The parked-upload tracker (FR-3, FR-5, AC-3, AC-5).
 *
 * The last local payload whose push failed is what `retry()` sends again.
 * A monotonic attempt sequence rides beside it so an older in-flight push or
 * retry that settles late can neither overwrite a newer payload nor regress
 * the status a newer attempt already reported.
 */
export interface UploadTracker {
  /** The payload a retry should send when the queue is empty. */
  current(): string | null
  /** Start an attempt for `payload`; returns its sequence token. */
  begin(payload: string): number
  /** Mark a newer payload queued, superseding any in-flight attempt. */
  bump(): number
  /** Whether `token` is still the newest attempt. */
  isCurrent(token: number): boolean
  /** A push settled: clear only when still the newest attempt for it. */
  settled(payload: string, token: number): void
  /** A push failed: restore only when still the newest attempt. */
  failed(payload: string, token: number): boolean
  /** Drop any parked payload and supersede in-flight attempts. */
  reset(): void
}

export function createUploadTracker(): UploadTracker {
  let pending: string | null = null
  let seq = 0
  return {
    current: () => pending,
    begin(payload) {
      pending = payload
      seq += 1
      return seq
    },
    bump() {
      seq += 1
      return seq
    },
    isCurrent: (token) => token === seq,
    settled(payload, token) {
      if (token === seq && pending === payload) pending = null
    },
    failed(payload, token) {
      if (token !== seq) return false
      pending = payload
      return true
    },
    reset() {
      pending = null
      seq += 1
    },
  }
}
