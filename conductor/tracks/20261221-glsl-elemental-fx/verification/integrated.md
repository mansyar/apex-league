# Integrated Verification — `20261221-glsl-elemental-fx`

- **Track:** `20261221-glsl-elemental-fx` — Add a GLSL elemental FX layer with Fresnel cores, flowing trails, impact rings, and procedural floor decals
- **Date:** 2026-12-21
- **Branch:** `t3/glsl-elemental-fx`
- **Base commit (final phase verified tree):** `45c79531` (squashed Phase 4 code/evidence checkpoint)
- **Head commit at integrated verification:** `30ecf458a5c97558de32904c66919a1c0624b8ab` (Phase 4 plan-state commit; only `conductor/tracks/20261221-glsl-elemental-fx/{plan,metadata}.json` changed since `45c79531`, non-Conductor diff empty)
- **Result:** `pass`

## Freshness reuse

`git diff --name-only 45c79531..HEAD -- . ':(exclude)conductor'` is empty. The static, unit, lint, determinism, and build layers proven in the Phase 4 primary verification on the identical non-Conductor code tree are reused below (`verification/phase-4.md` § Primary verification, checkpoint `45c79531`). The visual layer was executed independently by the orchestrator on the current tree for integrated verification.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static / typecheck (reused from Phase 4 primary) | `bun run verify` (includes `bun run check`) | 0 | No type errors in 1,979 files across 6 projects. |
| unit (reused from Phase 4 primary) | `bun test --parallel --timeout 120000` (via `bun run verify`) | 0 | 5,664 pass, 2 skip, 0 fail across 511 files. |
| lint / format (reused from Phase 4 primary) | `biome check` (via `bun run verify`) | 0 | 0 errors; 25 pre-existing warnings outside touched files. |
| determinism (reused from Phase 4 primary) | `bun run gate:determinism` (via `bun run verify`) | 0 | All 18 species and 5 props byte-identical. |
| static / build (reused from Phase 4 primary) | `bun run build` | 0 | `@apex/client` Vite production build succeeded; pre-existing chunk-size warning only. |
| visual / browser evidence (run at integrated verification) | `bun scripts/ui-regression/fx-evidence.ts --out .conductor/evidence/20261221-glsl-elemental-fx/post` | 0 | 4 frame-time cells (desktop, phone, desktop-reduced, phone-reduced) with `webgl=true` and `consoleErrors=0`; 84 PNGs; 14 element/fallback coverage cells with 0 console errors; `frame-times.json` and `element-coverage.json` written. |

### Integrated visual run metrics (current tree)

