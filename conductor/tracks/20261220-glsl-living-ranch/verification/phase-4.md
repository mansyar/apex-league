# Phase 4 verification - Integrated Evidence and Documentation Sync

- **Track:** `20261220-glsl-living-ranch` - Elevate the ranch with a GLSL sky, moss ground detail, instanced grass wind, and pollen motes
- **Phase:** 4 - Integrated Evidence and Documentation Sync (primary-executed)
- **Date:** 2026-12-20
- **Branch:** `feat/20261220-glsl-living-ranch`
- **Base commit:** `264aa3ecf572f23f6d39fbfb2fc52b49214396ea` (Phase 3 verified state)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Targeted safeguards | `bun test apps/client/src/atmosphere/` | 0 | 77 pass, 0 fail across 8 files (incl. new `integration.test.ts`, 7 tests) |
| Typecheck | `bun run check` | 0 | No type errors in 1,897 files across 6 projects |
| Lint (atmosphere) | `bunx biome check apps/client/src/atmosphere/` | 0 | Clean (format + import order + non-null assertions fixed) |
| Full verify | `bun run verify` | 0 | Types + 5,456 tests pass / 2 skip / 0 fail (493 files) + biome check + determinism gate OK (all sprite/golem/wing/prop regenerations byte-identical) |
| Build | `bun run build` | 0 | Production client built |
| UI smoke | `bun run test:ui:smoke` | 0 | 3/3 cells pass; a11y 3 cells / 138 pairs |
| Evidence capture | `bun run build` then `bun scripts/ui-regression/atmosphere-evidence.ts --out .conductor/evidence/phase-4/after` | 0 | Desktop 1280x800 + phone 393x852 screenshots; 150-frame samples; WebGL present; 0 console errors in both cells |

## Acceptance

| ID | Requirement | Evidence | Status |
|---|---|---|---|
| AC-8 | Final desktop + phone (393px) screenshots show the bold ranch atmosphere with creature/UI intact and a clean console | `.conductor/evidence/phase-4/after/ranch-desktop.png` + `ranch-phone.png`: bold violet/rose sky over ember horizon, lush grass ring framing a clear central clearing, creature grounded (shadow + blob) and readable, pollen specks subtle in the air, HUD unchanged; probe reports 0 console errors on both cells. Primary inspected both stills directly (phone capture confirms the composition reads at 393px). | pass |
| AC-9 | Before/after frame-time evidence recorded with no hard CI timing threshold; densities identical on both viewports | Baseline (Phase 1, pre-change, SwiftShader): recorded in `verification/phase-1.md`. Phase 4 (final): desktop mean 107.00 ms / p50 100.00 / p95 116.70 / max 116.80; phone mean 57.66 / p50 50.10 / p95 66.70 / max 66.80 (150 frames each, software raster). Counts are fixed exported constants (`GRASS_COUNT = 3200`, `POLLEN_COUNT = 900`) with source-scan tests forbidding viewport/DPR branching — identical density on phone and desktop by construction. No timing assertion exists in CI (grep-verified pattern from Phase 3 stands; the probe only records numbers). | pass |
| FR-10 | Integrated safeguards: arena never shows ranch atmosphere; UI/arena/element/creature contracts unchanged | New `apps/client/src/atmosphere/integration.test.ts` pins cross-module invariants: horizon chain `RANCH_SKY === ATMOSPHERE_HORIZON === GROUND_HORIZON`; ranch sun light position === sky sun-glow direction (`SUN_POSITION`); grass/pollen/grounding all hide at the same `RANCH_BLEND_HIDE_THRESHOLD`; one frozen controller time freezes sky+grass+pollen uniforms bit-identically (and non-finite time never poisons any uniform — this test caught and fixed a missing finite guard in `setSkyTime`); grounding tracks pet XZ and grows with footprint. Arena/UI behavior re-proven live by the smoke tier (`spar-arena/phone-portrait` pass). | pass |
| FR-11 | Integrated regression coverage + final screenshots + frame-time evidence | This file; `bun run verify` exit 0 on the final tree (5,456 tests). The verify run also surfaced and fixed pre-existing strict-type/biome debt in the Phase 1–3 atmosphere tests (11 `bun run check` errors + biome format/import/non-null findings) — `bun test` alone never typechecked them, so the full gate had been red since Phase 1; it is green now. Pre-existing biome *warnings* in untouched files (`battleUI.test.ts` unused var, `scripts/deploy/workflow.test.ts` template-curly) remain warnings on base `e000c50c` too (byte-identical files) and do not fail the gate. | pass |
| FR-12 | Docs synced: shader modules, palette/atmosphere, creature-lighting impact, full-density/future-performance note | `conductor/tech-stack.md` Scene module layout: new `atmosphere/` module sentence + dated 2026-12-20 entry (bold sky, moss ground + grounding blob, retuned rig with creature vertex colors/AO unchanged and `NoToneMapping` kept, fixed full-density counts with no viewport branching, SwiftShader numbers as evidence-only, future-perf-on-hardware note). `README.md`: ranch paragraph rewritten to describe the living atmosphere. `conductor/product-guidelines.md` contains no sky/ground/lighting text to sync (grep-verified); `conductor/workflow.md` describes generic harness tiers (the atmosphere probe is a track-local evidence script, not a tier) — no change needed. | pass |

