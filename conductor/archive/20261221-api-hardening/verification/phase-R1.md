# Phase R1 Verification - Review Fixes

- **Track:** `20261221-api-hardening` - Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust
- **Phase:** R1 - Review Fixes
- **Date:** 2026-12-21
- **Branch:** `fix/20261221-api-hardening`
- **Base commit:** `de115234c5194e439896afe61d8a7f2af5f55a11`
- **Head commit (implementation):** `32e732d8`
- **Result:** verified - full verification gate `bun run verify && bun run build` exited 0; targeted suites exited 0.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Targeted unit / route / client tests | `bun test apps/server/src/http/rate-limit.test.ts apps/server/src/http/rate-limit-routes.test.ts apps/client/src/cloud/api.test.ts apps/client/src/board/fetch.test.ts` | 0 | 41 pass, 0 fail; 432 assertions |
| Isolated flaky test check | `bun test apps/client/src/roster.test.ts` | 0 | 12 pass, 0 fail; 143 assertions in 15.78s |
| Full verification gate | `bun run verify && bun run build` | 0 | `bun run check` passed (no type errors in 1,957 files across 6 projects); full tests passed (5,559 pass, 2 skip, 0 fail across 502 files, 734,337 assertions); `biome check` passed with 25 existing warnings and 0 errors; determinism gate passed; `@apex/client` production build passed (484 modules, built in 1.09s) |

Exact gate command and result: `bun run verify && bun run build` -> exit code `0`.

Exact targeted command and result: `bun test apps/server/src/http/rate-limit.test.ts apps/server/src/http/rate-limit-routes.test.ts apps/client/src/cloud/api.test.ts apps/client/src/board/fetch.test.ts` -> exit code `0`: 41 pass, 0 fail, 432 expect() calls.

## Acceptance Criteria

| ID | Finding | Evidence | Status |
| --- | --- | --- | --- |
| F1 | Move rate limiting before Elysia JSON body parsing. | `apps/server/src/http/rate-limit.ts` exports `isRateLimitedRoute` (method + trailing-slash-normalized URL pathname, single dynamic segment) and `rateLimitGuard` using Elysia `onRequest`; `apps/server/src/app.ts` mounts `rateLimitGuard({ limiter })` immediately after `.use(cors({ allowedOrigin }))` and route factories receive only `{ db }`. Duplicate `enforceRateLimit` calls and limiter wiring removed from `identity/routes.ts`, `saves/routes.ts`, `leaderboard/routes.ts`, and `ghost/routes.ts`. `rate-limit-routes.test.ts` covers malformed JSON (`"{bad"`) consuming the bucket then returning 429 on PUT with integer `Retry-After` and no DB side effects, semantically invalid `{}` returning 429 over limit, CORS headers preserved on 429 when origin matches, and `OPTIONS` preflight still returning 204. Matcher test covers all eight routes, trailing slashes, and exemptions. | pass |
| F2 | Refresh expired limiter buckets in Map insertion order. | `apps/server/src/http/rate-limit.ts` deletes an expired existing key before `buckets.set(key, bucket)`. `apps/server/src/http/rate-limit.test.ts` adds the `maxEntries: 2` renewal test (`a` at t=0, `b` at t=500, renewed `a` at t=1000, `c` at t=1001 evicts `b`; `a` remains limited until t=2000 and `c` is tracked). | pass |
| F3 | Add leaderboard pagination fields to client `BoardPayload`. | `apps/client/src/cloud/api.ts` adds required `total`, `limit`, `offset`, and `hasMore` fields to `BoardPayload`; `apps/client/src/cloud/api.test.ts` `readBoard` wire fixture/expected payload includes paging metadata; `apps/client/src/board/fetch.test.ts` fixtures updated for the required fields. | pass |
| F4 | Remove unused `previewJson`. | `apps/server/src/ghost/preview.ts` no longer exports `previewJson`; `ghostPreview`, `parsePreviewJson`, and other used exports remain; preview tests stay green in full suite. | pass |
| Gate | Full verification and build pass. | Final `bun run verify && bun run build` exited 0 (see Commands and Primary verification). | pass |

## Evidence Paths

- `apps/server/src/http/rate-limit.ts`, `apps/server/src/http/rate-limit.test.ts`, `apps/server/src/http/rate-limit-routes.test.ts`
- `apps/server/src/app.ts`
- `apps/server/src/identity/routes.ts`, `apps/server/src/saves/routes.ts`, `apps/server/src/leaderboard/routes.ts`, `apps/server/src/ghost/routes.ts`
- `apps/server/src/ghost/preview.ts`
- `apps/client/src/cloud/api.ts`, `apps/client/src/cloud/api.test.ts`
- `apps/client/src/board/fetch.test.ts`

## Deviations

- `apps/client/src/board/fetch.test.ts` - updated `BoardPayload` fixtures with `total`, `limit`, `offset`, and `hasMore`; required because making the fields required on `BoardPayload` broke this existing fixture file's typecheck. No production behavior changed.

## Notes

- No edits were made to `plan.md`, `spec.md`, `metadata.json`, `tracks.md`, `conductor/index.md`, `review.md`, `pr.md`, or other Conductor state files.
- The first two full gate attempts failed only on an unrelated pre-existing timeout in `apps/client/src/roster.test.ts` (`bodyRadius is half the rendered Box3's widest ground span` timed out at ~20s under parallel load); the isolated test passed in 15.78s with 12/12 tests green. No code changes were made between attempts, and the third full gate run passed cleanly.
- Commits made: `2061454a` (F1/F2 server rate-limit guard and bucket renewal), `c78c3745` (F3 client paging metadata and fixtures), `32e732d8` (F4 remove `previewJson`).

## Primary verification

- Full gate command: `bun run verify && bun run build` -> exit code `0`: `bun run check` passed with no type errors in 1,957 files across 6 projects; full test suite 5,559 pass, 2 skip, 0 fail with 734,337 expect() calls across 502 files; `biome check` passed with 25 warnings, 0 errors; determinism gate OK; `@apex/client` production build passed (484 modules, built in 1.09s).
- Targeted regression suites: 41 pass, 0 fail (432 expect() calls) covering rate-limit unit/matcher, route-level malformed/semantic JSON/CORS/preflight behavior, client `readBoard` paging contract, and board fetch fixtures.
- All findings F1-F4 are resolved with regression coverage. Phase Result: verified.
- Independent primary rerun of `bun run verify && bun run build` at head `3e7f0cac` -> exit code `0`: no type errors in 1,957 files across 6 projects; 5,559 pass, 2 skip, 0 fail across 5561 tests in 502 files (734,337 expect calls); Biome 0 errors / 25 existing warnings; determinism gate OK; `@apex/client` build exited 0.
- Independent targeted suites at `3e7f0cac`: 41 pass, 0 fail, 432 expect calls across `rate-limit.test.ts`, `rate-limit-routes.test.ts`, `cloud/api.test.ts`, `board/fetch.test.ts`.
- Flake note: four independent gate attempts hit the pre-existing `apps/client/src/roster.test.ts` 20s parallel-load timeout under unrelated CPU contention (all other tests passed each time; isolated `bun test apps/client/src/roster.test.ts` passed 12/12); no code changed between attempts and the final exact gate run passed cleanly.
- `phase_guard.py --track 20261221-api-hardening --phase R1 --reported-commits 2061454a,c78c3745,32e732d8,3e7f0cac` returned `ok: true` with clean working tree, no state/secret violations, evidence heading present, and `can_squash: true`.
