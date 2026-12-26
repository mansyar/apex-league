# Verify Leaderboard Scores Against Server-Held Cloud Saves — Implementation Plan

> **Branch:** `fix/20261226-leaderboard-score-verification`
> **Base:** `main` @ `fcc87cf901a51a89ebb2e8b11516e11491e3d1b2`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Shared Derivation & Server Cloud-Save Verification

- **Goal:** Move leaderboard score derivation into `@apex/sim` and enforce cloud-save verification on `POST /trainers/:id/scores`.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, NFR-1, NFR-2, NFR-3, AC-1, AC-2, AC-3, AC-6
- **Touches:** `packages/sim/src/scores.ts`, `packages/sim/src/scores.test.ts`, `packages/sim/src/index.ts`, `apps/server/src/leaderboard/verify.ts`, `apps/server/src/leaderboard/routes.ts`, `apps/server/src/leaderboard/routes.test.ts`
- **Verification:** `bun test packages/sim/src/scores.test.ts apps/server/src/leaderboard/ && bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `1be225bb`
- **Evidence:** `conductor/tracks/20261226-leaderboard-score-verification/verification/phase-1.md`

- [x] **P1.T1: Extract pure leaderboard score derivation into `@apex/sim`** — covers: FR-1, AC-1
  - [x] **P1.T1.1: Create `packages/sim/src/scores.ts` exporting `LeaderboardScores`, `LeaderboardCategory`, and `deriveLeaderboardScores(state)` matching existing client formulas**
  - [x] **P1.T1.2: Export from `packages/sim/src/index.ts` and add unit tests in `packages/sim/src/scores.test.ts`**
- [x] **P1.T2: Add server cloud-save verification helper and wire it into `POST /trainers/:id/scores`** — covers: FR-2, FR-3, NFR-1, NFR-2, NFR-3
  - [x] **P1.T2.1: Create `apps/server/src/leaderboard/verify.ts` reusing `readSave`, `migrate()`, `isValidSaveState()`, and `deriveLeaderboardScores` (fail-closed for `no_save`, `invalid_save`, and `score_mismatch`)**
  - [x] **P1.T2.2: Wire verification into `POST /trainers/:id/scores` after `refusePassphrase`, keeping pre-auth validation and exact error payloads (`409 no_save`/`invalid_save` with `field: "save"`, `400 score_mismatch` with `field: "value"`)**
- [x] **P1.T3: Update and expand leaderboard route regression tests** — covers: AC-2, AC-3, AC-6
  - [x] **P1.T3.1: Add a test helper to push valid cloud saves for existing happy-path tests in `apps/server/src/leaderboard/routes.test.ts`**
  - [x] **P1.T3.2: Add tests for `no_save`, corrupt JSON, invalid state shape, future `SAVE_VERSION`, `score_mismatch` (preserving last valid entry), exact match, older-version migration in memory, `creature: null`, and lesser-value rename**

## Phase 2: Client Shared Derivation, Post-Push Ordering & Docs

- **Goal:** Reuse `@apex/sim` score derivation in `apps/client/src/cloud/scores.ts`, submit scores only after an accepted save push, and sync `conductor/tech-stack.md`.
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-4, FR-5, NFR-2, AC-4, AC-5, AC-6
- **Touches:** `apps/client/src/cloud/scores.ts`, `apps/client/src/cloud/scores.test.ts`, `apps/client/src/cloud/sync-upload.ts`, `apps/client/src/cloud/sync.ts`, `apps/client/src/cloud/sync.test.ts`, `conductor/tech-stack.md`
- **Verification:** `bun test apps/client/src/cloud/ && bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `23519350`
- **Evidence:** `conductor/tracks/20261226-leaderboard-score-verification/verification/phase-2.md`

- [x] **P2.T1: Delegate `apps/client/src/cloud/scores.ts` to `@apex/sim`'s `deriveLeaderboardScores`** — covers: FR-1, AC-1, NFR-2
  - [x] **P2.T1.1: Replace duplicate derivation logic in `apps/client/src/cloud/scores.ts` with `deriveLeaderboardScores` while preserving all public exports**
  - [x] **P2.T1.2: Confirm `apps/client/src/cloud/scores.test.ts` stays green (add coverage only if any boundary changes)**
- [x] **P2.T2: Order score submissions strictly after accepted `PUT /trainers/:id/save` pushes** — covers: FR-4, AC-4
  - [x] **P2.T2.1: Update `apps/client/src/cloud/sync-upload.ts` (`afterUpload` / `onStored`) and `apps/client/src/cloud/sync.ts` so `scores.submitIfChanged(outbound)` runs only when `PUT /trainers/:id/save` returns `ok: true, stored: true`, removing the pre-push call from `queue.send`**
  - [x] **P2.T2.2: Add ordering and skip tests in `apps/client/src/cloud/sync.test.ts` (score submits only after push resolves, skipped on offline/rejected/`stored: false`, quiet on score submit failure/rejection)**
- [x] **P2.T3: Update `conductor/tech-stack.md`** — covers: FR-5, AC-5
  - [x] **P2.T3.1: Update the Server & Shared API Contracts paragraph to document cloud-save verification of leaderboard scores**
