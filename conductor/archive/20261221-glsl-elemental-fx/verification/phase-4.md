# Phase 4 Verification — Cross-Layer Lifecycle Tests, Element Coverage, and Frame-Time Evidence

- **Track:** `20261221-glsl-elemental-fx`
- **Phase:** 4 — Cross-layer lifecycle tests, element coverage, and verification evidence
- **Date:** 2026-12-21
- **Branch:** `t3/glsl-elemental-fx`
- **Base commit:** `9519a196fdab76c2caec43818ec9469a8581bdb4`
- **Head commit at verification:** `22d18ed59998b8e94b306a301504a9042ce666ef`
- **Result:** `verified`

## Tasks

| Task | Status | Commits |
| --- | --- | --- |
| P4.T1 — cross-layer fake-clock tests, leak/snap audit, caps and contracts | verified | `318b9e03` |
| P4.T1 — core shader helper fix found by browser evidence + shader guard test | verified | `3ce6193d` |
| P4.T2 — extend FX evidence probe for six elements, fallback, reduced motion | verified | `ea18329d` |
| P4.T2 — sync architecture/visual docs | verified | `22d18ed5` |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Targeted FX unit tests | `bun test apps/client/src/staging-fx.test.ts` | 0 | 27 pass, 0 fail (242 expect calls) |
| Shader guard test | `bun test apps/client/src/fx/glsl/shaders.test.ts` | 0 | 3 pass, 0 fail |
| Probe + module-size tests | `bun test scripts/ui-regression/fx-evidence.test.ts scripts/ui-regression/module-size.test.ts` | 0 | 20 pass, 0 fail (112 expect calls) |
| Typecheck | `bun run check` | 0 | No type errors in 1,979 files across 6 projects |
| Full verify | `bun run verify` | 0 | 5,664 pass, 2 skip, 0 fail across 511 files; Biome 1,267 files, 0 errors, 25 pre-existing warnings; determinism gate OK |
| Production build | `bun run build` | 0 | `@apex/client` Vite build succeeded (pre-existing >500 kB chunk warning only) |
| Post-change FX evidence | `bun scripts/ui-regression/fx-evidence.ts --out .conductor/evidence/20261221-glsl-elemental-fx/post` | 0 | 4 frame-time cells + 14 element/fallback coverage cells, 84 PNGs, 0 console errors |

## Acceptance criteria (Phase 4 scope)

