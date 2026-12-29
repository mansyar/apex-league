# Review: Deterministic FX, Trail Ribbons, and Wave-6 Move FX Completeness

- **Track:** `20261230-deterministic-fx`
- **Type:** `chore`
- **Branch:** `chore/20261230-deterministic-fx`
- **Range:** `6d660a038de4b34431a0bcd831d779eacd8ccebc..ff146bd7`
- **Date:** `2026-12-30`
- **Verdict:** `PASS`

## Summary

Read-only review (`antigravity:gemini-helium`, Large volume strategy across the three phase checkpoints) returned `PASS WITH FINDINGS` with zero Critical, High, or Medium findings and two Low findings (`F1` missing non-zero `arc` slope assertion in `trail-ribbon.test.ts`; `F2` stale inline comment in `movelab/catalog.test.ts`). The primary agent verified all sandbox-blocked git `needs` directly (empty diff on `packages/sim/**`, `packages/voxel/**`, `apps/server/**`, and `apps/client/src/live/invite.ts`; purely additive 404 insertions / 0 deletions across `apps/client/src/move-fx/moves/`; empty non-`conductor/` diff between `be8dcd0a` and `ff146bd7`; clean working tree). Both Low findings were resolved immediately via the Trivial-Fix Fast Path (`verification/phase-R1.md`), bringing the track to `PASS`.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test (full) | `bun test --parallel --timeout 120000` (via `bun run verify`) | pass | Reused from `verification/integrated.md` (`be8dcd0a`): 6,250 pass, 2 skip, 0 fail |
| test (review-fix) | `bun test apps/client/src/fx/trail-ribbon.test.ts apps/client/src/movelab/catalog.test.ts` | pass | `verification/phase-R1.md`: 14 pass, 0 fail, 802 expect() calls |
| coverage | `none` | n/a | Not configured |
| lint | `bun run lint` | pass | `verification/phase-R1.md`: 1,434 files, 0 errors, 25 pre-existing warnings |
| typecheck | `bun run check` | pass | `verification/phase-R1.md`: 0 errors in 2,232 files across 6 projects |
| build | `bun run build` | pass | `verification/phase-R1.md`: 523 modules transformed (444ms) |
| determinism | `bun run gate:determinism` | pass | Reused from `verification/integrated.md` (`be8dcd0a`): 91/91 byte-identical |
| visual | `bun run test:ui:smoke` & `spectator-evidence.ts` | pass | `verification/integrated.md`: 3/3 smoke + desktop/phone Spectator/Cinematic/Broadcast clean, 0 console errors, 0 failed requests |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 (`33cfc2f1`) | `apps/client/src/fx/bursts.test.ts` | covered |
| FR-2 | P1.T2 (`33cfc2f1`) | `apps/client/src/camera/shake.test.ts` | covered |
| FR-3 | P1.T3 (`33cfc2f1`) | `apps/client/src/roster.test.ts` | covered |
| FR-4 | P2.T1 (`e908c8be`) | `apps/client/src/fx/trail-ribbon.test.ts` (incl. `F1` `arc = 1` test) | covered |
| FR-5 | P2.T2 (`e908c8be`) | `apps/client/src/fx/projectiles.test.ts`, `scene/types.ts`, `scene.ts`, `main.ts` | covered |
| FR-6 | P3.T2, P3.T3 (`be8dcd0a`) | `apps/client/src/move-fx/moves/{fire,plant,water,electric,earth,wind}.ts` | covered |
| FR-7 | P3.T1, P3.T3 (`be8dcd0a`) | `apps/client/src/move-fx.test.ts`, `apps/client/src/movelab/catalog.test.ts` | covered |
| NFR-1 | P1–P3 | Raw byte audit in `verification/integrated.md` (all ≤ 16 KB, max `staging.ts` 14,424 B) | covered |
| NFR-2 | P1, P2 | Diff inspection — hoisted scratch vectors, borrowed `camera.position`, zero per-frame allocations | covered |
| NFR-3 | P1–P3 | Empty frozen-path diff verified by primary; `bun run gate:determinism` 91/91 | covered |
| AC-1 | P1.T1 | `apps/client/src/fx/bursts.test.ts` | covered |
| AC-2 | P1.T2 | `apps/client/src/camera/shake.test.ts` | covered |
| AC-3 | P1.T3 | `apps/client/src/roster.test.ts` | covered |
| AC-4 | P2.T1, P2.T2 | `apps/client/src/fx/trail-ribbon.test.ts`, `apps/client/src/fx/projectiles.test.ts` | covered |
| AC-5 | P3.T1–P3.T3 | `apps/client/src/move-fx.test.ts` (60/60 `CATALOG` vs `MOVE_FX`) | covered |
| AC-6 | P1–P3 | `verification/integrated.md` + `verification/phase-R1.md` | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- none

