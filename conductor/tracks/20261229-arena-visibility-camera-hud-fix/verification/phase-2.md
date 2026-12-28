# Phase 2 verification — Camera readability & anti-clipping

Branch: `fix/20261229-arena-visibility-camera-hud-fix` (base `0e0591d7`)
Tasks: P2.T1–P2.T5 · FR-4 · AC-3 · NFR-1, NFR-2, NFR-3

## Summary

| Task / criterion | Result | Evidence |
| --- | --- | --- |
| P2.T1 Spectator ≥75 px desktop / ≥55 px phone, upper stands visible | **Pass** | `SPECTATOR_FRAMING = {azimuth: 0.12, portraitAzimuth: π/2, elevation: 0.1, targetY: 0.42, radius: 4.8, portraitRadius: 4.5, fov: 40}`; `spectatorFraming(aspect)` blends azimuth/radius by smoothstep; `framing.test.ts` AC-3 test asserts 1280×800 ≥75 px and 393×852 ≥55 px for `MEASURED_BODIES.draconic`; tier/fascia/scoreboard projection assertions; bowl apron `8.6 → 5.8`, `floorRadius 10.4 → 6.8`, fascia `14.0/4.5 → 10.5/3.25`, canopy `8.75/10.4 → 3.75/4.45`, scoreboards `y 6.4 → 3.1`, light banks `y 8.7 → 3.7`; screenshots below |
| P2.T2 distinct eased Cinematic + smooth elevated Broadcast | **Pass** | `rig.ts` honours `azimuthDelta`, `elevationDelta`, `KO_ORBIT_SWEEP`, `radiusMult`, `look`, `cut` with clamps (`0.45`, `0.14`, `1.35`), exponential easing (`BROADCAST_EASE=12`, `CINEMATIC_EASE=10`), and bounded arena shake (`MAX_ARENA_SHAKE=0.012`) that cannot override the glide; `actionFrame` attenuates swings and `glide(..., guard=true)` snaps to the containment-safe pose if a lerp would crop a live fighter; `trackedFrameContainsPair` exported from `framing.ts`; contract tests verify director deltas, smooth step motion, bounded shake and strict containment |
| P2.T3 post-offset XZ separation ≥`(owned.bodyRadius + rival.bodyRadius) * 1.05` in court bounds | **Pass** | `separateStagePair` in `fighter-driver.ts` (factor 1.05, fallback radius 0.2, alternating boundary-clamped passes) called after contact offsets in `dense-playback.ts` and on both `stage` and `smooth` in `createFighterDriver.step()`; `fighter-driver.test.ts` verifies coincident, clinching and court-edge-clamped pairs |
| P2.T4 frame-1 arena camera mode / composer activation | **Pass** | `swap.enterArena()` calls `scene.setCameraMode("arena")` immediately after `stopFade()` before the 700 ms dissolve; `fade()` finish switches back to `"ranch"` only on exit; `arena-hardening.test.ts` asserts `mode === "arena"` immediately after `enterArena()` and on repeated interrupted entries |
| P2.T5 merged two-part head+torso crowd silhouette in one draw | **Pass** | `crowd.ts` `mergeParts` + `createCrowdSilhouetteGeometry()` merge a narrower torso capsule with a spherical head into one non-indexed `BufferGeometry` rendered by a single `InstancedMesh` (320 deterministic placements, `aCrowdPhase` preserved, warm/cool tint swing widened to ±0.17 within `[0.75, 1.2]`); `arena-crowd.test.ts` green |

## Before / after visual evidence

