# Implementation Plan: Add a fixed wide Spectator arena camera and make it the default for new players

> **Branch:** `feat/20261222-arena-spectator-view`
> **Base:** `main @ c4839e454a05cd95758ee8dbd33a47d2f17325df`

## Phase 1: Spectator camera behavior

**Goal:** Add the `spectator` arena camera style with a stable fixed wide shot and expose it in Move Lab without changing Cinematic or Broadcast behavior.

**Depends on:** None

**Covers:** FR-1, FR-2, FR-5, NFR-1, NFR-2, NFR-4, NFR-5, AC-1, AC-2, AC-5

**Touches:** `apps/client/src/camera/**`, `apps/client/src/scene-logic/framing.ts`, `apps/client/src/scene.ts`, `apps/client/src/scene/types.ts`, `apps/client/src/movelab/panel.ts`

**Verification:** `bun run verify && bun run build`

**Status:** verified
**Result:** verified
**Checkpoint:** 2656c05a
**Evidence:** conductor/tracks/20261222-arena-spectator-view/verification/phase-1.md

- [x] **P1.T1: Define the spectator style and pure wide-framing contract** - covers: FR-1, NFR-1, NFR-4
  - [x] Extend `ArenaStyle` to include `"spectator"` and add a pure wide-shot framing helper/contract that resolves the existing establishing angles, target height, radius, FOV, and aspect compensation for spectator mode.
  - [x] Add unit tests covering desktop, phone portrait/landscape aspect framing, finite FOV/distance bounds, and invariance to fighter positions/director intents.
- [x] **P1.T2: Hold the fixed wide shot through the camera rig lifecycle** - covers: FR-1, FR-2, NFR-2, NFR-5, AC-1, AC-2
  - [x] Apply the spectator wide pose on arena entry, style switches (including mid-battle from a live glide/director intent), rematches, resizes, and reduced-motion updates; keep shake/director intents from moving the camera and preserve saved ranch orbit restoration on exit.
  - [x] Add rig/scene tests proving camera pose stability across frames, big-hit/KO director updates, style switches, resizing, reduced motion, and ranch round-trip with no stale camera state.
- [x] **P1.T3: Add Spectator to Move Lab and preserve existing modes** - covers: FR-5, AC-5
  - [x] Add the Spectator option to `LAB_CAMERAS` and verify the selector applies the style to the shared camera rig.
  - [x] Add/update Move Lab and camera style tests confirming Spectator works alongside Broadcast and Cinematic, and existing Cinematic/Broadcast test behavior remains intact.

## Phase 2: Persistence and Settings control

**Goal:** Persist the three camera modes with Spectator as the fresh-save default, preserve existing saves through migration, and make the arena camera control available and accessible everywhere in Settings.

**Depends on:** Phase 1 (camera style union must include `spectator`)

**Covers:** FR-3, FR-4, NFR-3, NFR-6, AC-3, AC-4

**Touches:** `packages/sim/src/state.ts`, `packages/sim/src/save/**`, `apps/client/src/hud/settings.ts`, `apps/client/src/app/scene-sync.ts`, `apps/client/src/settings-modal.ts`, `apps/client/src/settings-modal-parts.ts`, `apps/client/src/base.css`

**Verification:** `bun run verify && bun run build`

**Status:** verified
**Result:** verified
**Checkpoint:** 368d926f
**Evidence:** conductor/tracks/20261222-arena-spectator-view/verification/phase-2.md

- [x] **P2.T1: Extend the save schema to three arena camera modes** - covers: FR-3, NFR-6, AC-3
  - [x] Widen the `arenaCamera` type/validator to `spectator | cinematic | broadcast`, set fresh `createInitialState()` to `spectator`, bump `SAVE_VERSION` to 27, and add a non-destructive v26→v27 migration that preserves the existing `arenaCamera` value and all other fields.
  - [x] Add/update sim tests for fresh defaults, all three round-trips, v26 cinematic/broadcast preservation, older migration chain validity, and rejection of invalid camera values; update version-pinned save tests.
- [x] **P2.T2: Add deterministic camera cycling and live scene sync** - covers: FR-4, AC-4
  - [x] Add a pure three-mode cycle/label contract (`spectator → cinematic → broadcast → spectator`) and wire `toggleArenaCamera` through it so the persisted setting, Settings label/accessible state, and live scene camera update together.
  - [x] Add scene-sync and settings-view unit tests for every cycle transition, immediate live application, persistence, and reload reflection.
