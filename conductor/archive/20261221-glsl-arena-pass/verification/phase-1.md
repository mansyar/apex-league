# Phase 1 Verification — Evidence Baseline, Arena Foundation, and Procedural Court Floor

- **Track:** 20261221-glsl-arena-pass — Review/rebuild the broadcast arena as a full procedural stadium scene with a GLSL court floor, living crowd, venue haze, and cinematic grade
- **Phase:** 1 — Evidence Baseline, Arena Foundation, and Procedural Court Floor
- **Date:** 2026-12-21
- **Branch:** `t3/implement-glsl-arena-pass`
- **Base commit:** `739f218a`
- **Head commit (verified):** `bf8c4933` (this verification report is committed separately after the verification run)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Setup | `bun install --frozen-lockfile` | 0 | Worktree lacked `node_modules`; installed locked dependencies only (83 packages, no manifest/lockfile change). |
| Unit (probe helpers) | `bun test scripts/ui-regression/arena-evidence.test.ts` | 0 | 10 pass, 0 fail — schema/viewports/frame-time/failed-request/report helpers. |
| Unit (arena params/pulse/build) | `bun test apps/client/src/arena/arena-params.test.ts apps/client/src/arena/arena-pulse.test.ts apps/client/src/arena/arena-build.test.ts` | 0 | 26 pass, 0 fail after tightening the integer-budget assertion (final combined run with probe tests: 36 pass). |
| Type check (client) | `bun run --filter @apex/client check` | 0 | No type errors in 479 source files / 632 test-checked files. |
| Unit (floor/paint/build) | `bun test apps/client/src/arena/arena-build.test.ts apps/client/src/arena/arena-floor.test.ts apps/client/src/arena/arena-params.test.ts` | 0 | 19 pass, 0 fail — floor shader contract + lifecycle. |
| Unit (paint alignment/layering) | `bun test apps/client/src/arena/arena-build.test.ts apps/client/src/arena/arena-paint.test.ts apps/client/src/arena/arena-floor.test.ts` | 0 | 17 pass, 0 fail — boundary footprint, resolver fence, y-layers, structural absence. |
| Baseline build | `bun run --filter @apex/client build` | 0 | Built unmodified arena (490 modules) before any visual edits. |
| Baseline probe | `bun scripts/ui-regression/arena-evidence.ts` | 0 | Captured pre-change baseline for 4 cells into `.conductor/evidence/20261221-glsl-arena-pass/baseline/` (commit `68f30077`). |
| After build + probe | `bun run --filter @apex/client build; bun scripts/ui-regression/arena-evidence.ts --out .conductor/evidence/20261221-glsl-arena-pass/after` | 0 | Rebuilt phase 1 arena (493 modules) and captured 4 after cells. |
| Lint (touched files) | `bunx biome check --write <touched files>` | 0 | Formatted touched files; no diagnostics remain on touched files. |
| Full verification | `bun run verify && bun run build` | 0 | `bun check` 0 errors; 5719 pass / 2 skip / 0 fail across 517 files; biome 25 pre-existing warnings (0 errors); determinism gate OK; client production build succeeded. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Arena build creates a lit Lambert-based floor with deterministic world-space court shader detail (panels/seams, grain, wear, sheen), `receiveShadow` preserved, no textures; browser evidence shows the detail on the neutral slate floor with clean shader compile/console. | `apps/client/src/arena/floor.ts` (`createArenaFloorMaterial` via `MeshLambertMaterial.onBeforeCompile`, `customProgramCacheKey = "arena-floor-lambert-v1"`, no texture maps, static world-space panels/seams/grain/wear/sheen); `arena-floor.test.ts` pins Lambert base slate `0x626d7e`, receiveShadow, y=0, footprint radius 10.4 / 64 segments, shader injections and no time uniform; after evidence all 4 cells `webglAvailable: true`, `console.errors: 0`, `failedRequests.count: 0`; frames `after/arena-desktop-idle.png`, `after/arena-phone-idle.png` show floor panel/seam detail on the slate floor. | pass |
| AC-2 | Painted boundary geometry's inner footprint matches `ARENA_HALF_X`/`ARENA_HALF_Z` (same resolver fence), center emblem/markings render crisply below the FX decal stack (`y < 0.026`), and visual evidence shows no z-fighting or decal clipping. | `apps/client/src/arena/paint.ts` boundary inner extents sourced from `ARENA_HALF_X`/`ARENA_HALF_Z`; `arena-paint.test.ts` asserts inner footprint equals `simX(ARENA_BOUNDS.maxX)`/`simZ(ARENA_BOUNDS.maxZ)`, all paint layers are distinct in `[0.014, 0.020]` strictly below `0.026`, markings stay inside the painted rect, and no structural geometry vertex/instance intrudes inside the painted rect; frames `after/arena-desktop-idle.png`, `after/arena-desktop-impact.png`, `after/arena-desktop-reduced-idle.png`, `after/arena-phone-idle.png` show crisp cream boundary/trim, markings, and center emblem with clean console and decal base clear. | pass |

