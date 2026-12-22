# Phase 3 — Growth Evolution Dissolve and Reconstruct

- **Track:** 20261222-glsl-evolution-shimmer — Add GLSL evolution dissolve/reconstruct and rare-tier cosmetic shimmer overlays
- **Phase:** 3 — Growth Evolution Dissolve and Reconstruct
- **Date:** 2026-12-22
- **Branch:** `t3/glsl-evolution-shimmer`
- **Base commit:** `dd27d68b72710899bb48d90bb3bc6411395d51ae`
- **Head commit (implementation):** `3881e68c` (this report is committed immediately after; implementation commits `649845d4`, `3881e68c`)
- **Result:** verified

## Summary

Implemented the Phase 3 growth-evolution dissolve/reconstruct envelope around both growth transitions without changing ceremony timing, swap behavior, callbacks, or reduced-motion instant swap, and left the graduation send-off on its unchanged path:

- `scene-logic/evolution.ts` now exposes `EvolutionDrive.progress` (walk `0`, glow/settle monotonic `k`, idle `1`) and an explicit `EvolutionKind` (`"growth" | "send-off"`, latched at `begin`, default `"growth"`). Walk/glow/settle durations, scale/glow math, swap frame, and reduced-motion first-frame swap are unchanged; `evolution.test.ts` pins old and new values.
- `ranch/evolution-fx.ts` is a pure allocation-free envelope state (`idle → dissolving → awaiting-mount → reconstructing`) with deterministic smoothstep dissolve-out across glow, hold-at-swap through async rebuilds, reconstruct-in over `0.6s` on the clamped frame clock (`dt` clamped to `[0, 0.1]`, hidden-tab `dt=0` holds, non-finite/NaN guarded), and inert resets for reduced motion, send-off, failure, cancellation, and disposal. Unit tests cover baby→juvenile, juvenile→champion, reduced motion, send-off, NaN/large dt, failure, sync/clear/cancel, and repeated determinism.
- `creature-fx/material.ts` adds a dissolve-only attachment seam (`attachCreatureDissolve`, `injectCreatureDissolveMaterial`, `CREATURE_FX_DISSOLVE_KEY`, `CREATURE_FX_DISSOLVE_PROGRAM_KEY`) for non-gilded ranch rigs: it injects the existing voxel discard + Fresnel edge chunks but no shimmer, leaves the stock look untouched while uniforms are `0`, and keeps `CREATURE_FX_MATERIAL_LOOK_KEY` absent. Gilded rigs reuse their `CreatureFxHandle` for both shimmer and dissolve so both share one uniform pair.
- `RanchState` (`creatureDissolve`, `evolutionFx`, `evolutionDay`), `ranch/frame.ts`, `ranch/api.ts`, and `ranch/mount.ts` wire the envelope into the frame loop with no per-frame allocations or scene-graph searches: glow progress drives dissolve-out, the swap frame holds fully eroded until mount, the incoming rig starts at `reconstruct=1` when it mounts, and the frame loop advances/syncs the live handle every frame. Slow/after-settle mounts, superseded builds, failed rebuilds, `clearEvolution`, day straddles, reduced-motion toggles, and repeated ceremonies all reset/complete cleanly while `onDone` still fires. Send-off triggers no dissolve/reconstruct; gilded growth keeps both shimmer and dissolve.
- Explicit growth-vs-send-off signal is threaded through the minimal existing seam: `RanchMotion.startEvolution(..., kind?)`, `SceneHandle.startEvolutionCeremony(..., kind?)`, `scene.ts` forwarding, `hud-screen.ts` passing `"growth"`, and `screens.ts` passing `"send-off"`.

