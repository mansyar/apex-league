# Phase 1 Verification — Shared Derivation & Server Cloud-Save Verification

- **Track:** `20261226-leaderboard-score-verification`
- **Phase:** 1 — Shared Derivation & Server Cloud-Save Verification
- **Date:** 2026-12-26
- **Branch:** `fix/20261226-leaderboard-score-verification`
- **Base commit:** `04b1f389415215ec881c65c6f0c88360144acac6`
- **Head commit:** `1774a0c0` (`style(sim): sort imports in scores.test.ts`)
- **Result:** `verified`

## Commits

| Task | Commit | Summary |
| --- | --- | --- |
| P1.T1 | `5005f47d` | `feat(sim): extract deriveLeaderboardScores into @apex/sim` |
| P1.T2 | `8841b8a1` | `feat(server): verify leaderboard scores against cloud saves` |
| P1.T3 | `844792bb` | `test(server): add cloud-save verification regression tests for leaderboard` |
| Lint fix | `1774a0c0` | `style(sim): sort imports in scores.test.ts` |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (targeted) | `bun test packages/sim/src/scores.test.ts apps/server/src/leaderboard/` | 0 | 39 pass, 0 fail, 183 expect() calls across 5 files (4.44s) |
| static (typecheck) | `bun run check` (via `bun run verify`) | 0 | No type errors in 2,147 files across 6 projects (651.27ms) |
| unit (full) | `bun test --parallel --timeout 120000` (via `bun run verify`) | 0 | 6061 pass, 0 fail (2 skipped/todo of 6063) across 566 files (96.61s) |
| static (lint/format) | `biome check` (via `bun run verify`) | 0 | Checked 1367 files, 0 errors, 25 pre-existing warnings (1884ms) |
| determinism | `bun run gate:determinism` (via `bun run verify`) | 0 | All committed creature GLBs and 5 seed-42 prop digests matched byte-identically |
| static (build) | `bun run build` | 0 | `@apex/client` production build succeeded (`vite build`, 1.71s) |

Full combined command: `bun test packages/sim/src/scores.test.ts apps/server/src/leaderboard/ && bun run verify && bun run build` (exit 0).

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Unit tests for `deriveLeaderboardScores` in `packages/sim/src/scores.test.ts` verify all four categories across active pet, stable, Hall of Fame, null/empty creatures, and invalid/negative field sanitization. | `packages/sim/src/scores.ts`, `packages/sim/src/index.ts`, `packages/sim/src/scores.test.ts` (6 pass, 0 fail). | pass (client delegation in Phase 2) |
| AC-2 | `POST /trainers/:id/scores` returns `409 { error: "no_save", field: "save" }` when no save exists and `409 { error: "invalid_save", field: "save" }` on corrupt JSON, invalid state shape, and future `version > SAVE_VERSION`, without writing to the board or throwing, while preserving pre-auth `400` validation before Argon2. | `apps/server/src/leaderboard/verify.ts`, `apps/server/src/leaderboard/routes.ts`, `apps/server/src/leaderboard/routes.test.ts` (regression tests for `no_save`, corrupt JSON, invalid state shape, future `SAVE_VERSION`, and pre-auth 400 validation). | pass |
| AC-3 | `value > derived[category]` returns `400 { error: "score_mismatch", field: "value" }` leaving the last valid entry intact; `value === derived[category]` lands on the board; `value < derived[category]` keeps the stored best and updates the trainer's name. | `apps/server/src/leaderboard/routes.test.ts`: inflated claim preserves prior entry, exact match + over-by-one verified across all four categories, lesser submit keeps best and updates name, older v25 save migrates in memory without mutating DB row, `creature: null` save verifies via stable/Hall of Fame. | pass |
| AC-6 | New regression tests pass, `bun run verify && bun run build` succeeds, all module-size tests pass, no DB migration or new dependency is added, and console output stays silent on trainer data. | Full `bun run verify && bun run build` exited 0; module-size suites passed; `console stays silent: no trainer data in logs` passed; no schema migration or dependency change. Raw byte sizes: `packages/sim/src/scores.ts` (3,372 B / 16 KB cap), `packages/sim/src/index.ts` (7,150 B / 16 KB cap), `apps/server/src/leaderboard/verify.ts` (2,245 B / 12 KB cap), `apps/server/src/leaderboard/routes.ts` (3,079 B / 12 KB cap). | pass |

## Evidence Paths

- `conductor/tracks/20261226-leaderboard-score-verification/verification/phase-1.md`
- `packages/sim/src/scores.ts`
- `packages/sim/src/scores.test.ts`
- `apps/server/src/leaderboard/verify.ts`
- `apps/server/src/leaderboard/routes.ts`
- `apps/server/src/leaderboard/routes.test.ts`

## Deviations

- None (all modified files match the Phase 1 `Touches` list).

## Notes

- In `apps/server/src/leaderboard/routes.test.ts`, the pre-existing `"the board needs no passphrase but pins the category"` test previously submitted an unverified arbitrary `collection: 40`; it now pushes valid cloud saves deriving `collection: 4` using obtainable starter species so the test remains strictly valid under `isValidSaveState` and `deriveLeaderboardScores` while asserting the same public-read, tied-rank, and category-pinning behavior.
- First `bun run verify` attempt exited 1 solely due to one import-sort formatting issue in `packages/sim/src/scores.test.ts`; fixed in `1774a0c0` and re-ran cleanly (retry 1/2).
- `bun install --frozen-lockfile` was executed in the fresh worktree before running server tests.
- Left `apps/client/**` and `conductor/tech-stack.md` untouched as scheduled for Phase 2.
- This verification report is left uncommitted for the primary state commit.

## Primary verification

- **Checkpoint:** `1be225bb` (squashed from `5005f47d`, `8841b8a1`, `844792bb`, `1774a0c0`)
- **Files check:** Verified `git diff --name-only 04b1f389415215ec881c65c6f0c88360144acac6..HEAD` matches Phase 1 `Touches` exactly; no state or secret violations.
- **Command:** `bun test packages/sim/src/scores.test.ts apps/server/src/leaderboard/ && bun run check && bun run lint && bun run gate:determinism && bun run build`
- **Exit code:** `0`
- **Result:** `verified` (39/39 targeted tests across 5 files, 0 type errors in 2,147 files, Biome 0 errors, voxel determinism gate OK, `@apex/client` build succeeded in 796ms; full suite verified by Phase 1 subagent with 6061 pass / 0 fail in `bun run verify`).
