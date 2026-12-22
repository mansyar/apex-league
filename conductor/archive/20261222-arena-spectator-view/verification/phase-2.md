# Phase 2 Verification — Save Schema, Persistence, and Settings Camera Control

- **Track:** 20261222-arena-spectator-view — Add a fixed wide Spectator arena camera and make it the default for new players
- **Phase:** 2 — Save schema, persistence, and Settings camera control
- **Date:** 2026-12-23
- **Branch:** `t3/arena-spectator-view`
- **Base commit:** `d495784cf56c65fd2b7b01bdb9a75a95d6e0b0ec`
- **Head commit (implementation):** `cdef8ad99b131c5c649ad44a7176d379fb688a35`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Typecheck + unit tests + lint + determinism | `bun run verify` | 0 | No type errors in 2,085 files across 6 projects; 5,895 tests passed, 2 skipped, 0 failed across 536 files (764,010 assertions); Biome checked 1,316 files with 25 pre-existing warnings and no errors; determinism gate passed. |
| Client production build | `bun run build` | 0 | Vite built the client successfully (506 modules transformed, built in 774ms, non-blocking >500 kB chunk warning only). |
| Combined verification | `bun run verify && bun run build` | 0 | Both layers above ran synchronously against the final tree and exited 0. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-3 / AC-3 | Persisted arena camera setting accepts `spectator`, `cinematic`, and `broadcast`; fresh saves default to `spectator`; valid existing v26 saves retain `cinematic` or `broadcast` through non-destructive migration; all three round-trip; invalid values are rejected. | `packages/sim/src/state.ts` exports `ArenaCameraMode`, `nextArenaCamera`, and fresh default `spectator`; `SAVE_VERSION` is 27 in `packages/sim/src/save/schema.ts`; `packages/sim/src/save/migrations/v26.ts` returns v26 data unchanged with version 27; `packages/sim/src/save/validators/session.ts` accepts three modes. `packages/sim/src/save/save.test.ts` covers fresh default, all three round-trips, setter/cycle, invalid/missing rejection, historical cinematic preservation; `packages/sim/src/save/migrations/v26.test.ts` covers v26 cinematic/broadcast preservation, unrelated field/session/savedAt preservation, input immutability, unknown save-level field preservation, and corrupt camera rejection; `packages/sim/src/save/migrations.test.ts` covers the full 0..26 migration chain. | pass |
| FR-4 / AC-4 | Arena camera control is available in Settings from both ranch and arena, labeled as the arena camera, shows current and next mode, cycles deterministically through all three modes, applies immediately to the live scene, and persists across reload. | `apps/client/src/app/scene-sync.ts` cycles through `nextArenaCamera` and applies `setArenaCameraStyle` immediately; `apps/client/src/app/scene-sync.test.ts` covers boot/reload application of all modes, every cycle transition, rapid cycling persisting only the final selection, and live scene style updates. `apps/client/src/hud/settings.ts` exposes `ARENA_CAMERA_LABELS`, `arenaCameraLabel`, and `arenaCameraAccessibleLabel`; `apps/client/src/settings-modal.ts` and `settings-modal-parts.ts` render the always-available "Arena camera" row; `apps/client/src/base.css` and `spar.css` no longer hide the camera row/chip outside the arena. `apps/client/src/settings-modal.test.ts` covers the three-mode button cycle, visible and accessible current/next labels, ranch-independent visibility, and CSS layout rules at 393px. | pass |
| NFR-3 | Camera control is keyboard/touch operable as a native button with an accessible name containing current and next mode, and does not rely on color alone. | `apps/client/src/settings-modal-parts.ts` renders a native `type="button"` chip; `settings-modal.test.ts` verifies button semantics, enabled state, accessible `aria-label` containing the visible current-mode text plus next mode across all transitions; `apps/client/src/hud/settings.test.ts` pins text labels (`Arena camera: Spectator/Cinematic/Broadcast`) and accessible names without color-only cues. | pass |
| NFR-6 | Non-test client/sim/UI-harness modules and CSS stay within the 16 KB raw-byte cap; migrations preserve unrelated save data. | Sizes after implementation: `apps/client/src/base.css` 14,206 B; `apps/client/src/spar.css` 9,482 B; `apps/client/src/hud/settings.ts` 6,630 B; `apps/client/src/settings-modal.ts` 9,204 B; `apps/client/src/settings-modal-parts.ts` 6,242 B; `apps/client/src/app/scene-sync.ts` 4,437 B; `packages/sim/src/state.ts` 11,196 B; new `packages/sim/src/save/migrations/v26.ts` below cap. `v26.test.ts` verifies non-destructive preservation of all v26 state and unrelated save fields. Module/CSS cap tests pass in `bun run verify`. | pass |