## Screenshots and Evidence Paths

All generated evidence is under gitignored `.conductor/evidence/20261221-glsl-arena-pass/` (confirmed with `git check-ignore -v`: `.gitignore:3:.conductor/` covers it; nothing tracked).

### Baseline (captured before any arena visual edit)

- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-evidence.json`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-desktop-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-desktop-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-phone-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-phone-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-desktop-reduced-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-desktop-reduced-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-phone-reduced-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-phone-reduced-impact.png`

### After (phase 1 complete)

- `.conductor/evidence/20261221-glsl-arena-pass/after/arena-evidence.json`
- `.conductor/evidence/20261221-glsl-arena-pass/after/arena-desktop-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/after/arena-desktop-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/after/arena-phone-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/after/arena-phone-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/after/arena-desktop-reduced-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/after/arena-desktop-reduced-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/after/arena-phone-reduced-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/after/arena-phone-reduced-impact.png`

## Baseline Observations

Probe: `scripts/ui-regression/arena-evidence.ts`, schema `arena-evidence/v1`, 120 sampled frames per beat, 4 fixed cells (desktop 1280x800, phone 393x852, desktop-reduced 1280x800, phone-reduced 393x852). Seeded mature-ranch fixture + fixed `Date.now` spar seed; idle and impact (fast-forwarded bout landings) captured.

| Cell | Idle mean / p95 (ms) | Impact mean / p95 (ms) | WebGL | Console errors | Failed requests |
| --- | --- | --- | --- | --- | --- |
| desktop | 177.35 / 200.00 | 169.02 / 183.40 | true | 0 | 0 |
| phone | 59.44 / 66.80 | 63.61 / 66.80 | true | 0 | 0 |
| desktop-reduced | 133.05 / 150.00 | 122.50 / 133.40 | true | 0 | 0 |
| phone-reduced | 54.58 / 66.70 | 51.94 / 66.70 | true | 0 | 0 |

Baseline was captured against the unmodified arena at base `739f218a` (probe landed in `68f30077`) before any arena source edits. Baseline desktop idle caught the tail of the 700ms rAF cross-fade still settling under slow software WebGL; other baseline cells/frames are settled, and all after frames are fully settled.

## After Observations

| Cell | Idle mean / p95 (ms) | Impact mean / p95 (ms) | WebGL | Console errors | Failed requests |
| --- | --- | --- | --- | --- | --- |
| desktop | 148.47 / 166.70 | 134.58 / 150.00 | true | 0 | 0 |
| phone | 53.89 / 66.70 | 56.80 / 66.70 | true | 0 | 0 |
| desktop-reduced | 133.19 / 150.00 | 135.69 / 150.00 | true | 0 | 0 |
| phone-reduced | 55.00 / 66.70 | 53.47 / 66.70 | true | 0 | 0 |

No hard CI frame-time threshold is applied (per spec); the probe proves the floor shader compiles with zero console errors, WebGL active across cells, and no failed requests. After frames show the neutral slate floor with world-space panel seams/aggregate detail, crisp cream boundary + warm outer trim, corner/mid-edge markings, and the center ring/emblem. Headless runs use software WebGL, so absolute milliseconds vary between runs.

## Deviations

None. All source/test edits stay within Touches (`scripts/ui-regression/arena-evidence.ts`, `scripts/ui-regression/arena-evidence.test.ts`, `apps/client/src/arena.ts`, `apps/client/src/arena/**` including `arena-*.test.ts`, and this verification file). Generated evidence stays under `.conductor/evidence/` and is gitignored. `bun install --frozen-lockfile` populated gitignored `node_modules` only; no dependency or lockfile changes.

