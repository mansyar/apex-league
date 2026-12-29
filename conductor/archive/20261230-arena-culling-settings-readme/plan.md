# Arena Culling, Settings Chrome Polish, and README Roadmap Sync — Implementation Plan

> **Branch:** `chore/20261230-arena-culling-settings-readme`
> **Base:** `main` @ `9c764faadd64b6ad38b1ccfd1f1d9677fef1ddee`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Arena Culling, Settings Chrome Polish & README Sync

- **Goal:** Skip hidden arena updates in ranch mode, polish Settings modal
  typography/alignment/padding in `base.css`, and refresh stale Phase 2 /
  Phase 4 rows in `README.md`.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, AC-1, AC-2, AC-3, AC-4, NFR-1, NFR-2, NFR-3
- **Touches:** `apps/client/src/arena.ts`, `apps/client/src/arena/arena-build.test.ts`, `apps/client/src/scene/types.ts`, `apps/client/src/scene/frame.ts`, `apps/client/src/scene/frame.test.ts`, `apps/client/src/base.css`, `README.md`
- **Verification:** `bun test apps/client/src/scene/frame.test.ts apps/client/src/arena/arena-build.test.ts apps/client/src/css-size.test.ts scripts/doc-truth.test.ts && bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 6229da96
- **Evidence:** conductor/tracks/20261230-arena-culling-settings-readme/verification/phase-1.md

- [x] **P1.T1: Skip hidden arena updates in ranch mode** — covers: FR-1
  - [x] **P1.T1.1: Add failing tests in `apps/client/src/scene/frame.test.ts` and `apps/client/src/arena/arena-build.test.ts` verifying hidden updates are skipped and re-entry resets `lastTime` without jumping**
  - [x] **P1.T1.2: Gate `arenaSink.update()` on visibility in `apps/client/src/scene/types.ts` and `apps/client/src/scene/frame.ts`, and guard `update()` / re-anchor `lastTime` on hide in `apps/client/src/arena.ts`**
- [x] **P1.T2: Polish Settings modal chrome, alignment, and ≥11 px typography floor** — covers: FR-2
  - [x] **P1.T2.1: Update `.setting-copy span`, `.settings-seg`, `.settings-save-meta`, `.settings-slider-row`, and section card padding/radii in `apps/client/src/base.css` (keeping ≤ 16,384 bytes) and verify Settings modal visually at desktop and phone widths**
- [x] **P1.T3: Sync stale Phase 2 and Phase 4 roadmap rows in `README.md`** — covers: FR-3
  - [x] **P1.T3.1: Mark Phase 2 `Done` and note PR #137 and PR #138 in Phase 4 inside `README.md`, preserving all `scripts/doc-truth.test.ts` checks**
