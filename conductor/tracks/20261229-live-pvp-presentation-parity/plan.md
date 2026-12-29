# Live PvP Presentation Parity — Implementation Plan

> **Branch:** `feat/20261229-live-pvp-presentation-parity`
> **Base:** `main` @ `071a0a21b043201f4a83dc5cbc56b4ec538b790d`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Pure stream-to-step adapter & `duplicate_code` room-entry fix

- **Goal:** Pure, deterministic `FightStream`-diff synthesis (`PlaybackStep[]` + opening `maxHp` + verdict steps) and `"duplicate_code"` rejection handling are implemented and tested under TDD with zero DOM or server edits.
- **Depends on:** none
- **Covers:** FR-1, FR-7, NFR-1, NFR-2, NFR-3, AC-1, AC-6
- **Touches:** `apps/client/src/live/step-adapter.ts`, `apps/client/src/live/step-adapter.test.ts`, `apps/client/src/live/state.ts`, `apps/client/src/live/state.test.ts`
- **Verification:** `bun test apps/client/src/live/step-adapter.test.ts apps/client/src/live/state.test.ts && bun run check && bun run lint`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 432f2d48
- **Evidence:** conductor/tracks/20261229-live-pvp-presentation-parity/verification/phase-1.md

- [x] **P1.T1: Build `apps/client/src/live/step-adapter.ts` under TDD** — covers: FR-1, NFR-3, AC-1
  - [x] **P1.T1.1:** Write failing unit tests covering opening `maxHp` capture, deduplicated `projectile` launches (`startup`/`active` with `STREAM_MOVE_IDS[moveIdx - 1]` and legacy `moveIdx === 0` fallback), HP-drop → `melee`/`impact` steps with mirror-safe `trainerId` keys, out-of-order/stale/zero-HP snapshots, and terminal `verdict` steps (`ko`/`forfeit`/`draw`).
  - [x] **P1.T1.2:** Implement pure `createLiveStepAdapter` reusing `readFrame`, `STREAM_MOVE_IDS`, and `STREAM_PHASE` from `@apex/sim` (≤16 KB, zero DOM/I/O).
- [x] **P1.T2: Add `"duplicate_code"` to `ROOM_ENTRY_ERRORS` and `errorCopy`** — covers: FR-7, AC-6
  - [x] **P1.T2.1:** Add failing cases in `state.test.ts`, then add `"duplicate_code"` handling in `state.ts` returning coach copy.

## Phase 2: Live arena overlay, `BattleHud`, Settings/Camera rail, FX & audio wiring

- **Goal:** Live PvP bouts mount `.live-arena-overlay` with `BattleHud`, dock/restore `.hud-rail`, forward synthesized steps to `staging.applyStep` and optional `audio.playStepCue`, and place the compact fighting-state bar cleanly in the bottom controls lane without colliding with `.hud-rail` or the Apex feed.
- **Depends on:** Phase 1
- **Covers:** FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, NFR-1, NFR-2, NFR-4, AC-2, AC-3, AC-4, AC-5, AC-6
- **Touches:** `apps/client/src/live/invite.ts`, `apps/client/src/live/invite.test.ts`, `apps/client/src/live/panel.ts`, `apps/client/src/live/panel.test.ts`, `apps/client/src/live/live.css`, `apps/client/src/live/live-arena.css`, `apps/client/src/arena-hud-lanes.css`, `apps/client/src/main.ts`
- **Verification:** `bun test apps/client/src/live/ && bun run test:fast && bun run check && bun run lint`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 3503da2c
- **Evidence:** conductor/tracks/20261229-live-pvp-presentation-parity/verification/phase-2.md

- [x] **P2.T1: Mount `.live-arena-overlay` with `createBattleHud` and `dockArenaRail`/`restoreArenaRail`** — covers: FR-2, FR-5, NFR-4, AC-2, AC-4
  - [x] **P2.T1.1:** Create the overlay (hidden outside fighting), initialize `BattleHud` with context `"Live spar"` on `start` + first snapshot, stamp on `verdict`, and tear down cleanly on `verdict`/`leave`/`onClosed`.
  - [x] **P2.T1.2:** Call `dockArenaRail(overlay)` on entering the Live arena and `restoreArenaRail(overlay, { keepIsolated: false })` on exit so Settings, camera cycling, mute, and reduced motion work mid-bout and back on the ranch.
- [x] **P2.T2: Wire `createLiveStepAdapter` into `invite.ts` and optional `audio` from `main.ts`** — covers: FR-3, FR-4, NFR-4, AC-2, AC-3
  - [x] **P2.T2.1:** Replay buffered pre-`start` snapshots and live snapshots through the adapter, feeding `battleHud.updateRange(streamGapMm(stream, step))`, `battleHud.update(step)`, `staging.applyStep(step, false)`, and optional `audio?.playStepCue(step, false)`.
  - [x] **P2.T2.2:** Pass `audio` into `createLiveInvite` in `apps/client/src/main.ts` while keeping `audio` optional for existing tests/callers.
