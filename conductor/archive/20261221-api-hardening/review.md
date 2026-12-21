# Review: Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust

- **Track:** `20261221-api-hardening`
- **Type:** `bug`
- **Branch:** `fix/20261221-api-hardening`
- **Range:** `9cd59c711445bc61d868c5ac5c308aeed9f2a805..07df11f28c9fe32fa8b06ed41886a63629378923`
- **Date:** `2026-12-21`
- **Verdict:** `PASS`

## Summary

Round 1 findings F1–F4 were fixed in Phase R1 (`6a12375d`). Round 2 delta review confirmed F1–F4 resolved but found one High regression F5 (`HEAD` fallback bypass on the save pull endpoints); Phase R2 (`f88efca2`) fixed F5 by matching both `GET` and `HEAD` in the pre-parse `rateLimitGuard`, with unit matcher and route-level regression tests. Round 3 delta review returned **PASS** with zero findings and confirmed all 25 FR/NFR/AC requirements covered. No overrides are needed.

Volume strategy: Large (full track; fix-round 2 delta `746791a2..f88efca2`, 3 non-conductor files). Round 1 reviewed Phase 1 (`dfdf08d8..e11fb8e9`), Phase 2 (`e0c5c1c6..247d256b`), Phase 3 (`fa7ee18e..ce46e15d`), and cross-phase integration; Round 2 reviewed the R1 fix delta; Round 3 re-reviewed the R2 delta (`HEAD` matcher/tests) and cross-phase invariants.

## Verification

Freshness reuse: `git diff --name-only f88efca2..HEAD -- . ':!conductor'` is empty, so the independent `bun run verify && bun run build` result at `f88efca2` was reused from `verification/phase-R2.md` and confirmed by the Round 3 reviewer.

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `bun run verify && bun run build` | pass | no type errors in 1,957 files across 6 projects; Biome 0 errors / 25 existing warnings (`verification/phase-R2.md`, at `f88efca2`) |
| unit | `bun run verify && bun run build` | pass | 5,562 pass / 2 skip / 0 fail across 5,564 tests in 502 files, 734,379 expect calls (`verification/phase-R2.md`, at `f88efca2`) |
| determinism | `bun run verify && bun run build` | pass | determinism gate OK (`verification/phase-R2.md`, at `f88efca2`) |
| visual | n/a | not applicable | No user-facing UI/visual redesign; client changes are API types/docs/tests |
| targeted | `bun test apps/server/src/http/rate-limit.test.ts apps/server/src/http/rate-limit-routes.test.ts` | pass | 23 pass, 0 fail, 423 expect calls (`verification/phase-R2.md`) |
| module size | `bun test apps/server/src/module-size.test.ts` | pass | 5 pass, 0 fail, 17 expect calls; all server source modules within 12 KB cap (Round 3 reviewer) |
| scoped lint | `bun run lint apps/server/src/http/rate-limit.ts apps/server/src/http/rate-limit.test.ts apps/server/src/http/rate-limit-routes.test.ts` | pass | 3 files, 0 errors, 0 warnings (Round 3 reviewer) |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P2.T3 | `ghost/store.test.ts`, `ghost/routes.test.ts` | covered |
| FR-2 | P2.T2, P2.T3, R1.T3 | `http/pagination.test.ts`, `leaderboard/store.test.ts`, `leaderboard/routes.test.ts`, `ghost/store.test.ts`, `ghost/routes.test.ts`, `cloud/api.test.ts` | covered |
| FR-3 | P2.T1 | `migrate.test.ts`, `ghost/schema.test.ts`, `ghost/store.test.ts`, `ghost/routes.test.ts`, `app.test.ts`, `db.test.ts`, `boot.test.ts` | covered |
| FR-4 | P3.T1 | `ghost/routes.test.ts` | covered |
| FR-5 | P1.T1 | `http/rate-limit.test.ts`, identity/saves/leaderboard/ghost `routes.test.ts` | covered |
| FR-6 | P1.T2, P1.T3, R1.T1, R1.T2, R2.T1 | `http/rate-limit.test.ts`, `http/rate-limit-routes.test.ts` | covered |
| FR-7 | P1.T3 | `env.test.ts`, `boot.test.ts` | covered |
| FR-8 | P3.T2, R1.T3 | `cloud/api.test.ts`, `cloud/ghosts.test.ts`, `board/fetch.test.ts`, `board/ghost-section.test.ts`, `board/panel.test.ts`, `spar/ghost.test.ts` | covered |
| FR-9 | P3.T3 | `README.md`, `conductor/workflow.md`, `.env.example` | covered |
| NFR-1 | P2.T1 | `migrate.test.ts`, `saves/routes.test.ts`, `ghost/schema.test.ts` | covered |
| NFR-2 | P1.T1, P1.T2, P1.T3, P3.T1, R1.T1, R2.T1 | identity/saves `routes.test.ts`, `http/rate-limit-routes.test.ts`, `ghost/routes.test.ts` | covered |
| NFR-3 | P1.T2, P2.T1, P2.T2, P2.T3, P3.T1, R1.T2 | `http/rate-limit.test.ts`, `ghost/store.test.ts`, `ghost/routes.test.ts`, `leaderboard/store.test.ts` | covered |
| NFR-4 | P1.T1–P3.T2, R1.T1–R1.T4, R2.T1 | `module-size.test.ts`, `verification/phase-R2.md` | covered |
| NFR-5 | P2.T1, P2.T2, P2.T3, P3.T1, R1.T1, R2.T1 | `app.test.ts`, `cors.test.ts`, `http/rate-limit-routes.test.ts`, ghost/leaderboard `routes.test.ts` | covered |
| NFR-6 | P1.T1, P3.T3, R1.T4 | route modules, `ghost/preview.ts`, `README.md`, `conductor/workflow.md`, `.env.example` | covered |
| AC-1 | P1.T1 | identity/saves/leaderboard/ghost `routes.test.ts` | covered |
| AC-2 | P1.T2, P1.T3, R1.T1, R1.T2, R2.T1 | `http/rate-limit.test.ts`, `http/rate-limit-routes.test.ts` | covered |
| AC-3 | P1.T3 | `env.test.ts`, `boot.test.ts` | covered |
| AC-4 | P2.T1 | `migrate.test.ts`, `ghost/schema.test.ts`, `app.test.ts`, `ghost/store.test.ts`, `ghost/routes.test.ts` | covered |
| AC-5 | P2.T3 | `ghost/store.test.ts`, `ghost/routes.test.ts` | covered |
| AC-6 | P2.T2, P2.T3, R1.T3 | `http/pagination.test.ts`, leaderboard/ghost store+routes tests, `cloud/api.test.ts` | covered |
| AC-7 | P3.T1 | `ghost/routes.test.ts` | covered |
| AC-8 | P3.T2, R1.T3 | `cloud/api.test.ts`, `cloud/ghosts.test.ts`, `board/fetch.test.ts`, `board/ghost-section.test.ts`, `board/panel.test.ts`, `spar/ghost.test.ts` | covered |
| AC-9 | P3.T3 | `README.md`, `conductor/workflow.md`, `.env.example` | covered |
| AC-10 | P1.T1–P3.T3, R1.T1–R1.T4, R2.T1 | `verification/phase-R2.md`, `verification/integrated.md`, `module-size.test.ts` | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- none

