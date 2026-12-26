# Review: Verify leaderboard scores against server-held cloud saves

- **Track:** `20261226-leaderboard-score-verification`
- **Type:** `bug`
- **Branch:** `fix/20261226-leaderboard-score-verification`
- **Range:** `fcc87cf901a51a89ebb2e8b11516e11491e3d1b2..9acb5d157ddab9f5769076955ec77fa7bb3fd580`
- **Date:** `2026-12-26T09:34:24Z`
- **Verdict:** `PASS`

## Summary

Implementation cleanly extracts `deriveLeaderboardScores` into `@apex/sim`, enforces fail-closed server-side verification against the trainer's stored cloud save on `POST /trainers/:id/scores` (reusing `readSave`, `migrate()`, and `isValidSaveState()`), delegates client score derivation to `@apex/sim`, and orders score submits after accepted `PUT /trainers/:id/save` pushes. Both Round 1 findings (`F1` Medium post-await guard race on `onStored` and `F2` Low stale `README.md` text) were resolved via the Trivial-Fix Fast Path and verified cleanly; zero findings remain.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test (full) | `bun test --parallel --timeout 120000` | pass | Reused from `verification/integrated.md` @ `23519350` (6,067 pass, 2 skip, 0 fail) |
| test (targeted cloud) | `bun test apps/client/src/cloud/` | pass | Reused from `verification/integrated.md` @ `23519350` (172 pass, 0 fail) |
| test (targeted sim/server) | `bun test packages/sim/src/scores.test.ts apps/server/src/leaderboard/` | pass | Reused from `verification/phase-1.md` @ `1be225bb` (39 pass, 0 fail) |
| lint | `biome check` | pass | Reused from `verification/integrated.md` @ `23519350` (0 errors, 25 pre-existing warnings) |
| typecheck | `bun run check` | pass | Reused from `verification/integrated.md` @ `23519350` (0 errors in 2,147 files) |
| determinism | `bun run gate:determinism` | pass | Reused from `verification/integrated.md` @ `23519350` (all GLBs + 5 prop digests match) |
| build | `bun run build` | pass | Reused from `verification/integrated.md` @ `23519350` (`@apex/client` built in 1.01s) |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1, P2.T1 | `packages/sim/src/scores.test.ts`, `apps/client/src/cloud/scores.test.ts` | covered |
| FR-2 | P1.T2 | `apps/server/src/leaderboard/routes.test.ts` | covered |
| FR-3 | P1.T2 | `apps/server/src/leaderboard/routes.test.ts` | covered |
| FR-4 | P2.T2 | `apps/client/src/cloud/sync.test.ts`, `apps/client/src/cloud/cloud-save.test.ts` | covered |
| FR-5 | P2.T3 | `conductor/tech-stack.md` | covered |
| NFR-1 | P1.T2 | `apps/server/src/leaderboard/routes.test.ts` | covered |
| NFR-2 | P1.T1, P1.T2, P2.T1 | module-size tests in `bun run verify` | covered |
| NFR-3 | P1.T2 | no migrations or dependencies in diff | covered |
| AC-1 | P1.T1, P2.T1 | `packages/sim/src/scores.test.ts`, `apps/client/src/cloud/scores.test.ts` | covered |
| AC-2 | P1.T3 | `apps/server/src/leaderboard/routes.test.ts` | covered |
| AC-3 | P1.T3 | `apps/server/src/leaderboard/routes.test.ts` | covered |
| AC-4 | P2.T2 | `apps/client/src/cloud/sync.test.ts`, `apps/client/src/cloud/cloud-save.test.ts` | covered |
| AC-5 | P2.T3 | `conductor/tech-stack.md` | covered |
| AC-6 | P1.T3, P2.T2 | `bun run verify && bun run build` | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- **F1 — `onStored` runs unguarded after `await api.push`, risking cross-trainer or stale score submits**
  - **File:** `apps/client/src/cloud/sync-upload.ts:109`
  - **What:** `pushOrdered` invokes `onStored(outbound)` unconditionally once `api.push` resolves with `stored: true`, without checking that `credentials()?.id` still matches the captured `creds.id` or that `guard()` is still current.
  - **Why:** Moving score submission after `await api.push(...)` introduces two races: (1) if Trainer A's push resolves after `signOut()` + `signIn(B)` / `createTrainer(B)`, `scores.submitIfChanged(outboundA)` reads Trainer B's credentials and submits A's derived scores under B; (2) if an older `pushNow(P1)` resolves `stored: true` after a newer push `P2`, `onStored(P1)` can regress `SCORE_SNAPSHOT_KEY` back to stale values.
  - **Fix:** Pass `guard` into `pushOrdered` and invoke `onStored(outbound)` only when `credentials()?.id === creds.id && (!guard || guard())`.
  - **Requirement:** FR-4
  - **Test gap:** Add tests in `apps/client/src/cloud/sync.test.ts` covering a push resolving after `signOut()`/`signIn(other)` and a superseded push resolving `stored: true` after a newer push.

### Low

- **F2 — `README.md` still states leaderboard scores are self-reported and unverified**
  - **File:** `README.md:296`
  - **What:** Lines 296–298 still say leaderboard scores remain self-reported and unverified.
  - **Why:** Contradicts `apps/server/src/leaderboard/verify.ts`, `routes.ts`, `conductor/tech-stack.md`, and `conductor/workflow.md`.
  - **Fix:** Update `README.md` lines 296–298 to describe cloud-save verification matching `conductor/tech-stack.md` and `conductor/workflow.md`.
  - **Requirement:** FR-5
  - **Test gap:** none

## Overrides

- none

## Plan compliance

Both phases (`1be225bb`, `23519350`) are verified with checkpoints and evidence; all 6 tasks are `[x]`. The single reported deviation (`apps/client/src/cloud/cloud-save.test.ts`) was necessary because the pre-existing test asserted the old concurrent score-submit ordering.

## Out of scope

- none

## Debt

- none (both findings resolved under strict review policy)

## Doc sync

`updated` — `conductor/tech-stack.md`, `conductor/workflow.md`, and `README.md` document cloud-save verification of `POST /trainers/:id/scores`.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 1 | 2 |
| 1 (post-fix) | PASS | 0 | 0 | 0 | 0 | 0 |
