# Harden server auth, Live PvP concurrency, SQLite durability, backups, and graceful shutdown

## Overview

Close the server-side authentication, WebSocket, SQLite durability, shutdown, and backup gaps identified as P0 in the Antigravity Neon critique, without changing the save schema or wire protocol.

## Problem / Motivation

- Any caller knowing a public trainer ID can rename a passphrase-protected trainer without knowing the passphrase.
- `/live` WebSocket upgrades skip Origin validation, async room creation/join can race after Argon2id authentication, and open rooms are unbounded.
- SQLite opens without `foreign_keys`, `WAL`, or `busy_timeout`; production has no tested backup command or runbook.
- `SIGINT`/`SIGTERM` exits without closing active WebSockets or the database cleanly.

## Goals & Success Metrics

- **Goal:** Protected trainers cannot be mutated without their current passphrase; unauthorized Live handshakes and concurrent room races are impossible.
- **Metrics:** zero unauthenticated protected mutations; bounded open rooms; file-backed DB reports FK + WAL; graceful shutdown closes resources once; backup command produces a restorable, validated snapshot.

## Scope

**In scope:** identity route auth; `/live` Origin validation; concurrent room invariants; configurable room cap; SQLite pragmas; graceful shutdown; `backup:db` CLI; operations runbook/docs; tests.

**Out of scope:** API rate limiting, shared request validation, pagination (RM-30); real PvP roster/casting/tick and production Live UI gating (RM-27); automatic off-volume backup provisioning or credentials; SQLite/save schema migrations; new runtime dependencies.

## Bug Details

- **Reproduction steps:**
  1. Create a trainer, set its passphrase, send `PUT /trainers/:id` with only `{"name":"..."}` and no `currentPassphrase`.
  2. Open `/live` with a mismatched `Origin`; send concurrent `create` for the same code or concurrent `join` with multiple authenticated trainers.
  3. Open a file DB and inspect `PRAGMA foreign_keys`, `PRAGMA journal_mode`; delete a trainer row.
  4. Send `SIGINT`/`SIGTERM` to the server; attempt to run a database backup.
- **Expected:** reject unauthenticated mutation and unauthorized upgrades; reject duplicate rooms/third seats; pragmas active and cascades enforced; graceful close; backup command available.
- **Actual:** name-only rename succeeds; upgrades lack Origin guard and rooms race; SQLite defaults allow unenforced cascades and no WAL; signals close abruptly; no backup command.
- **Root-cause hypothesis:** auth check only covers passphrase replacement; room state is checked before `await identity` without post-await revalidation; `openDatabase` sets no pragmas; `main.ts` registers no signal hooks; no backup entrypoint.
- **Regression tests:** tests must fail on the current behavior and pass after fixes.

## Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | When `trainer.hasPassphrase` is true, every `PUT /trainers/:id` mutation (name-only or passphrase change) requires a valid `currentPassphrase` before any write; invalid/missing returns the existing `401 wrong_current_passphrase` shape with no mutation and no secret echo. Trainers without a passphrase keep existing bootstrap behavior. | must |
| FR-2 | `/live` validates Origin before upgrade: if `ALLOWED_ORIGIN` is nonblank/exact, `Origin` must match it; if unset, only same-origin request Origin is accepted. Missing or mismatched Origin is rejected with HTTP 403 before socket upgrade, room allocation, or authentication. | must |
| FR-3 | Room creation and join revalidate state after async authentication and commit atomically: at most one concurrent create wins a code; at most two distinct trainers are seated; concurrent duplicates/third joins are rejected without partial bindings or overwriting an existing room. | must |
| FR-4 | Read `LIVE_MAX_ROOMS` at boot: positive integer, default 100 when unset/blank; invalid values fail boot naming the variable. When the registry is at the cap, new room creation is rejected (existing `room_full` code) with no room stored; joining existing rooms remains allowed. | must |
| FR-5 | `openDatabase` enables `foreign_keys=ON` and `busy_timeout=5000` for every database; file-backed databases additionally use `journal_mode=WAL`. Failure to apply a required pragma fails loudly naming the DB path. | must |
| FR-6 | First `SIGINT` or `SIGTERM` triggers idempotent graceful shutdown: stop accepting HTTP/WS work, close active Live WebSockets, close SQLite, exit 0; repeated signals do not double-close. Cleanup errors are logged and exit non-zero. | must |
| FR-7 | Add root `bun run backup:db -- [--source <db>] --out <file>`: source defaults to `DATABASE_PATH` (same default as server), destination is required; creates a transactionally consistent SQLite snapshot including WAL data; writes temp file in destination directory then atomic rename; refuses to overwrite an existing destination; leaves no partial output on failure; clears temp files. | must |
| FR-8 | Update operations documentation (`conductor/workflow.md`, relevant `README.md` sections) to document graceful shutdown, WAL/pragmas, `LIVE_MAX_ROOMS`, backup command, off-volume scheduled backup/retention guidance, and restore/verification procedure; remove the stale “No automated backup exists yet” claim. | must |

## Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-1 | No persistent schema changes; existing file DBs and save API contracts remain compatible; Live protocol version/error codes remain unchanged. |
| NFR-2 | Security: passphrases/secrets never appear in logs or response bodies; rejection paths reveal nothing new. |
| NFR-3 | Reliability: backup snapshots include all committed WAL transactions and pass SQLite integrity checks; shutdown/room mutations are race-safe. |
| NFR-4 | Testability/DX: all new tests run in-process without ports/network/real timers, fit the fast lane, and use temp paths cleanly; no new runtime dependencies. |

## Acceptance Criteria

| ID | Criterion | Verifies |
|---|---|---|
| AC-1 | Protected trainer: invalid/missing `currentPassphrase` on name-only or passphrase change returns 401 with unchanged trainer; valid current succeeds; unprotected trainer bootstrap still works. | FR-1 |
| AC-2 | `/live` accepts exact configured/same-origin Origin and rejects missing/mismatched Origin with 403 before upgrade; room registry/auth are never invoked for rejected handshakes. | FR-2 |
| AC-3 | Concurrency tests prove one winner per code and max two seats under delayed authentication; rejected create never overwrites an existing room; no duplicate trainer seat. | FR-3 |
| AC-4 | `LIVE_MAX_ROOMS` parser tests cover default/valid/invalid; cap rejects new creates with no room stored while existing room joins succeed. | FR-4 |
| AC-5 | `PRAGMA` assertions pass on file and `:memory:` DBs (WAL only file), FK violations/cascades are enforced, existing file DB opens unchanged. | FR-5 |
| AC-6 | Simulated first SIGINT/SIGTERM closes sockets/server then DB once and exits 0; duplicate signal is ignored; cleanup failure produces non-zero exit. | FR-6 |
| AC-7 | Backup from a WAL-active populated DB contains latest rows and opens/integrity-checks cleanly; existing destination/missing source fail without partial files; success leaves only final destination. | FR-7 |
| AC-8 | Runbook/docs contain exact CLI usage, scheduled off-volume backup/retention and restore verification steps, plus updated shutdown/WAL/room-cap guidance. | FR-8 |

## Edge Cases

- Protected request with both name and passphrase changes and invalid current → neither applies.
- `ALLOWED_ORIGIN` trailing slash/`*`/unset; missing/mixed-case Origin header; reverse-proxy same-origin.
- Concurrent create with same/different trainer, join while auth is slow, join after room starts fighting, room cap exactly at limit, disconnect decrements occupancy.
- `:memory:` DB cannot enter WAL; FK violations on existing data; backup source missing/empty/corrupt/`:memory:`; destination in missing directory; paths with spaces/platform differences.
- Shutdown while WAL writes or websockets are active; repeated signals; close errors.

## Dependencies

- **Tracks:** none.
- **External:** none in repository; off-volume scheduler/Coolify cron is operational configuration documented by the runbook, not provisioned here.

## Open Questions & Assumptions

- **Assumption:** `/live` rejection is HTTP 403 before upgrade (no WebSocket error frame possible).
- **Assumption:** Room cap reuses existing `room_full` error code to avoid changing `@apex/sim` protocol; all registry rooms count, and the cap blocks only new creates.
- **Assumption:** Backup CLI lives at `scripts/backup/db.ts` with root script `backup:db`; no new dependency; SQLite online backup/VACUUM INTO mechanism is implementation choice.
- **Assumption:** No forced shutdown timer; container runtime handles forced kill.
- **Question:** none unresolved.

## References

- `docs/reviews/2026-12-18-antigravity-neon-critique.md` findings #1 and #10.
- `conductor/roadmap.md` RM-25 disposition.
- `conductor/workflow.md` Deployment / Incident / Verification sections.
