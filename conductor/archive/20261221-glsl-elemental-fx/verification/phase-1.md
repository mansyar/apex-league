# Phase 1 Verification — Shader foundation, element grammar, clock, and baseline evidence

- Track: `20261221-glsl-elemental-fx` — Add a GLSL elemental FX layer with Fresnel cores, flowing trails, impact rings, and procedural floor decals
- Phase: 1 — Shader foundation, element grammar, clock, and baseline evidence
- Date: 2026-12-21
- Branch: `t3/glsl-elemental-fx`
- Base commit: `2676653b7a8c6d9ce7f7d61df85294117768de5b`
- Head commit (at verification): `d85ec0dd`
- Result: **verified**

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Combined verification | `bun run verify && bun run build` | 0 | Typecheck, full tests, lint, determinism gate, and client build all green. |
| Typecheck | `bun run check` | 0 | No type errors in 1,973 files across 6 projects. |
| Unit tests | `bun test --parallel --timeout 120000` (via verify) | 0 | 5605 pass, 2 skip, 0 fail; 5607 tests across 507 files. |
| Targeted FX tests | `bun test apps/client/src/fx/glsl scripts/ui-regression/fx-evidence.test.ts` | 0 | 43 pass, 0 fail; 254 assertions. |
| Lint / format | `biome check` (via verify) | 0 | 0 errors; 25 pre-existing warnings outside touched files. |
| Determinism gate | `bun run gate:determinism` (via verify) | 0 | All species/prop digests byte-identical. |
| Client build | `bun run build` | 0 | Vite production build, 484 modules transformed. |
| Baseline evidence | `bun scripts/ui-regression/fx-evidence.ts` | 0 | Captured 3 cells × WebGL + 150-frame samples + 7 screenshots under `.conductor/evidence/20261221-glsl-elemental-fx/baseline/`. |

## Acceptance criteria (Phase 1 scope)

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-6 (FR-6) | All six canonical elements map to distinct shader modes; unknown/neutral uses fallback mode + fallback hue; colors derive from existing element/tint pipeline, including `EARTH_DUST_TINT`. | `apps/client/src/fx/glsl/element-modes.ts` + `element-modes.test.ts`; `shaders.ts` distinct mode patterns; `material-factory.test.ts` uniform checks (`uColor` element identity, `uTint` resolved tint, `uMode` index). | verified |
| AC-7 (FR-7 clock portion) | Fake-clock tests show shader time advancing, freezing under hit-stop and hidden-tab pause, resuming without snap, and freezing under reduced motion; invalid/non-finite dt ignored. | `apps/client/src/fx/glsl/clock.ts` + `clock.test.ts` (pure helper + `EffectLoop` fake-clock tests); spawn/clear cycle leak checks are Phase 2+ layer integration. | verified (Phase 1 scope) |
| AC-9 / FR-9 (foundation portion) | Material cache reuses finite variants, disposes on last release/releaseAll without leaks; no new dependencies/textures/assets; module-size tests pass. | `material-factory.ts` + `material-factory.test.ts` (cache reuse, refcounts, dispose events, 35 finite kind×mode variants); module-size guard included in full suite; all new non-test modules ≤ 11 KB. | verified (Phase 1 scope) |
| AC-10 / FR-10 (baseline portion) | Deterministic probe drives seeded battle, captures desktop and phone screenshots across FX beats, samples frame deltas, records baseline JSON; desktop-reduced cell captured. | `scripts/ui-regression/fx-evidence.ts` + `fx-evidence.test.ts`; baseline files below; zero console errors on every cell. | verified (Phase 1 scope; full element/ring/decal visual coverage lands in later phases) |
| NFR-4 / NFR-6 | Pure shader/helper logic deterministic and unit-testable with injected clocks; no textures; 16 KB client/harness caps hold. | Pure tests for primitives, modes, palette, cache key/ownership, clock; raw sizes: `primitives.ts` 3600 B, `clock.ts` 2904 B, `shaders.ts` 4909 B, `element-modes.ts` 5853 B, `material-factory.ts` 4834 B, `fx-evidence.ts` 11024 B. | verified |

## Evidence paths

- Baseline report: `.conductor/evidence/20261221-glsl-elemental-fx/baseline/frame-times.json`
- Desktop beats: `.conductor/evidence/20261221-glsl-elemental-fx/baseline/fx-desktop-launch.png`, `fx-desktop-flight.png`, `fx-desktop-impact.png`
- Phone beats: `.conductor/evidence/20261221-glsl-elemental-fx/baseline/fx-phone-launch.png`, `fx-phone-flight.png`, `fx-phone-impact.png`
- Reduced-motion cell: `.conductor/evidence/20261221-glsl-elemental-fx/baseline/fx-desktop-reduced-settled.png`

### Baseline frame-time metrics (150 frames per cell, SwiftShader WebGL, 0 console errors)

| Cell | Mean ms | p50 ms | p95 ms | Max ms | Console errors |
|---|---:|---:|---:|---:|---:|
| desktop (1280×800) | 122.995 | 116.70 | 150.00 | 200.00 | 0 |
| phone (393×852) | 42.887 | 49.90 | 50.10 | 50.10 | 0 |
| desktop-reduced (1280×800) | 108.996 | 116.60 | 116.70 | 133.40 | 0 |

## Deviations

- None. Only files within Touches were changed; the only other writes are the required evidence report and artifacts under `.conductor/evidence/`.

## Notes

- Phase 1 changes are foundation-only (new modules under `apps/client/src/fx/glsl/**` plus the probe); no existing rendering path is wired to the shaders yet, so the baseline captures the pre-change battle visuals.
- Commits: `9d2a4717` (T1 primitives/material cache + T2 element grammar), `f53e5a21` (T4 probe files — commit message was recorded as shader clock due to a concurrent git staging race; contents are the two `fx-evidence` files), `d85ec0dd` (T3 shader clock files). This report is committed separately after verification.
- `bun install --frozen-lockfile` was run once because the worktree had no `node_modules` (gitignored); no dependency files changed.
- Biome reported 25 pre-existing warnings in untouched files; no new lint or format findings.

## Primary verification

- Verified independently by the Conductor primary agent on 2026-12-21.
- Command: `bun run verify && bun run build`
- Exit code: 0
- Result: `bun run check` passed (1,973 files across 6 projects); full parallel suite 5605 pass, 2 skip, 0 fail (5607 tests across 507 files); Biome 0 errors, 25 pre-existing warnings; determinism gate OK (all 18 species + 5 props byte-identical); Vite production build succeeded (484 modules).
- Scope check: changed files are confined to `apps/client/src/fx/glsl/**`, `scripts/ui-regression/fx-evidence.{ts,test.ts}`, and this evidence file; no `conductor/**` state violations, no `.env*` changes, working tree clean.