- [x] **P2.T3: Make the Arena camera control always visible and accessible in Settings** - covers: FR-4, NFR-3, AC-4
  - [x] Show the camera row in Settings from both ranch and arena, rename/label it as the arena camera with clear current-mode and next-mode accessible text, and remove the arena-only visibility restriction without breaking mobile layout.
  - [x] Update settings-modal, HUD/settings, accessibility, and CSS tests for the always-visible control, three labels, keyboard/touch operation, accessible naming, and 393px no-overflow behavior.

## Phase 3: Integration, visual evidence, and docs

**Goal:** Verify the full three-mode experience across save fixtures and UI regression, capture desktop and phone Spectator evidence, and synchronize documentation.

**Depends on:** Phase 1 and Phase 2

**Covers:** FR-5, FR-6, NFR-1, NFR-3, NFR-6, AC-4, AC-5, AC-6

**Touches:** `scripts/ui-regression/**`, `docs/save-schema.md`, `conductor/tech-stack.md`, `conductor/product-guidelines.md`

**Verification:** `bun run verify && bun run build`

**Status:** verified
**Result:** verified
**Checkpoint:** 8a22b321
**Evidence:** conductor/tracks/20261222-arena-spectator-view/verification/phase-3.md

- [x] **P3.T1: Capture deterministic Spectator and Settings visual evidence** - covers: FR-6, NFR-1, AC-4, AC-6
  - [x] Add/extend deterministic UI-regression coverage (or a dedicated probe) to enter a seeded arena battle in Spectator and capture desktop/phone screenshots plus basic frame-time readings, and capture the always-visible Arena camera control in Settings.
  - [x] Store generated screenshots/JSON under gitignored `.conductor/evidence/20261222-arena-spectator-view/` and record tested viewports, commands, and observed framing/console results in `conductor/tracks/20261222-arena-spectator-view/verification/phase-3.md`.
- [x] **P3.T2: Sync save-schema, tech-stack, and product documentation** - covers: FR-3, FR-4, FR-6, AC-3, AC-6
  - [x] Update `docs/save-schema.md` for v27, the three-value camera setting, fresh default `spectator`, and v26→v27 migration preservation.
  - [x] Update `conductor/tech-stack.md` and `conductor/product-guidelines.md` with the Spectator camera contract, camera control availability, and visual/readability behavior.
- [x] **P3.T3: Complete three-mode integration and regression coverage** - covers: FR-5, AC-5, AC-6
  - [x] Ensure UI regression save fixtures and settings/camera scripts load under save v27 and exercise Spectator, Cinematic, and Broadcast without console errors or broken selectors.
  - [x] Run the relevant UI regression smoke/checks, confirm Settings persistence across reload and ranch↔arena transitions, and record command results in the phase verification evidence.

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1–F6 from `review.md` round 1.
- **Depends on:** Phase 3
- **Covers:** F1, F2, F3, F4, F5, F6
- **Touches:** `apps/client/src/ui/arena-rail.ts`, `apps/client/src/ui/arena-rail.test.ts`, `apps/client/src/cup/arena.ts`, `apps/client/src/cup/entry.ts`, `apps/client/src/spar.ts`, `apps/client/src/settings-modal.test.ts`, `apps/client/src/app/scene-sync.ts`, `apps/client/src/movelab/panel.ts`, `apps/client/src/movelab/panel.test.ts`, `apps/client/src/movelab/lab.ts`, `apps/client/src/main.ts`, `scripts/ui-regression/spectator-evidence-arena.ts`, `scripts/ui-regression/spectator-evidence.ts`, `scripts/ui-regression/spectator-evidence.test.ts`, `conductor/workflow.md`, `scripts/ui-regression/README.md`, `conductor/tech-stack.md`
- **Verification:** `bun run verify && bun run build && bun scripts/ui-regression/spectator-evidence.ts && bun run test:ui:pr`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 668c924a
- **Evidence:** conductor/tracks/20261222-arena-spectator-view/verification/phase-R1.md

- [x] **R1.T1: Fix modal isolation and dedupe arena rail** - covers: F1, F2
- [x] **R1.T2: Correct Cup probe mid-bout detection** - covers: F3
- [x] **R1.T3: Fix stale camera comment and Move Lab initial sync with tests** - covers: F4, F5
- [x] **R1.T4: Sync docs for save v27 and Cup evidence** - covers: F6
