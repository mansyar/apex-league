# Phase R2 Verification - Review Fixes

- **Track:** `20261221-api-hardening` - Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust
- **Phase:** R2 - Review Fixes
- **Date:** 2026-12-21
- **Branch:** `fix/20261221-api-hardening`
- **Base commit:** `746791a2f43fd990e08c4dc9533cae30cc72b321`
- **Head commit (implementation):** `c574c7cb`
- **Result:** verified - full verification gate `bun run verify && bun run build` exited 0; targeted suites exited 0.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Targeted unit / route tests | `bun test apps/server/src/http/rate-limit.test.ts apps/server/src/http/rate-limit-routes.test.ts` | 0 | 23 pass, 0 fail; 423 `expect()` calls across 2 files |
| Full verification gate | `bun run verify && bun run build` | 0 | `bun run check` passed (no type errors in 1,957 files across 6 projects); full tests passed (5,562 pass, 2 skip, 0 fail across 502 files, 734,379 assertions); `biome check` passed with 25 existing warnings and 0 errors; determinism gate passed; `@apex/client` production build passed (484 modules, built in 481ms) |

Exact gate command and result: `bun run verify && bun run build` -> exit code `0`.

Exact targeted command and result: `bun test apps/server/src/http/rate-limit.test.ts apps/server/src/http/rate-limit-routes.test.ts` -> exit code `0`: 23 pass, 0 fail, 423 `expect()` calls.

## Findings resolution

| Finding | Resolution | Code / tests | Status |
| --- | --- | --- | --- |
| F5 | `isRateLimitedRoute` in `apps/server/src/http/rate-limit.ts` now matches both `GET` and `HEAD` for `/trainers/:id/save` and `/trainers/:id/save/displaced` (single dynamic segment, trailing-slash normalized), so Elysia's `HEAD`→`GET` fallback hits the pre-parse `rateLimitGuard` `onRequest` path and shares the same limiter bucket, 429 response and integer `Retry-After`. No handler-level enforcement was re-added and enforcement stays before body parsing. | Unit matcher assertions in `apps/server/src/http/rate-limit.test.ts` cover `HEAD /trainers/:id/save`, trailing slash, `/save/displaced`, trailing slash, and negative `HEAD` cases (`/trainers/:id`, `/ghosts`, `/trainers/:id/ghost`). Route-level tests in `apps/server/src/http/rate-limit-routes.test.ts` prove over-limit `HEAD` requests to both endpoints (including trailing slash variants) return 429 with integer `Retry-After` and no trainer/save DB changes or log output, and that `HEAD` and `GET` save pulls consume the shared per-IP bucket in both directions before auth returns 401/409. | pass |

## Evidence paths

- `apps/server/src/http/rate-limit.ts`
- `apps/server/src/http/rate-limit.test.ts`
- `apps/server/src/http/rate-limit-routes.test.ts`
- `conductor/tracks/20261221-api-hardening/verification/phase-R2.md`

## Deviations

- none

## Notes

- No edits were made to `plan.md`, `spec.md`, `metadata.json`, `tracks.md`, `conductor/index.md`, `review.md`, `pr.md`, or other Conductor state files.
- No new dependencies; changes limited to the three Phase R2 touch files.
- Code commit: `c574c7cb` (`fix(server): rate-limit HEAD save pull fallback`).

## Primary verification

- Full gate command: `bun run verify && bun run build` -> exit code `0`: `bun run check` passed with no type errors in 1,957 files across 6 projects; full test suite 5,562 pass, 2 skip, 0 fail with 734,379 expect() calls across 502 files; `biome check` passed with 25 warnings, 0 errors; determinism gate OK; `@apex/client` production build passed (484 modules, built in 481ms).
- Targeted regression suites: `bun test apps/server/src/http/rate-limit.test.ts apps/server/src/http/rate-limit-routes.test.ts` -> exit code `0`: 23 pass, 0 fail, 423 expect() calls.
- Finding F5 is resolved with unit matcher and route-level HEAD regression coverage. Phase Result: verified.

## Primary verification

- Independent primary rerun at `7b11987b` (content-equivalent to squash checkpoint `f88efca2`) of `bun run verify && bun run build` exited `0`: no type errors in 1,957 files across 6 projects; 5,562 pass / 2 skip / 0 fail across 5,564 tests in 502 files with 734,379 `expect()` calls; Biome check 25 existing warnings / 0 errors; determinism gate OK; `@apex/client` build exited 0. Log: `.conductor/runs/20261221-api-hardening/phase-R2-primary-verify.log`.
- `phase_guard.py --track 20261221-api-hardening --phase R2 --reported-commits c574c7cb,7b11987b` passed `ok: true`: clean working tree, no state or secret violations, no outside-touch files, evidence present with `## Primary verification`, and `can_squash: true`. Code and tests fix F5 by matching `GET`/`HEAD` for `/save` and `/save/displaced` before body parsing, with denied `HEAD` requests returning 429 without DB/log side effects and sharing the bucket with `GET` in both directions.
