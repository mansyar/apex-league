# Phase 4: Backup CLI and operations runbook — evidence

Status: verified. Executed directly by the primary (plan marks P4.T2
primary-executed; P4.T1 was taken in the same pass rather than delegated, so
the atomic snapshot seam is reviewed in one place).

## What shipped

- `scripts/backup/db.ts`: `backupDatabase({source, out})` (transactionally
  consistent VACUUM INTO of the source, integrity-checked, atomic
  temp-in-destination-dir + `renameSync`, overwrite refusal before any work,
  source-must-exist refusal, temp cleanup on every path) and `main()`
  parsing `--source`/`--out`/`-h`, defaulting the source via the server's
  own `databasePath()` so `DATABASE_PATH` and the `data/apex.sqlite`
  fallback match boot exactly. Root `backup:db` script registered.
- `scripts/backup/db.test.ts` (10 tests): WAL-active populated backup
  (committed row present, destination integrity `ok`), existing destination
  refused with bytes unchanged, missing source, unusable destination dir,
  default-source override and `DATABASE_PATH` default, paths with spaces,
  `--out` required, help exit 0, unknown flag, no temp debris.
- `docs/runbooks/sqlite-backup.md`: daily schedule off the volume, retention
  (keep 14 + monthly 6), restore beside the live DB, verify (integrity +
  schema version + row counts move), boot pragmas, `LIVE_MAX_ROOMS`,
  graceful shutdown.
- `README.md` (API container section): `LIVE_MAX_ROOMS`, `/live` origin
  guard, backup command + shutdown paragraph linking the runbook.
- `conductor/workflow.md`: stale "No automated backup exists yet" replaced
  with the backup command, runbook, pragmas, room cap, and shutdown.

## Verification (this host)

- `bun test scripts/backup --timeout 120000` → 10 pass, 0 fail.
- Subprocess smoke: `bun run backup:db` against a populated file-backed DB
  wrote `backup written: ...`; a second run to the same destination refused
  with exit 1 and left no temp files.
- `bun run test:fast` → 4,832 pass, 2 skip, 0 fail (324 files).
- `bun run check` → no type errors (1,833 files).
- `bun run lint` → exit 0 after `biome check --write` on the two new files;
  15 pre-existing warnings remain in untouched files only.
