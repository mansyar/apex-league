# Unify dense-battle hit-stop, elemental melee bursts, felt camera kicks, and spectator framing — Implementation Plan

> **Branch:** `feat/20261230-dense-battle-hitstop-camera`
> **Base:** `main` @ `fa3d3e5cbb0a67e44787e6b93f67c6d66f63ac05`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Synchronized Dense Hit-Stop & Elemental Melee Bursts

- **Goal:** Freeze the dense playhead cleanly during hit-stop and trigger tiered hit-stop + attacker-element impact bursts from `dense-playback.ts` / `staging.ts`.
- **Depends on:** none
- **Covers:** FR-1, FR-2, NFR-1, NFR-2, NFR-3, NFR-4, AC-1, AC-2
- **Touches:** `apps/client/src/dense-runner.ts`, `apps/client/src/dense-playback.ts`, `apps/client/src/staging.ts`, `apps/client/src/dense-*.test.ts`, `apps/client/src/staging*.test.ts`, `apps/client/src/playback*.ts` (if `DenseRunInput` is wired there)
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 60da6853
- **Evidence:** conductor/tracks/20261230-dense-battle-hitstop-camera/verification/phase-1.md

- [x] **P1.T1: Gate `dense-runner.ts` playhead on `isHitStopActive()`** — covers: FR-1, AC-1
  - [x] **P1.T1.1: Accept optional `isHitStopActive` predicate in `dense-runner.ts` and freeze `dt`/`elapsedMs` (adjusting `endAt` cleanly) while active without dropping frames or spiking on resume.**
  - [x] **P1.T1.2: Add fake-clock unit tests proving freeze, resume, and no `dt` jump.**
- [x] **P1.T2: Trigger tiered hit-stop and attacker-element bursts in `dense-playback.ts` / `staging.ts`** — covers: FR-2, AC-2
  - [x] **P1.T2.1: Wire `hitStop.trigger` (`~45 ms` heavy / `~120 ms` KO, non-stacking) and pass attacker element to `spawnBurst` while keeping reduced motion flash-only.**
  - [x] **P1.T2.2: Wire `isHitStopActive` from `staging.ts` / playback driver and add unit tests covering heavy hit, KO single-flash/hit-stop, element tint, and reduced motion.**

## Phase 2: Felt Arena Shake & Spectator Full-Motion Framing

- **Goal:** Raise `MAX_ARENA_SHAKE` to a felt containment-safe range (`0.06–0.09`) and enable restrained shake + subtle KO slow-zoom on full-motion `spectator` camera.
- **Depends on:** Phase 1
- **Covers:** FR-3, FR-4, NFR-1, NFR-2, NFR-3, NFR-4, AC-3, AC-4
- **Touches:** `apps/client/src/camera/rig.ts`, `apps/client/src/camera/*.test.ts`, `apps/client/src/scene-logic/framing*.ts` (only if KO zoom helper belongs there)
- **Verification:** `bun run verify && bun run build` plus Playwright `spar-arena` verification across desktop & mobile viewports
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 4ec51991
- **Evidence:** conductor/tracks/20261230-dense-battle-hitstop-camera/verification/phase-2.md

- [x] **P2.T1: Raise `MAX_ARENA_SHAKE` and verify containment bounds** — covers: FR-3, AC-3
  - [x] **P2.T1.1: Tune `MAX_ARENA_SHAKE` within `[0.06, 0.09]` with crisp decay and update camera tests confirming containment across desktop/mobile aspects.**
- [x] **P2.T2: Enable restrained shake and subtle KO slow-zoom on `spectator` (full motion only)** — covers: FR-4, AC-4
  - [x] **P2.T2.1: Allow scaled shake and subtle KO zoom when `arenaStyle === "spectator"` and motion is `"full"`; keep `"reduced"` static and default wide framing intact.**
  - [x] **P2.T2.2: Run `spar-arena` UI regression and confirm zero fighter cropping.**

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3, F5, and F6 (F4 doc sync handled by primary post-review).
- **Depends on:** Phase 2
- **Covers:** F1, F2, F3, F5, F6
- **Touches:** `apps/client/src/fx/loop.ts`, `apps/client/src/staging.ts`, `apps/client/src/staging-fx.test.ts`, `apps/client/src/staging.test.ts`, `apps/client/src/scene-logic/framing.ts`, `apps/client/src/scene-logic/framing.test.ts`, `apps/client/src/camera/presets.ts`, `apps/client/src/camera/rig.ts`, `apps/client/src/camera/rig.test.ts`
- **Verification:** `bun test apps/client/src/staging-fx.test.ts apps/client/src/staging.test.ts apps/client/src/dense-playback.test.ts apps/client/src/camera/ apps/client/src/scene-logic/framing.test.ts apps/client/src/scene-logic.test.ts apps/client/src/module-size.test.ts && bun run check && bun run lint && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** eefc35a7
- **Evidence:** conductor/tracks/20261230-dense-battle-hitstop-camera/verification/phase-R1.md

- [x] **R1.T1: Resolve F1 and F6 (`HitStop.trigger` non-stacking & `denseMode` teardown)** — covers: F1, F6
- [x] **R1.T2: Resolve F2 (`safeSpectatorKoZoom` zero-alloc, zero-radii & shake margin)** — covers: F2
- [x] **R1.T3: Resolve F3 and F5 (`setMode` clears `directorIntent` & camera-local right shake axis)** — covers: F3, F5
