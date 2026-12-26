## Summary

Closes the last open finding from the 2026-12-18 project critique by moving pure leaderboard score derivation into `@apex/sim` as the single source of truth, verifying `POST /trainers/:id/scores` fail-closed against the authenticated trainer's server-held cloud save, and ordering client score submissions strictly after an accepted `PUT /trainers/:id/save` push (with trainer-switch and stale-push guards).

## Track

- **ID:** `20261226-leaderboard-score-verification`
- **Type:** `bug`
- **Spec:** [`conductor/archive/20261226-leaderboard-score-verification/spec.md`](conductor/archive/20261226-leaderboard-score-verification/spec.md)
- **Plan:** [`conductor/archive/20261226-leaderboard-score-verification/plan.md`](conductor/archive/20261226-leaderboard-score-verification/plan.md)
- **Review:** [`conductor/archive/20261226-leaderboard-score-verification/review.md`](conductor/archive/20261226-leaderboard-score-verification/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Shared Derivation & Server Cloud-Save Verification | Extract `deriveLeaderboardScores` into `@apex/sim` and verify `POST /trainers/:id/scores` against stored cloud saves | verified | `1be225bb` | Reuses `readSave`, `migrate()`, and `isValidSaveState()`; pre-auth validation remains before Argon2 |
| 2: Client Shared Derivation, Post-Push Ordering & Docs | Delegate client derivation to `@apex/sim`, trigger score submits strictly after `stored: true` save push, and sync `tech-stack.md` | verified | `23519350` | Updated `cloud-save.test.ts` where it previously asserted the buggy concurrent order |
| R1: Review Fixes (Trivial-Fix Fast Path) | Guard `onStored` against trainer switches and superseded pushes (`F1`) and sync `README.md` (`F2`) | verified | `2d671008` | Added 2 race regression tests in `sync.test.ts` |

## Requirements

- [x] `FR-1` — Shared `deriveLeaderboardScores(state)` in `@apex/sim`, delegated by client `scores.ts` (tests: `packages/sim/src/scores.test.ts`, `apps/client/src/cloud/scores.test.ts`)
- [x] `FR-2` — `POST /trainers/:id/scores` preserves pre-auth checks and returns `409 no_save`/`invalid_save` (`field: "save"`) for missing, corrupt, invalid-shape, or future-version saves (test: `apps/server/src/leaderboard/routes.test.ts`)
- [x] `FR-3` — Claims above `derived[category]` return `400 score_mismatch` (`field: "value"`) without altering the board; equal/lower claims keep best-score and rename semantics (test: `apps/server/src/leaderboard/routes.test.ts`)
- [x] `FR-4` — Client submits scores only after `PUT /trainers/:id/save` resolves `ok: true, stored: true`, using the accepted `outbound` payload and guarded against trainer switches / superseded pushes (tests: `apps/client/src/cloud/sync.test.ts`, `apps/client/src/cloud/cloud-save.test.ts`)
- [x] `FR-5` — Documented cloud-save verification in `conductor/tech-stack.md`, `conductor/workflow.md`, and `README.md`
- [x] `NFR-1` — Fails closed without throwing or logging trainer data
- [x] `NFR-2` — All module-size caps preserved (`apps/client/src/module-size.test.ts`, `verify`)
- [x] `NFR-3` — No DB schema migration and no new runtime dependencies
- [x] `AC-1`–`AC-6` — Verified across unit, integration, lint, typecheck, determinism, and build layers

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit (full suite) | `bun test --parallel --timeout 120000` | pass | `conductor/archive/20261226-leaderboard-score-verification/verification/integrated.md` (6,067 pass, 2 skip, 0 fail @ `23519350`) |
| unit (post-review targeted) | `bun test apps/client/src/cloud/ scripts/doc-truth.test.ts apps/client/src/module-size.test.ts` | pass | `conductor/archive/20261226-leaderboard-score-verification/verification/phase-R1.md` (195 pass, 0 fail) |
| unit (sim & server) | `bun test packages/sim/src/scores.test.ts apps/server/src/leaderboard/` | pass | `conductor/archive/20261226-leaderboard-score-verification/verification/phase-1.md` (39 pass, 0 fail) |
| lint | `bun run lint` (`biome check`) | pass | 0 errors across 1,367 files (25 pre-existing warnings) |
| typecheck | `bun run check` | pass | 0 errors in 2,147 files across 6 projects |
| determinism | `bun run gate:determinism` | pass | All committed GLBs and 5 prop digests matched byte-identically |
| build | `bun run build` | pass | `@apex/client` built in 996ms |

## Review

- **Verdict:** `PASS`
- **Rounds:** 1
- **Fixed:** 2 findings (`F1` Medium post-await guard race on `onStored`, `F2` Low stale `README.md` text)
- **Accepted/deferred:** 0 findings

## Deviations and risks

- Updated `apps/client/src/cloud/cloud-save.test.ts` (outside Phase 2 `Touches`) because the pre-existing test asserted the old concurrent score-submit ordering before `PUT /save` resolved.
- Residual risk: a modified client crafting a forged save JSON and uploading it via `PUT /trainers/:id/save` remains out of scope (requires server-authoritative progression).

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No DB migrations, feature flags, or persisted-format changes are involved; reverting the merge commit restores the prior behavior cleanly.
