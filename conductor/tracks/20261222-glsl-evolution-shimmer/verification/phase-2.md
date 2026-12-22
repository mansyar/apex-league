# Phase 2 — Gilded Shimmer Foundation

- **Track:** 20261222-glsl-evolution-shimmer — Add GLSL evolution dissolve/reconstruct and rare-tier cosmetic shimmer overlays
- **Phase:** 2 — Rarity Mapping, Procedural GLSL, and Injected Lambert Shimmer
- **Date:** 2026-12-22
- **Branch:** `t3/glsl-evolution-shimmer`
- **Base commit:** `cebfd444d5bbdaffd992cb9f4830f7cd25ea153e`
- **Head commit (implementation):** `3873a453` (this report is committed immediately after; implementation commits `926f0fca`, `f9b7a7bc`, `3873a453`)
- **Result:** verified

## Summary

Implemented the Phase 2 foundation for material-led gilded shimmer without adding overlay meshes, textures, assets, dependencies, or rarity tiers:

- `apps/client/src/creature-fx/looks.ts` maps only `gilded` DNA rarity tags to the gilded look; unknown, non-gilded, and malformed rarity data return `null`.
- `apps/client/src/creature-fx/glsl.ts` provides deterministic procedural voxel-scale hash/glint/Fresnel sheen chunks plus inert-by-default dissolve/reconstruct uniforms and chunks. No wall-clock or `Math.random()` is used by shader progress.
- `apps/client/src/creature-fx/clock.ts` and `material.ts` inject the existing `MeshLambertMaterial` shaders through `onBeforeCompile` (vertex-color, branch-tint, palette/emissive, hit-flash color, lighting, shadow, alpha, tonemapping/colorspace, and fog paths preserved), key programs per look, expose a per-rig handle for later dissolve/reconstruct control without per-frame traversal, and leave non-gilded creatures on the original Lambert program.
- Attachment seams are opt-in: the active ranch rig (`ranch/mount.ts`, handle stored on `RanchState.creatureFx`) and both arena combatants (`roster.ts`, owned and rival through `buildSpot`), with disposal on rig rebuild, arena fighter disposal, and scene/material teardown. Stable, gallery, and preview builders are untouched and never attach the shimmer.
- `scene/frame.ts` drives the shared creature-FX clock and reduced-motion uniform from the existing atmosphere clock; hidden-tab pause leaves the clock frozen, resumed frames use zero `dt`, and reduced motion freezes shader time for a static gilded sheen.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Evidence (gilded) | `bun scripts/ui-regression/creature-fx-evidence.ts --out .conductor/evidence/20261222-glsl-evolution-shimmer/phase-2/gilded` | 0 | 4 cells captured; 6 beats per cell; 24 PNGs; 0 console errors, 0 failed requests |
| Evidence (non-gilded) | `bun scripts/ui-regression/creature-fx-nongilded-evidence.ts` | 0 | 4 cells captured; 6 beats per cell; 24 PNGs; 0 console errors, 0 failed requests |
| Verification | `bun run verify && bun run build` | 0 | Type check OK (2,074 files across 6 projects); 5,830 pass / 2 skip / 0 fail across 533 files; Biome check 0 errors (25 pre-existing warnings); determinism gate OK; `@apex/client` production build OK |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-3 | Rarity-to-look table maps `gilded` to the glint+Fresnel look, ignores unknown/non-gilded rarities, and leaves non-gilded creatures untouched | `creature-fx/looks.test.ts`, `creature-fx/glsl.test.ts`, `creature-fx/material.test.ts`, non-gilded probe report | verified for Phase 2 |
| AC-4 | Ranch active-pet and arena-combatant tests cover gilded and non-gilded builds on both sides; stable/gallery/preview paths do not receive the animated shimmer overlay | `ranch/creature-fx.test.ts`, `roster-fx.test.ts` (owned + rival, gilded/non-gilded), preview/gallery non-attachment assertions, gilded and non-gilded probe evidence | verified for Phase 2 |
| AC-5 | Injected Lambert shaders preserve vertex colors, branch tint, hit-flash base-color restore, shadows, fog, and original material/render properties, with no extra meshes/textures/assets | `creature-fx/material.test.ts`, `roster-fx.test.ts` branch tint/settle/flash restore, `ranch/creature-fx.test.ts` mesh/material parity, `glsl.test.ts` procedural-only scan | verified for Phase 2 |
| AC-6 | Clock/reduced-motion tests confirm hidden-tab pause/freeze, dt clamping without snap, static gilded sheen without twinkle, and no new shake/flash | `creature-fx/clock.test.ts`, `scene/frame.test.ts`, reduced-motion probe cells; existing reduced-motion swap behavior remains unchanged (evolution dissolve handoff is Phase 3 scope) | verified for Phase 2 |
| AC-7 | Lifecycle/determinism tests cover rig replacement, arena clear/disposal, scene teardown, repeated runs, no per-frame allocation, and updated test doubles | `ranch/creature-fx.test.ts` rebuild replacement + disposal, `roster-fx.test.ts` arena disposal/teardown, `creature-fx/material.test.ts` attach/dispose/restore/repeated attach, `scene/frame.test.ts` pause/resume, full suite + updated test doubles pass | verified for Phase 2 |

## Evidence paths

