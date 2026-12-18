# SQLite backup and restore runbook

The API server keeps all durable state — trainers, saves, leaderboards,
ghosts — in one SQLite file (`DATABASE_PATH`, `/data/apex.sqlite` in
production). There is exactly one writer. This runbook covers taking a backup
that can actually be restored, keeping copies off the volume, and putting one
back. It is the operator companion to `conductor/workflow.md`'s emergency
procedures.

## Taking a backup

```bash
bun run backup:db -- --out <file>
bun run backup:db -- --source <db> --out <file>
```

- `--out <file>` is required and must not already exist. The command refuses
  to overwrite: a backup that silently replaces yesterday's copy is worse
  than no backup, because the loss is discovered during the restore.
- `--source <db>` defaults to `$DATABASE_PATH`, falling back to the server
  default `./data/apex.sqlite` — the same resolution the server itself uses,
  so the command run beside the server targets the live file.
- The snapshot is made with `VACUUM INTO`, so it is transactionally
  consistent and includes every committed WAL transaction. No server stop is
  needed to take it.
- The copy is built in a temporary file in the destination directory,
  integrity-checked (`PRAGMA integrity_check` must return `ok`), and only
  then renamed onto `--out`. On any failure — missing source, existing
  destination, missing destination directory, corrupt source — the command
  exits non-zero, names the paths involved, and leaves no partial output and
  no temp files behind.
- Success leaves exactly one new file: the destination. A healthy run prints
  `backup written: <out> (from <source>)`.

In the Coolify container the file lives on the `apex-data` volume at
`/data/apex.sqlite`, so a backup means running the command with the volume
mounted, e.g. `docker exec` into the running container or a one-off job with
the same volume attached:

```bash
bun run backup:db -- --source /data/apex.sqlite --out /data/backups/apex-2026-12-19.sqlite
```

Create the destination directory first — the command deliberately does not
create directories, so a typo'd path fails loudly instead of landing in an
unexpected place.

## Keeping backups off the volume

A backup on the same volume as the database protects against a bad deploy or
a corrupt file, not against losing the volume — which is the failure that
loses every player's saves. So:

- **Copy off-volume on a schedule.** After a successful `backup:db`, copy the
  file to somewhere that does not share the volume's fate (object storage, a
  second host, an encrypted archive). A nightly job is enough for the
  current scale; take an extra manual backup before any release that touches
  the database or the server image.
- **Retention.** Keep it simple and explicit: daily backups for 7 days,
  weekly backups for 4 weeks, and the pre-release backup until the release
  after next is verified. Delete by age on the destination, never by
  guessing which file is newest.
- **Test the restore** (next section) on a schedule, not during an incident.
  An untested backup is a hope, not a backup.
- The repository intentionally does not provision the off-volume destination
  or its credentials; that stays an operations choice outside the codebase.

## Verifying a backup (before you need it)

Never trust the copy on faith — verify before relying on it:

```bash
bun -e "const { Database } = require('bun:sqlite'); const db = new Database(process.argv[1], { readonly: true }); console.log(db.query('PRAGMA integrity_check').get()); console.log(db.query('SELECT count(*) AS trainers FROM trainers').get());" <file>
```

Expect `integrity_check` to return `ok` and row counts that match what the
live server had when the backup was taken. (`backup:db` already runs this
check before accepting a snapshot; re-running it on the stored copy catches
bit-rot and bad copies.)

## Restoring

1. **Stop the server first.** Restoring means replacing the database file;
   doing it under a running server invites the old connection to write back
   over the restored file.
2. Copy the chosen backup **over** `DATABASE_PATH` (keep the live file aside
   first — `apex.sqlite.pre-restore` — in case the restore itself is wrong).
3. Restart the server. Boot applies migrations and the durability pragmas
   (below); `GET /health` should report `status: "ok"` with the expected
   `schemaVersion`.
4. Spot-check with the verification query above against the restored file,
   and smoke-test a save load before sending traffic back.

## Database settings the restore inherits

`openDatabase` applies these on every boot, file-backed databases included:

- `PRAGMA foreign_keys = ON` — cascades (e.g. deleting a trainer removes its
  saves) are actually enforced.
- `PRAGMA busy_timeout = 5000` — a second writer waits instead of failing
  instantly.
- `PRAGMA journal_mode = WAL` for file-backed databases — committed writes
  are visible to a backup taken from a second connection, which is what makes
  the no-stop backup above correct. In-memory test databases have no WAL and
  are unaffected.

If a pragma cannot be applied, boot fails naming the database path rather
than serving saves that go nowhere.

## Server knobs worth knowing during an incident

- `LIVE_MAX_ROOMS` bounds simultaneously open realtime rooms (default 100;
  blank means default). At the cap, new rooms are rejected with the existing
  `room_full` error and no room is stored, while joins to existing rooms
  still work. An invalid value (zero, negative, non-numeric) fails boot
  naming `LIVE_MAX_ROOMS`.
- `/live` WebSocket upgrades require the exact configured `ALLOWED_ORIGIN`,
  or a same-host `Origin` when none is configured; anything else is refused
  with HTTP 403 before upgrade.
- Graceful shutdown: SIGINT/SIGTERM run one clean shutdown — stop the
  HTTP/WebSocket server, close the database, log the outcome, exit 0. Repeat
  signals during cleanup are ignored. A cleanup failure is logged and exits
  non-zero, so a supervisor that only watches exit codes still sees it.