- [x] **P2.T3: Move `.live-modal[data-status="fighting"]` into the bottom controls lane** — covers: FR-6, NFR-2, AC-5
  - [x] **P2.T3.1:** Relocate the compact `Fight live.` + `Back to ranch` bar out of top-right into the `.app-in-arena` bottom lane (keeping ≥44×44 px target and ≥11 px type across `1280×800`, `393×852`, and `852×393`, splitting `live-arena.css` if `live.css` nears 16 KB).
- [x] **P2.T4: Expand `invite.test.ts` and `panel.test.ts` for parity lifecycle & `duplicate_code` retry** — covers: FR-2, FR-3, FR-4, FR-5, FR-7, AC-2, AC-3, AC-4, AC-6
  - [x] **P2.T4.1:** Cover `start` + buffered snapshots, HP/range/verdict stamp, `staging.applyStep` + `audio.playStepCue` (and omitted `audio`), `.hud-rail` dock/restore on `verdict`/`leave`/`onClosed`, forfeit before first snapshot, and `duplicate_code` modal unlock/retry.

## Phase 3: UI regression guards, visual verification & docs sync

- **Goal:** Regression probes guard the Live fighting bar against overlap and undersized touch targets, full gates + visual pass confirm no regressions across desktop/phone/reduced motion, and `conductor/tech-stack.md` matches the shipped parity contract.
- **Depends on:** Phase 2
- **Covers:** FR-8, NFR-1, NFR-2, AC-5, AC-7
- **Touches:** `scripts/ui-regression/spar-probe.ts`, `scripts/ui-regression/arena-evidence.test.ts`, `conductor/tech-stack.md`
- **Verification:** `bun run verify && bun run build && bun run test:ui:pr`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 20ce9763
- **Evidence:** conductor/tracks/20261229-live-pvp-presentation-parity/verification/phase-3.md

- [x] **P3.T1: Add Live fighting bar selectors to `spar-probe.ts` collision/touch checks and unit tests** — covers: FR-8, AC-7
  - [x] **P3.T1.1:** Register the Live fighting bar selector in `ARENA_OVERLAY_SELECTORS` and `Back to ranch` fighting control in `ARENA_TOUCH_SELECTORS` (keeping existing shard counts intact) and add positive/negative tests in `arena-evidence.test.ts`.
- [x] **P3.T2: Verify CSS/layout across `1280×800`, `393×852`, and `852×393` + visual evidence** — covers: FR-6, AC-5, AC-7
  - [x] **P3.T2.1:** Capture desktop, phone portrait, and phone landscape evidence of the Live fighting overlay layout with zero console errors / failed requests (synthetic local preview or Playwright drive of the real `.live-arena-overlay` + `.live-modal[data-status="fighting"]` styles if no live server pair is attached) and record measurements in phase evidence.
- [x] **P3.T3: Sync `conductor/tech-stack.md` and run full verification gate** — covers: FR-8, NFR-1, NFR-2, AC-7
  - [x] **P3.T3.1:** Update the Cloud/Live client summary in `conductor/tech-stack.md` to document Live PvP presentation parity (stream-diff HUD/FX/audio, docked rail, `duplicate_code` recovery).
  - [x] **P3.T3.2:** Run `bun run verify && bun run build && bun run test:ui:pr` and confirm `git diff --stat` leaves `packages/sim`, `packages/voxel`, and `apps/server` untouched.

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3, F4, and F5 (round 1 strict review).
- **Depends on:** Phase 3
- **Covers:** F1, F2, F3, F4, F5
- **Touches:** `apps/client/src/live/invite.ts`, `apps/client/src/live/invite.test.ts`, `apps/client/src/live/step-adapter.ts`, `apps/client/src/live/live-arena.css`
- **Verification:** `bun test apps/client/src/live/ && bun run verify && bun run build && bun run test:ui:pr`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** ac21b49c
- **Evidence:** conductor/tracks/20261229-live-pvp-presentation-parity/verification/phase-R1.md

- [x] **R1.T1: Hold verdict stamp before arena exit using `createFinishHold` (F1)** — covers: F1
- [x] **R1.T2: Preserve `.hud-rail` background isolation on verdict/close exits (F2)** — covers: F2
- [x] **R1.T3: Add fighting-state Tab/Shift+Tab bridge to docked `.hud-rail` (F3)** — covers: F3
- [x] **R1.T4: Document single-slot `lastMove` trade-off and align short-landscape breakpoint (F4, F5)** — covers: F4, F5