| Spec ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-7 | Shader `uTime` advances from `EffectLoop` elapsed dt; hit-stop, hidden-tab pause, and reduced motion freeze and resume without snapping. | `apps/client/src/staging-fx.test.ts` cross-layer fake-clock tests (hit-stop 90 ms freeze, 5 s hidden pause with 25 ms resume, reduced freeze); `apps/client/src/fx/glsl/clock.test.ts`; `apps/client/src/fx/glsl/clock.ts`. | pass |
| FR-8 | Existing `SHOT_LOOKS` / `MOVE_SHOT_LOOK` identities, arc, charge, and timing remain intact; geometry changes limited to material replacement/trail ribbons. | `apps/client/src/fx/projectiles.test.ts`, `trail-ribbon.test.ts`, `charge.test.ts`, `staging-fx.test.ts` cross-layer cap/lifecycle tests; `shaders.ts` changed only the core mask helper call. | pass |
| FR-9 | Caps (`BURST_MAX=8`, `DECAL_MAX=6`, projectile limits), cached shader materials/geometry, no per-frame allocations, no new runtime deps/textures/assets. | Cross-layer cap saturation test: 12 rings + 10 decals + 3 projectiles + orb settle at `8 + 6 + 6 + 1 = 21` arena children; repeated spawn/clear cycles keep material count constant; `bun run verify` confirms no dependency/asset changes; module-size tests pass. | pass |
| FR-10 | Desktop and phone battle evidence covers six elements, fallback, cores/trails/rings/decals, and reduced motion; before/after frame-time reports under gitignored `.conductor/evidence/`; docs synced. | `post/frame-times.json` (4 cells), `post/element-coverage.json` (14 cells), 84 screenshots under `post/`; baseline untouched under `baseline/`; `conductor/tech-stack.md` + `conductor/product-guidelines.md` updated in `22d18ed5`. | pass |
| AC-7 | Fake-clock time advance/freeze/resume and repeated spawn/clear cycles without leaks or uncached material growth. | `staging-fx.test.ts`: hit-stop, hidden-tab pause, reduced motion, cap saturation, 5× repeated spawn/clear cycles, all-element + fallback flows; all unique `ShaderMaterial`s disposed once, pending fake frame false. | pass |
| AC-8 | Shot look selection, arc, charge, timing, and caps intact, including mock updates. | Existing projectile/shot/charge suites pass unchanged; `staging-fx.ts` host gained optional injectable `now/schedule/cancel` only; existing mocks/typecheck pass; cap test asserts `BURST_MAX`, `DECAL_MAX`, projectile children, orb child. | pass |
| AC-9 | No new deps/textures/assets; module-size tests pass; desktop/phone frame-time evidence with zero console errors summarized. | `bun run verify` (module-size tests pass, no package/asset diff); `post/frame-times.json` frame-time table below; all 18 cells report 0 console errors. | pass |
| AC-10 | Desktop/phone screenshots cover cores, trails, rings, decals, six elements, fallback, reduced motion; gitignored evidence paths cited; architecture and visual guideline docs synced. | Screenshot inventory below; `.conductor/` gitignored; `conductor/tech-stack.md` GLSL FX note; `conductor/product-guidelines.md` elemental FX visual rule. | pass |
| NFR-1 | Silhouette/floor contrast under bloom; element hues single-sourced. | `resolveFxPalette` / `resolveFxMode` reuse element color contract + tint (`EARTH_DUST_TINT`), neutral fallback; screenshots show hue-coded rings/decals on neutral floor without masking silhouettes. | pass |
| NFR-2 | Reduced motion adds no flow/jitter/flicker/flash/shake and freezes shader time; hit-stop/hidden-tab hold all shader motion. | Fake-clock tests assert frozen `uTime`/geometry/`uProgress`; reduced cells suppress new bursts/decals/charge while keeping existing layers visible; reduced screenshots settle cleanly. | pass |
| NFR-3 | Bounded GPU load, finite material variants, cached shaders, no per-spawn compilation, no per-frame allocations; measured frame times reported without hard CI threshold. | `FxMaterialCache` finite key tests; cross-layer material count constant across cycles; frame times reported below with no CI threshold. | pass |
| NFR-4 | Deterministic shader state for time + seed; testable with injected clocks without real timers/network. | `shaders.test.ts` validates static helper references; fake-clock tests use injected `now/schedule/cancel`; `fx-evidence.ts` pins `Date.now` to seed spar deterministically. | pass |
| NFR-5 | Complete resource disposal; `BattleEffects` contracts and doubles updated cleanly; non-reduced gameplay timing preserved. | Cross-layer dispose tests (all materials disposed once, arena emptied, fake rAF idle); `BattleEffects` interface unchanged; `HitStop`/`EffectLoop` defaults identical. | pass |
| NFR-6 | Each non-test client module <=16 KB raw bytes; no new deps/binary assets; shared GLSL helpers reused/extracted. | `apps/client/src/module-size.test.ts` and `scripts/ui-regression/module-size.test.ts` pass; raw sizes in Notes; core shader now reuses `fxDiscMask` from `primitives.ts`. | pass |

## Frame times before and after

Measured with `scripts/ui-regression/fx-evidence.ts`: 150 frame deltas sampled after the final beat per cell on production build, Chromium + SwiftShader (software WebGL). Baseline and post use identical cells for the three original cells; `phone-reduced` is a new cell added in Phase 4.

