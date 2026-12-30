# Phase 2 Verification — Felt Arena Shake & Spectator Full-Motion Framing

- **Track:** `20261230-dense-battle-hitstop-camera`
- **Phase:** 2 — Felt Arena Shake & Spectator Full-Motion Framing
- **Date:** 2026-12-30
- **Branch:** `feat/20261230-dense-battle-hitstop-camera`
- **Base commit:** `24e25e9bdd2006335faf2a7bf50d82560906598f`
- **Head commit:** `52b4ceb7`
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit | `bun test apps/client/src/camera/ apps/client/src/scene-logic/framing.test.ts apps/client/src/director.test.ts apps/client/src/module-size.test.ts` | 0 | 64 pass, 0 fail, 10,084 expect() calls (includes 16 KB client module-size cap) |
| static | `bun run check` | 0 | No type errors in 2,232 files across 6 projects (1.83s) |
| static | `bun run lint` | 0 | Biome checked 1,436 files in 2s; 0 errors, 25 pre-existing warnings |
| determinism | `bun run gate:determinism` | 0 | All committed seed-42 creature GLBs and 5 prop digests matched byte-identically |
| static | `bun run build` | 0 | `@apex/client` Vite production build succeeded in 885ms |
| full-verify | `bun run verify && bun run build` | canceled (contention) | `bun run check` passed (2.43s). Under 20x parallel CPU contention with sibling worktrees, 3 unrelated heavy tests hit 120s/240s timeouts (`falcon.test.ts` worst-case feathers, `gatekeeper-reach.test.ts` x2, `proportion.test.ts`); canceled after 600s and re-ran standalone below. |
| unit (standalone) | `bun test --timeout 240000 packages/voxel/src/falcon.test.ts packages/sim/src/cup/gatekeeper-reach.test.ts packages/voxel/src/proportion.test.ts` | 1 (1 timeout) | 35 pass, 1 timeout: `proportion.test.ts` passed (213.88s); `gatekeeper-reach.test.ts` 10/10 passed (timed-out tests passed in 1.01s and 2.30s); `falcon.test.ts` `worst-case proportions...` passed (8.39s), while `every wing × tail style in every stage is bounded and non-degenerate` (which passed in 61.42s in the first run) hit its hardcoded 120s timeout at 194.76s under CPU contention. |
| visual | `$env:UI_SCENARIO="spar-arena"; bun scripts/ui-regression/run.ts` | 1 (2/3) | `phone-portrait` pass (122.3s), `desktop` pass (152.0s); `phone-landscape` timed out waiting for `.spar-rule` under parallel software WebGL (158.0s). |
| visual (retry 1) | `$env:UI_SCENARIO="spar-arena"; $env:UI_VIEWPORT="phone-landscape"; bun scripts/ui-regression/run.ts` | 0 (1/1) | `phone-landscape` pass (76.0s), 73 a11y pairs, 0 violations. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-3 | `MAX_ARENA_SHAKE` is within `[0.06, 0.09]` and camera framing/containment tests pass across desktop (`1280×720`) and phone (`393×852`, `852×393`) viewports without cropping either fighter. | `MAX_ARENA_SHAKE = 0.075` with exponential decay `ARENA_SHAKE_DECAY = 18` (~200–240 ms crisp tail) in `apps/client/src/camera/presets.ts`; verified by `apps/client/src/camera/rig.test.ts` (`felt arena shake (FR-3, AC-3)` — bounds, frame-1 punch presence, clean settle, and containment across `1280×720`, `393×852`, `852×393` for both `broadcast` and `spectator`). | pass |
| AC-4 | Camera rig unit tests prove `spectator` applies restrained shake and subtle KO slow-zoom under full motion, applies zero shake/zoom under reduced motion, and keeps default `spectator` framing wide before KO; `spar-arena` UI regression passes. | Verified by `apps/client/src/camera/rig.test.ts` (`spectator full-motion shake & KO slow-zoom (FR-4, AC-4)`), `apps/client/src/scene-logic/framing.test.ts` (`spectator camera rig`), `apps/client/src/director.test.ts` (`koProgress tracks KO down beats and resets on reused intents`), and Playwright `spar-arena` UI regression across `desktop`, `phone-portrait`, and `phone-landscape` with inspected screenshots confirming zero fighter cropping. | pass |

