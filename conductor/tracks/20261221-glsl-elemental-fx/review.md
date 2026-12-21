# Review: Add a GLSL elemental FX layer with Fresnel cores, flowing trails, impact rings, and procedural floor decals

- **Track:** `20261221-glsl-elemental-fx`
- **Type:** `feature`
- **Branch:** `t3/glsl-elemental-fx` (metadata scaffold branch `feat/20261221-glsl-elemental-fx`; work intentionally kept on the current branch)
- **Range:** `28005360..e7a2fdf1`
- **Date:** `2026-12-21`
- **Verdict:** `BLOCK`

## Summary

The track is well structured and its verification evidence is strong: all four phases are verified, the full suite, lint, typecheck, determinism gate, build, and browser evidence probe pass with zero console errors, and all non-Conductor changes stay within the planned touches and 16 KB module cap. The review found 7 actionable findings (2 High, 3 Medium, 2 Low). Blocking issues: the core fragment shader applies a 2D UV disc mask to 3D projectile meshes (punching transparent cutouts at seams/edges), and live ring bursts can alias the same cached `ShaderMaterial` and overwrite each other's `uProgress` on out-of-order expiry. Medium findings cover a neutral-element cache-key collision, disposal on `refs === 0` defeating shader reuse across sequential spawns, and per-frame options-object allocations; Low findings cover a style-guide underscore identifier and unpinned frame-time evidence seed. Strict review mode (`review.strict: true`) requires all findings to be resolved before PR.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `bun test --parallel --timeout 120000` (reused via `bun run verify`) | pass — 5,664 pass, 2 skip, 0 fail / 511 files | `verification/integrated.md` at `e7a2fdf1`; `verification/phase-4.md` |
| coverage | not configured | n/a | `conductor/workflow.md` |
| lint / format | `biome check` (reused via `bun run verify`) | pass — 0 errors, 25 pre-existing warnings | `verification/integrated.md`; `verification/phase-4.md` |
| typecheck | `bun run check` (reused via `bun run verify`) | pass — 1,979 files / 6 projects | `verification/integrated.md`; `verification/phase-4.md` |
| determinism | `bun run gate:determinism` (reused via `bun run verify`) | pass — 18 species + 5 props byte-identical | `verification/integrated.md`; `verification/phase-4.md` |
| build | `bun run build` | pass — `@apex/client` Vite build succeeded | `verification/integrated.md`; `verification/phase-4.md` |
| visual / browser evidence | `bun scripts/ui-regression/fx-evidence.ts --out .conductor/evidence/20261221-glsl-elemental-fx/post` | pass — 4 frame-time cells, 14 coverage cells, 84 PNGs, 0 console errors | `verification/integrated.md`; gitignored `.conductor/evidence/20261221-glsl-elemental-fx/` |