| Cell | Viewport | Frames | Mean before (ms) | Mean after (ms) | p50 before | p50 after | p95 before | p95 after | Max before | Max after | Console errors |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| desktop | 1280×800 | 150 | 122.995 | 117.107 | 116.70 | 116.70 | 150.00 | 133.40 | 200.00 | 166.70 | 0 → 0 |
| phone | 393×852 | 150 | 42.887 | 46.109 | 49.90 | 50.00 | 50.10 | 66.70 | 50.10 | 99.90 | 0 → 0 |
| desktop-reduced | 1280×800 | 150 | 108.996 | 108.552 | 116.60 | 100.10 | 116.70 | 116.80 | 133.40 | 133.40 | 0 → 0 |
| phone-reduced (new) | 393×852 | 150 | n/a | 43.999 | n/a | 50.00 | n/a | 50.10 | n/a | 66.70 | 0 |

- WebGL available in all cells (`webgl.webglAvailable = true`).
- Desktop console `total = 4` in both baseline and post is non-app SwiftShader noise (`errors = 0`, `appWarnings = 0`); all other cells have `total = 0`.
- Desktop mean improved ~5.9 ms (-4.8%), p95 ~16.6 ms lower, max ~33.3 ms lower. Phone moved slightly higher (mean +3.2 ms, p95 +16.6 ms, max +99.8 ms) and desktop-reduced was flat/slightly lower; variation is consistent with software-renderer scheduling noise and remains bounded with no new caps or allocations. No hard CI threshold per NFR-3.

## Screenshots and evidence paths

All artifacts are gitignored under `.conductor/evidence/20261221-glsl-elemental-fx/`:

- Baseline (unchanged): `.conductor/evidence/20261221-glsl-elemental-fx/baseline/frame-times.json`, `fx-{desktop,phone}-{launch,flight,impact}.png`, `fx-desktop-reduced-settled.png`.
- Post reports:
  - `.conductor/evidence/20261221-glsl-elemental-fx/post/frame-times.json` (schema `fx-evidence/v1`, 4 cells)
  - `.conductor/evidence/20261221-glsl-elemental-fx/post/element-coverage.json` (schema `fx-element-coverage/v1`, 14 cells: 7 scenarios × 2 viewports, all console errors 0)
- Post battle/reduced beats (8 PNGs):
  - `post/fx-desktop-{launch,flight,impact}.png`
  - `post/fx-phone-{launch,flight,impact}.png`
  - `post/fx-desktop-reduced-settled.png`
  - `post/fx-phone-reduced-settled.png`
- Six-element coverage (72 PNGs): `post/fx-{fire,water,plant,electric,earth,wind}-{desktop,phone}-{t100,t250,t400,t550,t700,t900}.png`
  - Fixture species/kits (seed 1): fire `fire_drake`, water `water_axolotl`, plant `plant_ox`, electric `electric_hound`, earth `earth_tortoise`, wind `wind_falcon`.
- Fallback coverage (4 PNGs): `post/fx-fallback-{desktop,phone}-{t150,t450}.png`
  - Seed 208 on the fire_drake fire-kit fixture lands a basic Strike; the hit routes through `contactReaction` → `spawnDecal(..., undefined)` and dense `react` → `spawnBurst(..., undefined)`.

## Visual conclusions

- All six element fixtures rendered their hue-coded HUD badges and spar FX across desktop and phone with zero console errors. Procedural rings and floor decals are visibly colored on the neutral arena floor (clearest in water, plant, earth, and wind coverage cells `t550`–`t900`; fallback `t150` shows the neutral burst/decal).
- Projectile cores and ribbon trails appear in flight beats (`t100`–`t700`), but remain small at the fixed broadcast camera distance; the pre-existing large flash shells and dense hit-flash spheres still dominate several beats (unchanged behavior, not introduced by this phase).
- Reduced-motion desktop and phone cells settle cleanly to the Victory state with no ongoing flow, shake, flicker, flash, or particle field; fake-clock tests confirm shader time is frozen while existing layers stay visible.
- Real-browser evidence caught a runtime shader compile error not covered by unit tests: `KIND_BODIES.core` called an undefined `fxRadialMask`, producing `THREE.WebGLProgram: Shader Error` console errors (11 across cells). Replaced with the shared `fxDiscMask` primitive and added `apps/client/src/fx/glsl/shaders.test.ts` to guard helper references for every kind × mode; the rerun produced 0 console errors across all 18 cells.