- Gilded JSON: `.conductor/evidence/20261222-glsl-evolution-shimmer/phase-2/gilded/creature-fx-evidence.json`
- Gilded screenshots: `.conductor/evidence/20261222-glsl-evolution-shimmer/phase-2/gilded/creature-fx-<viewport>-<beat>.png` (4 viewports × 6 beats, 24 PNGs)
- Non-gilded JSON: `.conductor/evidence/20261222-glsl-evolution-shimmer/phase-2/non-gilded/creature-fx-evidence.json`
- Non-gilded screenshots: `.conductor/evidence/20261222-glsl-evolution-shimmer/phase-2/non-gilded/creature-fx-<viewport>-<beat>.png` (4 viewports × 6 beats, 24 PNGs)
- Viewports: `desktop` (1280×800), `phone` (393×852), `desktop-reduced`, `phone-reduced`
- Beats: `ranch-idle`, `evolution-glow`, `evolution-peak`, `evolution-swap`, `evolution-settled`, `arena-idle`

## Evidence summary

Both fixtures are deterministic `fire_drake` growth-ready saves at day 54, one `advance-day` from `baby` → `juvenile`:

- Gilded fixture: `Fixture Gilt`, seed `5`, visual seed `1781`, rarity `["gilded"]`.
- Non-gilded fixture: `Fixture Plain`, seed `1`, visual seed `1785`, rarity `[]` (stays on the original Lambert program).

All four cells in both runs report canvas/WebGL present and available, 0 console errors, and 0 failed requests. Software-rendered Playwright Chromium (SwiftShader) frame times are diagnostic only and are not treated as an absolute threshold:

| Run | Viewport | Ranch idle mean / p95 (ms) | Arena idle mean / p95 (ms) |
| --- | --- | --- | --- |
| gilded | desktop | 115.6 / 116.8 | 164.3 / 183.4 |
| gilded | phone | 63.6 / 66.7 | 80.8 / 99.9 |
| gilded | desktop-reduced | 146.4 / 166.7 | 205.5 / 216.7 |
| gilded | phone-reduced | 75.6 / 83.4 | 86.4 / 100.0 |
| non-gilded | desktop | 169.9 / 183.4 | 260.0 / 283.4 |
| non-gilded | phone | 88.5 / 100.1 | 100.4 / 116.7 |
| non-gilded | desktop-reduced | 173.7 / 183.4 | 246.9 / 266.7 |
| non-gilded | phone-reduced | 92.4 / 100.0 | 95.7 / 100.1 |

## Deviations

Minimal outside-Touches evidence-tooling changes were made to cover non-gilded cells, all under the 16 KB module cap:

- `scripts/ui-regression/creature-fx-fixture.ts`: added deterministic non-gilded fixture seed/name (`Fixture Plain`, seed `1`), optional rarity validation modes, and non-gilded generation/summary/reduced payload helpers while preserving existing gilded defaults and tests.
- `scripts/ui-regression/creature-fx-nongilded-evidence.ts` (new, 3,541 B): reuses the existing cell/report contract to capture the non-gilded fixture into a separate `phase-2/non-gilded` output directory.
- `scripts/ui-regression/creature-fx-evidence.ts` and `creature-fx-evidence.test.ts`: small optional `approach` report override and tests for the non-gilded hook.

No edits were made to plan/spec/metadata/tracks/index/product docs/review/PR files. The Phase 1 baseline under `.conductor/evidence/20261222-glsl-evolution-shimmer/baseline/` was not modified.

## Notes

- Gilded captures show the warm gold sheen/tint on the active ranch pet and arena combatants; non-gilded captures show the unchanged original Lambert look. Phase 2 intentionally does not drive dissolve/reconstruct during the evolution ceremony yet (uniforms default inert at 0); ceremony handoff belongs to Phase 3.
- Reduced-motion cells freeze shader time and evaluate the static gilded sheen without twinkle; hidden-tab pause/resume is covered by the frame clock tests and existing pause plumbing.
- The production build output (`apps/client/dist/`) and both evidence directories are gitignored; only source, tests, probe hooks, and this report are committed.

## Primary verification

- **Date:** 2026-12-22
- **Command:** `bun run verify && bun run build`
- **Exit code:** 0
- **Result:** Type check OK (2,074 files across 6 projects); 5,830 pass / 2 skip / 0 fail across 533 files; Biome check clean (0 errors, 25 pre-existing warnings); determinism gate OK; `@apex/client` production build OK.
- **Independently confirmed:** phase base `cebfd444d5bbdaffd992cb9f4830f7cd25ea153e`, reported commits `926f0fca`, `f9b7a7bc`, `3873a453`, `56067210`; working tree clean; no state or secret violations; production changes within Touches and necessary out-of-Touches test/probe files recorded in deviations; module sizes under 16 KB (`creature-fx/clock.ts` 1,885 B; `glsl.ts` 5,514 B; `index.ts` 1,065 B; `looks.ts` 2,295 B; `material.ts` 5,893 B; `creature-fx-evidence.ts` 14,703 B; `creature-fx-fixture.ts` 7,058 B; `creature-fx-nongilded-evidence.ts` 3,541 B); gilded and non-gilded phase-2 evidence directories each contain 25 files (JSON + 24 PNGs); Phase 1 baseline untouched.
