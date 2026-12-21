# Review: Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust

- **Track:** `20261221-api-hardening`
- **Type:** `bug`
- **Branch:** `fix/20261221-api-hardening`
- **Range:** `9cd59c711445bc61d868c5ac5c308aeed9f2a805..9eeeb01f09e7cb8be71e214954efbf0767da895d`
- **Date:** `2026-12-21`
- **Verdict:** `BLOCK`

## Summary

Round 1 findings were addressed in Phase R1: pre-parse rate limiting, CORS on 429, malformed/semantic JSON bucket consumption, expired-bucket eviction order, client leaderboard paging metadata, and removal of the unused `previewJson` all verify cleanly. Round 2 delta review found one High regression introduced by moving enforcement into the `onRequest` guard: the matcher only recognized `GET` for the two save pull endpoints, so Elysia's `HEAD`→`GET` fallback lets `HEAD /trainers/:id/save` and `HEAD /trainers/:id/save/displaced` bypass the limiter and reach Argon2/DB work. Strict review reports F5 with no deferrals.

Volume strategy: Large (full track; delta fix range `de115234..6a12375d`, 12 non-conductor files, +408/-210). Round 1 reviewed Phase 1 (`dfdf08d8..e11fb8e9`), Phase 2 (`e0c5c1c6..247d256b`), Phase 3 (`fa7ee18e..ce46e15d`), and cross-phase integration; Round 2 re-reviewed the fix delta and cross-phase invariants.

## Verification

Freshness reuse: `git diff --name-only 6a12375d..HEAD -- . ':!conductor'` is empty, so the independent `bun run verify && bun run build` result at `6a12375d` was reused from `verification/phase-R1.md`.

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `bun run verify && bun run build` | pass | no type errors in 1,957 files across 6 projects; Biome 0 errors / 25 existing warnings (`verification/phase-R1.md`, at `6a12375d`) |
| unit | `bun run verify && bun run build` | pass | 5,559 pass / 2 skip / 0 fail across 502 files, 734,337 expect calls (`verification/phase-R1.md`, at `6a12375d`) |
| determinism | `bun run verify && bun run build` | pass | determinism gate OK (`verification/phase-R1.md`, at `6a12375d`) |
| visual | n/a | not applicable | No user-facing UI/visual redesign; client changes are API types/docs/tests |
| targeted | `bun test apps/server/src/http/rate-limit.test.ts apps/server/src/http/rate-limit-routes.test.ts apps/client/src/cloud/api.test.ts apps/client/src/board/fetch.test.ts` | pass | 41 pass, 0 fail, 432 expect calls (`verification/phase-R1.md`) |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P2.T3 | `ghost/store.test.ts`, `ghost/routes.test.ts` | covered |
| FR-2 | P2.T2, P2.T3, R1.T3 | `http/pagination.test.ts`, `leaderboard/store.test.ts`, `leaderboard/routes.test.ts`, `ghost/store.test.ts`, `ghost/routes.test.ts`, `cloud/api.test.ts` | covered |
| FR-3 | P2.T1 | `migrate.test.ts`, `ghost/schema.test.ts`, `ghost/store.test.ts`, `ghost/routes.test.ts`, `app.test.ts`, `db.test.ts`, `boot.test.ts` | covered |
| FR-4 | P3.T1 | `ghost/routes.test.ts` | covered |
| FR-5 | P1.T1 | `http/rate-limit.test.ts`, identity/saves/leaderboard/ghost `routes.test.ts` | covered |
| FR-6 | P1.T2, P1.T3, R1.T1, R1.T2 | `http/rate-limit.test.ts`, `http/rate-limit-routes.test.ts` | partial (F5: `HEAD` bypass on `/save` & `/save/displaced`) |
| FR-7 | P1.T3 | `env.test.ts`, `boot.test.ts` | covered |
| FR-8 | P3.T2, R1.T3 | `cloud/api.test.ts`, `cloud/ghosts.test.ts`, `board/fetch.test.ts`, `board/ghost-section.test.ts`, `board/panel.test.ts`, `spar/ghost.test.ts` | covered |
| FR-9 | P3.T3 | `README.md`, `conductor/workflow.md`, `.env.example` | covered |
| NFR-1 | P2.T1 | `migrate.test.ts`, `saves/routes.test.ts`, `ghost/schema.test.ts` | covered |
| NFR-2 | P1.T1, P1.T2, P1.T3, P3.T1, R1.T1 | identity/saves `routes.test.ts`, `http/rate-limit-routes.test.ts`, `ghost/routes.test.ts` | covered |
| NFR-3 | P1.T2, P2.T1, P2.T2, P2.T3, P3.T1, R1.T2 | `http/rate-limit.test.ts`, `ghost/store.test.ts`, `ghost/routes.test.ts`, `leaderboard/store.test.ts` | covered |
| NFR-4 | P1.T1–P3.T2, R1.T1–R1.T4 | `module-size.test.ts`, `verification/phase-R1.md` | covered |
| NFR-5 | P2.T1, P2.T2, P2.T3, P3.T1, R1.T1 | `app.test.ts`, `cors.test.ts`, `http/rate-limit-routes.test.ts`, ghost/leaderboard `routes.test.ts` | covered |
| NFR-6 | P1.T1, P3.T3, R1.T4 | route modules, `ghost/preview.ts`, `README.md`, `conductor/workflow.md`, `.env.example` | covered |
| AC-1 | P1.T1 | identity/saves/leaderboard/ghost `routes.test.ts` | covered |
| AC-2 | P1.T2, P1.T3, R1.T1, R1.T2 | `http/rate-limit.test.ts`, `http/rate-limit-routes.test.ts` | partial (F5) |
| AC-3 | P1.T3 | `env.test.ts`, `boot.test.ts` | covered |
| AC-4 | P2.T1 | `migrate.test.ts`, `ghost/schema.test.ts`, `app.test.ts`, `ghost/store.test.ts`, `ghost/routes.test.ts` | covered |
| AC-5 | P2.T3 | `ghost/store.test.ts`, `ghost/routes.test.ts` | covered |
| AC-6 | P2.T2, P2.T3, R1.T3 | `http/pagination.test.ts`, leaderboard/ghost store+routes tests, `cloud/api.test.ts` | covered |
| AC-7 | P3.T1 | `ghost/routes.test.ts` | covered |
| AC-8 | P3.T2, R1.T3 | `cloud/api.test.ts`, `cloud/ghosts.test.ts`, `board/fetch.test.ts`, `board/ghost-section.test.ts`, `board/panel.test.ts`, `spar/ghost.test.ts` | covered |
| AC-9 | P3.T3 | `README.md`, `conductor/workflow.md`, `.env.example` | covered |
| AC-10 | P1.T1–P3.T3, R1.T1–R1.T4 | `verification/phase-R1.md`, `verification/integrated.md`, `module-size.test.ts` | covered |

