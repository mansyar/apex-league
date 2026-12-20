import { Database } from "bun:sqlite"
import { describe, expect, test } from "bun:test"
import {
  appliedMigrations,
  migrate,
  migrations,
  schemaVersion,
} from "./migrate"

function freshDatabase(): Database {
  return new Database(":memory:")
}

function tables(db: Database): string[] {
  const rows = db
    .query("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all() as { name: string }[]
  return rows.map((row) => row.name)
}

describe("migrations", () => {
  test("a fresh database gets the committed schema", () => {
    const db = freshDatabase()
    try {
      expect(schemaVersion(db)).toBeNull()
      expect(migrate(db)).toEqual([
        "0001_init.sql",
        "0002_leaderboard.sql",
        "0003_ghost.sql",
        "0004_ghost_preview.sql",
      ])
      expect(tables(db)).toEqual([
        "_migrations",
        "displaced_saves",
        "ghost_bests",
        "leaderboard_scores",
        "saves",
        "trainers",
      ])
      expect(schemaVersion(db)).toBe("0004_ghost_preview.sql")
    } finally {
      db.close()
    }
  })

  test("running again applies nothing and keeps the data", () => {
    const db = freshDatabase()
    try {
      migrate(db)
      db.run(
        "INSERT INTO trainers (id, name, passphrase_hash, passphrase_salt, created_at) VALUES (?, ?, ?, ?, ?)",
        ["trn_1", "Ada", "hash", "salt", 1_700_000_000_000],
      )

      // Boot runs the same code every time, so a second call must be a no-op
      // rather than a "table already exists" crash.
      expect(migrate(db)).toEqual([])
      expect(migrate(db)).toEqual([])

      const counted = db.query("SELECT count(*) AS n FROM trainers").get() as {
        n: number
      }
      expect(counted.n).toBe(1)
      expect(appliedMigrations(db)).toEqual([
        "0001_init.sql",
        "0002_leaderboard.sql",
        "0003_ghost.sql",
        "0004_ghost_preview.sql",
      ])
    } finally {
      db.close()
    }
  })

  test("the ledger records the applied filename once", () => {
    const db = freshDatabase()
    try {
      migrate(db)
      migrate(db)
      const rows = db
        .query("SELECT name FROM _migrations ORDER BY name")
        .all() as { name: string }[]
      expect(rows).toEqual([
        { name: "0001_init.sql" },
        { name: "0002_leaderboard.sql" },
        { name: "0003_ghost.sql" },
        { name: "0004_ghost_preview.sql" },
      ])
    } finally {
      db.close()
    }
  })

  test("upgrades a populated 0003 database to 0004 and is repeatable", () => {
    const db = freshDatabase()
    try {
      db.exec(
        "CREATE TABLE _migrations (name TEXT PRIMARY KEY NOT NULL, applied_at INTEGER NOT NULL)",
      )
      for (const migration of migrations().slice(0, 3)) {
        db.exec(migration.sql)
        db.run("INSERT INTO _migrations (name, applied_at) VALUES (?, ?)", [
          migration.name,
          1,
        ])
      }
      db.run(
        "INSERT INTO trainers (id, name, passphrase_hash, passphrase_salt, created_at) VALUES (?, ?, ?, ?, ?)",
        ["trn_1", "Ada", "hash", "salt", 1],
      )
      db.run(
        "INSERT INTO ghost_bests (trainer_id, payload, name, updated_at) VALUES (?, ?, ?, ?)",
        ["trn_1", '{"simVersion":1}', "Ada", 1700],
      )
      expect(schemaVersion(db)).toBe("0003_ghost.sql")

      expect(migrate(db)).toEqual(["0004_ghost_preview.sql"])
      expect(migrate(db)).toEqual([])
      expect(schemaVersion(db)).toBe("0004_ghost_preview.sql")

      const columns = db.query("PRAGMA table_info(ghost_bests)").all() as {
        name: string
        notnull: number
      }[]
      const preview = columns.find((column) => column.name === "preview")
      expect(preview?.notnull).toBe(0)
      expect(
        db
          .query(
            "SELECT payload, preview FROM ghost_bests WHERE trainer_id = ?",
          )
          .get("trn_1"),
      ).toEqual({ payload: '{"simVersion":1}', preview: null })
    } finally {
      db.close()
    }
  })
})
