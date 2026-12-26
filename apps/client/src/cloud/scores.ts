/**
 * The leaderboard submitter (FR-1, NFR-2).
 *
 * Derives the four board entries from the accepted cloud-save payload via
 * `@apex/sim`'s `deriveLeaderboardScores` — the submit runs strictly after an
 * accepted `PUT /trainers/:id/save` push — and sends only what changed since
 * the last submit. A cup win lands here through the same commit → adapter →
 * push path as every other result, so no cup flow needs its own hook.
 *
 * The four entries are derived by `@apex/sim` (`cups`, `ladder`, `ap`,
 * `collection`) so client and server share one source of truth.
 *
 * Everything here is fire-and-forget and quiet: a failed submit (offline, a
 * 4xx/5xx, a full quota on the snapshot) never throws, never touches the
 * sync status, and never blocks play or the save push it followed. Only
 * an `ok` answer moves the snapshot, so a failed entry retries on the next
 * push. The snapshot lives beside the save and the credentials, never inside
 * the save (NFR-1: the save is exported and shared).
 */
import {
  deriveLeaderboardScores,
  type GameState,
  type SaveAdapter,
} from "@apex/sim"
import type { CloudApi, ScoreCategory, ScoreSubmission } from "./api"
import type { TrainerCredentials } from "./credentials"

/** The snapshot entry, beside the save and never inside it. */
export const SCORE_SNAPSHOT_KEY = "apex.scores"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** The four board entries for a save state, each carrying the trainer name. */
export function deriveScoreEntries(
  state: GameState,
  name: string,
): ScoreSubmission[] {
  const scores = deriveLeaderboardScores(state)
  return [
    { category: "cups", value: scores.cups, name },
    { category: "ladder", value: scores.ladder, name },
    { category: "ap", value: scores.ap, name },
    { category: "collection", value: scores.collection, name },
  ]
}

/** The four board entries for a flushed save payload, or [] when unreadable. */
export function deriveScoreEntriesFromPayload(
  payload: string,
  name: string,
): ScoreSubmission[] {
  try {
    const parsed: unknown = JSON.parse(payload)
    if (!isRecord(parsed) || !isRecord(parsed.state)) return []
    return deriveScoreEntries(parsed.state as unknown as GameState, name)
  } catch {
    return []
  }
}

interface ScoreSnapshot {
  trainerId: string
  name: string
  values: Partial<Record<ScoreCategory, number>>
}

function readSnapshot(
  storage: SaveAdapter,
  trainerId: string,
): ScoreSnapshot | null {
  try {
    const raw = storage.getItem(SCORE_SNAPSHOT_KEY)
    if (raw === null) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return null
    if (parsed.trainerId !== trainerId) return null
    if (typeof parsed.name !== "string") return null
    if (!isRecord(parsed.values)) return null
    return {
      trainerId,
      name: parsed.name,
      values: parsed.values as Partial<Record<ScoreCategory, number>>,
    }
  } catch {
    return null
  }
}

export interface ScoreSubmitter {
  /**
   * Derive entries from a flushed save payload and submit what changed
   * (values or trainer name). Fire-and-forget: never throws, never awaits.
   */
  submitIfChanged(payload: string): void
}

export function createScoreSubmitter(opts: {
  api: Pick<CloudApi, "submitScore">
  storage: SaveAdapter
  credentials: () => TrainerCredentials | null
}): ScoreSubmitter {
  const { api, storage, credentials } = opts

  function markSubmitted(trainerId: string, entry: ScoreSubmission): void {
    try {
      const current = credentials()
      if (!current || current.id !== trainerId) return
      const snapshot = readSnapshot(storage, trainerId)
      const values = { ...(snapshot?.values ?? {}) }
      values[entry.category] = entry.value
      storage.setItem(
        SCORE_SNAPSHOT_KEY,
        JSON.stringify({ trainerId, name: entry.name, values }),
      )
    } catch {
      // A quota refusal just means the next push retries — stay quiet.
    }
  }

  return {
    submitIfChanged(payload) {
      try {
        const creds = credentials()
        if (!creds) return
        const entries = deriveScoreEntriesFromPayload(payload, creds.name)
        if (entries.length === 0) return
        const snapshot = readSnapshot(storage, creds.id)
        const previous = snapshot?.values ?? {}
        // A rename refreshes every board's label, so every entry resubmits.
        const renamed = snapshot !== null && snapshot.name !== creds.name
        const due = entries.filter(
          (entry) => renamed || previous[entry.category] !== entry.value,
        )
        if (due.length === 0) return
        for (const entry of due) {
          void api.submitScore(creds.id, creds.passphrase, entry).then(
            (result) => {
              if (result.ok) markSubmitted(creds.id, entry)
            },
            () => {},
          )
        }
      } catch {
        // Scores never interrupt play or the save push they rode in on.
      }
    },
  }
}
