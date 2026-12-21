# Phase 2 Verification — Compact Ghost Board, Pagination, and Preview Migration

- **Track:** `20261221-api-hardening` — Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust
- **Phase:** 2 — Compact Ghost Board, Pagination, and Preview Migration
- **Date:** 2026-12-21
- **Branch:** `fix/20261221-api-hardening`
- **Base commit:** `e0c5c1c697e88d454eba8506cf848ebcdba22010`
- **Head commit (implementation):** `abaff2a281aadba074dd5b5db2895527cdb661ea`
- **Result:** passed — full verification gate `bun run verify && bun run build` exited 0.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Targeted unit / route / migration / module-size tests | `bun test apps/server/src/migrate.test.ts apps/server/src/app.test.ts apps/server/src/db.test.ts apps/server/src/ghost apps/server/src/leaderboard apps/server/src/http/pagination.test.ts apps/server/src/module-size.test.ts` | 0 | 95 pass, 0 fail; 380 assertions across 13 files |
| Full verification gate | `bun run verify && bun run build` | 0 | `bun run check` passed (no type errors in 1,956 files across 6 projects); full tests passed (5,549 pass, 2 skip, 0 fail across 502 files); `biome check` passed with warnings only; determinism gate passed; `@apex/client` production build passed (484 modules, built in 483 ms) |

Exact gate command and result: `bun run verify && bun run build` → exit code `0`.

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-4 | Fresh and upgraded 0003 DBs migrate to 0004; Drizzle schema matches SQLite columns; `/health` reports `0004_ghost_preview.sql`; uploads store preview; legacy null-preview rows still list via fallback. | `apps/server/migrations/0004_ghost_preview.sql` adds nullable `preview`; `apps/server/src/schema.ts` matches SQLite columns (`ghost/schema.test.ts` checks exact columns plus nullable legacy rows); `migrate.test.ts` covers fresh 0004, populated 0003→0004 upgrade preserving payload with null preview, ledger order, and no-op repeat; version expectations updated in `app.test.ts`, `db.test.ts`, `boot.test.ts`; upload persistence checked against raw `preview` in `ghost/store.test.ts` and `ghost/routes.test.ts`; legacy null-preview payload fallback, previewed rows listing without parsing payload, and malformed legacy non-crash covered in `ghost/store.test.ts` and `ghost/routes.test.ts`; save schema/payload opacity tests remain green in full suite. | pass |
| AC-5 | `/ghosts` compact rows include preview fields and omit `rival`/`stats`/`events`; single download still returns full bundle. | `apps/server/src/ghost/preview.ts` extracts only `{ simVersion, seed, day, round, player: { name, element, kit } }`; `ghost/routes.test.ts` asserts exact compact board row and omissions of `payload` on entries, `rival`/`events` on `ghost`, and `stats` on `player`, while `GET /trainers/:id/ghost` still returns the full bundle; `ghost/store.test.ts` asserts compact store entries and omissions; full route/store suites pass (95 pass, 0 fail targeted). | pass |
| AC-6 | Both list endpoints enforce limit/offset rules and errors, return correct `total`/`hasMore`, and page slices match global ranks/tie behavior of the full board. | `apps/server/src/http/pagination.ts` shared parser (default limit 100/max 100, default offset 0/non-negative safe integer, limit checked before offset, `invalid_limit`/`invalid_offset` 400 bodies) with unit tests in `http/pagination.test.ts`; `ghost/store.test.ts` and `ghost/routes.test.ts` cover global ranks, total, default first-100 with total 102, page slices, offset beyond total, legacy fallback, and invalid query 400 without DB work (closed DB); `leaderboard/store.test.ts` and `leaderboard/routes.test.ts` cover global competition ranks across tie/page boundaries, count/slices, offset beyond total, `category` retention, and invalid query 400 without DB work (closed DB). | pass |

## Evidence Paths

- `apps/server/migrations/0004_ghost_preview.sql` (new nullable `preview` migration)
- `apps/server/src/schema.ts` (Drizzle `ghostBests.preview`)
- `apps/server/src/ghost/preview.ts` (new compact preview extraction/parsing)
- `apps/server/src/ghost/store.ts`, `apps/server/src/ghost/store.test.ts`
- `apps/server/src/ghost/routes.ts`, `apps/server/src/ghost/routes.test.ts`
- `apps/server/src/ghost/schema.test.ts`
- `apps/server/src/http/pagination.ts`, `apps/server/src/http/pagination.test.ts` (new shared pagination contract and tests)
- `apps/server/src/leaderboard/store.ts`, `apps/server/src/leaderboard/store.test.ts`
- `apps/server/src/leaderboard/routes.ts`, `apps/server/src/leaderboard/routes.test.ts`
- `apps/server/src/migrate.test.ts`, `apps/server/src/app.test.ts`, `apps/server/src/db.test.ts`, `apps/server/src/boot.test.ts`

## Deviations

- `apps/server/src/db.test.ts` — updated three `0003_ghost.sql` schema-version assertions to `0004_ghost_preview.sql`; required because the migration set advanced to 0004.
- `apps/server/src/boot.test.ts` — updated one `0003_ghost.sql` schema-version assertion to `0004_ghost_preview.sql`; required because boot now reports migration 0004.
- `apps/server/src/http/pagination.test.ts` — new test file adjacent to the new `apps/server/src/http/pagination.ts` module; outside the literal single-file Touches entry but required for P2.T2.T1 parser coverage.

## Notes

- `submitGhost` keeps its existing signature and upload response `{ stored: true, entry: { name, payload, updatedAt } }`; it derives and stores the compact preview from the validated payload on write. `GET /ghosts` selects metadata plus `preview` and fetches payloads only for rows whose preview is null/invalid. Valid legacy null-preview rows derive a preview from payload; malformed legacy payloads list with `ghost: null` instead of crashing the board.
- Present-but-blank query values (`?limit=`, `?offset=`) are treated as malformed (400), while absent parameters use defaults. Limits outside 1..100, non-integers, negatives, and unsafe-integer offsets are rejected before any DB work; `limit` is validated before `offset`.
- Leaderboard competition rank is `1 +` the count of strictly greater scores for the first row of a page; later value changes at full-board index `offset + i` start a new rank at `offset + i + 1`, preserving tie ranks across page boundaries.
- No new dependencies were added. All tests run in-process over `:memory:` SQLite with no ports, real timers, or network. Server module-size cap test passes.

## Primary verification

- Sub-agent full gate run: `bun run verify && bun run build` → exit code `0`: typecheck passed (1,956 files across 6 projects); full tests passed (5,549 pass, 2 skip, 0 fail across 502 files); Biome check passed with warnings only; determinism gate passed; `@apex/client` production build passed.
- Targeted server suites: `bun test apps/server/src/migrate.test.ts apps/server/src/app.test.ts apps/server/src/db.test.ts apps/server/src/ghost apps/server/src/leaderboard apps/server/src/http/pagination.test.ts apps/server/src/module-size.test.ts` → exit code `0`: 95 pass, 0 fail, 380 assertions across 13 files.
- All AC-4, AC-5, and AC-6 pass. Phase Result: verified.