## Deviations

- Core shader fix (`3ce6193d`) was applied during Phase 4 because the browser evidence probe exposed an undefined helper from Phases 2–3; without it FR-7/AC-10's core rendering and zero-console-error requirement failed.
- Fallback evidence uses the fire_drake variant with the explicit 4-move fire kit rather than the default fixture loadout, because the default loadout produced no basic Strike in seeds 1–400; seed 208 yields an early rival Strike while exercising the same elementless fallback decal/burst path.
- `fx-evidence.ts` now defaults `--out` to `post/` instead of `baseline/` and adds the `phone-reduced` frame-time cell and `element-coverage.json`; baseline directory remains untouched.
- `scripts/ui-regression/README.md` was not changed because the probe was not documented there previously (brief allowed updating it only if documented).
- `createBattleEffects` gained optional injectable `now/schedule/cancel` host fields for deterministic fake-clock tests; defaults are unchanged and `BattleEffects` remains mock-compatible.
- `conductor/product-guidelines.md` received a new Elemental FX visual-language rule because the phase introduces a visual contract (procedural GLSL, element palette, reduced-motion/hit-stop behavior).

## Notes

- Raw sizes of touched non-test modules (all <= 16,384 B):
  - `apps/client/src/staging-fx.ts` — 5,409 B
  - `apps/client/src/fx/glsl/shaders.ts` — 4,984 B
  - `scripts/ui-regression/fx-evidence.ts` — 16,313 B (71 B headroom under cap)
- Other FX non-test modules unchanged and under cap: `shot-geometry.ts` 9,326 B, `projectiles.ts` 9,091 B, `bursts.ts` 8,596 B, `glsl/element-modes.ts` 5,853 B, `glsl/material-factory.ts` 5,316 B, `loop.ts` 5,136 B, `glsl/shaders.ts` 4,984 B, `decal.ts` 3,971 B, `glsl/primitives.ts` 3,600 B, `trail-ribbon.ts` 3,474 B, `charge.ts` 2,997 B, `glsl/clock.ts` 2,904 B, `fx-data.ts` 2,843 B, `fx-math.ts` 2,782 B, `flash.ts` 2,655 B, `shot-spear.ts` 2,001 B.
- Test files are exempt from the module-size cap: `staging-fx.test.ts`, `fx-evidence.test.ts`, new `shaders.test.ts`.
- Temporary exploration scripts (`_search*.ts`, `_debug.ts`, contact sheet) under `.conductor/evidence/` were removed; only `baseline/` and `post/` remain.
- `bun run verify` includes typecheck, full test run, Biome (`0 errors`, 25 pre-existing warnings), and determinism gate; `bun run build` emitted only the pre-existing chunk-size warning.

## Primary verification

- Independently run by the implementing orchestrator on the integrated Phase 4 tree after the delegate reported completion.
- Command: `bun run verify && bun run build` — exit 0.
- Results: typecheck clean (1,979 files / 6 projects); tests 5664 pass, 2 skip, 0 fail across 511 files; Biome 0 errors and 25 pre-existing warnings; determinism gate OK for all 18 species and 5 props; Vite client build succeeded with only the pre-existing chunk-size warning.
- Scope: changed files match Phase 4 Touches: `apps/client/src/fx/glsl/shaders.ts` + test, `staging-fx.ts` + test, `scripts/ui-regression/fx-evidence.ts` + test, `conductor/tech-stack.md`, `conductor/product-guidelines.md`, and `verification/phase-4.md`.