Freshness reuse: `git diff --name-only e7a2fdf1..HEAD -- . ':!conductor'` was empty at review time, so the integrated-verification results were reused. `git status --porcelain` remained clean after the read-only reviewer finished. Volume strategy: large review (29 non-conductor files, 4,422 insertions, 212 deletions) — per-phase checkpoint diffs plus cross-phase integration diff were inspected.

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | `fx/glsl/shaders.ts`, `fx/shot-geometry.ts`, `fx/shot-spear.ts`, `fx/projectiles.ts` | `fx/projectiles.test.ts`, `fx/glsl/shaders.test.ts`, `move-fx.test.ts` | partial (F1) |
| FR-2 | `fx/trail-ribbon.ts`, `fx/projectiles.ts`, `fx/glsl/shaders.ts` | `fx/trail-ribbon.test.ts`, `fx/projectiles.test.ts` | covered |
| FR-3 | `fx/bursts.ts`, `fx/glsl/shaders.ts`, `fx/glsl/material-factory.ts` | `fx/bursts.test.ts`, `move-fx/moves/fallback.test.ts` | partial (F2) |
| FR-4 | `fx/decal.ts`, `fx/glsl/shaders.ts` | `fx/decal.test.ts`, `staging-fx.test.ts` | covered |
| FR-5 | `fx/charge.ts`, `staging-fx.ts` | `fx/charge.test.ts`, `staging-fx.test.ts` | covered |
| FR-6 | `fx/glsl/element-modes.ts`, `fx/glsl/material-factory.ts`, `fx/glsl/shaders.ts` | `fx/glsl/element-modes.test.ts`, `fx/glsl/material-factory.test.ts`, `post/element-coverage.json` | partial (F3) |
| FR-7 | `fx/glsl/clock.ts`, `fx/projectiles.ts`, `fx/bursts.ts`, `fx/charge.ts`, `fx/decal.ts` | `fx/glsl/clock.test.ts`, `staging-fx.test.ts`, per-layer tests | covered |
| FR-8 | `fx/projectiles.ts`, `fx/shot-geometry.ts`, `fx/shot-spear.ts`, `fx/trail-ribbon.ts` | `fx/projectiles.test.ts`, `move-fx.test.ts`, `move-fx/look-override.test.ts` | covered |
| FR-9 | `fx/glsl/material-factory.ts`, `fx/projectiles.ts`, `fx/bursts.ts`, `fx/decal.ts`, `fx/charge.ts` | `fx/glsl/material-factory.test.ts`, `staging-fx.test.ts`, `module-size.test.ts` | partial (F4, F5) |
| FR-10 | `scripts/ui-regression/fx-evidence.ts`, `conductor/tech-stack.md`, `conductor/product-guidelines.md` | `fx-evidence.test.ts`, `verification/phase-4.md`, `verification/integrated.md` | covered (F7 low) |
| NFR-1 | `fx/glsl/element-modes.ts`, `fx/glsl/shaders.ts` | `fx/glsl/element-modes.test.ts`, post screenshots | covered |
| NFR-2 | `fx/glsl/clock.ts`, FX layers | `fx/glsl/clock.test.ts`, `staging-fx.test.ts`, reduced-motion captures | covered |
| NFR-3 | `fx/glsl/material-factory.ts`, FX layers, `scripts/ui-regression/fx-evidence.ts` | `fx/glsl/material-factory.test.ts`, `post/frame-times.json` | partial (F4, F5) |
| NFR-4 | `fx/glsl/primitives.ts`, `fx/glsl/clock.ts`, `staging-fx.ts` | `fx/glsl/primitives.test.ts`, `staging-fx.test.ts` | partial (F2) |
| NFR-5 | `staging-fx.ts`, FX layers | `staging-fx.test.ts`, per-layer tests | covered |
| NFR-6 | `fx/**`, `scripts/ui-regression/fx-evidence.ts` | `module-size.test.ts`, zero dependency/lock/asset diffs | covered |
| AC-1 | `fx/glsl/shaders.ts`, `fx/shot-geometry.ts`, `fx/shot-spear.ts`, `fx/projectiles.ts` | `fx/projectiles.test.ts`, `move-fx.test.ts` | partial (F1) |
| AC-2 | `fx/trail-ribbon.ts`, `fx/projectiles.ts`, `fx/glsl/shaders.ts` | `fx/trail-ribbon.test.ts`, `fx/projectiles.test.ts` | covered |
| AC-3 | `fx/bursts.ts`, `fx/glsl/shaders.ts` | `fx/bursts.test.ts` | partial (F2) |
| AC-4 | `fx/decal.ts`, `fx/glsl/shaders.ts` | `fx/decal.test.ts` | covered |
| AC-5 | `fx/charge.ts`, `staging-fx.ts` | `fx/charge.test.ts` | covered |
| AC-6 | `fx/glsl/element-modes.ts`, `fx/glsl/material-factory.ts` | `fx/glsl/element-modes.test.ts`, `fx/glsl/material-factory.test.ts` | partial (F3) |
| AC-7 | `fx/glsl/clock.ts`, `fx/glsl/material-factory.ts`, `staging-fx.ts` | `staging-fx.test.ts`, `fx/glsl/clock.test.ts` | partial (F4) |
| AC-8 | `fx/projectiles.ts`, `fx/shot-geometry.ts`, `fx/trail-ribbon.ts` | `fx/projectiles.test.ts`, `move-fx/look-override.test.ts`, `move-fx/moves/fallback.test.ts` | covered |
| AC-9 | `fx/**`, `scripts/ui-regression/fx-evidence.ts` | `verification/phase-4.md`, `verification/integrated.md` | covered |
| AC-10 | `scripts/ui-regression/fx-evidence.ts`, `conductor/tech-stack.md`, `conductor/product-guidelines.md` | `.conductor/evidence/20261221-glsl-elemental-fx/{baseline,post}/`, `verification/phase-4.md` | covered |

## Findings

### Critical

- none

### High

