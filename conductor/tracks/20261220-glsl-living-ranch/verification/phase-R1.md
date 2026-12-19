# Phase R1 verification - Review Fixes round 1

- **Track:** `20261220-glsl-living-ranch` - Elevate the ranch with a GLSL sky, moss ground detail, instanced grass wind, and pollen motes
- **Phase:** R1 - Review Fixes round 1 (findings F1-F7 from `review.md`)
- **Date:** 2026-12-20
- **Branch:** `feat/20261220-glsl-living-ranch`
- **Base commit:** `af120a3eab84c6fb993c8d6db1fff3ca2d39a6a9`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Focused tests (per task) | `bun test` on the touched suites | 0 | `grass.test.ts` 15 pass; `ground.test.ts` 21 pass; `atmosphere-evidence.test.ts` 7 pass; `integration.test.ts` + `grass.test.ts` + `controller.test.ts` 31 pass |
| Full fast suite | `bun run test:fast` | 0 | 5,096 pass / 2 skip / 0 fail (5,098 tests across 344 files, 645,325 expect() calls) |
| Typecheck | `bun run check` | 0 | No type errors in 1,897 files across 6 projects |
| Lint (touched files) | `bunx biome check` on all 9 touched code/test files | 0 | Clean, no fixes applied |
| UI smoke | `bun run test:ui:smoke` | 0 | 3/3 cells pass; a11y 3 cells / 138 pairs |
| Evidence probe re-run | `bun run --filter @apex/client build` then `bun scripts/ui-regression/atmosphere-evidence.ts --out .conductor/evidence/phase-R1/after` | 0 | WebGL present on both cells, 0 console errors; serialized screenshot paths are repo-relative forward-slash paths (see Evidence artifacts) |

## Findings resolution

| Finding | Fix | Test / evidence | Status |
|---|---|---|---|
| F1 (High) - Grass wind dead on GPU: bend mutated `mvPosition` after `#include <project_vertex>` without recomputing `gl_Position` | `GRASS_WIND_INJECTION` in `apps/client/src/atmosphere/grass.ts` now emits `gl_Position = projectionMatrix * mvPosition;` immediately after the `mvPosition.xyz += ...` bend, still inside `#ifdef USE_INSTANCING` | New test in `grass.test.ts` expands the real three chunks (`THREE.ShaderLib.lambert.vertexShader` + `THREE.ShaderChunk.begin_vertex`/`project_vertex`), runs the material transform, and asserts chunk `gl_Position` < bend < second `gl_Position` | pass |
| F2 (Medium) - Per-frame allocations in `updateGroundingBlob` (`{x,z}` literal, `computeGrounding()` result, spread copy) | New zero-allocation `computeGroundingInto(out, x, z, footprintRadius, blend)` in `atmosphere/ground.ts` writes into a caller-owned `GroundingPlacementScratch` and returns it; `computeGrounding` delegates to it so the math stays single-sourced. `scene.ts` preallocates one scratch in `createScene` and folds `group.visible` into the blend argument (hidden group passes blend 0) | Equivalence table in `ground.test.ts` compares `computeGroundingInto` vs `computeGrounding` over normal, huge/tiny footprint clamps, blend 0 / 0.001 / 1, NaN footprint, and NaN blend, plus a scratch-reuse identity assertion (`toBe` same object) | pass |
| F3 (Medium) - Gitignored evidence force-committed; absolute OS paths in evidence reports | (a) `git rm -r --cached` on `.conductor/evidence/phase-1`..`phase-4` only (15 files untracked, files remain on disk; `20261117-polish-showcase` untouched). (b) New pure exported `toRepoRelativePath(filePath, repoRoot)` in `scripts/ui-regression/atmosphere-evidence.ts` (`relative(...).split(sep).join("/")`); `captureAtmosphereCell` serializes the repo-relative path | Unit test asserts the serialized sample path equals `.conductor/evidence/phase-R1/after/ranch-desktop.png` with no drive letter, leading slash, or backslashes; the re-run probe's `frame-times.json` carries the same relative form end-to-end | pass |
| F4 (Low) - Four literal `blend > 0.001` thresholds in `scene.ts setRanchBlend` | Sky/ground now compare against `RANCH_BLEND_HIDE_THRESHOLD` from `atmosphere/ground`; grass/pollen use `isGrassVisibleForBlend` / `isPollenVisibleForBlend` from their own modules | Existing per-module threshold tests plus the integration threshold-agreement test stay green in `test:fast` | pass |
| F5 (Low) - Inverted helper name `inExclusions` | Renamed to `isValidGrassSpot` (definition + call site in `grass.ts`; no test referenced the old internal name) | `grass.test.ts` green | pass |
| F6 (Low) - Stale "later phases" / "Phase 3 extends" comments | `atmosphere/controller.ts` and the analogous `scene.ts` comment rewritten: one clock drives sky, grass wind, and pollen drift; ground detail is static (pure function of world XZ, no time uniform) | Comment-only; biome clean | pass |
| F7 (Low) - Pile position duplicated without a cross-check | `integration.test.ts` imports `PILE_POS` from `../scene/dressing` and asserts `GRASS_PILE_POS.x/z` equal `PILE_POS.x/z` | New test in the green integration suite (widened local binding for the `as const` literal type so strict `bun run check` passes) | pass |

## Evidence artifacts

- `.conductor/evidence/phase-R1/after/ranch-desktop.png`, `ranch-phone.png`, `frame-times.json` - probe re-run immediately after the R1.T3 fix (commit `5afab603`), left untracked on disk (gitignored) and not committed. Screenshot fields serialize as `.conductor/evidence/phase-R1/after/ranch-desktop.png` / `ranch-phone.png`.
- Frame times (150 rAF samples per cell, SwiftShader software raster - not GPU-representative, recorded as evidence only with no CI threshold):

  | Viewport | Mean | p50 | p95 | Max |
  |---|---|---|---|---|
  | Desktop 1280x800 | 105.11 ms | 100.00 ms | 116.70 ms | 133.30 ms |
  | Phone 393x852 | 56.55 ms | 50.00 ms | 66.70 ms | 66.80 ms |

  WebGL present on both cells; 0 console errors on both cells.

## Deviations

- None.

## Primary verification

- Re-ran the full gate independently after the delegate's commits: `bun run verify` exit 0 (typecheck clean 1,897 files; 5,461 pass / 2 skip / 0 fail across 493 files; biome 0 errors, 15 pre-existing warnings in untouched files; determinism gate OK), `bun run build` exit 0, `bun run test:ui:smoke` pass 3/3 (a11y 138 pairs).
- Recaptured evidence via the probe into `.conductor/evidence/phase-R1/after` (untracked, gitignored): desktop mean 108.66 ms / phone mean 58.33 ms (150 frames/cell, SwiftShader software raster, not GPU-representative, no CI threshold), 0 console errors both cells, screenshot paths serialized repo-relative (`.conductor/evidence/phase-R1/after/ranch-desktop.png`).
- Inspected `.conductor/evidence/phase-R1/after/ranch-desktop.png`: dense grass ring with clear central footprint, creature readable and grounded in the clearing, seamless ember horizon, pollen motes visible, UI intact. Grass wind motion itself is proven by the real-chunk expansion test (chunk `gl_Position` < bend < recomputed `gl_Position`), not by a still.
- `.conductor/evidence/phase-1..4` are untracked (`git ls-files .conductor/evidence` shows only the pre-existing `20261117-polish-showcase` files); evidence files remain on disk.
