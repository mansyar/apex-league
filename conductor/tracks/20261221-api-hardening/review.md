# Review: Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust

- **Track:** `20261221-api-hardening`
- **Type:** `bug`
- **Branch:** `fix/20261221-api-hardening`
- **Range:** `9cd59c711445bc61d868c5ac5c308aeed9f2a805..a0c9186ba9cf87c3426d149110ac4edff4a3126c`
- **Date:** `2026-12-21`
- **Verdict:** `BLOCK`

## Summary

Pagination, compact ghost previews, migration `0004_ghost_preview.sql`, shared body/refusal helpers, current-version `@apex/sim` upload verification, client compatibility, and operator docs are well-structured and cleanly tested. However, handler-level rate limiting runs after Elysia's JSON body parser, so malformed JSON requests to covered write routes bypass the bucket and an already-limited client receives 400 instead of 429; expired-bucket renewal also preserves stale `Map` insertion order under eviction. Strict review reports all four findings with no deferrals.

Volume strategy: Large (40 non-conductor files, +2610/-498). Reviewed Phase 1 (`dfdf08d8..e11fb8e9`), Phase 2 (`e0c5c1c6..247d256b`), Phase 3 (`fa7ee18e..ce46e15d`), and cross-phase integration (`9cd59c71..HEAD`).

## Verification

Freshness reuse: `git diff --name-only ce46e15d..HEAD -- . ':!conductor'` is empty, so the verified `bun run verify && bun run build` result at `ce46e15d` was reused from `verification/phase-3.md` and `verification/integrated.md`.

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `bun run verify && bun run build` | pass | typecheck 1,957 files, Biome 0 errors / 25 pre-existing warnings, determinism gate OK, client build 484 modules (`verification/phase-3.md`) |
| unit | `bun run verify && bun run build` | pass | 5,554 pass / 2 skip / 0 fail across 502 files (`verification/integrated.md`) |
| determinism | `bun run verify && bun run build` | pass | determinism gate OK (`verification/integrated.md`) |
| visual | n/a | not applicable | No user-facing UI/visual redesign; client changes are API types/docs/tests |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P2.T3 | `ghost/store.test.ts`, `ghost/routes.test.ts` | covered |
| FR-2 | P2.T2, P2.T3 | `http/pagination.test.ts`, `leaderboard/store.test.ts`, `leaderboard/routes.test.ts`, `ghost/store.test.ts`, `ghost/routes.test.ts` | covered |
| FR-3 | P2.T1 | `migrate.test.ts`, `ghost/schema.test.ts`, `ghost/store.test.ts`, `ghost/routes.test.ts`, `app.test.ts`, `db.test.ts`, `boot.test.ts` | covered |
| FR-4 | P3.T1 | `ghost/routes.test.ts` | covered |
| FR-5 | P1.T1 | `rate-limit.test.ts`, identity/saves/leaderboard/ghost `routes.test.ts` | covered |
| FR-6 | P1.T2, P1.T3 | `http/rate-limit.test.ts`, `http/rate-limit-routes.test.ts` | partial (F1, F2) |
| FR-7 | P1.T3 | `env.test.ts`, `boot.test.ts` | covered |
| FR-8 | P3.T2 | `cloud/api.test.ts`, `cloud/ghosts.test.ts`, `board/ghost-section.test.ts`, `board/panel.test.ts`, `spar/ghost.test.ts` | covered |
| FR-9 | P3.T3 | `README.md`, `conductor/workflow.md`, `.env.example` | covered |
| NFR-1 | P2.T1 | `migrate.test.ts`, `saves/routes.test.ts`, `ghost/schema.test.ts` | covered |
| NFR-2 | P1.T1, P1.T2, P1.T3, P3.T1 | identity/saves `routes.test.ts`, `rate-limit-routes.test.ts`, `ghost/routes.test.ts` | covered |
| NFR-3 | P1.T2, P2.T1, P2.T2, P2.T3, P3.T1 | `rate-limit.test.ts`, `ghost/store.test.ts`, `ghost/routes.test.ts`, `leaderboard/store.test.ts` | partial (F2) |
| NFR-4 | P1.T1–P3.T2 | `module-size.test.ts`, `verification/integrated.md` | covered |
| NFR-5 | P2.T1, P2.T2, P2.T3, P3.T1 | `app.test.ts`, `cors.test.ts`, ghost/leaderboard `routes.test.ts` | covered |
| NFR-6 | P1.T1, P3.T3 | route modules, `README.md`, `conductor/workflow.md`, `.env.example` | covered |
| AC-1 | P1.T1 | identity/saves/leaderboard/ghost `routes.test.ts` | covered |
| AC-2 | P1.T2, P1.T3 | `rate-limit.test.ts`, `rate-limit-routes.test.ts` | partial (F1) |
| AC-3 | P1.T3 | `env.test.ts`, `boot.test.ts` | covered |
| AC-4 | P2.T1 | `migrate.test.ts`, `ghost/schema.test.ts`, `app.test.ts`, `ghost/store.test.ts`, `ghost/routes.test.ts` | covered |
| AC-5 | P2.T3 | `ghost/store.test.ts`, `ghost/routes.test.ts` | covered |
| AC-6 | P2.T2, P2.T3 | `http/pagination.test.ts`, leaderboard/ghost store+routes tests | covered |
| AC-7 | P3.T1 | `ghost/routes.test.ts` | covered |
| AC-8 | P3.T2 | client `cloud/api.test.ts`, `cloud/ghosts.test.ts`, `board/ghost-section.test.ts`, `board/panel.test.ts`, `spar/ghost.test.ts` | covered |
| AC-9 | P3.T3 | `README.md`, `conductor/workflow.md`, `.env.example` | covered |
| AC-10 | P1.T1–P3.T3 | `verification/phase-3.md`, `verification/integrated.md`, `module-size.test.ts` | covered |