## Findings

### Critical

- none

### High

- **F5 — `HEAD /trainers/:id/save` and `HEAD /trainers/:id/save/displaced` bypass `rateLimitGuard` and execute Argon2/DB auth work**
  - **File:** `apps/server/src/http/rate-limit.ts:127-129`
  - **What:** `isRateLimitedRoute` only matches `method === "GET"` for `/trainers/:id/save` and `/trainers/:id/save/displaced`, returning `false` for `HEAD`. In installed Elysia `1.4.30`, `BunAdapter` inherits `isWebStandard: true`, so `composeGeneralHandler` automatically falls back `HEAD` requests to `router.find("GET", p)` and invokes the `GET` route handler (`saveRoutes`). Because Phase R1 removed handler-level `enforceRateLimit` from `saves/routes.ts:67-96`, `HEAD` requests to those two endpoints skip the limiter completely and invoke `refusePassphrase` (SQLite lookup + Argon2 `claimTrainer`) unthrottled.
  - **Why:** Reintroduces an unlimited rate-limit bypass and Argon2 brute-force/CPU-exhaustion vector on both authenticated save pull endpoints (distinguishing `401` vs `200`/`404`), directly violating FR-6 and AC-2. This is a direct regression of Phase R1; in Phases 1–3 handler-level enforcement inside the `GET` handlers caught `HEAD` fallback calls.
  - **Fix:** Match both `GET` and `HEAD` in `apps/server/src/http/rate-limit.ts:127`: `if (method === "GET" || method === "HEAD") { return /^\/trainers\/[^/]+\/save(?:\/displaced)?$/.test(path) }`.
  - **Requirement:** FR-6 / AC-2
  - **Test gap:** Add `HEAD` cases for `/trainers/:id/save` and `/trainers/:id/save/displaced` (including trailing slash) in `apps/server/src/http/rate-limit.test.ts`, and add route-level tests in `apps/server/src/http/rate-limit-routes.test.ts` proving `HEAD` requests consume the shared bucket and return `429` with integer `Retry-After` once over limit instead of executing auth and returning `401`/`404`/`200`.

### Medium

- none

### Low

- none

## Overrides

- none

## Plan compliance

Round 1 findings F1–F4 are resolved and verified in Phase R1 (`Status: verified`, `Result: verified`, `Checkpoint: 6a12375d`, `Evidence: conductor/tracks/20261221-api-hardening/verification/phase-R1.md`, all R1 tasks `[x]`; documented deviation `apps/client/src/board/fetch.test.ts` fixture update). Finding F5 is fixed and verified in Phase R2 (`Status: verified`, `Result: verified`, `Checkpoint: f88efca2`, `Evidence: conductor/tracks/20261221-api-hardening/verification/phase-R2.md`, all R2 tasks `[x]`). Every earlier planned phase has `Status: verified`, `Result: verified`, `Checkpoint`, and `Evidence`; every `[x]` task (`P1.T1`–`P3.T3`, `R1.T1`–`R1.T4`, `R2.T1`) is implemented and no task was dropped.

## Out of scope

- none

## Debt

- none

## Doc sync

`pending` — changed after the review fixes

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 1 | 1 | 2 | 4 (F1–F4 fixed in Phase R1 at `6a12375d`; confirmed by Round 2, with F1 refactor causing F5) |
| 2 | BLOCK | 0 | 1 | 0 | 0 | 1 (F5 fixed in Phase R2 at `f88efca2`; pending delta re-review) |
