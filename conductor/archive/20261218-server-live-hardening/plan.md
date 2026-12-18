# Harden server auth, Live PvP concurrency, SQLite durability, backups, and graceful shutdown — Implementation Plan

> **Branch:** `t3/implement-server-live-hardening`
> **Base:** `main @ 88c83988`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Protected trainer mutation authentication

- **Goal:** Protected trainers reject unauthenticated or wrongly authenticated mutations on every `PUT /trainers/:id` path.
- **Depends on:** none
- **Covers:** FR-1, NFR-1, NFR-2, AC-1
- **Touches:** `apps/server/src/identity/routes.ts`, `apps/server/src/identity/routes.test.ts`
- **Verification:** `bun test apps/server/src/identity/routes.test.ts --timeout 120000 && bun run test:fast && bun run check && bun run lint`
- **Status:** verified

- [x] **P1.T1: Add protected mutation regression tests** — covers: FR-1, AC-1
  - [x] **P1.T1.1: Cover missing and wrong `currentPassphrase`** across name-only and passphrase-changing requests, asserting 401, unchanged trainer state, and no secret echo.
  - [x] **P1.T1.2: Cover valid `currentPassphrase` success** and unchanged bootstrap behavior for trainers without an existing passphrase.
- [x] **P1.T2: Require current passphrase for all protected mutations** — covers: FR-1, NFR-1, NFR-2
  - [x] **P1.T2.1: Enforce `currentPassphrase` before every mutation** when `trainer.hasPassphrase` is true, using the existing comparison/error path.
  - [x] **P1.T2.2: Confirm validation/auth ordering** causes no partial rename or passphrase replacement.

## Phase 2: Live Origin validation, concurrency safety, and room cap

- **Goal:** `/live` upgrades require valid same/configured Origin, async room operations preserve invariants, and open rooms are bounded by `LIVE_MAX_ROOMS`.
- **Depends on:** Phase 1
- **Covers:** FR-2, FR-3, FR-4, NFR-1, NFR-3, NFR-4, AC-2, AC-3, AC-4
- **Touches:** `apps/server/src/cors.ts`, `apps/server/src/cors.test.ts`, `apps/server/src/app.ts`, `apps/server/src/app.test.ts`, `apps/server/src/env.ts`, `apps/server/src/env.test.ts`, `apps/server/src/live/route.ts`, `apps/server/src/live/route.test.ts`, `apps/server/src/live/room.ts`, `apps/server/src/live/room.test.ts`, `apps/server/src/main.ts`
- **Verification:** `bun test apps/server/src/live/route.test.ts apps/server/src/live/room.test.ts apps/server/src/env.test.ts apps/server/src/app.test.ts apps/server/src/cors.test.ts --timeout 120000 && bun run test:fast && bun run check && bun run lint`
- **Status:** verified

- [x] **P2.T1: Validate `/live` Origin before upgrade** — covers: FR-2, AC-2
  - [x] **P2.T1.1: Add tests for exact normalized configured Origin, same-origin fallback when unset, and missing/mismatched Origin rejection** with no authentication or room side effects.
  - [x] **P2.T1.2: Implement pre-upgrade rejection (HTTP 403)** and pass the allowed Origin from app configuration into live routes.
- [x] **P2.T2: Make room create/join concurrency-safe** — covers: FR-3, AC-3
  - [x] **P2.T2.1: Add deterministic delayed-auth tests** for concurrent duplicate create, overwriting an existing room, concurrent join over two seats, and duplicate trainer seats.
  - [x] **P2.T2.2: Revalidate and atomically commit room/seat state** after async identity resolution with no partial bindings.
- [x] **P2.T3: Enforce configurable open-room cap** — covers: FR-4, NFR-1, AC-4
  - [x] **P2.T3.1: Add `LIVE_MAX_ROOMS` parsing tests** for default/blank 100, positive values, and invalid boot failure naming the variable.
  - [x] **P2.T3.2: Add registry cap and wire it through app/main**; reject creates at capacity with existing `room_full` semantics without storing a room while existing joins still work.

