import { Database } from "bun:sqlite"
import { randomUUID } from "node:crypto"
import { existsSync, linkSync, rmSync, statSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import { type BootEnv, databasePath } from "../../apps/server/src/env"

/**
 * The `backup:db` command (FR-7, AC-7). A backup has to be safe to take from a
 * live server, so the snapshot is made with SQLite's own `VACUUM INTO`: it
 * reads a transactionally consistent copy - committed WAL frames included -
 * without asking the server to stop. The copy is written to a temporary file
 * in the destination directory, integrity-checked there, and only then linked
 * onto the destination (an atomic publish that refuses an existing file), so
 * a failed backup never leaves a half-written file where an operator (or a
 * restore script) expects a finished one.
 */

export const BACKUP_USAGE = `Usage: bun run backup:db -- [--source <db>] --out <file>

  --source <db>  SQLite database to copy (default: $DATABASE_PATH, or the
                 server default ./data/apex.sqlite)
  --out <file>   Destination file. Required, and must not already exist.
  -h, --help     Show this help.

The snapshot includes committed WAL data, is integrity-checked before it is
accepted, and refuses to overwrite an existing destination.`

export interface BackupOptions {
  readonly source: string
  readonly out: string
}

export interface BackupArgs {
  readonly source?: string
  readonly out?: string
  readonly help: boolean
}

/** Parses `--source`/`--out` in both `--flag value` and `--flag=value` forms. */
export function parseBackupArgs(argv: readonly string[]): BackupArgs {
  let source: string | undefined
  let out: string | undefined

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string
    if (arg === "--help" || arg === "-h") return { source, out, help: true }
    const [flag, inline] = splitFlag(arg)
    if (flag !== "--source" && flag !== "--out") {
      throw new Error(`unknown argument: ${arg}\n${BACKUP_USAGE}`)
    }
    const value = inline ?? argv[++i]
    if (value === undefined || value === "") {
      throw new Error(`${flag} requires a value\n${BACKUP_USAGE}`)
    }
    if (flag === "--source") source = value
    else out = value
  }
  return { source, out, help: false }
}

function splitFlag(arg: string): readonly [string, string | undefined] {
  const eq = arg.indexOf("=")
  if (eq === -1) return [arg, undefined]
  return [arg.slice(0, eq), arg.slice(eq + 1)]
}

/** The temporary sibling the snapshot is built in, named so it can never be
 * mistaken for a finished backup and cleaned up by prefix if a run dies. */
function tempPathFor(out: string): string {
  return join(
    dirname(resolve(out)),
    `.${basename(out)}.tmp-${process.pid}-${randomUUID()}`,
  )
}

/** Removes the temp file and any sidecars a probe open may have created. */
function removeTemp(temp: string): void {
  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    rmSync(`${temp}${suffix}`, { force: true })
  }
}

/** Reads back the snapshot's integrity verdict; only `ok` is accepted. */
function assertIntegrity(temp: string): void {
  const probe = new Database(temp, { readonly: true })
  try {
    const row = probe.query("PRAGMA integrity_check").get() as Record<
      string,
      unknown
    > | null
    const verdict = row ? Object.values(row)[0] : undefined
    if (verdict !== "ok") {
      throw new Error(`integrity_check returned ${String(verdict)}`)
    }
  } finally {
    probe.close()
  }
}

/**
 * Copies `source` to `out` as a validated snapshot. Throws - naming the paths
 * involved - when the source is missing, the destination already exists, or
 * the snapshot cannot be produced or verified; on any throw, neither the
 * destination nor a temp file is left behind.
 */
export function backupDatabase(options: BackupOptions): BackupOptions {
  const { source, out } = options
  const sourceStats = statSync(source, { throwIfNoEntry: false })
  if (!sourceStats) {
    throw new Error(`backup source does not exist: ${source}`)
  }
  if (!sourceStats.isFile()) {
    throw new Error(`backup source is not a file: ${source}`)
  }
  if (sourceStats.size === 0) {
    // An empty file would open as a brand-new, table-less database and
    // "succeed" - the worst possible answer to a truncated live database.
    throw new Error(`backup source is empty: ${source}`)
  }
  if (existsSync(out)) {
    throw new Error(`backup destination already exists: ${out}`)
  }

  const temp = tempPathFor(out)
  try {
    const db = new Database(source, { readonly: true })
    try {
      // Match the server's own write tolerance: a live database under a
      // checkpoint must not fail the backup instantly with SQLITE_BUSY.
      db.exec("PRAGMA busy_timeout = 5000")
      // A bound parameter is not accepted here, so the literal is quoted by
      // doubling embedded single quotes - the one escape SQLite strings have.
      db.exec(`VACUUM INTO '${temp.replace(/'/g, "''")}'`)
    } finally {
      db.close(false)
    }

    assertIntegrity(temp)

    // Publish with link(2), which fails atomically with EEXIST if the
    // destination appeared since the check above. A rename would silently
    // overwrite on POSIX, and destroying the file a previous backup made is
    // the one failure this command exists to prevent.
    try {
      linkSync(temp, out)
    } catch (cause) {
      if ((cause as { code?: string }).code === "EEXIST") {
        throw new Error(`backup destination already exists: ${out}`, { cause })
      }
      throw cause
    }
    removeTemp(temp)
    return { source: resolve(source), out: resolve(out) }
  } catch (cause) {
    removeTemp(temp)
    if (
      cause instanceof Error &&
      cause.message.startsWith("backup destination already exists:")
    ) {
      throw cause
    }
    const detail = cause instanceof Error ? cause.message : String(cause)
    throw new Error(`backup failed (${source} -> ${out}): ${detail}`, { cause })
  }
}

/**
 * CLI entry. The source falls back to the server's own `DATABASE_PATH`
 * resolution, so `bun run backup:db -- --out <file>` against a deployed
 * container targets exactly the file the server is writing.
 */
export async function main(
  argv: readonly string[] = process.argv.slice(2),
  env: BootEnv = process.env,
): Promise<number> {
  let args: BackupArgs
  try {
    args = parseBackupArgs(argv)
  } catch (cause) {
    console.error(cause instanceof Error ? cause.message : String(cause))
    return 1
  }

  if (args.help) {
    console.log(BACKUP_USAGE)
    return 0
  }
  if (!args.out) {
    console.error(`error: --out is required\n${BACKUP_USAGE}`)
    return 1
  }

  const source = args.source ?? databasePath(env)
  try {
    const done = backupDatabase({ source, out: args.out })
    console.log(`backup written: ${done.out} (from ${done.source})`)
    return 0
  } catch (cause) {
    console.error(
      `error: ${cause instanceof Error ? cause.message : String(cause)}`,
    )
    return 1
  }
}

if (import.meta.main) {
  main().then((code) => process.exit(code))
}