## Evidence artifacts

- `.conductor/evidence/phase-4/after/ranch-desktop.png` (1280x800), `ranch-phone.png` (393x852), `frame-times.json` — final integrated captures, 0 console errors.
- Before/after frame-time series: Phase 1 baseline → Phase 2 → Phase 3 → Phase 4, each under the same SwiftShader harness (means: desktop ~65.77 ms pre-grass → 105.33 ms → 107.00 ms; phone 25.00 ms → 57.33 ms → 57.66 ms). All numbers are software-raster CPU costs, not GPU evidence; recorded per the approved direction with no CI gate.

## Deviations

- Phase 4 was executed entirely by the primary (per plan: T2/T3 primary-executed; T1 safeguards also primary-written as one compact integration test rather than a delegated round-trip).
- `apps/client/src/atmosphere/sky.ts` — added the missing finite-time guard to `setSkyTime` (grass/pollen setters already had it), found by the new integration test.
- Biome mechanical fixes (format/import-order/non-null→optional-chaining) applied to track files only: `scene.ts`, `scene-setup.ts`, `atmosphere/{sky,ground,grass,pollen}{,.test}.ts`, `scripts/ui-regression/atmosphere-evidence{,.test}.ts`. No behavior change; full verify re-run green afterward.
- No doc changes to `product-guidelines.md` / `workflow.md` (nothing stale to sync — see FR-12 row).

## Primary verification

Executed by the primary in this session (no delegate for Phase 4):

- Wrote `integration.test.ts` (7 tests), ran it: 2 failures found on first run — float-equality in my own sun-direction assertion (fixed with `toBeCloseTo`) and `setSkyTime(NaN)` poisoning the sky uniform (real bug, fixed in `sky.ts`). Re-run: 39/39 pass across the four atmosphere suites touched.
- `bun run verify` first failed at `bun run check` with 11 strict errors in the Phase 1/2 test files (pre-existing since Phase 1; phase verifications used `bunx tsc -p apps/client` which does not surface them). Fixed with optional chaining (biome-preferred), re-ran: types clean, 5,456 tests pass, biome then failed on 4 track-introduced format/import errors (`scene.ts`, `scene-setup.ts`, atmosphere-evidence probe) — fixed mechanically; confirmed the remaining biome findings are pre-existing warnings in byte-identical-to-base files. Final `bun run verify` exit 0 including the determinism gate.
- Captured final evidence (build + probe), inspected desktop and phone stills directly: full ranch composition intact on both viewports, UI unchanged, 0 console errors.
- Doc sync applied to `README.md` + `conductor/tech-stack.md` (see FR-12 row).
- Result: 2026-12-20, `CONDUCTOR_PROGRESS gate=phase-4 status=verified evidence=conductor/tracks/20261220-glsl-living-ranch/verification/phase-4.md next=integrated-verification`.