## Evidence Paths

- `conductor/tracks/20261222-arena-spectator-view/verification/phase-2.md`
- `packages/sim/src/state.ts`
- `packages/sim/src/save/schema.ts`
- `packages/sim/src/save/validators/session.ts`
- `packages/sim/src/save/migrations/v26.ts`
- `packages/sim/src/save/migrations/v26.test.ts`
- `packages/sim/src/save/save.test.ts`
- `packages/sim/src/save/migrations.test.ts`
- `apps/client/src/app/scene-sync.ts`
- `apps/client/src/app/scene-sync.test.ts`
- `apps/client/src/hud/settings.ts`
- `apps/client/src/hud/settings.test.ts`
- `apps/client/src/settings-modal.ts`
- `apps/client/src/settings-modal-parts.ts`
- `apps/client/src/settings-modal.test.ts`
- `apps/client/src/base.css`
- `apps/client/src/spar.css`

## Deviations

- `apps/client/src/spar.css` — outside the listed Touches, but it owned the old `.camera-chip { display: none; }` / `.app-in-arena .camera-chip` visibility restriction; replaced with always-visible `.camera-chip { display: inline-flex; }` so the control renders from ranch while retaining its pill styling.
- `scripts/ui-regression/fixture.ts` and `scripts/ui-regression/fixtures/mature-ranch-v27.json` (renamed from `mature-ranch-v26.json`) — outside Touches; the committed mature fixture and its version pin had to move to schema v27 for the shared save schema bump. Fixture regenerated with the existing generator (1,434 B, sha256 `b2acf27775dfd949f858b77010b60b7d20ba9635f822e07cd7e9c5793547b21d`).
- `scripts/ui-regression/creature-fx-fixture.ts`, `scripts/ui-regression/fixture.test.ts`, `scripts/ui-regression/harness.test.ts` — outside Touches; updated save-version constants and wrong-version error-message expectations from 26 to 27 to match `SAVE_VERSION`.
- `apps/client/src/cloud/config.test.ts` — test-only version pin updated from 26 to 27 as part of the required version-pinned save-test updates.

## Notes

- Fresh `createInitialState()` saves now serialize `arenaCamera: "spectator"`; historical migrations that explicitly stamped `cinematic` (v8 and earlier) retain `cinematic`; v26→v27 preserves existing `cinematic` or `broadcast` values and all other fields without mutation.
- Arena camera cycle contract is `spectator -> cinematic -> broadcast -> spectator`; rapid presses commit each mode and persist only the final selection.
- Settings chip is a native button; camera chip no longer uses `aria-pressed` because it is a three-state cycle button, and instead exposes visible and accessible current-mode plus next-mode text.
- The Settings row is titled "Arena camera" with hint text explaining Spectator/Cinematic/Broadcast framing; mobile CSS allows the row and chip to wrap and caps chip width at 100% at 393px.
- `bun run verify` initially failed on a test-local TypeScript narrowing error in `apps/client/src/settings-modal.test.ts`; fixed and rerun successfully (one retry).
- Visual/browser evidence capture remains deferred to Phase 3 per the brief; this phase provides unit/source-level accessibility and layout evidence.

## Primary verification

- **Command:** `bun run verify && bun run build`
- **Exit code:** 0
- **Result:** pass
- **Observed:** primary independently ran the combined verification on `d6c45a85`: TypeScript checked 2,085 files across 6 projects with no errors; 5,895 tests passed, 2 skipped, 0 failed across 536 files (764,010 assertions); Biome checked 1,316 files with 25 pre-existing warnings and no errors; determinism gate passed; Vite client production build succeeded (506 modules, 825ms; only the non-blocking >500 kB chunk-size warning).
- **Scope review:** phase guard reported clean working tree, no state/secret violations, and `can_squash: true` over `cdef8ad9`, `d6c45a85`. Reported deviations accepted as smallest necessary changes: `spar.css` owns the prior arena-only camera-chip visibility rule; UI-regression fixtures/version pins moved to save v27 for the shared `SAVE_VERSION` bump; test-only version-pin updates are adjacent and required. Phase 1 camera behavior remains intact under the existing test suite; visual evidence remains Phase 3 scope.
