# Review: Unify dense-battle hit-stop, elemental melee bursts, felt camera kicks, and spectator framing

- **Track:** `20261230-dense-battle-hitstop-camera`
- **Type:** `feature`
- **Branch:** `feat/20261230-dense-battle-hitstop-camera`
- **Range:** `fa3d3e5cbb0a67e44787e6b93f67c6d66f63ac05..8caee3ef`
- **Date:** `2026-12-30T03:56:00.000Z`
- **Verdict:** `PASS`

## Summary

All Round 1 findings (`F1`–`F6`) were resolved in Phase R1 (`eefc35a7`) and `conductor/product-guidelines.md` (`8caee3ef`). Round 2 delta re-review returned **`PASS`** with zero new or unresolved blocking findings. `F7` remains informational debt (improved headroom: `rig.ts` `15,856 B`, `framing.ts` `15,775 B`).

NFR-2 confirmed independently by primary: `git diff --name-only fa3d3e5c..HEAD -- . ':!conductor'` contains zero edits to `apps/client/src/audio/**`, `apps/client/src/app/runtime.ts`, `apps/client/src/starter.*`, `apps/client/src/main.ts`, or `packages/sim/src/state.ts`.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | 0 errors across 2,232 files (`verification/integrated.md`) |
| lint | `bun run lint` | pass | 0 errors, 25 pre-existing warnings (`verification/integrated.md`) |
| build | `bun run build` | pass | Vite build 975ms (`verification/integrated.md`) |
| unit | `bun run test:fast` + `scene-logic.test.ts` (`c431f99e`) + slow suites standalone | pass | 5,831/5,831 fast + `stage.test.ts` 11/11 + `falcon.test.ts` 24/24 + `proportion.test.ts` + `gatekeeper-reach.test.ts` 10/10 |
| determinism | `bun run gate:determinism` | pass | Reused from Phase 2 (`4ec51991`) |
| visual | `spar-arena` Playwright UI regression | pass | `desktop`, `phone-portrait`, `phone-landscape` pass (73 a11y pairs, 0 violations) |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `dense-playback.test.ts`, `playbackDriver-dense.test.ts` | covered |
| FR-2 | P1.T2, R1.T1 | `dense-playback.test.ts`, `staging-fx.test.ts`, `staging.test.ts` | covered |
| FR-3 | P2.T1, R1.T3 | `camera/rig.test.ts` | covered |
| FR-4 | P2.T2, R1.T3 | `camera/rig.test.ts`, `framing.test.ts`, `director.test.ts`, `spar-arena`, `product-guidelines.md` | covered |
| NFR-1 | P1/P2/R1 | `apps/client/src/module-size.test.ts` | covered |
| NFR-2 | P1/P2/R1 | Primary `git diff --name-only` check | covered |
| NFR-3 | P1/P2, R1.T2 | Code review (`writeSpectatorFraming` + `frameScratch` zero-alloc) | covered |
| NFR-4 | P1/P2 | Fake-clock unit tests, zero unseeded `Math.random()` | covered |
| AC-1 | P1.T1 | `dense-playback.test.ts`, `playbackDriver-dense.test.ts` | covered |
| AC-2 | P1.T2, R1.T1 | `dense-playback.test.ts`, `staging-fx.test.ts`, `staging.test.ts` | covered |
| AC-3 | P2.T1 | `camera/rig.test.ts` | covered |
| AC-4 | P2.T2, R1.T3 | `camera/rig.test.ts`, `spar-arena`, `product-guidelines.md` | covered |

## Findings

### High

- **F1 — `HitStop.trigger()` bypasses non-stacking `triggerWindow()`, allowing ranged/special dense hits to shorten a 120 ms KO hit-stop or stack indefinitely**
  - **File:** `apps/client/src/fx/loop.ts:35-44` (reached from `apps/client/src/staging.ts:173-177, 346-352`, `steps/fire.ts:81, 269-277`)
  - **What:** `HitStop.trigger()` unconditionally writes `this.until = this.now() + HIT_STOP_MS` and `this.activeMs = HIT_STOP_MS` instead of delegating to `this.triggerWindow(HIT_STOP_MS)`.
  - **Why:** In dense playback, ranged/special `choreo.apply()` hits can overwrite an active 120 ms KO hit-stop down to 90 ms or stack repeated hits; non-KO ranged hits also fire double hit-stop + double shake.
  - **Fix:** Delegate `HitStop.trigger()` window opening to `this.triggerWindow(HIT_STOP_MS)` (preserving `onBigHit` and return value when `d >= BIG_HIT_DAMAGE`), and skip `effects.hitStop.trigger()` in `staging.ts` `bigHit` when `denseMode === true`.
  - **Requirement:** `FR-2`, `AC-2`
  - **Test gap:** Test `trigger()` during active `KO_HIT_STOP_MS` window and rapid `trigger()` calls; verify `denseMode` ranged hit does not overwrite KO hit-stop.

### Medium