## Notes

- Probe defaults to `.conductor/evidence/20261221-glsl-arena-pass/baseline`; pass `--out <dir>` to capture the `after` set. It imports existing evidence/harness helpers (`atmosphere-evidence`, `fx-evidence`, `browser`, `fixture`, `probe`, `server`, `actions`, `spar-actions`) and adds only pure summary/report helpers plus the capture loop.
- `buildArena` public exports unchanged (`ARENA_SKY`, `ARENA_FOG_NEAR`, `ARENA_FOG_FAR`, `ArenaHandle`, `buildArena`); `group.name === "arena"`, initial hidden state, `setBlend` clamping, fog/light cross-fade, and `dispose()` removal/resource disposal are pinned by `arena-build.test.ts` (including repeated build/dispose with no scene children leaked).
- P1.T2.1 pure foundation: `arena/params.ts` (frozen palette + rig, deterministic `arenaSeed` from `ARENA_SEED = 9107`, frozen geometry budget/capacity, boundary width) and `arena/pulse.ts` (retrigger gain, cap, linear decay, non-positive/non-finite dt freeze, reduced-motion gating, ambient sway/gain) with unit tests.
- P1.T3 floor: `arena/floor.ts` keeps the same `CircleGeometry(10.4, 64)` disc, y=0 rotation, `receiveShadow = true`, and Lambert material, injecting world-space panels/seams/grain/wear/soft sheen at `#include <color_fragment>`; no time uniform, no textures/assets; material owned/disposed once by `disposeObject3D`.
- P1.T4 paint: `arena/paint.ts` produces six direct-child meshes (boundary, trim, center ring, inner ring, emblem, markings) on distinct y layers `0.020 / 0.019 / 0.018 / 0.017 / 0.016 / 0.014`, all below the FX decal base `0.026` and above the floor (`y=0`); boundary inner footprint is exactly `ARENA_HALF_X × ARENA_HALF_Z` (`3.2 × 2.4`). Structural roles (`structure`, `crowd`, enclosing `backdrop`) are tagged on `userData.arenaRole` so tests confirm no ground-level structural geometry intrudes in the painted rectangle.
- Non-test module raw sizes (all <= 16 KB cap): `arena.ts` 7,410 B; `arena/params.ts` 2,869 B; `arena/pulse.ts` 3,288 B; `arena/floor.ts` 4,531 B; `arena/paint.ts` 6,302 B; `scripts/ui-regression/arena-evidence.ts` 12,757 B.
- `apps/client/src/ui/element.ts` untouched (single-sourced element hue/glyph contract preserved).
- Full `verify` biome step reports 25 warnings in pre-existing unrelated files (CSS specificity, workflow test template strings, unused variable in `battleUI.test.ts`, `biome.json` ignore pattern); no errors were introduced by this phase.

## Primary verification

- **Verified by:** orchestrator (independent run after phase report)
- **Date:** 2026-12-21
- **Tree:** report commits `68f30077`, `1d8bd9e4`, `c6853b2f`, `e05d1f64`, `bf8c4933`, `750c1c0e` on phase base `739f218a`; working tree clean
- **Command:** `bun run verify && bun run build`
- **Exit code:** 0
- **Result:** pass - `bun check` no type errors in 1,994 files across 6 projects; `bun test` 5719 pass / 2 skip / 0 fail across 517 files (5721 tests, 79.04s); biome 0 errors / 25 pre-existing warnings; determinism gate OK for all 63 species/prop checks; `@apex/client` production build succeeded (493 modules, built in 616ms).
- **Evidence review:** confirmed baseline and after probe JSON/PNGs exist under gitignored `.conductor/evidence/20261221-glsl-arena-pass/`; after JSON shows all 4 cells `webglAvailable: true`, `console.errors: 0`, `failedRequests.count: 0`; desktop and phone after screenshots show slate procedural floor detail, cream boundary/trim/markings, and center emblem against the baseline placeholder.
- **Scope check:** all changed files are within phase Touches; no state, secret, dependency, lockfile, or manifest changes.
