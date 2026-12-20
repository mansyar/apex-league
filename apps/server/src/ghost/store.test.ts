import { Database } from "bun:sqlite"
import { describe, expect, test } from "bun:test"
import { migrate } from "../migrate"
import { validGhostBundle } from "./fixtures"
import {
  countGhostBoard,
  MAX_GHOST_ENTRIES,
  readGhost,
  readGhostBoard,
  submitGhost,
} from "./store"

function testDatabase(): Database {
  const db = new Database(":memory:")
  migrate(db)
  return db
}

function payloadFor(seed: number): string {
  return JSON.stringify({ ...validGhostBundle(), seed })
}

function previewFor(seed: number) {
  return {
    simVersion: 1,
    seed,
    day: 7,
    round: 3,
    player: {
      name: "Ember Drake",
      element: "fire",
      kit: ["pyre_strike", "cinder_guard"],
    },
  }
}

function insertTrainer(db: Database, id: string): void {
  db.run(
    "INSERT INTO trainers (id, name, passphrase_hash, passphrase_salt, created_at) VALUES (?, ?, ?, ?, ?)",
    [id, "Ada", "hash", "salt", 1],
  )
}

describe("ghost store", () => {
  test("reads nothing before the first upload", () => {
    const db = testDatabase()
    try {
      expect(readGhost(db, "trn_ghost")).toBeUndefined()
      expect(readGhostBoard(db)).toEqual([])
      expect(countGhostBoard(db)).toBe(0)
    } finally {
      db.close()
    }
  })

  test("the first upload stores payload, preview, name, and the submission time", () => {
    const db = testDatabase()
    try {
      const outcome = submitGhost(db, "trn_ghost", payloadFor(1), "Ada", 1000)
      expect(outcome).toEqual({
        stored: true,
        entry: { name: "Ada", payload: payloadFor(1), updatedAt: 1000 },
      })
      expect(readGhost(db, "trn_ghost")).toEqual(outcome.entry)
      const stored = db
        .query("SELECT preview FROM ghost_bests WHERE trainer_id = ?")
        .get("trn_ghost") as { preview: string | null }
      expect(JSON.parse(stored.preview ?? "null")).toEqual(previewFor(1))
    } finally {
      db.close()
    }
  })

  test("the latest upload wins: no comparison, the stored row and preview are replaced", () => {
    const db = testDatabase()
    try {
      submitGhost(db, "trn_ghost", payloadFor(1), "Ada", 1000)
      const outcome = submitGhost(db, "trn_ghost", payloadFor(2), "Ada", 2000)
      expect(outcome.entry).toEqual({
        name: "Ada",
        payload: payloadFor(2),
        updatedAt: 2000,
      })
      expect(readGhost(db, "trn_ghost")?.payload).toBe(payloadFor(2))
      expect(readGhostBoard(db)[0]?.ghost).toEqual(previewFor(2))
    } finally {
      db.close()
    }
  })

  test("a rename lands on the next upload, like the leaderboard", () => {
    const db = testDatabase()
    try {
      submitGhost(db, "trn_ghost", payloadFor(1), "Ada", 1000)
      submitGhost(db, "trn_ghost", payloadFor(2), "Bex", 2000)
      expect(readGhost(db, "trn_ghost")?.name).toBe("Bex")
    } finally {
      db.close()
    }
  })

  test("trainers never share a row", () => {
    const db = testDatabase()
    try {
      submitGhost(db, "trn_ada", payloadFor(1), "Ada", 1000)
      submitGhost(db, "trn_bex", payloadFor(2), "Bex", 2000)
      expect(readGhost(db, "trn_ada")?.payload).toBe(payloadFor(1))
      expect(readGhost(db, "trn_bex")?.payload).toBe(payloadFor(2))
    } finally {
      db.close()
    }
  })

  test("the board is newest first, then trainer id, ranked by position, with compact previews", () => {
    const db = testDatabase()
    try {
      submitGhost(db, "trn_bex", payloadFor(2), "Bex", 2000)
      submitGhost(db, "trn_ada", payloadFor(1), "Ada", 2000)
      submitGhost(db, "trn_cyd", payloadFor(3), "Cyd", 1000)
      const board = readGhostBoard(db)
      expect(board).toEqual([
        {
          rank: 1,
          trainerId: "trn_ada",
          name: "Ada",
          updatedAt: 2000,
          ghost: previewFor(1),
        },
        {
          rank: 2,
          trainerId: "trn_bex",
          name: "Bex",
          updatedAt: 2000,
          ghost: previewFor(2),
        },
        {
          rank: 3,
          trainerId: "trn_cyd",
          name: "Cyd",
          updatedAt: 1000,
          ghost: previewFor(3),
        },
      ])
      for (const entry of board) {
        expect(entry.ghost).not.toHaveProperty("rival")
        expect(entry.ghost?.player).not.toHaveProperty("stats")
        expect(entry.ghost).not.toHaveProperty("events")
        expect(entry).not.toHaveProperty("payload")
      }
    } finally {
      db.close()
    }
  })

  test("a page keeps global ranks and leaves the total intact", () => {
    const db = testDatabase()
    try {
      for (let n = 0; n < 5; n += 1) {
        submitGhost(db, `trn_${n}`, payloadFor(n), `Trainer ${n}`, 1000 + n)
      }
      expect(countGhostBoard(db)).toBe(5)
      expect(readGhostBoard(db, 2, 1).map((row) => row.rank)).toEqual([2, 3])
      expect(readGhostBoard(db, 2, 1).map((row) => row.trainerId)).toEqual([
        "trn_3",
        "trn_2",
      ])
      expect(readGhostBoard(db, 2, 3).map((row) => row.rank)).toEqual([4, 5])
      expect(readGhostBoard(db, 2, 10)).toEqual([])
      expect(countGhostBoard(db)).toBe(5)
    } finally {
      db.close()
    }
  })

  test("the default board holds the hundred newest ghosts while the total counts all", () => {
    const db = testDatabase()
    try {
      for (let n = 0; n < MAX_GHOST_ENTRIES + 2; n += 1) {
        const id = `trn_${String(n).padStart(3, "0")}`
        submitGhost(db, id, payloadFor(n), `Trainer ${n}`, 1000 + n)
      }
      const board = readGhostBoard(db)
      expect(board).toHaveLength(MAX_GHOST_ENTRIES)
      expect(board[0]?.trainerId).toBe(
        `trn_${String(MAX_GHOST_ENTRIES + 1).padStart(3, "0")}`,
      )
      expect(board[0]?.rank).toBe(1)
      expect(board[MAX_GHOST_ENTRIES - 1]?.rank).toBe(MAX_GHOST_ENTRIES)
      expect(countGhostBoard(db)).toBe(MAX_GHOST_ENTRIES + 2)
      expect(readGhostBoard(db, 10, MAX_GHOST_ENTRIES)).toHaveLength(2)
    } finally {
      db.close()
    }
  })

  test("legacy rows with a null preview fall back to parsing their payload", () => {
    const db = testDatabase()
    try {
      insertTrainer(db, "trn_legacy")
      db.run(
        "INSERT INTO ghost_bests (trainer_id, payload, name, updated_at) VALUES (?, ?, ?, ?)",
        ["trn_legacy", payloadFor(7), "Legacy", 500],
      )
      expect(readGhostBoard(db)).toEqual([
        {
          rank: 1,
          trainerId: "trn_legacy",
          name: "Legacy",
          updatedAt: 500,
          ghost: previewFor(7),
        },
      ])
    } finally {
      db.close()
    }
  })

  test("previewed rows list without parsing their payload blob", () => {
    const db = testDatabase()
    try {
      insertTrainer(db, "trn_preview")
      db.run(
        "INSERT INTO ghost_bests (trainer_id, payload, preview, name, updated_at) VALUES (?, ?, ?, ?, ?)",
        [
          "trn_preview",
          "not-json-at-all",
          JSON.stringify(previewFor(9)),
          "Previewed",
          500,
        ],
      )
      expect(readGhostBoard(db)[0]?.ghost).toEqual(previewFor(9))
    } finally {
      db.close()
    }
  })

  test("a malformed legacy payload never crashes the board", () => {
    const db = testDatabase()
    try {
      insertTrainer(db, "trn_broken")
      db.run(
        "INSERT INTO ghost_bests (trainer_id, payload, name, updated_at) VALUES (?, ?, ?, ?)",
        ["trn_broken", "not-json", "Broken", 500],
      )
      expect(readGhostBoard(db)).toEqual([
        {
          rank: 1,
          trainerId: "trn_broken",
          name: "Broken",
          updatedAt: 500,
          ghost: null,
        },
      ])
    } finally {
      db.close()
    }
  })
})
