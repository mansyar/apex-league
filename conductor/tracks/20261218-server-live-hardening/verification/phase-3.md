# Phase 3 verification — SQLite durability pragmas and graceful shutdown

## Scope

- `apps/server/src/db.ts`: `openDatabase` applies durability pragmas before
  `migrate`: `foreign_keys = ON`, `busy_timeout = 5000`, and (only when the path
  is not in-memory) `journal_mode = WAL`. Effective values are read back after
  setting because SQLite can accept a pragma without applying it. A pragma
  failure closes the handle and throws `cannot configure the database at
  ${path}` with the original cause; existing open/migrate errors are unchanged.
- `apps/server/src/db.test.ts`: file DB asserts effective `journal_mode = wal`,
  `foreign_keys = 1`, `busy_timeout = 5000`; `:memory:` asserts `journal_mode =
  memory` (never WAL) with FK and busy timeout still set; FK cascade test inserts
  a trainer and save, deletes the trainer, and asserts the save row is gone;
  failure-path tests cover missing parent, parent-is-file, and target-is-a-dir,
  each asserting the thrown error names the path. Temp dirs cleaned in `finally`.
- `apps/server/src/lifecycle.ts` (new): frozen `ShutdownDeps` /
  `ShutdownController` shape and `createShutdownController(deps)`. First
  `shutdown()` awaits `stopServer()`, then `closeDatabase()`, logs the outcome,
  then `exit(0)`; a thrown `stopServer` still runs `closeDatabase`, logs the
  failure text, and exits 1; a thrown `closeDatabase` logs and exits 1. Repeated
  or concurrent calls return the same promise and run cleanup/exit exactly once.
- `apps/server/src/lifecycle.test.ts` (new): fake-deps tests for happy-path order
  + exit 0, concurrent/repeat calls (same promise, deps once), `stopServer`
  rejection still closing DB and exiting 1 with the error logged, and
  `closeDatabase` throw logging and exiting 1.
- `apps/server/src/main.ts`: builds the controller with
  `stopServer: async () => { await app.stop() }`, `closeDatabase: () => db.close()`,
  `log: console.log`, `exit: process.exit`; registers `SIGINT` and `SIGTERM`
  handlers calling `void shutdown.shutdown()` after listen. The boot path still
  has no try/catch on purpose.
- `apps/server/src/boot.test.ts`: existing unreachable-database subprocess test
  unchanged. Added a real-boot SIGTERM subprocess test (free port probe, temp
  `DATABASE_PATH`, poll `/health` 200, send `SIGTERM`, assert exit 0, shutdown
  outcome logged on stdout, empty stderr, and the temp DB reopens cleanly at
  `0003_ghost.sql`), gated with `test.skipIf(process.platform === "win32")`.

## Windows gating

The real-boot signal test is explicitly skipped on Windows: Bun subprocesses on
win32 cannot receive SIGTERM/SIGINT as a catchable signal (the process dies with
exit 143/1 or the handler never runs; primary-probed). Signal delivery is not
faked; production runs Linux containers, where the test runs. The observable
output on this win32 verification run is `1 skip` for that test.

## Commands

| Command | Result |
| --- | --- |
| `bun test apps/server/src/db.test.ts apps/server/src/lifecycle.test.ts apps/server/src/boot.test.ts apps/server/src/app.test.ts --timeout 120000` | 17 pass, 1 skip (win32-gated signal test), 0 fail, 38 expect() calls across 4 files |
| `bun run test:fast` | 4,822 pass, 2 skip, 0 fail across 323 files |
| `bun run check` | no type errors in 1,828 files across 6 projects |
| `bun run lint` | exit 0; 15 pre-existing warnings only (`apps/client/src/battleUI.test.ts`, `scripts/deploy/workflow.test.ts`) |

## Manual review

- File DB is effectively WAL: `PRAGMA journal_mode` read back returns `wal` after
  `openDatabase` on a temp file, alongside `foreign_keys = 1` and `busy_timeout =
  5000`.
- FK cascade enforced: deleting a trainer removes its `saves` row through
  `ON DELETE CASCADE`, proving `foreign_keys = ON` is active on the connection.
- `:memory:` unaffected: `journal_mode` remains `memory`, while FK and busy
  timeout are still applied.
- Failure paths: pragma failure closes the handle and throws naming the path
  (`cannot configure the database at ${path}`); open/migrate failures keep the
  same path-named error style.
- Lifecycle: order is stop -> close -> log -> exit; happy path exits 0;
  stop/close errors still attempt remaining cleanup, log the error text, and
  exit 1; repeat/concurrent calls share one promise and run deps once.
- `main.ts`: both `SIGINT` and `SIGTERM` feed the same controller after listen;
  boot still has no try/catch, so unreachable DB fails loudly (existing boot
  test passes).
- `boot.test.ts`: win32 skip is explicit and commented; non-win32 path asserts
  exit 0, shutdown log, and closed persistent DB.