No new runtime dependencies, assets, textures, overlay meshes, or shader programs beyond the dissolve-only non-gilded Lambert variant were added.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Focused unit | `bun test apps/client/src/scene-logic/evolution.test.ts apps/client/src/creature-fx apps/client/src/ranch` | 0 | 116 pass / 0 fail across 12 files |
| Evidence (gilded) | `bun scripts/ui-regression/creature-fx-evidence.ts --out .conductor/evidence/20261222-glsl-evolution-shimmer/phase-3/gilded` | 0 | 4 cells captured (desktop, phone, desktop-reduced, phone-reduced); 6 beats per cell; 24 PNGs; 0 console errors, 0 failed requests |
| Evidence (non-gilded) | `bun scripts/ui-regression/creature-fx-nongilded-evidence.ts --out .conductor/evidence/20261222-glsl-evolution-shimmer/phase-3/non-gilded` | 0 | 4 cells captured; 6 beats per cell; 24 PNGs; 0 console errors, 0 failed requests |
| Verification | `bun run verify && bun run build` | 0 | Type check OK (2,077 files across 6 projects); 5,854 pass / 2 skip / 0 fail across 534 files; Biome check 0 errors (25 pre-existing warnings); determinism gate OK; `@apex/client` production build OK |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Both growth evolution transitions (baby→juvenile, juvenile→champion) execute dissolve-out then reconstruct-in with a Fresnel edge; graduation send-off shows no dissolve/reconstruct | `scene-logic/evolution.test.ts` progress/kind/timing pins; `ranch/evolution-fx.test.ts` both growth paths + send-off inert; `ranch/frame.test.ts` both growth transitions with slow mount, send-off zero dissolve, reduced instant swap; `creature-fx/material.test.ts` dissolve-only and gilded injection/discard/Fresnel; gilded and non-gilded probe `evolution-glow/peak/swap/settled` screenshots (both show eroded outgoing / reconstructing incoming and restored settled rig) | verified |
| AC-2 | Existing walk/glow/settle timings, swap trigger, and `onDone` behavior are preserved; late/superseded/failed rebuild and `clearEvolution` reset the visual state and never leave a snap or stuck shader | `scene-logic/evolution.test.ts` unchanged timing/swap/reduced-motion/huge-dt tests; `ranch/frame.test.ts` slow rebuild after settle, superseded late rig disposal + clean latest reveal, failed rebuild restores outgoing visible + `onDone`, `clearEvolution` mid-glow/pre-frame inert + `onDone`, day straddle inert + `onDone`; `ranch/creature-fx.test.ts` handle replacement/disposal | verified |
| AC-6 | Clock/reduced-motion tests confirm hidden-tab pause/freeze, dt clamping without snap, instant swap under reduced motion, static gilded sheen without twinkle, and no new shake/flash | `creature-fx/clock.test.ts`, `scene/frame.test.ts` (Phase 2 clock/reduced sheen) still pass; new `ranch/evolution-fx.test.ts` dt clamp/NaN/zero hold; `ranch/frame.test.ts` dt=0 reconstruct hold, reduced before/during/after toggle clamps inert, instant swap reduced path; reduced probe cells captured | verified |
| AC-7 | Lifecycle/determinism tests cover rig replacement, arena clear, evolution settle/cancel, scene teardown, repeated runs, no per-frame allocation, and updated test doubles | `ranch/evolution-fx.test.ts` determinism + clear/cancel; `ranch/frame.test.ts` repeated ceremonies + mount handoff; `ranch/creature-fx.test.ts` gilded/non-gilded attach, replacement disposal, `dispose()` teardown; existing arena roster tests pass in full suite; full `bun run verify` includes module-size test and all updated test doubles compile/pass | verified |

## Evidence paths

- Gilded JSON: `.conductor/evidence/20261222-glsl-evolution-shimmer/phase-3/gilded/creature-fx-evidence.json`
- Gilded screenshots: `.conductor/evidence/20261222-glsl-evolution-shimmer/phase-3/gilded/creature-fx-<viewport>-<beat>.png` (4 viewports × 6 beats, 24 PNGs)
- Non-gilded JSON: `.conductor/evidence/20261222-glsl-evolution-shimmer/phase-3/non-gilded/creature-fx-evidence.json`
- Non-gilded screenshots: `.conductor/evidence/20261222-glsl-evolution-shimmer/phase-3/non-gilded/creature-fx-<viewport>-<beat>.png` (4 viewports × 6 beats, 24 PNGs)
- Viewports: `desktop` (1280×800), `phone` (393×852), `desktop-reduced`, `phone-reduced`
- Beats: `ranch-idle`, `evolution-glow`, `evolution-peak`, `evolution-swap`, `evolution-settled`, `arena-idle`

## Evidence summary

Both fixtures are deterministic `fire_drake` growth-ready saves at day 54, one `advance-day` from `baby → juvenile`:

- Gilded fixture: `Fixture Gilt`, seed `5`, visual seed `1781`, rarity `["gilded"]`.
- Non-gilded fixture: `Fixture Plain`, seed `1`, visual seed `1785`, rarity `[]`.

All four cells in both runs report canvas/WebGL present and available, 0 console errors, and 0 failed requests. Software-rendered Playwright Chromium (SwiftShader) frame times are diagnostic only and are not treated as an absolute threshold:

