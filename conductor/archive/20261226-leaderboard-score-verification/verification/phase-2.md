# Phase 2 Verification — Client Shared Derivation, Post-Push Ordering & Docs

- **Track:** `20261226-leaderboard-score-verification`
- **Phase:** 2 — Client Shared Derivation, Post-Push Ordering & Docs
- **Date:** 2026-12-26
- **Branch:** `fix/20261226-leaderboard-score-verification`
- **Base commit:** `ff5230834d5db7714373d49e8fd6600404ae2fe3`
- **Head commit:** `f1335270` (`style(client): format sync.test.ts with Biome`)
- **Result:** `verified`

## Commits

| Task | Commit | Summary |
| --- | --- | --- |
| P2.T1 | `63185e27` | `refactor(client): delegate leaderboard score derivation to @apex/sim` |
| P2.T2 | `f7e4708c` | `fix(client): submit leaderboard scores only after accepted save push` |
| P2.T3 | `527c4c66` | `docs(tech-stack): document cloud-save verification of leaderboard scores` |
| Format fix | `f1335270` | `style(client): format sync.test.ts with Biome` |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (targeted) | `bun test apps/client/src/cloud/` | 0 | 172 pass, 0 fail, 619 expect() calls across 15 files (253.00ms) |
| static (typecheck) | `bun run check` (via `bun run verify`) | 0 | No type errors in 2,147 files across 6 projects (2.29s) |
| unit (full) | `bun test --parallel --timeout 120000` (via `bun run verify`) | 0 | 6,067 pass, 2 skip, 0 fail, 846,015 expect() calls across 566 files (199.58s) |
| static (lint/format) | `biome check` (via `bun run verify`) | 0 | Checked 1,367 files, 0 errors, 25 pre-existing warnings |
| determinism | `bun run gate:determinism` (via `bun run verify`) | 0 | All committed creature GLBs and 5 seed-42 prop digests matched byte-identically |
| static (build) | `bun run build` | 0 | `@apex/client` production build succeeded (`vite build`, 1.02s) |

Full combined command: `bun test apps/client/src/cloud/ && bun run verify && bun run build` (exit 0).

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Unit tests for `deriveLeaderboardScores` in `packages/sim/src/scores.test.ts` (and existing `apps/client/src/cloud/scores.test.ts`) verify all four categories across active pet, stable, Hall of Fame, null/empty creatures, and invalid/negative field sanitization. | `apps/client/src/cloud/scores.ts` now delegates directly to `@apex/sim`'s `deriveLeaderboardScores` while preserving all public exports; `apps/client/src/cloud/scores.test.ts` (15 pass, 0 fail) passed unchanged. | pass |
| AC-4 | `apps/client/src/cloud/sync.test.ts` proves score submits occur strictly *after* `PUT /trainers/:id/save` resolves with `ok: true, stored: true` (using the accepted outbound payload); offline, rejected, and `stored: false` pushes emit no score submits; failing or rejected score submits leave sync status untouched. | `apps/client/src/cloud/sync-upload.ts` adds `onStored(outbound)` invoked only when `result.ok && result.value.stored`; `apps/client/src/cloud/sync.ts` wires `onStored: (outbound) => { scores.submitIfChanged(outbound) }` and removes pre-push submit from `queue.send`. Verified by deferred-push ordering test, failed/offline/ahead skip tests, pending-import bumped-`savedAt` ordering and `onStored` payload tests, failed pending-import pull skip test, and existing failing/rejected score submit tests. | pass |
| AC-5 | `conductor/tech-stack.md` accurately describes server-side cloud-save verification of leaderboard scores. | Updated `## Server & Shared API` → `Contracts:` in `conductor/tech-stack.md` replacing `"Leaderboard scores are self-reported and unverified."` with the cloud-save verification contract (`readSave`, `migrate()`, `isValidSaveState()`, `@apex/sim`'s `deriveLeaderboardScores`, `409 no_save`/`invalid_save`, `400 score_mismatch`, equal/lower allowed). | pass |
| AC-6 | New regression tests pass, `bun run verify && bun run build` succeeds, all module-size tests pass, no DB migration or new dependency is added, and console output stays silent on trainer data. | Full `bun test apps/client/src/cloud/ && bun run verify && bun run build` exited 0; module-size suites passed. Raw byte sizes: `apps/client/src/cloud/scores.ts` (5,095 B / 16 KB cap), `apps/client/src/cloud/sync-upload.ts` (5,903 B / 16 KB cap), `apps/client/src/cloud/sync.ts` (12,058 B / 16 KB cap). No DB migration or dependency change. | pass |

## Evidence Paths

- `conductor/tracks/20261226-leaderboard-score-verification/verification/phase-2.md`
- `apps/client/src/cloud/scores.ts`
- `apps/client/src/cloud/sync-upload.ts`
- `apps/client/src/cloud/sync.ts`
- `apps/client/src/cloud/sync.test.ts`
- `apps/client/src/cloud/cloud-save.test.ts`
- `conductor/tech-stack.md`

## Deviations

- Modified `apps/client/src/cloud/cloud-save.test.ts` (outside the Phase 2 `Touches` list): `"a burst of autosaves is one push on the wire (AC-5)"` previously asserted synchronously right after `clockRef.advance(2000)` that all 4 score `POST`s had already been issued concurrently with `PUT /save`. Updated it to assert 0 `POST`s before `PUT` resolves, drain microtasks, and assert `PUT` precedes the 4 `POST`s.

## Notes

- TDD check: the 5 new `createCloudSync` ordering/skip tests in `apps/client/src/cloud/sync.test.ts` failed before updating `sync-upload.ts` and `sync.ts`, and passed afterward alongside the direct `createUploader` `onStored` test verifying bumped `savedAt: 5001`.
- First full verification run exited 1 solely due to Biome line-wrapping on 3 `expect(...)` calls in `apps/client/src/cloud/sync.test.ts`; fixed via `bunx biome check --write apps/client/src/cloud/sync.test.ts` in `f1335270` and re-ran cleanly (retry 1/2).
- `apps/client/src/cloud/scores.test.ts` required no changes after delegating derivation to `@apex/sim`.
- This verification report is left uncommitted for the primary state commit.

## Primary verification

- **Checkpoint:** `23519350` (squashed from `63185e27`, `f7e4708c`, `527c4c66`, `f1335270`)
- **Files check:** Verified `git diff --name-only ff5230834d5db7714373d49e8fd6600404ae2fe3..HEAD` matches Phase 2 `Touches` plus the single reported deviation (`apps/client/src/cloud/cloud-save.test.ts`, accepted as the minimal update for the old concurrent-submit assertion). No unauthorized `conductor/**` or `.env*` modifications.
- **Command:** `bun test apps/client/src/cloud/ && bun run verify && bun run build`
- **Exit code:** `0`
- **Result:** `verified` (172/172 targeted cloud tests in 15 files, 0 type errors in 2,147 files across 6 projects, 6,067 pass / 0 fail / 2 skip across 566 files in 201.23s, Biome 0 errors across 1,367 files, voxel determinism gate OK, `@apex/client` build succeeded in 1.01s).
