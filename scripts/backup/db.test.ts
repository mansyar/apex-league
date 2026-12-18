import { Database } from "bun:sqlite"
import { describe, expect, test } from "bun:test"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { openDatabase } from "../../apps/server/src/db"
import { backupDatabase, main, parseBackupArgs } from "./db"

/**
 * The backup command's contract (AC-7): a snapshot of a WAL-active, populated
 * database contains the latest committed rows and integrity-checks cleanly,
 * while every failure mode leaves neither a destination nor temp debris.
 */

function withTempDir(run: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "apex-backup-"))
  try {
    run(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** A populated WAL database whose connection stays open, like a live server. */
function populatedSource(path: string): Database {
  const db = openDatabase(path)
  db.query(
    "INSERT INTO trainers (id, name, passphrase_hash, passphrase_salt, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run("trainer-1", "Ada", "hash", "salt", 1)
  db.query(
    "INSERT INTO saves (trainer_id, payload, saved_at, received_at) VALUES (?, ?, ?, ?)",
  ).run("trainer-1", "payload-1", 10, 11)
  return db
}

function trainerNames(path: string): string[] {
  const db = new Database(path, { readonly: true })
  try {
    const rows = db.query("SELECT name FROM trainers ORDER BY name").all() as {
      name: string
    }[]
    return rows.map((row) => row.name)
  } finally {
    db.close()
  }
}

function integrity(path: string): unknown {
  const db = new Database(path, { readonly: true })
  try {
    const row = db.query("PRAGMA integrity_check").get() as Record<
      string,
      unknown
    > | null
    return row ? Object.values(row)[0] : undefined
  } finally {
    db.close()
  }
}

describe("backupDatabase", () => {
  test("backs up a WAL-active populated database with integrity intact", () => {
    withTempDir((dir) => {
      const source = join(dir, "apex.sqlite")
      const out = join(dir, "snapshots", "backup-1.sqlite")
      const live = populatedSource(source)
      try {
        // The destination directory must exist; the command creates the file.
        mkdirSync(join(dir, "snapshots"))
        const done = backupDatabase({ source, out })
        expect(done.out).toBe(out)
        expect(trainerNames(out)).toEqual(["Ada"])
        expect(integrity(out)).toBe("ok")
        // Success leaves only the final destination - no temp debris.
        expect(readdirSync(join(dir, "snapshots"))).toEqual(["backup-1.sqlite"])
      } finally {
        live.close()
      }
    })
  })

  test("fails without partial output when the source is missing", () => {
    withTempDir((dir) => {
      const source = join(dir, "absent.sqlite")
      const out = join(dir, "backup.sqlite")
      expect(() => backupDatabase({ source, out })).toThrow(
        `backup source does not exist: ${source}`,
      )
      expect(existsSync(out)).toBe(false)
      expect(readdirSync(dir)).toEqual([])
    })
  })

  test("refuses to overwrite an existing destination and leaves it untouched", () => {
    withTempDir((dir) => {
      const source = join(dir, "apex.sqlite")
      const out = join(dir, "backup.sqlite")
      writeFileSync(out, "sentinel")
      const before = readFileSync(out)
      const live = populatedSource(source)
      try {
        expect(() => backupDatabase({ source, out })).toThrow(
          `backup destination already exists: ${out}`,
        )
        expect(readFileSync(out)).toEqual(before)
        expect(readdirSync(dir).sort()).toContain("backup.sqlite")
        expect(readdirSync(dir).some((entry) => entry.includes(".tmp-"))).toBe(
          false,
        )
      } finally {
        live.close()
      }
    })
  })

  test("fails cleanly when the destination directory is missing", () => {
    withTempDir((dir) => {
      const source = join(dir, "apex.sqlite")
      const out = join(dir, "absent-dir", "backup.sqlite")
      const live = populatedSource(source)
      try {
        expect(() => backupDatabase({ source, out })).toThrow(out)
        expect(existsSync(out)).toBe(false)
        expect(readdirSync(dir).some((entry) => entry.includes(".tmp-"))).toBe(
          false,
        )
      } finally {
        live.close()
      }
    })
  })

  test("fails cleanly on a corrupt source and clears the temp file", () => {
    withTempDir((dir) => {
      const source = join(dir, "corrupt.sqlite")
      const out = join(dir, "backup.sqlite")
      writeFileSync(source, "this is not a sqlite database")
      expect(() => backupDatabase({ source, out })).toThrow(source)
      expect(existsSync(out)).toBe(false)
      expect(readdirSync(dir)).toEqual(["corrupt.sqlite"])
    })
  })

  test("handles paths with spaces", () => {
    withTempDir((dir) => {
      const spaced = join(dir, "dir with spaces")
      mkdirSync(spaced)
      const source = join(spaced, "my apex.sqlite")
      const out = join(spaced, "my backup.sqlite")
      const live = populatedSource(source)
      try {
        backupDatabase({ source, out })
        expect(trainerNames(out)).toEqual(["Ada"])
        expect(readdirSync(spaced).sort()).toEqual([
          "my apex.sqlite",
          "my apex.sqlite-shm",
          "my apex.sqlite-wal",
          "my backup.sqlite",
        ])
      } finally {
        live.close()
      }
    })
  })

  test("fails cleanly on an empty source file instead of backing up nothing", () => {
    withTempDir((dir) => {
      const source = join(dir, "empty.sqlite")
      const out = join(dir, "backup.sqlite")
      writeFileSync(source, "")
      expect(() => backupDatabase({ source, out })).toThrow(
        `backup source is empty: ${source}`,
      )
      expect(existsSync(out)).toBe(false)
      expect(readdirSync(dir)).toEqual(["empty.sqlite"])
    })
  })

  test("fails cleanly when the source is a directory", () => {
    withTempDir((dir) => {
      const source = join(dir, "a-directory")
      mkdirSync(source)
      const out = join(dir, "backup.sqlite")
      expect(() => backupDatabase({ source, out })).toThrow(
        `backup source is not a file: ${source}`,
      )
      expect(existsSync(out)).toBe(false)
    })
  })
})

describe("backup CLI", () => {
  test("defaults the source to DATABASE_PATH", async () => {
    await withTempDirAsync(async (dir) => {
      const source = join(dir, "apex.sqlite")
      const out = join(dir, "backup.sqlite")
      const live = populatedSource(source)
      try {
        const code = await main(["--out", out], { DATABASE_PATH: source })
        expect(code).toBe(0)
        expect(trainerNames(out)).toEqual(["Ada"])
      } finally {
        live.close()
      }
    })
  })

  test("requires --out", async () => {
    await withTempDirAsync(async (dir) => {
      const code = await main([], { DATABASE_PATH: join(dir, "x.sqlite") })
      expect(code).not.toBe(0)
      expect(readdirSync(dir)).toEqual([])
    })
  })

  test("honours an explicit --source over DATABASE_PATH", async () => {
    await withTempDirAsync(async (dir) => {
      const source = join(dir, "apex.sqlite")
      const out = join(dir, "backup.sqlite")
      const live = populatedSource(source)
      try {
        const code = await main(["--source", source, `--out=${out}`], {
          DATABASE_PATH: join(dir, "elsewhere.sqlite"),
        })
        expect(code).toBe(0)
        expect(trainerNames(out)).toEqual(["Ada"])
      } finally {
        live.close()
      }
    })
  })

  test("--help exits zero and unknown arguments fail", async () => {
    expect(await main(["--help"], {})).toBe(0)
    expect(await main(["--bogus"], {})).not.toBe(0)
    expect(() => parseBackupArgs(["--out"])).toThrow("--out requires a value")
    expect(parseBackupArgs(["--source=a", "--out", "b"])).toEqual({
      source: "a",
      out: "b",
      help: false,
    })
  })
})

async function withTempDirAsync(
  run: (dir: string) => Promise<void>,
): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "apex-backup-"))
  try {
    await run(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