- **Before**: `C:\Users\Ansyar\AppData\Local\Temp\opencode\arena-critique\desktop-spectator-noscrim.png` (~30 px fighters centred in a wide slate apron, no upper bowl in frame) and `phone-portrait-spectator.png` (~14 px fighters, black bottom void).
- **After (mandatory `spectator-evidence.ts`, production build)**: `.conductor/evidence/20261222-arena-spectator-view/`
  - Desktop Spectator idle: `.conductor/evidence/20261222-arena-spectator-view/spectator-desktop-idle.png` — fighters ~80 px, two-part crowd silhouettes, upper fascia/canopy light strips and yellow barrier trim visible, painted court fills the frame.
  - Phone Spectator idle: `.conductor/evidence/20261222-arena-spectator-view/spectator-phone-idle.png` — fighters ~70–85 px, no bottom void, stands and canopy visible.
  - Desktop Cinematic / Broadcast: `spectator-desktop-cinematic.png`, `spectator-desktop-broadcast.png` — distinct close action angles, smooth orbit/tracking (oversized impact FX belongs to Phase 3).
  - Settings/cycle/Cup cells and `spectator-evidence.json`: `webgl: true`, `consoleErrors: 0`, `failedRequests: 0` for desktop (1280×800) and phone (393×852).

## Verification commands (all foreground, all green)

1. `bun test apps/client/src/camera apps/client/src/scene-logic apps/client/src/arena && bun scripts/ui-regression/spectator-evidence.ts` — exit 0; 268 pass / 0 fail (52,163 assertions across 26 files); harness `webgl true`, 0 console errors, 0 failed requests; 14 screenshots + `spectator-evidence.json` written.
2. `bun run verify` — exit 0; `bun run check` no type errors (2,226 files across 6 projects); `bun test --parallel` 6,194 pass, 2 skip, 0 fail (1,007,449 assertions across 609 files); `biome check` 0 errors (25 pre-existing warnings); `gate:determinism` OK for all 32 species stages + 5 props.
3. `bun run build` — exit 0; Vite 521 modules transformed, `dist/index.html` 2.54 kB, CSS 181.79 kB, JS 1256.50 kB.
4. NFR-1 module-size check on all touched non-test modules: largest `camera/rig.ts` 15,276 B and `scene-logic/framing.ts` 14,941 B, all ≤16,384 B; `module-size.test.ts` green in full verify.

## Primary verification

Independent primary-agent re-run at `a1c62771`:

`bun test apps/client/src/camera apps/client/src/scene-logic apps/client/src/arena && bun scripts/ui-regression/spectator-evidence.ts --out .conductor/evidence/phase-2/spectator-evidence-primary && bun run verify && bun run build` — exit 0; 268 pass / 0 fail (52,163 assertions); spectator evidence written with `webgl true`, `consoleErrors 0`, `failedRequests 0` on desktop and phone; `bun run verify` typecheck clean (2,226 files), 6,194 pass / 2 skip / 0 fail, Biome 0 errors (25 pre-existing warnings), determinism gate OK for all 32 species stages + 5 props; Vite build 521 modules.

## Deviations

- `apps/client/src/arena/haze.ts` (outside Phase 2 `Touches`) was minimally retuned (`ARENA_FOG_NEAR/FAR 21/43 → 14/32`; `ARENA_HAZE` shell/cone/mote radii and heights) so haze cones and motes track the tightened bowl envelope instead of floating outside the visible seats. Pure deterministic geometry/constants only; `arena-haze.test.ts` green.
- Co-located test files under `Touches` directories were updated to the Phase 2 contracts: `scene-logic/framing.test.ts`, `scene-logic.test.ts` (barrel export list), `arena/arena-hardening.test.ts`, `arena/arena-params.test.ts`, `fighter-driver.test.ts`.

## Constraints preserved

- `SAVE_VERSION = 27`, `LIVE_PROTOCOL_VERSION = 2` unchanged.
- Zero changes to `packages/sim` math/RNG or `packages/voxel` geometry output; determinism gate byte-identical; `git diff --stat 0e0591d7 -- packages/sim packages/voxel` empty.
- All non-test TS/CSS/harness modules ≤16 KB raw bytes; no generated files or lockfiles modified.