- **F2 — `safeSpectatorKoZoom` allocates object and closure per frame during KO beats, skips containment when radii are zero, and omits shake margin**
  - **File:** `apps/client/src/scene-logic/framing.ts:104-127`
  - **What:** Calls `spectatorFraming(aspect)` and allocates `fits` closure every frame during KO; returns `desired` unconditionally when `rA <= 0 && rB <= 0`; omits shake safety margin.
  - **Why:** Violates NFR-3 zero per-frame allocation; risks clipping fighters with omitted radii or right at frustum edge during simultaneous shake + KO zoom.
  - **Fix:** Reuse scratch object (no per-frame `spectatorFraming` allocation or `fits` closure), return `0` when `rA <= 0 && rB <= 0`, and check containment with shake safety padding.
  - **Requirement:** `NFR-3`, `FR-3`, `FR-4`
  - **Test gap:** Add test for zero-radii safety and near-edge containment under max shake + KO zoom.

- **F3 — `setMode()` does not clear `directorIntent`, leaking stale KO zoom into rapid rematches (<400 ms)**
  - **File:** `apps/client/src/camera/rig.ts:282-310`
  - **What:** `setMode()` resets `arenaShakeAmp = 0` and `koZoom = 0` but leaves `directorIntent` intact.
  - **Why:** Rapid rematch (<400 ms) zooms opening spectator frames toward the previous fight's KO state.
  - **Fix:** Set `directorIntent = null` in `setMode()`.
  - **Requirement:** `FR-4`, `AC-4`
  - **Test gap:** Test `setMode("ranch"); setMode("arena"); updateArena(...)` while `intentAt` is still fresh (<400 ms).

- **F4 — `conductor/product-guidelines.md` contradicts full-motion Spectator shake & KO zoom**
  - **File:** `conductor/product-guidelines.md:92-104`
  - **What:** Still states Spectator has `"no entry beat, tracking, cuts, or camera shake."`
  - **Why:** Contradicts ratified 2026-12-30 behavior (`FR-4` / `AC-4`).
  - **Fix:** Amend Spectator paragraph to note full-motion restrained impact shake + subtle containment-safe KO slow-zoom while reduced motion stays completely fixed.
  - **Requirement:** `FR-4`, `AC-4`
  - **Test gap:** none (docs).

### Low

- **F5 — Portrait camera shake offsets world X (look axis) instead of camera-local right**
  - **File:** `apps/client/src/camera/rig.ts:257-258`
  - **What:** Adds horizontal shake to `camera.position.x` even at `azimuth = π/2`.
  - **Why:** Now ~6× more noticeable at `MAX_ARENA_SHAKE = 0.075` on portrait viewports.
  - **Fix:** Project horizontal shake along camera right (`cos(az)` on X, `-sin(az)` on Z).
  - **Requirement:** `FR-3`
  - **Test gap:** none (optional portrait axis check).

- **F6 — `denseElements` is not cleared in `staging.stop()` / `clear()`**
  - **File:** `apps/client/src/staging.ts:250-269, 402-412`
  - **What:** Leaves previous cast's `denseElements` / `denseRadii` references until next `cast()`.
  - **Why:** Asymmetric teardown state (harmless today due to `!owned || !rival` guard).
  - **Fix:** Reset `denseElements = undefined` and `denseRadii = undefined` in `stop()` / `clear()`.
  - **Requirement:** `none`
  - **Test gap:** none.

- **F7 — Tight 16 KB module-size headroom on `rig.ts` (16,102 B) and `framing.ts` (15,833 B)**
  - **File:** `apps/client/src/camera/rig.ts`, `apps/client/src/scene-logic/framing.ts`
  - **What:** Only 282 B and 551 B headroom remaining.
  - **Why:** Keep Phase R1 edits compact; extract future helpers to `camera/presets.ts`.
  - **Requirement:** `NFR-1`
  - **Test gap:** none.

## Overrides

- none

## Plan compliance

Both Phase 1 (`60da6853`) and Phase 2 (`4ec51991`) are verified with checkpoints and evidence; integrated fix `c431f99e` pinned `safeSpectatorKoZoom` in `scene-logic.test.ts`. All three entry points (Spar, Cup, Live PvP) route attacker `element` through `castFighter()` and `koProgress` through `director.ts`.

## Out of scope

- `RM-45` (floating damage numbers, move cut-in banners, poise bars)
- `RM-48` (bespoke non-Fire projectile geometries)
- `RM-39` / `RM-40` (audio cues, Draft Day starter redesign)

## Debt

- `F7` (tight 16 KB headroom on `rig.ts` and `framing.ts`) — informational only; both modules pass `module-size.test.ts`.

## Doc sync

`updated` — updated `conductor/tech-stack.md` (`0120ccbf`) and `conductor/product-guidelines.md` (`8caee3ef`, F4 Spectator camera amendment).

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 1 | 3 | 3 | 6 |
| 2 | PASS | 0 | 0 | 0 | 0 | 0 |
