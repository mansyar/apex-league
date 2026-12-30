# Wire dead audio cues and pause music beds on hidden tabs — Implementation Plan

> **Branch:** `fix/20261230-wire-dead-audio-cues`
> **Base:** `main` @ `fa3d3e5cbb0a67e44787e6b93f67c6d66f63ac05`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Wire Presentation Cues & Cup Music Bed

- **Goal:** Route all `PresentationCueId` events through `AudioWiring` at real milestone/UI hooks and activate `beds.setScene("cup")` across the Cup bracket flow.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, NFR-1, NFR-2, NFR-3, AC-1, AC-2, AC-3
- **Touches:** `apps/client/src/app/audio.ts`, `apps/client/src/app/arena.ts`, `apps/client/src/app/hud-screen.ts`, `apps/client/src/app/screens.ts`, `apps/client/src/audio/cueUrls.ts`, `apps/client/src/audio/cues.ts`, `apps/client/src/audio/*.test.ts`, `apps/client/src/cup*.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** cf7e6f2d
- **Evidence:** conductor/tracks/20261230-wire-dead-audio-cues/verification/phase-1.md

- [x] **P1.T1: Add `playPresentationCue` bridge to `AudioWiring`** — covers: FR-1, AC-1
  - [x] **P1.T1.1: Wire `cueForPresentationEvent` in `apps/client/src/app/audio.ts` honoring `muted`, `reducedMotion`, and `instant`.**
  - [x] **P1.T1.2: Add unit tests confirming calm, muted, and instant gating.**
- [x] **P1.T2: Wire milestone, UI, and cup cues at production call sites** — covers: FR-2, AC-2
  - [x] **P1.T2.1: Trigger `evolution`, `graduation`, `cup-transition`, `ui-navigate`, and `ui-confirm` at their respective handlers without passive-render spam.**
  - [x] **P1.T2.2: Add unit tests covering each milestone/UI cue trigger.**
- [x] **P1.T3: Wire `beds.setScene("cup")` and distinct `ko-bell` / `verdict-1` cues** — covers: FR-3, AC-3
  - [x] **P1.T3.1: Switch beds to `"cup"` during active cup bracket screens, `"arena"` during bouts, and back cleanly on exit; wire `ko-bell`/`verdict-1` safely.**
  - [x] **P1.T3.2: Record any still-unused `.ogg` files deferred to `RM-44` in verification evidence.**

## Phase 2: Hidden-Tab Music Bed Pause & Regression Tests

- **Goal:** Pause `MusicBeds` whenever the render loop pauses (hidden tab or background boot) and resume cleanly on return.
- **Depends on:** Phase 1
- **Covers:** FR-4, NFR-1, NFR-2, NFR-3, AC-4
- **Touches:** `apps/client/src/audio/musicBeds.ts`, `apps/client/src/audio/*.test.ts`, `apps/client/src/app/runtime.ts`, `apps/client/src/app/runtime*.test.ts`, `apps/client/src/main.ts` (runtime wiring argument only, outside starter block)
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 06b5f588
- **Evidence:** conductor/tracks/20261230-wire-dead-audio-cues/verification/phase-2.md

- [x] **P2.T1: Add pause/resume gate to `MusicBeds`** — covers: FR-4, AC-4
  - [x] **P2.T1.1: Implement `setPaused(paused)` without breaking autoplay unlock, mute, or volume fade state.**
  - [x] **P2.T1.2: Add unit tests verifying pause stops playback and resume restores only when unmuted and unlocked.**
- [x] **P2.T2: Forward `runtime.ts` visibility/render-loop pause state to `MusicBeds`** — covers: FR-4, AC-4
  - [x] **P2.T2.1: Pass optional `beds` pause target into `createRuntime` (leaving existing test stubs working) and cover hidden-boot, hide, and restore transitions with tests.**

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3, F4, F5, and F6.
- **Depends on:** Phase 2
- **Covers:** F1, F2, F3, F4, F5, F6
- **Touches:** `apps/client/src/app/audio.ts`, `apps/client/src/app/audio.test.ts`, `apps/client/src/cup/arena.ts`, `apps/client/src/cup/audio-hooks.test.ts`, `apps/client/src/app/hud-screen.test.ts`
- **Verification:** `bun run check && bun run lint && bun run build && bun test apps/client/src/app/audio.test.ts apps/client/src/app/hud-screen.test.ts apps/client/src/app/screens.test.ts apps/client/src/app/runtime.test.ts apps/client/src/audio/ apps/client/src/cup/audio-hooks.test.ts apps/client/src/module-size.test.ts`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 43c442a4
- **Evidence:** conductor/tracks/20261230-wire-dead-audio-cues/verification/phase-R1.md

- [x] **R1.T1: Resolve F1 and F4 in `apps/client/src/app/audio.ts` + tests** — covers: F1, F4
- [x] **R1.T2: Resolve F2, F3, and F5 in `apps/client/src/cup/arena.ts` + `cup/audio-hooks.test.ts`** — covers: F2, F3, F5
- [x] **R1.T3: Resolve F6 in `apps/client/src/app/hud-screen.test.ts`** — covers: F6
