import type { Database } from "bun:sqlite"
import { asc, count, desc, eq, inArray } from "drizzle-orm"
import { drizzle } from "drizzle-orm/bun-sqlite"
import { ghostBests } from "../schema"
import { type GhostPreview, parsePreviewJson } from "./preview"

/**
 * The ghost store. One row per trainer: the latest uploaded cup-winning
 * replay bundle, stored as opaque text. Unlike leaderboard scores there is
 * no value to raise — the newest upload is the per-trainer best by
 * definition, so an upload replaces the row outright. Shape and size were
 * validated on the way in (`caps.ts`); the compact board preview is derived
 * once at write time and stored beside the payload so listing pages never
 * load payload blobs. Legacy rows with a null preview fall back to parsing
 * their payload until the trainer uploads again.
 */

/** One trainer's stored best: display name, opaque bundle, server clock. */
export type GhostEntry = {
  name: string
  payload: string
  updatedAt: number
}

/** One compact board row: preview metadata, whose it is, and where it stands. */
export type GhostBoardEntry = {
  rank: number
  trainerId: string
  name: string
  updatedAt: number
  ghost: GhostPreview | null
}

/** The board holds at most this many ghosts per default page. */
export const MAX_GHOST_ENTRIES = 100

/** The columns a single-ghost read needs: the full payload included. */
const GHOST_COLUMNS = {
  name: ghostBests.name,
  payload: ghostBests.payload,
  updatedAt: ghostBests.updatedAt,
}

/**
 * Stores `payload` as this trainer's ghost, replacing any previous upload.
 * Always stored: the latest cup-winning team is the best by definition, so
 * there is no comparison and no keep-the-old path. The compact preview is
 * derived from the bundle here so every write keeps the board column current.
 */
export function submitGhost(
  db: Database,
  trainerId: string,
  payload: string,
  name: string,
  now: number = Date.now(),
): { stored: true; entry: GhostEntry } {
  const entry = { name, payload, updatedAt: now }
  const preview = parsePreviewJson(payload)
  const storedPreview = preview === null ? null : JSON.stringify(preview)
  drizzle(db)
    .insert(ghostBests)
    .values({ trainerId, ...entry, preview: storedPreview })
    .onConflictDoUpdate({
      target: ghostBests.trainerId,
      set: { ...entry, preview: storedPreview },
    })
    .run()
  return { stored: true, entry }
}

/** The trainer's stored ghost, or `undefined` when none was ever uploaded. */
export function readGhost(
  db: Database,
  trainerId: string,
): GhostEntry | undefined {
  return drizzle(db)
    .select(GHOST_COLUMNS)
    .from(ghostBests)
    .where(eq(ghostBests.trainerId, trainerId))
    .get()
}

/** How many ghosts are stored in total, for the board's paging metadata. */
export function countGhostBoard(db: Database): number {
  const row = drizzle(db).select({ total: count() }).from(ghostBests).get()
  return row?.total ?? 0
}

/**
 * The public board window: the newest uploads first, trainer id breaking
 * ties, offset by `offset` and bounded by `limit`. Rank stays board-global
 * (1-based over the full ordering), so page two starts where page one ended
 * even though the SQL read never touches payloads for previewed rows.
 */
export function readGhostBoard(
  db: Database,
  limit: number = MAX_GHOST_ENTRIES,
  offset: number = 0,
): GhostBoardEntry[] {
  const rows = drizzle(db)
    .select({
      trainerId: ghostBests.trainerId,
      name: ghostBests.name,
      updatedAt: ghostBests.updatedAt,
      preview: ghostBests.preview,
    })
    .from(ghostBests)
    .orderBy(desc(ghostBests.updatedAt), asc(ghostBests.trainerId))
    .limit(limit)
    .offset(offset)
    .all()

  const previews = rows.map((row) => parsePreviewJson(row.preview))
  const legacyIds = rows
    .filter((_, index) => previews[index] === null)
    .map((row) => row.trainerId)
  if (legacyIds.length > 0) {
    const legacyRows = drizzle(db)
      .select({
        trainerId: ghostBests.trainerId,
        payload: ghostBests.payload,
      })
      .from(ghostBests)
      .where(inArray(ghostBests.trainerId, legacyIds))
      .all()
    const payloads = new Map(
      legacyRows.map((row) => [row.trainerId, row.payload]),
    )
    for (const [index, row] of rows.entries()) {
      if (previews[index] !== null) continue
      const payload = payloads.get(row.trainerId)
      previews[index] = payload === undefined ? null : parsePreviewJson(payload)
    }
  }

  return rows.map((row, index) => ({
    rank: offset + index + 1,
    trainerId: row.trainerId,
    name: row.name,
    updatedAt: row.updatedAt,
    ghost: previews[index] ?? null,
  }))
}