### Low

- **F1 (resolved in Phase R1) — Missing non-zero `arc` slope unit test**
  - **File:** `apps/client/src/fx/trail-ribbon.test.ts:166-232`
  - **What:** Both billboard orientation tests passed `arc = 0`, leaving `arcSlope` unasserted by unit tests.
  - **Why:** A future sign or factor regression in `arcSlope` would not be caught by the test suite.
  - **Fix:** Added `arc > 0 billboard orientation stays orthogonal to analytical arc tangent` test asserting orthogonality to `dir.y + Math.cos(lag * Math.PI) * Math.PI * PROJECTILE_ARC`.
  - **Requirement:** FR-4, AC-4
  - **Test gap:** closed in `verification/phase-R1.md`.

- **F2 (resolved in Phase R1) — Stale inline comment in `movelab/catalog.test.ts`**
  - **File:** `apps/client/src/movelab/catalog.test.ts:36-38`
  - **What:** Inner comment mentioned only `basic` above the assertion allowing both `basic` and `wave6Ids`.
  - **Why:** Minor comment drift.
  - **Fix:** Updated comment to name both innate Strike and the 12 Wave-6 branch signatures.
  - **Requirement:** FR-7
  - **Test gap:** none.

## Overrides

- none

## Plan compliance

- Phase 1 (`33cfc2f1`): `verified`, `Result`/`Checkpoint`/`Evidence` recorded, all tasks `[x]`, zero deviations.
- Phase 2 (`e908c8be`): `verified`, `Result`/`Checkpoint`/`Evidence` recorded, all tasks `[x]`, accepted deviation (`scene/types.ts` +2 lines, `scene.ts` +1 line for borrowed `cameraPosition` getter).
- Phase 3 (`be8dcd0a`): `verified`, `Result`/`Checkpoint`/`Evidence` recorded, all tasks `[x]`, accepted deviation (`movelab/catalog.test.ts` explicit `wave6Ids` allowlist mirroring `basic`).
- Integrated verification (`ff146bd7`): `pass`.
- Primary verified reviewer's git `needs`: empty frozen-path diff, 404 insertions / 0 deletions in `move-fx/moves/`, zero non-`conductor/` diff between `be8dcd0a` and `ff146bd7`, clean working tree.

## Out of scope

- `apps/client/src/live/invite.ts` (`newRoomCode(Math.random)`) — intentionally non-deterministic per spec.
- Existing `shake.ts` `reset()` vs `clear()` semantics — pre-existing contract (`FR-2` specifies reset on `clear()`).
- Pre-existing Vite chunk-size warning and 25 pre-existing Biome warnings.

## Debt

- none

## Doc sync

`none` — living docs (`conductor/tech-stack.md`, `conductor/product.md`, `conductor/product-guidelines.md`) already accurately describe 60 specials and pure seeded simulation; review fixes touched only test comments and unit assertions.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 0 | 2 | 2 |
| 1 (post-fix) | PASS | 0 | 0 | 0 | 0 | 0 |
