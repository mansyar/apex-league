# Phase R1 Verification — Review Fixes

- **Track:** `20261230-dense-battle-hitstop-camera`
- **Phase:** `R1` — Review Fixes (`F1`, `F2`, `F3`, `F5`, `F6`)
- **Branch:** `feat/20261230-dense-battle-hitstop-camera`
- **Phase base:** `08b34d36f2fa44685f7733845223826430ca41dd`
- **Status:** `verified`

## Commits

| Task | Commit | Summary |
| --- | --- | --- |
| R1.T1 (`F1`, `F6`) | `f781a71a` | `HitStop.trigger()` delegates window opening to `triggerWindow(HIT_STOP_MS)`; `staging.ts` skips `bigHit` when `denseMode === true` and resets `denseRadii`/`denseElements` in `stop()` (and `clear()`). Added tests in `staging-fx.test.ts` and `staging.test.ts`. |
| R1.T2 (`F2`) | `d62eef94` | Extracted internal `writeSpectatorFraming(aspect, out)` so `safeSpectatorKoZoom` does zero per-frame allocations, returns `0` when `rA <= 0 && rB <= 0`, and reserves `SPECTATOR_SHAKE_PAD` margin from `camera/presets.ts`. Added tests in `scene-logic/framing.test.ts`. |
| R1.T3 (`F3`, `F5`) | `1f733995` | `setMode()` clears `directorIntent = null` for clean rapid rematches; `applyLocalShake()` projects horizontal shake along camera-local right (derived from `camera.position - target`) and attenuates only when live bounds (`bodyRadiusA > 0 || bodyRadiusB > 0`) would clip. Added tests in `camera/rig.test.ts`. |

## Files Changed

- `apps/client/src/fx/loop.ts`
- `apps/client/src/staging.ts`
- `apps/client/src/staging-fx.test.ts`
- `apps/client/src/staging.test.ts`
- `apps/client/src/camera/presets.ts`
- `apps/client/src/scene-logic/framing.ts`
- `apps/client/src/scene-logic/framing.test.ts`
- `apps/client/src/camera/rig.ts`
- `apps/client/src/camera/rig.test.ts`

Zero edits to NFR-2 files, docs, or Conductor state files (`product-guidelines.md`, `review.md`, `plan.md`, `metadata.json`).

## Module Sizes (16,384 B cap)

| Module | Bytes | Headroom |
| --- | --- | --- |
| `apps/client/src/scene-logic/framing.ts` | 15,775 B | 609 B |
| `apps/client/src/camera/rig.ts` | 15,856 B | 528 B |
| `apps/client/src/camera/presets.ts` | 4,378 B | 12,006 B |
| `apps/client/src/fx/loop.ts` | 6,215 B | 10,169 B |
| `apps/client/src/staging.ts` | 15,000 B | 1,384 B |

## Verification Command

```sh
bun test apps/client/src/staging-fx.test.ts apps/client/src/staging.test.ts apps/client/src/dense-playback.test.ts apps/client/src/camera/ apps/client/src/scene-logic/framing.test.ts apps/client/src/scene-logic.test.ts apps/client/src/module-size.test.ts && bun run check && bun run lint && bun run build
```

- **Exit code:** `0`
- **Unit tests:** `125 pass, 0 fail, 10448 expect() calls` across 8 files (`3.06s`)
- **Typecheck (`bun run check`):** `No type errors in 2,232 files across 6 projects [1.51s]`
- **Lint (`bun run lint`):** `Checked 1436 files in 1996ms` — `0 errors`, `25 pre-existing warnings`
- **Build (`bun run build`):** `@apex/client` Vite build succeeded in `737ms`

## Notable Deviation / Root-Cause Fix

- Switching horizontal shake from world X to camera-local right (`F5`) exposed that unattenuated `MAX_ARENA_SHAKE = 0.075` clipped portrait `393×852` `broadcast` (`ndc.x = -1.0311`) and `cinematic` (`ndc.x = 1.0682`) frames where the near fighter sits ~`0.75` units from a `20°` FOV lens. `applyLocalShake()` now accepts optional reusable `frame`/`fits` scratch args so live-bound arena updates attenuate shake monotonically (`m *= 0.5`) only when the shaken frustum would clip a fighter, keeping full felt shake on `spectator` and wide `broadcast`/`cinematic` shots with zero per-frame allocations.
- `rig.ts` `glide()` guard was also switched from `camera.position.clone().sub(target)` to the same reusable `frameScratch`, freeing headroom under the 16 KB cap (16,102 B -> 15,856 B).

## Primary verification

- **Diff & scope guard:** `working_tree.clean: true`, `state_violations: []`, `secret_violations: []`, `outside_touches: []`, `can_squash: true`.
- **Commands executed:** `bun test apps/client/src/staging-fx.test.ts apps/client/src/staging.test.ts apps/client/src/dense-playback.test.ts apps/client/src/camera/ apps/client/src/scene-logic/framing.test.ts apps/client/src/scene-logic.test.ts apps/client/src/module-size.test.ts && bun run check && bun run lint && bun run build` (exit 0: 125/125 pass, 0 type errors, Biome 0 errors / 25 pre-existing warnings, Vite build 770ms).
- **Result:** `verified`
