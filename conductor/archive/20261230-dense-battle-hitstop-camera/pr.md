## Summary

Synchronizes dense-battle hit-stop across the 50 Hz stream, FX, and shaders, triggers tiered non-stacking hit-stop (`45 ms` heavy / `120 ms` KO) and attacker-element-tinted melee impact bursts across Spar, Cup, and Live PvP, raises `MAX_ARENA_SHAKE` to a felt containment-safe ceiling (`0.075` with exponential decay `18`), and enables restrained full-motion camera shake (`0.65×`) plus subtle containment-guarded KO slow-zoom (`≤12%`) on the default `spectator` camera while keeping reduced motion completely steady.

## Track

- **ID:** `20261230-dense-battle-hitstop-camera`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261230-dense-battle-hitstop-camera/spec.md`](conductor/archive/20261230-dense-battle-hitstop-camera/spec.md)
- **Plan:** [`conductor/archive/20261230-dense-battle-hitstop-camera/plan.md`](conductor/archive/20261230-dense-battle-hitstop-camera/plan.md)
- **Review:** [`conductor/archive/20261230-dense-battle-hitstop-camera/review.md`](conductor/archive/20261230-dense-battle-hitstop-camera/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Synchronized Dense Hit-Stop & Elemental Melee Bursts | Gate `dense-runner.ts` on `isHitStopActive()` and trigger tiered hit-stop + attacker-element bursts from `dense-playback.ts` / `staging.ts` | verified | `60da6853` | Added `HitStop.triggerWindow`, `HEAVY_HIT_STOP_MS = 45`, `KO_HIT_STOP_MS = 120`, and `element: species.element` in `castFighter` |
| 2: Felt Arena Shake & Spectator Full-Motion Framing | Tune `MAX_ARENA_SHAKE` in `[0.06, 0.09]` and enable restrained shake + subtle KO slow-zoom on full-motion `spectator` | verified | `4ec51991` | Added `koProgress` on `CameraIntent`, `safeSpectatorKoZoom`, and `spar-arena` Playwright verification |
| Integrated fix | Keep `scene-logic.ts` barrel export contract green | verified | `c431f99e` | Added `safeSpectatorKoZoom` to `apps/client/src/scene-logic.test.ts` |
| R1: Review Fixes | Resolve review findings `F1`–`F3`, `F5`, and `F6` (`F4` updated in `conductor/product-guidelines.md`) | verified | `eefc35a7` | Non-stacking `HitStop.trigger`, zero-alloc `writeSpectatorFraming` with shake pad, `setMode()` clears `directorIntent`, camera-local right shake axis with live-bound attenuation, symmetric teardown |

## Requirements

- [x] `FR-1` — Gate `dense-runner.ts` playhead advance while `isHitStopActive()` returns `true` (`apps/client/src/dense-playback.test.ts`, `apps/client/src/playbackDriver-dense.test.ts`)
- [x] `FR-2` — Tiered hit-stop (`45 ms` heavy / `120 ms` KO, non-stacking) and attacker-element melee bursts (`apps/client/src/dense-playback.test.ts`, `apps/client/src/staging-fx.test.ts`, `apps/client/src/staging.test.ts`)
- [x] `FR-3` — `MAX_ARENA_SHAKE = 0.075` with crisp exponential decay `18` (`apps/client/src/camera/rig.test.ts`)
- [x] `FR-4` — Full-motion restrained shake (`0.65×`) + subtle KO slow-zoom (`≤12%`) on default `spectator` camera; reduced motion steady (`apps/client/src/camera/rig.test.ts`, `apps/client/src/scene-logic/framing.test.ts`, `apps/client/src/director.test.ts`, `spar-arena` UI regression)
- [x] `NFR-1` — All modified non-test client modules ≤16,384 B (`apps/client/src/module-size.test.ts`; `rig.ts` 15,856 B, `framing.ts` 15,775 B, `staging.ts` 15,000 B)
- [x] `NFR-2` — Zero edits to `audio/**`, `app/runtime.ts`, `starter.*`, `main.ts`, or `packages/sim/src/state.ts`
- [x] `NFR-3` — Zero per-frame allocations in `dense-runner.ts`, `dense-playback.ts`, `camera/rig.ts`, and `scene-logic/framing.ts`
- [x] `NFR-4` — Deterministic behavior under reduced motion and fake-clock tests (zero unseeded `Math.random()`)
- [x] `AC-1`..`AC-4` — Covered by unit tests and `spar-arena` Playwright visual regression

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | 0 errors across 2,232 files (`conductor/archive/20261230-dense-battle-hitstop-camera/verification/phase-R1.md`) |
| lint | `bun run lint` | pass | 0 errors, 25 pre-existing warnings (`verification/phase-R1.md`) |
| build | `bun run build` | pass | Vite build in 770ms (`verification/phase-R1.md`) |
| unit | `bun run test:fast` + `scene-logic.test.ts` + Phase R1 suite (`125/125`) + slow suites standalone | pass | 5,831/5,831 fast + `stage.test.ts` 11/11 + `falcon.test.ts` 24/24 + `proportion.test.ts` + `gatekeeper-reach.test.ts` 10/10 |
| determinism | `bun run gate:determinism` | pass | All seed-42 GLBs and 5 prop digests match byte-identically |
| visual | `UI_SCENARIO=spar-arena bun scripts/ui-regression/run.ts` | pass | `desktop`, `phone-portrait`, `phone-landscape` pass (73 a11y pairs, 0 violations) |

## Media

Desktop spectator bout (`4ec51991`): wide venue seat, both fighters centered and uncropped.
![Spectator desktop bout](https://github.com/user-attachments/assets/fc121ab2-e26d-4d0b-a331-8884617a8dfb)

Phone portrait spectator bout (`4ec51991`): elemental Thorn Volley sparks visible, both fighters uncropped.
![Spectator phone portrait bout](https://github.com/user-attachments/assets/47c6dabe-c745-4067-8b65-aa4520be7448)

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 6 findings (`F1` High, `F2`–`F4` Medium, `F5`–`F6` Low)
- **Accepted/deferred:** 0 blocking; `F7` informational debt (16 KB headroom improved on `rig.ts` and `framing.ts`)

## Deviations and risks

- `apps/client/src/fx/loop.ts`: Added `HEAVY_HIT_STOP_MS = 45`, `KO_HIT_STOP_MS = 120`, and non-stacking `HitStop.triggerWindow()`, delegating `trigger()` to it while keeping default `HIT_STOP_MS = 90` backward-compatible.
- `apps/client/src/battleUI.ts`: Populated `element: species.element` inside `castFighter` so Spar, Cup, and Live PvP all pass attacker element without altering `FightStream`. Updated strict `toEqual` fixtures in `battleUI.test.ts` and `live/invite.test.ts`.
- `apps/client/src/director.ts` / `apps/client/src/camera/presets.ts`: Added `koProgress` on `CameraIntent` and placed pure shake/KO helpers (`applyLocalShake`, `SPECTATOR_SHAKE_PAD`, `spectatorKoTarget`) in `presets.ts` so `rig.ts` and `framing.ts` stay under the 16 KB cap.
- `conductor/product-guidelines.md`: Amended the 2026-12-23 Spectator camera paragraph to match the ratified 2026-12-30 full-motion shake and KO slow-zoom contract (`F4`).

## Follow-ups

- `RM-45` (battle readability telemetry: floating damage numbers, move cut-in banners, poise bars)

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No save-schema migration, API change, or server deployment impact.