| Cell | Frames | Mean (ms) | p50 (ms) | p95 (ms) | Max (ms) | WebGL | Console errors |
| --- | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| desktop | 150 | 117.88 | 116.70 | 150.00 | 183.30 | true | 0 |
| phone | 150 | 47.44 | 50.00 | 66.70 | 116.60 | true | 0 |
| desktop-reduced | 150 | 110.77 | 116.60 | 116.80 | 133.40 | true | 0 |
| phone-reduced | 150 | 47.00 | 50.00 | 66.60 | 66.70 | true | 0 |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-1 | Fresnel projectile cores across shot families and overrides | `apps/client/src/fx/shot-geometry.ts`, `projectiles.ts`, `glsl/shaders.ts`, `glsl/material-factory.ts`; Phase 1/2/4 evidence | pass |
| FR-2 | Flowing shader trails and shader-driven ribbon | `apps/client/src/fx/trail-ribbon.ts`, `projectiles.ts`, `glsl/shaders.ts`; Phase 2/4 evidence | pass |
| FR-3 | Procedural impact rings honoring ringing/tint/life/grounded and `BURST_MAX` | `apps/client/src/fx/bursts.ts`, `bursts.test.ts`; `verification/phase-3.md` | pass |
| FR-4 | Procedural floor decals: deterministic seeds, `DECAL_MAX=6`, `DECAL_LIFE_MS=1800`, pop/fade/stacking/reduced skip | `apps/client/src/fx/decal.ts`, `decal.test.ts`; `verification/phase-3.md` | pass |
| FR-5 | Tier-4 Fresnel charge orb | `apps/client/src/fx/charge.ts`, `charge.test.ts`; `verification/phase-3.md` | pass |
| FR-6 | Six element modes + fallback honoring tints such as `EARTH_DUST_TINT` | `apps/client/src/fx/glsl/element-modes.ts`, `element-modes.test.ts`, `shaders.test.ts`; `post/element-coverage.json` | pass |
| FR-7 | `uTime` advances from `EffectLoop` dt; freezes on hit-stop, hidden-tab pause, reduced motion; resumes without snap | `apps/client/src/fx/glsl/clock.ts`, `clock.test.ts`, `staging-fx.test.ts`; `verification/phase-4.md` | pass |
| FR-8 | Shot identities, choreography, caps, and timing preserved | `apps/client/src/fx/projectiles.test.ts`, `trail-ribbon.test.ts`, `charge.test.ts`, `staging-fx.test.ts`; `verification/phase-4.md` | pass |
| FR-9 | Bounded caps, cached materials, no per-frame allocations, no new dependencies/textures/assets | `module-size.test.ts`, material cache tests, cap/repeated spawn tests; `verification/phase-4.md` | pass |
| FR-10 | Desktop and phone before/after visual and frame-time evidence with zero console errors | `.conductor/evidence/20261221-glsl-elemental-fx/{baseline,post}/`; `verification/phase-4.md`; integrated visual run above | pass |
| NFR-1 | Element contrast/silhouette and single-sourced element hues | `apps/client/src/ui/element.ts`, element-mode tests, post screenshots | pass |
| NFR-2 | Reduced-motion/hit-stop/hidden-tab hold all shader motion without flash/jitter | `staging-fx.test.ts`, clock tests, reduced-motion evidence cells | pass |
| NFR-3 | Bounded GPU load, finite cached shader variants, measured frame times without hard CI threshold | Phase 4 frame-time table and integrated visual run | pass |
| NFR-4 | Deterministic shader state and testable clocks | `shaders.test.ts`, `fx-evidence.ts` pinned seed/Date.now, fake-clock tests | pass |
| NFR-5 | Disposal/leaks, contract preserves mocks, non-reduced gameplay timing preserved | `staging-fx.test.ts` cross-layer lifecycle tests, `BattleEffects` interface unchanged | pass |
| NFR-6 | Non-test module size <= 16 KB; no deps/assets; shared GLSL helpers reused | `module-size.test.ts`; `verification/phase-4.md` module sizes | pass |

## Evidence

- `conductor/tracks/20261221-glsl-elemental-fx/verification/phase-1.md`
- `conductor/tracks/20261221-glsl-elemental-fx/verification/phase-2.md`
- `conductor/tracks/20261221-glsl-elemental-fx/verification/phase-3.md`
- `conductor/tracks/20261221-glsl-elemental-fx/verification/phase-4.md`
- `.conductor/evidence/20261221-glsl-elemental-fx/baseline/` (7 PNGs + `frame-times.json`)
- `.conductor/evidence/20261221-glsl-elemental-fx/post/` (84 PNGs + `frame-times.json` + `element-coverage.json`)

## Deviations

- None from the plan. The Phase 4 report's core shader helper fix (`fxDiscMask`) is included in the verified tree; the integrated visual run confirms zero shader compile errors across all cells.
- Browser evidence uses Chromium + SwiftShader (software WebGL) in the existing probe environment; frame times are reported as measurements without a hard threshold per NFR-3.

## Notes

- No additional verification layers were configured beyond static, unit, determinism, and visual; all four are green on the current tree.
- Working tree was clean before committing this report; the only commit after this is the track completion/archive commit after review and PR creation.
