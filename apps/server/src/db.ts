import { Database } from "bun:sqlite"
import { statSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { migrate } from "./migrate"

/**
 * Opening the database is the one boot step that must never degrade quietly: a
 * server that cannot persist saves but still answers requests loses a player's
 * progress silently. Every failure here therefore throws, naming the path, and
 * the entry point lets the process die.
 */

function isInMemory(path: string): boolean {
  return path === ":memory:" || path.startsWith("file::memory:")
}

function assertUsableParent(path: string): void {
  const parent = dirname(resolve(path))
  const stats = statSync(parent, { throwIfNoEntry: false })
  if (!stats) {
    throw new Error(
      `cannot open the database at ${path}: directory ${parent} does not exist`,
    )
  }
  if (!stats.isDirectory()) {
    throw new Error(
      `cannot open the database at ${path}: ${parent} is not a directory`,
    )
  }
}

const BUSY_TIMEOUT_MS = 5000

/**
 * SQLite defaults are tuned for a single embedded process: foreign keys are off
 * until asked for, a second writer fails immediately instead of waiting, and
 * rollback-journal mode fsyncs each commit. Durability settings are applied on
 * every open so no caller can forget them, then read back because a pragma can
 * be accepted without taking effect (WAL on an in-memory or read-only file).
 */
function pragmaValue(db: Database, pragma: string): unknown {
  const row = db.query(`PRAGMA ${pragma}`).get() as Record<
    string,
    unknown
  > | null
  return row ? Object.values(row)[0] : undefined
}

function applyDurabilityPragmas(db: Database, path: string): void {
  db.exec("PRAGMA foreign_keys = ON")
  db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`)

  if (pragmaValue(db, "foreign_keys") !== 1) {
    throw new Error("foreign_keys stayed off")
  }
  if (pragmaValue(db, "busy_timeout") !== BUSY_TIMEOUT_MS) {
    throw new Error(`busy_timeout did not become ${BUSY_TIMEOUT_MS}`)
  }

  if (!isInMemory(path)) {
    db.exec("PRAGMA journal_mode = WAL")
    const mode = pragmaValue(db, "journal_mode")
    if (typeof mode !== "string" || mode.toLowerCase() !== "wal") {
      throw new Error(`journal_mode is ${String(mode)}, expected wal`)
    }
  }
}

/**
 * Opens (creating if needed) the SQLite database at `path`, applies the
 * durability pragmas, and brings its schema up to date. `:memory:` skips the
 * filesystem checks and WAL (SQLite has no WAL for in-memory databases) and is
 * what the route tests use, so no test needs a file or a port.
 */
export function openDatabase(path: string): Database {
  if (!isInMemory(path)) assertUsableParent(path)

  let db: Database
  try {
    db = new Database(path, { create: true })
  } catch (cause) {
    throw new Error(`cannot open the database at ${path}`, { cause })
  }

  try {
    applyDurabilityPragmas(db, path)
  } catch (cause) {
    db.close()
    throw new Error(`cannot configure the database at ${path}`, { cause })
  }

  try {
    migrate(db)
  } catch (cause) {
    db.close()
    throw new Error(`cannot migrate the database at ${path}`, { cause })
  }

  return db
}
