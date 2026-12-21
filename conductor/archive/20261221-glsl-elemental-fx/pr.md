## Summary

Adds a procedural GLSL elemental FX layer for battle effects: Fresnel-shaded projectile cores across every shot geometry family and move override, flowing shader trail ribbons, procedural six-element plus fallback shader modes, shader impact/arrival rings, a Fresnel tier-4 charge orb, and procedural floor decals. All effect layers advance from `EffectLoop` elapsed dt through shared shader clocks that freeze cleanly under hit-stop, hidden-tab pause, and reduced motion, reuse a bounded `FxMaterialCache`, preserve existing shot identities/caps/timing, and add no dependencies, textures, or assets.

## Track

- **ID:** `20261221-glsl-elemental-fx`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261221-glsl-elemental-fx/spec.md`](conductor/archive/20261221-glsl-elemental-fx/spec.md)
- **Plan:** [`conductor/archive/20261221-glsl-elemental-fx/plan.md`](conductor/archive/20261221-glsl-elemental-fx/plan.md)
- **Review:** [`conductor/archive/20261221-glsl-elemental-fx/review.md`](conductor/archive/20261221-glsl-elemental-fx/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Shader foundation, element grammar, clock, and baseline evidence | Shared GLSL primitives, six-element modes, cached material factory, shader clock, and baseline browser capture | verified | `25d0c922` | Baseline captured under `.conductor/evidence/20261221-glsl-elemental-fx/baseline/` with 0 console errors |
| 2: Fresnel projectile cores and flowing trail ribbons | Replace flat projectile/trail rendering with Fresnel cores and shader-driven flowing trails | verified | `85f2299d` | `BattleEffects` contract unchanged; ribbon quad-strip default with legacy `segments` option; zero-alloc/freeze tests |
| 3: Impact rings, charge orb, and procedural floor decals | Complete rings, Fresnel charge orb, and six-element procedural decals | verified | `4d3ee0e8` | `BURST_MAX=8`, `DECAL_MAX=6`, `DECAL_LIFE_MS=1800`, stacking/pop/fade/reduced skip preserved |
| 4: Integration audit, visual and frame-time evidence, and docs sync | Cross-layer fake-clock tests, post-change browser evidence, and tech-stack/product-guideline sync | verified | `45c79531` | Fixed browser-found undefined `fxRadialMask` → shared `fxDiscMask` and added shader guard; 84 post PNGs, 0 console errors |
| R1: Review Fixes | Resolve round-1 review findings F1–F7 under strict mode | verified | `b4a30e79` | Core UV cutout removed, live ring seed slots reserved, neutral cache keys separated, cached materials retained until teardown, frozen clock options, style/seed evidence fixes |

## Requirements

- [x] `FR-1` — Fresnel projectile cores across all shot geometry families and move overrides (tests: `fx/projectiles.test.ts`, `fx/glsl/shaders.test.ts`, `move-fx.test.ts`)
- [x] `FR-2` — GLSL flowing trails driven by the shared clock, preserving trail families/overrides (`fx/trail-ribbon.test.ts`, `fx/projectiles.test.ts`)
- [x] `FR-3` — Procedural GLSL impact/arrival rings honoring ring style, tint, lifetime, grounding, `BURST_MAX` (`fx/bursts.test.ts`)
- [x] `FR-4` — Procedural floor decals with deterministic per-spawn seed variation, cap/lifetime/stacking/pop/fade/reduced-skip preserved (`fx/decal.test.ts`)
- [x] `FR-5` — Fresnel tier-4 charge orb preserving set/clear/follow/reduced skip (`fx/charge.test.ts`, `staging-fx.test.ts`)
- [x] `FR-6` — Distinct fire/water/plant/electric/earth/wind shader modes plus neutral fallback honoring element/tint contracts (`fx/glsl/element-modes.test.ts`, `fx/glsl/material-factory.test.ts`)
- [x] `FR-7` — Shader `uTime` advances from `EffectLoop` dt and freezes/resumes under hit-stop, hidden-tab pause, reduced motion (`fx/glsl/clock.test.ts`, `staging-fx.test.ts`)
- [x] `FR-8` — Existing `SHOT_LOOKS`/`MOVE_SHOT_LOOK` identities, arcs, charge, timing preserved (`move-fx.test.ts`, `move-fx/look-override.test.ts`, `move-fx/moves/fallback.test.ts`)
- [x] `FR-9` — Caps, cached materials/geometry, no per-frame allocations, no new deps/textures/assets (`fx/glsl/material-factory.test.ts`, `module-size.test.ts`, diff audit)
- [x] `FR-10` — Desktop/phone before/after visual and frame-time evidence under gitignored `.conductor/evidence/`, docs synced (`scripts/ui-regression/fx-evidence.ts`, `conductor/archive/20261221-glsl-elemental-fx/verification/phase-4.md`, `phase-R1.md`)
- [x] `NFR-1` — Silhouette/floor contrast and single-sourced hues (`fx/glsl/element-modes.ts`, post screenshots)
- [x] `NFR-2` — Reduced motion adds no animated flow/jitter/flash; pause/hit-stop hold shader motion (`fx/glsl/clock.test.ts`, reduced-motion captures)
- [x] `NFR-3` — Bounded variants/cached shaders, no per-spawn compile, no per-frame allocation, frame times reported without a hard threshold (`fx/glsl/material-factory.test.ts`, `post/frame-times.json`)
- [x] `NFR-4` — Deterministic shader state/helpers/caps/lifecycle testable with injected clocks (`fx/glsl/primitives.test.ts`, `fx/glsl/clock.test.ts`, `staging-fx.test.ts`)
- [x] `NFR-5` — Complete disposal and updated mocks/contracts preserving gameplay behavior (`staging-fx.test.ts`, per-layer tests)
- [x] `NFR-6` — Non-test client modules ≤ 16 KB raw bytes; no new dependencies or binary assets (`module-size.test.ts`, zero manifest/asset diffs)
- [x] `AC-1` — Fresnel cores for all shot families/overrides with contract-derived colors and clean disposal
- [x] `AC-2` — Trails animate from effect time, distinct six-element + fallback behavior, freeze without snap
- [x] `AC-3` — Impact rings honor style/tint/life/grounding/cap with reduced suppression
- [x] `AC-4` — Procedural decals deterministic with cap/lifetime/stacking/pop/fade/reduced skip/disposal
- [x] `AC-5` — Charge orb Fresnel lifecycle, reduced skip, clean disposal
- [x] `AC-6` — Six canonical modes + neutral/unknown fallback hue/mode from existing derivation
- [x] `AC-7` — Fake-clock freeze/resume and repeated spawn/clear cycles with no leaks or uncached growth
- [x] `AC-8` — Existing shot selection/arc/charge/timing and caps intact with updated tests/mocks
- [x] `AC-9` — No new deps/textures/assets; module-size tests pass; desktop/phone frame-time evidence with zero console errors
- [x] `AC-10` — Desktop/phone screenshots cover cores, trails, rings, decals, six elements, reduced motion; docs synced

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit / typecheck / lint / determinism | `bun run verify` | pass — 5,670 pass, 2 skip, 0 fail / 511 files; typecheck 1,979 files / 6 projects; Biome 0 errors (25 pre-existing warnings); determinism gate OK | `conductor/archive/20261221-glsl-elemental-fx/verification/phase-R1.md`, `verification/integrated.md` |
| build | `bun run build` | pass — `@apex/client` Vite build succeeded | `conductor/archive/20261221-glsl-elemental-fx/verification/phase-R1.md` |
| visual / browser evidence | `bun scripts/ui-regression/fx-evidence.ts --out .conductor/evidence/20261221-glsl-elemental-fx/post` | pass — 4 frame-time cells + 14 coverage cells, 84 PNGs, all WebGL available, 0 console errors | `conductor/archive/20261221-glsl-elemental-fx/verification/phase-R1.md`, `phase-4.md` |

Frame-time evidence (SwiftShader software renderer, 150 frames per cell, recorded as evidence without a CI threshold): baseline desktop mean 122.995 / p50 116.70 / p95 150.00 / max 200.00 ms; desktop-reduced 108.996 / 116.60 / 116.70 / 133.40 ms. Post-change desktop 117.107 / 116.70 / 133.40 / 166.70 ms; desktop-reduced 108.552 / 116.60 / 116.80 / 133.40 ms; phone and post-R1 probe values (0 console errors) are recorded in `phase-4.md` and `phase-R1.md` with raw JSON under gitignored `.conductor/evidence/20261221-glsl-elemental-fx/{baseline,post}/`.

## Media

Captured from the branch code at `b4a30e79` via `scripts/ui-regression/fx-evidence.ts` (R1 verification run; gitignored evidence copied under `.conductor/media/`):

- Desktop impact beat (cores, trails, rings, decals): `![Desktop impact beat](.conductor/media/20261221-glsl-elemental-fx/fx-desktop-impact.png)`
- Phone impact beat: `![Phone impact beat](.conductor/media/20261221-glsl-elemental-fx/fx-phone-impact.png)`
- Fire-element core/trail at t250 (desktop): `![Fire element desktop t250](.conductor/media/20261221-glsl-elemental-fx/fx-fire-desktop-t250.png)`

## Review

- **Verdict:** `PASS` (final round 2 delta re-review; round 1 was `BLOCK`)
- **Rounds:** 2
- **Fixed:** 7 findings (2 High, 3 Medium, 2 Low)
- **Accepted/deferred:** 0 (strict mode; no deferrals)

## Deviations and risks

- Post-change evidence runs on SwiftShader software WebGL; frame times are evidence only (no hard CI timing threshold), and run-to-run variance is noted in `phase-4.md` / `phase-R1.md`.
- Fallback element evidence uses `fire_drake` with an explicit 4-move fire kit (seed 208) because the default fixture produced no basic Strike in seeds 1–400; it still exercises the elementless fallback decal/burst.
- Phase 4 fixed a browser-exposed pre-existing core shader bug (undefined `fxRadialMask` → shared `fxDiscMask`) and added a shader regression guard.
- `createBattleEffects` accepts optional injectable clock host fields for fake-clock tests; defaults and the `BattleEffects` interface are unchanged.
- No new dependencies, textures, or binary assets; every non-test module remains within the 16 KB cap.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Client-only visual/rendering change: no data migration, feature flag, or persistence rollback required. Reverting restores the previous basic-material FX layers.

![fx-desktop-impact](https://github.com/user-attachments/assets/a5587e09-9bb4-4559-8a46-6f8f160a6106)

![fx-phone-impact](https://github.com/user-attachments/assets/3327e2af-6a29-4334-bec3-da08a8ebd90e)

![fx-fire-desktop-t250](https://github.com/user-attachments/assets/58b94bee-8157-4c81-9e11-f43c5f63732d)