| Run | Viewport | Ranch idle mean / p95 (ms) | Evolution mean / p95 (ms) | Arena idle mean / p95 (ms) |
| --- | --- | --- | --- | --- |
| gilded | desktop | 197.6 / 216.7 | 204.8 / 216.7 | 280.8 / 333.2 |
| gilded | phone | 91.7 / 100.1 | 95.0 / 100.1 | 69.2 / 83.4 |
| gilded | desktop-reduced | 138.3 / 166.7 | 173.5 / 183.4 | 202.9 / 216.7 |
| gilded | phone-reduced | 73.6 / 83.4 | 77.0 / 83.4 | 66.5 / 66.8 |
| non-gilded | desktop | 127.2 / 133.4 | 150.3 / 183.4 | 223.2 / 250.0 |
| non-gilded | phone | 62.5 / 66.7 | 67.9 / 83.3 | 78.9 / 83.4 |
| non-gilded | desktop-reduced | 151.8 / 166.7 | 154.6 / 166.7 | 198.3 / 200.1 |
| non-gilded | phone-reduced | 63.6 / 66.7 | 64.1 / 66.7 | 78.7 / 83.4 |

Visual check of the desktop captures: gilded `evolution-peak` leaves only a sparse eroded silhouette before the swap, `evolution-swap` shows the incoming juvenile rig reconstructing with warm Fresnel voxel edges, and `evolution-settled` shows the intact juvenile with gilded sheen. Non-gilded `evolution-peak` shows the eroded red baby rig (dissolve-only seam, no shimmer) and `evolution-swap` the incoming juvenile reconstructing cleanly; the reduced cells swap without dissolve and show the static sheen/stock look.

## Deviations

Minimal out-of-Touches changes required to thread the explicit growth-vs-send-off signal and keep tests aligned:

- `apps/client/src/ranch/types.ts`: added optional `kind?: EvolutionKind` to `RanchMotion.startEvolution` with doc comment; no behavior change for existing callers (defaults to `"growth"`).
- `apps/client/src/scene/types.ts` and `apps/client/src/scene.ts`: added optional `kind?: EvolutionKind` to `SceneHandle.startEvolutionCeremony` and forwarded it to `motion.startEvolution`.
- `apps/client/src/ranch/creature-fx.test.ts`: updated the non-gilded matcher test for the Phase 3 dissolve-only seam (expects `CREATURE_FX_DISSOLVE_KEY`, `CREATURE_FX_DISSOLVE_PROGRAM_KEY`, no `CREATURE_FX_MATERIAL_LOOK_KEY`, no additive shimmer, plus handle disposal) while retaining the gilded shimmer assertions.
- `apps/client/src/creature-fx/material.ts` comment updated to describe the new dissolve-only seam on non-gilded ranch rigs (comment-only).

No edits were made to plan/spec/metadata/tracks/index/product docs/review/PR files. Phase 1 baseline and Phase 2 evidence directories were untouched. Phase 3 evidence outputs are under gitignored `.conductor/evidence/`.

## Notes

- Graduation send-off is now explicitly tagged `"send-off"` from `apps/client/src/app/screens.ts`; its target stage still equals the current stage, callback timing is unchanged, and the envelope stays at `(0, 0)` throughout.
- Non-gilded ranch rigs now compile a dedicated dissolve-only Lambert program (`creature-fx-dissolve-lambert-v1`) distinct from stock Lambert and from the gilded shimmer program; with uniforms at `0`, the dissolve branch is bypassed and the stock Lambert output is preserved (no shimmer injection). Only active ranch rigs attach it; stable/gallery/preview/arena paths are untouched.
- All non-test modified/new client and UI-regression modules remain within the 16 KB cap (`api.ts` 11,931 B is the largest touched; `evolution-fx.ts` 5,044 B; `creature-fx/material.ts` 9,214 B; `ranch/frame.ts` 10,501 B; `creature-fx-evidence.ts` 14,703 B; `creature-fx-fixture.ts` 7,058 B; `creature-fx-nongilded-evidence.ts` 3,541 B).
- `bun run verify` ran the full suite including `apps/client/src/module-size.test.ts` and updated test doubles (`scene-sync.test.ts`, `motion.test.ts`, `mount.test.ts`, etc.); no test-double breakage.
- The production build output (`apps/client/dist/`) and evidence directories are gitignored; only source, tests, and this report are committed.

## Primary verification

- **Date:** 2026-12-22
- **Command:** `bun run verify && bun run build`
- **Exit code:** 0
- **Result:** Type check OK (2,077 files across 6 projects); 5,854 pass / 2 skip / 0 fail across 534 files; Biome check clean (0 errors, 25 pre-existing warnings); determinism gate OK; `@apex/client` production build OK.
- **Primary agent re-run (2026-12-22):** same command, exit code 0; type check OK (2,077 files), 5,854 pass / 2 skip / 0 fail across 534 files, Biome 0 errors (25 pre-existing warnings), determinism gate OK, `@apex/client` production build OK. Both evidence directories present: 25 files each (JSON + 24 PNGs).