### Low

- none

## Overrides

- none

## Plan compliance

All planned phases and both review-fix phases are `Status: verified`, `Result: verified`, with `Checkpoint` and `Evidence` recorded in `plan.md`: Phase 1 (`e11fb8e9`), Phase 2 (`247d256b`), Phase 3 (`ce46e15d`), Phase R1 (`6a12375d`), and Phase R2 (`f88efca2`). Every task (`P1.T1`–`P3.T3`, `R1.T1`–`R1.T4`, `R2.T1`) is `[x]`, every task was implemented, and the documented R1 deviation (`apps/client/src/board/fetch.test.ts` fixture update for required `BoardPayload` paging fields) is reasonable and non-blocking. Code commits contain no state-file violations; working tree was clean at the review checkpoint.

## Out of scope

- none

## Debt

- none

## Doc sync

`none` — post-review sync found no product, spec, tech-stack, or guideline changes needed; the pre-review `conductor/tech-stack.md` note and the Phase 3 `README.md`, `conductor/workflow.md`, and `.env.example` updates already match the post-fix contract.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 1 | 1 | 2 | 4 (F1–F4 fixed in Phase R1 at `6a12375d`; confirmed by Round 2, with F1 refactor causing F5) |
| 2 | BLOCK | 0 | 1 | 0 | 0 | 1 (F5 fixed in Phase R2 at `f88efca2`; confirmed by Round 3) |
| 3 | PASS | 0 | 0 | 0 | 0 | 0 (zero findings; all requirements covered) |