## Findings

### Critical

- none

### High

- **F1 — Unparseable JSON bodies bypass rate limiting and over-limit requests parse JSON bodies before 429**
  - **File:** `apps/server/src/app.ts:47-59` (and handler-level `enforceRateLimit` in `identity/routes.ts`, `saves/routes.ts`, `leaderboard/routes.ts`, `ghost/routes.ts`)
  - **What:** Rate limiting is enforced inside route handlers that destructure `body`. Elysia 1.4.30 compiles `hasBody = true` and runs `adapter.parser.json` before entering the handler, so syntactically invalid JSON (`"{bad"`) produces a 400 `ParseError` before `enforceRateLimit` runs.
  - **Why:** Violates FR-6 and the spec's malformed-body edge case: malformed JSON never consumes the bucket, an over-limit client receives 400 instead of 429 `rate_limited` with `Retry-After`, and over-limit valid JSON still forces body buffering and parsing before rejection.
  - **Fix:** Enforce rate limiting in an Elysia `onRequest` guard plugin mounted immediately after `cors({ allowedOrigin })` in `app.ts` (so CORS headers attach to 429 responses and preflight `OPTIONS` returns 204 first). Match the eight covered `(method, trailing-slash-normalized pathname)` routes, call the limiter on the raw `Request` before body parsing, return the `{ error: "rate_limited" }` refusal when denied, and remove the duplicate per-handler calls from the four route modules.
  - **Requirement:** FR-6 / AC-2
  - **Test gap:** Add tests in `apps/server/src/http/rate-limit-routes.test.ts` verifying syntactically malformed JSON (`"{bad"`) and semantically invalid JSON (`{}`) both consume the bucket and return 429 `rate_limited` with integer `Retry-After` (preserving CORS headers when configured) once over limit.

### Medium

- **F2 — Renewing an expired bucket preserves stale `Map` insertion order, evicting freshly active keys under `maxEntries` saturation**
  - **File:** `apps/server/src/http/rate-limit.ts:76-88`
  - **What:** When an existing key's window has expired, `buckets.set(key, bucket)` updates the `Map` entry in place without deleting `key` first, retaining stale insertion order.
  - **Why:** With `maxEntries` saturation and no expired entries, `buckets.keys().next().value` evicts the stale-position renewed key (newest `resetAt`) instead of the oldest active window, allowing a returning client to bypass its active limit on the next new-IP arrival.
  - **Fix:** Add `if (bucket) buckets.delete(key)` before `buckets.set(key, bucket)` so renewed buckets move to the tail in true window-start order.
  - **Requirement:** FR-6 / NFR-3
  - **Test gap:** Add a unit test in `apps/server/src/http/rate-limit.test.ts` with `maxEntries: 2` reproducing `t=0 (a) -> t=500 (b) -> t=1000 (a renewed) -> t=1001 (c)`, asserting `b` is evicted while `a` remains limited until `t=2000`.

### Low

- **F3 — Client `BoardPayload` type omits the new `/leaderboard/:category` pagination fields**
  - **File:** `apps/client/src/cloud/api.ts:74-77`
  - **What:** The server now returns `{ category, total, limit, offset, hasMore, entries }`, and `GhostBoardPayload` has paging fields, while `BoardPayload` still declares only `category` and `entries`.
  - **Why:** Client TypeScript contract drifts from the live leaderboard response shape.
  - **Fix:** Add `total`, `limit`, `offset`, and `hasMore` fields to `BoardPayload` (matching `GhostBoardPayload`, updating fixtures as needed).
  - **Requirement:** FR-2
  - **Test gap:** Include paging metadata in the `readBoard` wire fixture in `apps/client/src/cloud/api.test.ts`.

- **F4 — Unused exported helper `previewJson` in `ghost/preview.ts`**
  - **File:** `apps/server/src/ghost/preview.ts:56-59`
  - **What:** `previewJson` is exported but never imported, called, or tested.
  - **Why:** Dead exported code in a new module.
  - **Fix:** Remove `previewJson` from `apps/server/src/ghost/preview.ts`.
  - **Requirement:** none
  - **Test gap:** none

## Overrides

- none

## Plan compliance

Every planned phase has `Status: verified`, `Result: verified`, `Checkpoint`, and `Evidence`; every `[x]` task (`P1.T1`–`P3.T3`) is implemented and no task was dropped. Files outside phase Touches (`db.test.ts`, `boot.test.ts`, `http/pagination.test.ts`, `ghost/store.test.ts`, primary-owned `conductor/workflow.md`, and primary doc-sync `conductor/tech-stack.md`) are recorded as deviations or primary-owned state updates. No new runtime dependencies and no save schema/payload changes.

## Out of scope

- none

## Debt

- none

## Doc sync

`pending` — changed after the review fixes

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 1 | 1 | 2 | 4 (F1–F4 fixed in Phase R1 at `6a12375d`; pending delta re-review) |
