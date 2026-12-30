# Unify dense-battle hit-stop, elemental melee bursts, felt camera kicks, and spectator framing — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Restore kinetic impact and theater to all dense-stream battles (Spar, Cup, and Live PvP) by synchronizing `dense-runner.ts` with `HitStop`, triggering tiered hit-stop and attacker-element-tinted melee bursts from `dense-playback.ts`, raising `MAX_ARENA_SHAKE` to a felt containment-safe amplitude (`0.06–0.09`), and enabling restrained shake plus a subtle KO slow-zoom on the default `spectator` camera when full motion is enabled.

## Problem / Motivation

The 2026-12-30 Sandfall-bar critique rated Game Feel, Combat Juice & Spectacle **C−**:
- `dense-playback.ts:171-176` never triggers `HitStop` on melee damage and passes `undefined` for element (neutral grey dust on every hit).
- `dense-runner.ts:119-125` never checks `isHitStopActive()`, so ranged impact hit-stops freeze effects/shaders while the 50 Hz stream keeps advancing — desyncing bodies from FX.
- `camera/rig.ts:44` caps `MAX_ARENA_SHAKE` at `0.012` world units (~1 pixel tremor, imperceptible).
- Default `arenaCamera: "spectator"` (`camera/rig.ts:365-372,438`) strips all camera shake and KO drama for every new player.

## Goals & Success Metrics

- **Goal:** Heavy blows and KOs freeze cleanly on one crisp beat across stream, FX, and shaders; melee impacts carry the attacker's element color; and the default `spectator` view delivers felt impact punch and KO punctuation without cropping fighters.
- **Metric:** Pure unit tests verify hit-stop gating in `dense-runner.ts`, tiered hit-stop + attacker-element burst dispatch in `dense-playback.ts`, felt `MAX_ARENA_SHAKE` bounds, and `spectator` full-motion shake + KO zoom (both suppressed under reduced motion). Playwright `spar-arena` check passes with zero fighter cropping.

## Scope

### In Scope

- Injecting an optional `isHitStopActive?: () => boolean` predicate into `createDenseRunner` / `DenseRunInput` and holding `dt = 0` while active (still calling `schedule()` so playback resumes cleanly once hit-stop expires).
- Triggering tiered hit-stop (`~45 ms` heavy hit, `~120 ms` KO) and attacker-element-tinted impact bursts from `dense-playback.ts` / `staging.ts` (preserving the reduced-motion flash-only contract — zero hit-stop/shake/bursts under reduced motion).
- Raising `MAX_ARENA_SHAKE` in `apps/client/src/camera/rig.ts` to a felt, containment-safe amplitude (`0.06–0.09` world units) with crisp decay.
- Enabling restrained shake and subtle KO slow-zoom on `arenaStyle === "spectator"` under full motion while keeping its wide base framing and keeping `spectator` the default for new saves.

### Out of Scope

- Changing default `arenaCamera` away from `"spectator"` (explicitly retained per owner decision; `packages/sim/src/state.ts` untouched).
- Floating damage numbers, move cut-in banners, or poise/stamina bars (`RM-45`).
- Bespoke projectile geometries for non-Fire elements (`RM-48`).
- Audio cue wiring (`RM-39`) or Draft Day starter redesign (`RM-40`).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Gate `dense-runner.ts` playhead advance (`dt = 0`, `elapsedMs` unchanged, `endAt` shifted cleanly if already set) while `isHitStopActive()` returns `true`, so the 50 Hz stream, FX, and shaders freeze on one synchronized beat and resume seamlessly when hit-stop clears. | must |
| FR-2 | Wire tiered hit-stop (`~45 ms` for heavy hits, `~120 ms` for killing blows) and attacker-element-tinted impact bursts (instead of `undefined`) in `dense-playback.ts` / `staging.ts`, keeping reduced motion strictly flash-only with zero hit-stop or shake. | must |
| FR-3 | Raise `MAX_ARENA_SHAKE` in `apps/client/src/camera/rig.ts` to a felt, containment-safe ceiling in `[0.06, 0.09]` world units with crisp decay, verifying fighters remain within frame bounds across desktop and mobile aspects. | must |
| FR-4 | Enable restrained shake (scaled appropriately for wide framing) and a subtle KO slow-zoom on `arenaStyle === "spectator"` when motion is `"full"`, while keeping `"spectator"` completely steady under `"reduced"` motion and preserving wide base framing during neutral combat. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Keep all touched modules within the repo's 16 KB client module-size cap. |
| NFR-2 | Keep `apps/client/src/audio/**`, `apps/client/src/app/runtime.ts`, `apps/client/src/starter.*`, `apps/client/src/main.ts`, and `packages/sim/src/state.ts` untouched so parallel tracks `RM-39` and `RM-40` stay conflict-free. |
| NFR-3 | Zero per-frame allocations in `dense-playback.ts`, `dense-runner.ts`, and `camera/rig.ts` hot loops. |
| NFR-4 | Deterministic behavior under reduced motion and fake-clock unit tests (no unseeded `Math.random()`). |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Unit tests with an injected `DenseClock` prove `dense-runner.ts` does not advance `elapsedMs` or trigger log lines while `isHitStopActive()` is `true`, and resumes without a `dt` spike once `isHitStopActive()` returns `false`. | FR-1 |
| AC-2 | Unit tests prove `dense-playback.ts` triggers tiered hit-stop (`heavy` vs `KO`), passes the attacker's element (not `undefined`) to impact bursts on melee damage, and skips hit-stop/bursts/shake under `reduced` motion (no double flash on KO). | FR-2 |
| AC-3 | `MAX_ARENA_SHAKE` is within `[0.06, 0.09]` and camera framing/containment tests pass across desktop (`1280×720`) and phone (`393×852`, `852×393`) viewports without cropping either fighter. | FR-3 |
| AC-4 | Camera rig unit tests prove `spectator` applies restrained shake and subtle KO slow-zoom under full motion, applies zero shake/zoom under reduced motion, and keeps default `spectator` framing wide before KO; `spar-arena` UI regression passes. | FR-4 |

## Edge Cases

- Rapid back-to-back hits during an active hit-stop must not stall playback indefinitely (keep max hit-stop bounded and non-stacking).
- Tab hide/resume while a hit-stop is active must not jump `elapsedMs` or leave `endAt` stuck.
- Double-KO or killing blow must trigger KO hit-stop (`~120 ms`) once, never heavy hit-stop plus KO hit-stop.
- Unknown or missing attacker element falls back safely to neutral dust burst without throwing.
- Live PvP dense playback shares `createDenseStage`/`createDenseRunner` cleanly with no protocol change.

## Dependencies

- **Tracks:** none
- **External:** none

## Open Questions & Assumptions

- **Decision (ratified 2026-12-30):** Keep `"spectator"` as the default `arenaCamera` for new saves; enable restrained felt shake and subtle KO zoom on full motion instead of switching the default camera mode.
- **Assumption:** Attacker element is available from the cast metadata (`FightCasting` / `staging.ts`) when creating/casting fighters so `dense-playback.ts` can read it without changing `@apex/sim`'s binary `FightStream` layout.

## References

- `docs/reviews/2026-12-30-antigravity-neon-sandfall-critique.md` (P0-3)
- `conductor/roadmap.md` (`RM-41`, follow-up `RM-45`)