- **F1 — `core` fragment shader applies 2D UV `fxDiscMask` cutout to 3D projectile meshes**
  - **File:** `apps/client/src/fx/glsl/shaders.ts:46-50`
  - **What:** `KIND_BODIES.core` computes `float core = fxDiscMask(centered, 0.5, 0.28)` from `centered = vUv - 0.5` and multiplies fragment `alpha` by `core`.
  - **Why:** Projectile cores are 3D geometries (sphere, icosahedron, octahedron, dodecahedron, tetrahedron, box, cone, cylinder). Wherever `length(vUv - 0.5) >= 0.5` — poles/seams of spheres and polyhedra, apex/base of cones and cylinders, edges/corners of box faces — `fxDiscMask` returns `0.0`, punching transparent cutouts into 3D cores. `KIND_BODIES.orb` correctly omits this cutout.
  - **Fix:** Remove the 2D UV `fxDiscMask` multiplier from `KIND_BODIES.core` and drive alpha from Fresnel/core opacity (e.g. `clamp(0.45 + fresnel * 0.55, 0.0, 1.0)`); update `shaders.test.ts` to assert core uses `fxFresnel` without a 2D UV disc cutout.
  - **Requirement:** FR-1, AC-1
  - **Test gap:** `apps/client/src/fx/glsl/shaders.test.ts:52-56` pinned `fxDiscMask(centered, 0.5, 0.28)` instead of guarding against 2D UV alpha cutouts on 3D core meshes.

- **F2 — Live ring bursts alias `ShaderMaterial` and overwrite each other's `uProgress` on out-of-order expiry**
  - **File:** `apps/client/src/fx/bursts.ts:192-202`, `apps/client/src/fx/bursts.ts:122-126`
  - **What:** Ring bursts acquire materials with `seed: ringSeq++` (quantized mod `FX_SEED_VARIANTS = 8`) and mutate `ringMaterial.uniforms.uProgress.value` per burst on spawn and in `burstStep`.
  - **Why:** `BURST_MAX === 8 === FX_SEED_VARIANTS`, and ring bursts have varying lifetimes. If a long-lived ring burst (seed 0) outlives 7 shorter ring bursts (seeds 1..7) and an 8th same-element/tint ring spawns (`ringSeq = 8`, variant 0), `materials.acquire` returns the same live `ShaderMaterial` (`refs = 2`). Line 202 resets burst 0's `uProgress` to 0, and backward `burstStep` iteration repeatedly overwrites burst 8's progress with burst 0's.
  - **Fix:** Store `ringSeed: number | null` on each `Burst` and pick a seed slot in `0..FX_SEED_VARIANTS-1` not held by any live burst (available after FIFO eviction because `bursts.length < BURST_MAX === FX_SEED_VARIANTS`) before acquiring the material. Add a mixed-lifetime regression test in `bursts.test.ts`.
  - **Requirement:** FR-3, AC-3, NFR-4
  - **Test gap:** `apps/client/src/fx/bursts.test.ts:250-277` spawns equal-lifetime bursts without advancing frames, so FIFO eviction always removes burst 0 before `ringSeq` wraps.

### Medium

- **F3 — `fxMaterialKey` collides between `element: undefined` and unknown element strings with different fallback colors**
  - **File:** `apps/client/src/fx/glsl/material-factory.ts:61-68`
  - **What:** `fxMaterialKey` builds `${spec.kind}|${mode}|${tint}|${seed}|${ring}|${blending}`; both `element: undefined` and unknown strings (e.g. `"shadow"`) resolve to `mode = "neutral"` and `tint = "-"`.
  - **Why:** `elementColor(undefined)` returns `ELEMENT_COLOR_FALLBACK` (`#cfd6e4`) while `elementColor("shadow")` returns `hsl(200°, 75%, 60%)` (`#4cb3e5`). Acquiring both from one `FxMaterialCache` while one is live returns the wrong `uColor`/`uTint`/`uAccent` uniforms (also possible when `charge.ts` swaps between `"shadow"` and `undefined`).
  - **Fix:** Include the resolved base color or distinguish `undefined` vs unknown element in `fxMaterialKey` when `mode === "neutral"` and `spec.tint === undefined` (keeping keys finite); add a cache-separation test in `material-factory.test.ts`.
  - **Requirement:** FR-6, AC-6, FR-9
  - **Test gap:** `material-factory.test.ts` never acquires both `element: undefined` and an unknown element string from the same cache.

