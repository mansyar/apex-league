import type { Database } from "bun:sqlite"
import { describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { openDatabase } from "./db"
import { schemaVersion } from "./migrate"

function scratchDir(): string {
  return mkdtempSync(join(tmpdir(), "apex-server-db-"))
}

/**
 * Reads a pragma's effective value through its result row rather than trusting
 * the assignment: SQLite accepts some pragmas without applying them. The column
 * name differs per pragma, so the first value is the whole answer.
 */
function pragmaValue(db: Database, pragma: string): unknown {
  const row = db.query(`PRAGMA ${pragma}`).get() as Record<string, unknown>
  return Object.values(row)[0]
}

describe("openDatabase", () => {
  test("opens a file database and migrates it", () => {
    const dir = scratchDir()
    try {
      const db = openDatabase(join(dir, "apex.sqlite"))
      try {
        expect(schemaVersion(db)).toBe("0004_ghost_preview.sql")
      } finally {
        db.close()
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("opens in-memory without touching the filesystem", () => {
    const db = openDatabase(":memory:")
    try {
      expect(schemaVersion(db)).toBe("0004_ghost_preview.sql")
      // SQLite cannot use WAL without a file; the gate must leave it alone.
      expect(pragmaValue(db, "journal_mode")).toBe("memory")
      expect(pragmaValue(db, "foreign_keys")).toBe(1)
      expect(pragmaValue(db, "busy_timeout")).toBe(5000)
    } finally {
      db.close()
    }
  })

  test("enables WAL, foreign keys, and the busy timeout on a file database", () => {
    const dir = scratchDir()
    try {
      const db = openDatabase(join(dir, "apex.sqlite"))
      try {
        expect(pragmaValue(db, "journal_mode")).toBe("wal")
        expect(pragmaValue(db, "foreign_keys")).toBe(1)
        expect(pragmaValue(db, "busy_timeout")).toBe(5000)
      } finally {
        db.close()
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("enforces foreign key cascades when a trainer is deleted", () => {
    const dir = scratchDir()
    try {
      const db = openDatabase(join(dir, "apex.sqlite"))
      try {
        db.run(
          "INSERT INTO trainers (id, name, passphrase_hash, passphrase_salt, created_at) VALUES (?, ?, ?, ?, ?)",
          ["trainer-1", "Ash", "hash", "salt", 1],
        )
        db.run(
          "INSERT INTO saves (trainer_id, payload, saved_at, received_at) VALUES (?, ?, ?, ?)",
          ["trainer-1", "{}", 1, 1],
        )
        db.run("DELETE FROM trainers WHERE id = ?", ["trainer-1"])
        expect(
          db
            .query("SELECT trainer_id FROM saves WHERE trainer_id = ?")
            .get("trainer-1"),
        ).toBeNull()
      } finally {
        db.close()
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("fails loudly when the parent directory is missing, naming the path", () => {
    const dir = scratchDir()
    try {
      const target = join(dir, "no-such-dir", "apex.sqlite")
      expect(() => openDatabase(target)).toThrow(target)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("fails loudly when the parent path is a file, naming the path", () => {
    const dir = scratchDir()
    try {
      const blocker = join(dir, "not-a-dir")
      writeFileSync(blocker, "occupied")
      const target = join(blocker, "apex.sqlite")
      expect(() => openDatabase(target)).toThrow(target)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("rejects a save whose trainer does not exist", () => {
    const db = openDatabase(":memory:")
    try {
      expect(() =>
        db.run(
          "INSERT INTO saves (trainer_id, payload, saved_at, received_at) VALUES (?, ?, ?, ?)",
          ["no-such-trainer", "{}", 1, 1],
        ),
      ).toThrow()
    } finally {
      db.close()
    }
  })

  test("reopens a populated file database with rows and pragmas intact", () => {
    const dir = scratchDir()
    const path = join(dir, "apex.sqlite")
    try {
      const first = openDatabase(path)
      first.run(
        "INSERT INTO trainers (id, name, passphrase_hash, passphrase_salt, created_at) VALUES (?, ?, ?, ?, ?)",
        ["trainer-1", "Ash", "hash", "salt", 1],
      )
      first.run(
        "INSERT INTO saves (trainer_id, payload, saved_at, received_at) VALUES (?, ?, ?, ?)",
        ["trainer-1", "{}", 1, 1],
      )
      first.close()

      const reopened = openDatabase(path)
      try {
        expect(schemaVersion(reopened)).toBe("0004_ghost_preview.sql")
        expect(pragmaValue(reopened, "journal_mode")).toBe("wal")
        expect(pragmaValue(reopened, "foreign_keys")).toBe(1)
        expect(pragmaValue(reopened, "busy_timeout")).toBe(5000)
        expect(
          reopened
            .query("SELECT name FROM trainers WHERE id = ?")
            .get("trainer-1"),
        ).toEqual({ name: "Ash" })
      } finally {
        reopened.close()
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("fails loudly when the target path is a directory, naming the path", () => {
    const dir = scratchDir()
    try {
      const target = join(dir, "is-a-dir")
      mkdirSync(target)
      expect(() => openDatabase(target)).toThrow(target)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
