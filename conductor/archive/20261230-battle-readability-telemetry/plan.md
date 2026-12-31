# Add battle readability telemetry: projected floating damage/effectiveness numbers, move cut-in banners, and poise/stamina bars — Implementation Plan

> **Branch:** `feat/20261230-battle-readability-telemetry`
> **Base:** `main` @ `fb36d69719ec32467495fe6072e266be986bcfa9`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Companion Sim Telemetry Sidecar

- **Goal:** Record per-step poise, stamina, effectiveness, rear-counter, and guard-break metadata in a companion `WeakMap<BattleResult, FightTelemetry>` without modifying the 9-field `FightStream` layout, replay hashes, or fight outcomes.
- **Depends on:** none
- **Covers:** FR-1, FR-2, NFR-1, NFR-3, AC-1, AC-2
- **Touches:** `packages/sim/src/battle/continuous/telemetry.ts`, `packages/sim/src/battle/continuous/telemetry.test.ts`, `packages/sim/src/battle/continuous/resolve.ts`, `packages/sim/src/battle/continuous/index.ts`, `packages/sim/src/index.ts` (and additive export/wiring where `rememberStream` is called)
- **Verification:** `bun run test:fast`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `0c536c06`
- **Evidence:** conductor/tracks/20261230-battle-readability-telemetry/verification/phase-1.md

- [x] **P1.T1: Create `telemetry.ts` companion sidecar structure and `WeakMap` registry** — covers: FR-1
  - [x] **P1.T1.1: Define compact typed-array `FightTelemetry` storing per-step `poise`, `poiseMax`, `poiseBreakMs`, `stamina`, `staminaMax` for both sides plus `rememberTelemetry` / `telemetryOf` / `readTelemetryFrame` helpers**
  - [x] **P1.T1.2: Define read-only hit classification metadata (`effectiveness`, `rearCounter`, `poiseBreak`) attached to the telemetry sidecar by step tick**
- [x] **P1.T2: Wire telemetry recording alongside existing stream recording** — covers: FR-1, FR-2
  - [x] **P1.T2.1: Push per-step poise/stamina and hit classification records during continuous fight resolution without mutating `FightStream`, `BattleResult`, or RNG**
  - [x] **P1.T2.2: Re-export `FightTelemetry`, `TelemetryFrame`, `telemetryOf`, and `readTelemetryFrame` from `@apex/sim`**
- [x] **P1.T3: Add sim telemetry unit tests** — covers: AC-1, AC-2
  - [x] **P1.T3.1: Verify per-step poise/stamina match fight length and pools, effectiveness/rear-counter/break flags record accurately, `STREAM_FIELDS === 9`, and existing fight verdicts/hashes stay identical**

## Phase 2: Floating Damage Popups, Projection Helper & Move Cut-In Banners

- **Goal:** Build pure 3D-to-2D telemetry projection, popup pooling/formatting, and move cut-in banner components with `>= 11px` styling and reduced-motion safety.
- **Depends on:** Phase 1
- **Covers:** FR-3, FR-4, FR-5, NFR-3, NFR-4, AC-3, AC-4, AC-5
- **Touches:** `apps/client/src/battle-telemetry.ts`, `apps/client/src/battle-telemetry-parts.ts`, `apps/client/src/battle-telemetry.css`, `apps/client/src/battle-telemetry.test.ts`
- **Verification:** `bun run test:fast`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `6614c59f`
- **Evidence:** conductor/tracks/20261230-battle-readability-telemetry/verification/phase-2.md

- [x] **P2.T1: Build pure projection and popup formatting helpers** — covers: FR-3, FR-4, FR-5
  - [x] **P2.T1.1: Create `battle-telemetry-parts.ts` with viewport-clamped world-to-screen projection (including behind-camera guard and plate-anchor fallback), popup label/class formatter (`normal`/`super`/`resist`/`counter`/`break`), and move cut-in windup detector**
- [x] **P2.T2: Build DOM overlay manager and stylesheet** — covers: FR-4, FR-5, NFR-4
  - [x] **P2.T2.1: Create `battle-telemetry.ts` managing a capped `pointer-events: none` floating popup pool and brief element-tinted move cut-in banners above the caster**
  - [x] **P2.T2.2: Create `battle-telemetry.css` with `font-size >= 11px`, distinct color/scale hierarchy per hit tier, crisp contrast, and `prefers-reduced-motion` static fade fallback**
- [x] **P2.T3: Add unit tests for telemetry projection, formatting, and pooling** — covers: AC-3, AC-4, AC-5
  - [x] **P2.T3.1: Verify clamping, off-screen/behind-camera guards, hit-tier labels/classes, popup pool cap enforcement, and special-only cut-in triggers**

## Phase 3: Battle HUD Micro-Bars, Mobile Range Chip & Dense Playback Wiring

- **Goal:** Mount poise & stamina micro-bars on both fighter plates, keep a compact range indicator visible on phones, and wire world-position projection & `FightTelemetry` into live dense playback.
- **Depends on:** Phase 2
- **Covers:** FR-6, FR-7, NFR-2, NFR-3, NFR-4, AC-6, AC-7, AC-8
- **Touches:** `apps/client/src/battleHud.ts`, `apps/client/src/battleHudParts.ts`, `apps/client/src/battle-hud.css`, `apps/client/src/arena-hud-lanes.css`, `apps/client/src/dense-playback.ts`, `apps/client/src/dense-runner.ts`, `apps/client/src/battleUI.ts`, `apps/client/src/battleHud.test.ts` (and minimal staging/app projection hook if needed)
- **Verification:** `bun run test:fast && bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `0116f5e3`
- **Evidence:** conductor/tracks/20261230-battle-readability-telemetry/verification/phase-3.md

- [x] **P3.T1: Add poise & stamina micro-bars and preserve mobile range indicator** — covers: FR-6, FR-7
  - [x] **P3.T1.1: Render sleek poise (with broken-window highlight) and stamina sub-bars beneath both HP bars in `battleHud.ts` / `battle-hud.css`, gracefully hiding them when `telemetryOf` is absent**
  - [x] **P3.T1.2: Update `arena-hud-lanes.css` so a compact range chip (`At range`/`In close`) stays visible on phone viewports without overlapping plates or the lower-third feed**
- [x] **P3.T2: Wire `FightTelemetry` and world-position projection through dense playback** — covers: FR-3, FR-4, FR-5, FR-6
  - [x] **P3.T2.1: Feed per-frame `TelemetryFrame` updates into `BattleHud` poise/stamina bars and trigger floating damage/effectiveness/counter/break popups + move cut-in banners from `dense-playback.ts` / `battleUI.ts` while leaving `battle-timing.test.ts` constants untouched**
- [x] **P3.T3: Add Battle HUD telemetry tests and run full verification** — covers: AC-6, AC-7, AC-8
  - [x] **P3.T3.1: Add/update unit tests verifying poise/stamina micro-bar updates, broken state, legacy hidden fallback, and mobile range visibility; confirm all touched files stay under 16 KB and run `bun run test:fast && bun run verify && bun run build`**