## Phase 3: SQLite durability and graceful shutdown

- **Goal:** Databases use FK/busy-timeout/WAL pragmas and first SIGINT/SIGTERM performs one clean idempotent shutdown.
- **Depends on:** Phase 2
- **Covers:** FR-5, FR-6, NFR-1, NFR-3, NFR-4, AC-5, AC-6
- **Touches:** `apps/server/src/db.ts`, `apps/server/src/db.test.ts`, `apps/server/src/lifecycle.ts`, `apps/server/src/lifecycle.test.ts`, `apps/server/src/main.ts`, `apps/server/src/boot.test.ts`
- **Verification:** `bun test apps/server/src/db.test.ts apps/server/src/lifecycle.test.ts apps/server/src/boot.test.ts apps/server/src/app.test.ts --timeout 120000 && bun run test:fast && bun run check && bun run lint`
- **Status:** verified

- [x] **P3.T1: Apply SQLite durability pragmas** — covers: FR-5, NFR-1, AC-5
  - [x] **P3.T1.1: Add file/in-memory pragma, FK enforcement/cascade, and failure-path tests**.
  - [x] **P3.T1.2: Set `foreign_keys=ON`, `busy_timeout=5000`, and file-backed `journal_mode=WAL`** in `openDatabase`, with path-named errors on failure; preserve schema compatibility.
- [x] **P3.T2: Build idempotent shutdown lifecycle** — covers: FR-6, NFR-3, AC-6
  - [x] **P3.T2.1: Add tests for first signal order** (stop server, close sockets, close DB), exit 0, ignored repeat signals, and logged cleanup-error non-zero exit.
  - [x] **P3.T2.2: Implement the lifecycle controller** with injectable stop/close/log/exit seams.
- [x] **P3.T3: Wire SIGINT/SIGTERM and verify real boot** — covers: FR-6, AC-6
  - [x] **P3.T3.1: Register signal handling in `main.ts`** and log shutdown outcome.
  - [x] **P3.T3.2: Extend boot subprocess tests** to assert clean signal exit and closed persistent database.

## Phase 4: Backup CLI and operations runbook

- **Goal:** A tested atomic SQLite backup command exists and operations docs accurately describe backup, restore, pragmas, room cap, and shutdown.
- **Depends on:** Phase 3
- **Covers:** FR-7, FR-8, NFR-1, NFR-3, NFR-4, AC-7, AC-8
- **Touches:** `package.json`, `scripts/backup/db.ts`, `scripts/backup/db.test.ts`, `conductor/workflow.md` (primary-executed), `README.md`, `docs/runbooks/sqlite-backup.md`
- **Verification:** `bun test scripts/backup --timeout 120000 && bun run test:fast && bun run check && bun run lint`
- **Status:** verified

- [x] **P4.T1: Implement atomic `backup:db` CLI** — covers: FR-7, NFR-3, NFR-4, AC-7
  - [x] **P4.T1.1: Add tests** covering WAL-active populated backup integrity, missing source, existing destination, temp cleanup, source default/override, and paths with spaces.
  - [x] **P4.T1.2: Implement `scripts/backup/db.ts` and root `backup:db` script** with `--source`/`--out`, destination refusal, temp-in-destination atomic rename, and clean failure behavior.
- [x] **P4.T2: Update operations runbook and workflow docs (primary-executed)** — covers: FR-8, AC-8
  - [x] **P4.T2.1: Create `docs/runbooks/sqlite-backup.md`** with exact CLI usage, scheduled off-volume backup/retention guidance, restore verification, pragmas/WAL, `LIVE_MAX_ROOMS`, and graceful shutdown.
  - [x] **P4.T2.2: Update relevant `README.md` and `conductor/workflow.md`** deployment/emergency sections, removing the stale “no automated backup” statement.