- **F4 — Disposing cached materials on `refs === 0` causes per-spawn WebGL shader recompilation for sequential effects**
  - **File:** `apps/client/src/fx/glsl/material-factory.ts:127-136`, `apps/client/src/fx/charge.ts:47-52`
  - **What:** `FxMaterialCache.release` disposes and evicts a material as soon as `refs` drops to 0, and `charge.ts:51` calls `materials.releaseAll()` inside per-shot `clear()`.
  - **Why:** Three.js destroys the compiled `WebGLProgram` when last material disposal drops `program.usedTimes` to 0. Sequential single-shot projectiles, charge orbs (always `refs <= 1`), and non-overlapping rings/decals therefore recompile shader programs on each spawn — violating FR-9/NFR-3 ("cached shaders, no per-spawn shader compilation").
  - **Fix:** Retain finite cached variants in `FxMaterialCache` across sequential spawns during a fight (decrement `refs` on release without disposing) and dispose all cached GPU materials on layer teardown via `releaseAll()` in `disposeAll()`. Separate `charge.ts` per-shot `clear()` (geometry removal + release) from a layer teardown path invoked by `staging-fx.ts:153`.
  - **Requirement:** FR-9, NFR-3, AC-7
  - **Test gap:** Lifecycle tests assert eviction at `refs === 0` rather than cache reuse across sequential non-overlapping spawns within an active fight before `disposeAll()`.

- **F5 — Per-frame options object allocation in all four FX step loops**
  - **File:** `apps/client/src/fx/projectiles.ts:110`, `apps/client/src/fx/bursts.ts:110`, `apps/client/src/fx/charge.ts:57`, `apps/client/src/fx/decal.ts:53` (and default `= {}` in `apps/client/src/fx/glsl/clock.ts:27,39,69`)
  - **What:** Every active effect step passes a newly allocated `{ reducedMotion: pref() === "reduced" }` object literal to `shaderClock.advance(...)` on each animation-frame tick.
  - **Why:** FR-9/NFR-3 require avoiding per-frame allocations during live fights; allocating up to four temporary objects per frame contradicts the allocation-free loop invariant.
  - **Fix:** Export module-level constant option objects from `clock.ts` (e.g. `REDUCED_CLOCK_OPTIONS`, `FULL_CLOCK_OPTIONS`, shared empty default) and pass the appropriate constant in all four step callbacks.
  - **Requirement:** FR-9, NFR-3
  - **Test gap:** No check verifies allocation-free clock stepping across the four FX step functions.

### Low

- **F6 — Leading-underscore identifier `__fxRealNow` violates TypeScript style guide**
  - **File:** `scripts/ui-regression/fx-evidence.ts:340` (also 342, 345)
  - **What:** `setSeedNow` attaches `window.__fxRealNow`.
  - **Why:** `conductor/code_styleguides/typescript.md:49-50` forbids leading/trailing underscores on identifiers.
  - **Fix:** Rename `__fxRealNow` to `fxRealNow` (keeps `fx-evidence.ts` under its 16,384 B cap).
  - **Requirement:** `conductor/code_styleguides/typescript.md`
  - **Test gap:** Not enforced by Biome.

- **F7 — Frame-time evidence cells (`captureFxCell`) do not pin the spar seed**
  - **File:** `scripts/ui-regression/fx-evidence.ts:425-431`
  - **What:** `captureFxCell` calls `openCell` without `fixedNow`, whereas `captureFxCoverageCell` (`fx-evidence.ts:472`) passes `fxSeedDateNow(scenario.seed)`.
  - **Why:** Frame-time cells roll a wall-clock rival/tactic each run, adding matchup variance to before/after frame-time measurements.
  - **Fix:** Pass `fxSeedDateNow(1)` to `openCell` in `captureFxCell` so frame-time runs replay the same deterministic bout; extend `fx-evidence.test.ts` accordingly.
  - **Requirement:** FR-10, NFR-4
  - **Test gap:** `fx-evidence.test.ts` verifies `fxSeedDateNow` for coverage scenarios but not that `captureFxCell` pins a seed.

## Overrides

- none

## Plan compliance

Compliant: all 4 phases have `Status: verified`, `Result: verified`, `Checkpoint` (`25d0c922`, `85f2299d`, `4d3ee0e8`, `45c79531`), and verification reports (`phase-1.md`..`phase-4.md` + `integrated.md`); all 12 tasks are `[x]` and implemented with no silent drops; every modified non-Conductor file lies within the union of phase `Touches`; all non-test modules are at or under 16 KB (`fx-evidence.ts` largest at 16,313 B); no new dependencies, textures, or assets; out-of-scope areas untouched.

## Out of scope

- none

## Debt

- none (strict mode; all findings are fixable in this track)

## Doc sync

`pending` — post-review documentation sync will run after review fixes.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 2 | 3 | 2 | 0 |