## Module Sizes (16 KB Cap)

| Module | Bytes |
| --- | --- |
| `apps/client/src/camera/rig.ts` | 16,102 |
| `apps/client/src/camera/presets.ts` | 2,919 |
| `apps/client/src/scene-logic/framing.ts` | 15,833 |
| `apps/client/src/director.ts` | 9,057 |

All modified non-test modules stay under the 16,384-byte client module-size cap, verified by `apps/client/src/module-size.test.ts`.

## Visual Evidence Paths (`spar-arena`)

Under `.conductor/evidence/20261130-responsive-ui-regression/` (gitignored):

- `report.json`
- `a11y.json`
- `spar-arena__desktop.png` (inspected: Ember Drake ranch boot clean)
- `spar-arena__phone-portrait.png` (inspected: portrait ranch boot clean)
- `spar-bout__desktop.png` (inspected: wide spectator venue seat, both fighters centered and uncropped)
- `spar-bout__phone-portrait.png` (inspected: portrait bout with Bramble Ox Thorn Volley elemental sparks, both fighters uncropped)
- `spar-bout__phone-landscape.png` (inspected: landscape bout, both fighters centered and uncropped)
- `spar-setup__desktop.png`, `spar-setup__phone-portrait.png`, `spar-setup__phone-landscape.png`

## Deviations

- `apps/client/src/director.ts` and `apps/client/src/director.test.ts`: Added optional `koProgress?: number` on `CameraIntent` (clamped to `[0, 1]` during `step.kind === "down" && step.ko`, explicitly reset to `0` on all other steps so reused `directorIntent` objects never leak stale KO zoom across fights).
- `apps/client/src/camera/presets.ts`: Placed `MAX_ARENA_SHAKE`, `ARENA_SHAKE_DECAY`, `SPECTATOR_SHAKE_SCALE`, `SPECTATOR_KO_ZOOM`, `SPECTATOR_KO_ZOOM_EASE`, and pure `spectatorKoTarget` helper here so `rig.ts` (16,102 bytes) and `framing.ts` (15,833 bytes) remain safely under the 16 KB client module-size cap.

## Notes

- Zero NFR-2 files touched (`apps/client/src/audio/**`, `apps/client/src/app/runtime.ts`, `apps/client/src/starter.*`, `apps/client/src/main.ts`, `packages/sim/src/state.ts`).
- Zero Phase 1 files touched (`dense-runner.ts`, `dense-playback.ts`, `staging.ts`, `fx/loop.ts`, `battleUI.ts`).
- Default `arenaCamera` remains `"spectator"`.
- Zero per-frame allocations added in `camera/rig.ts` and `scene-logic/framing.ts` hot loops (`spectatorKoScratch` is reused in `safeSpectatorKoZoom`, and `directorIntent.koProgress` overwrites in place).
- Commit: `52b4ceb7` (`feat(camera): raise arena shake and enable spectator full-motion drama`).

## Primary verification

- **Diff & scope guard:** `working_tree.clean: true`, `state_violations: []`, `secret_violations: []`, `can_squash: true`. All deviations (`camera/presets.ts`, `director.ts`, `director.test.ts`, `scene-logic/framing.ts`, `scene-logic/framing.test.ts`) reviewed and accepted as minimal necessary changes (keeping `rig.ts` at 16,102 B and `framing.ts` at 15,833 B under the 16 KB cap).
- **Commands executed:**
  - `bun test apps/client/src/camera/ apps/client/src/scene-logic/framing.test.ts apps/client/src/director.test.ts apps/client/src/module-size.test.ts && bun run check && bun run lint && bun run build` (exit 0: 64/64 tests, 10,084 assertions; 0 type errors; Biome 0 errors / 25 pre-existing warnings; Vite build 908ms).
  - `bun test --timeout 180000 packages/voxel/src/falcon.test.ts && bun run gate:determinism` (exit 0: 24/24 falcon tests in 30.77s, 7,673 assertions; determinism gate OK).
- **Visual inspection:** Opened `spar-bout__desktop.png`, `spar-bout__phone-portrait.png`, and `spar-bout__phone-landscape.png` directly — all three show both fighters centered and uncropped with live elemental Thorn Volley sparks visible in portrait.
- **Result:** `verified`
