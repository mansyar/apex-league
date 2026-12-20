# Integrated Verification — `20261221-ui-harness-structure`

- **Track:** `20261221-ui-harness-structure`
- **Branch:** `chore/20261221-ui-harness-structure`
- **Base:** `main` @ `620d5f3fce0cc1dd8e9022850c1067a0b8d447d3`
- **Last phase checkpoint:** `800fad16` (Phase 4 evidence commit)
- **Integrated verification head:** `6ab91019` (Phase 4 state commit)
- **Date:** 2026-12-21
- **Result:** pass

## Freshness Reuse Check

Command: `git diff --name-only 800fad16..HEAD -- . ":(exclude)conductor"`

Output: empty (exit 0). The only commits after the Phase 4 checkpoint are conductor state/plan metadata commits, so the final Phase 4 primary verification layers were executed on the exact code tree under test and are reused for integrated verification per the workflow reuse rule.

## Verification Layers

| Layer | Command | Exit | Result |
| --- | --- | ---: | --- |
| Static (typecheck) | `bun run check` (inside `bun run verify`) | 0 | No type errors in 1,948 files across 6 projects. |
| Static (lint) | `biome check` (inside `bun run verify`) | 0 | 0 errors / 25 pre-existing warnings across 1,240 files. |
| Unit / full test suite | `bun test --parallel --timeout 120000` (inside `bun run verify`) | 0 | 5,509 pass, 2 skip, 0 fail; 733,753 expect() calls across 499 files; includes `kit-tokens.test.ts`, `contrast.test.ts`, client/sim/voxel module-size guards, harness module-size guard, `css-size.test.ts`, and callout tests. |
| Determinism | `bun run gate:determinism` (inside `bun run verify`) | 0 | All 64 species triples + 5 props regenerate byte-identical. |
| Build | `bun run build` | 0 | Client production build succeeded: 484 modules, CSS `index-BmJaL5m2.css` 175.42 kB, JS `index-0mcRKvKI.js` 1,177.37 kB. |
| Visual / a11y full matrix | `bun run test:ui` | 0 | RESULT pass 15/15 cells across 5 scenarios × 3 viewports; a11y 15 cells / 1,206 pairs; 0 console errors, 0 failed requests, `overflow: false` in all cells. |

## Requirement Coverage

| Spec IDs | Coverage evidence |
| --- | --- |
| FR-1; NFR-1, NFR-2, NFR-3; AC-1 | Bounded `dismissCallout` in `scripts/ui-regression/callout.ts` with deterministic fake `PageLike` tests in `callout.test.ts`; `starter-ranch` PR cells and full matrix green. Evidence: `verification/phase-1.md`. |
| FR-2, FR-4; NFR-2, NFR-5; AC-2, AC-3 | Client/sim/harness TS guards at 16,384 B with boundary/negative controls, voxel at 24,576 B, tests + `vite-env.d.ts` exemptions; harness modules split under cap with APIs/CLI preserved. Evidence: `verification/phase-2.md`, cap inventory in `phase-4.md`. |
| FR-3; NFR-1, NFR-4, NFR-5; AC-2, AC-3, AC-4 | Client CSS guard at 16,384 B; oversized stylesheets split with ordered imports; `ui/tokens.css` untouched sole token source; cascade order corrected in `2d8348fd`; kit-tokens/contrast green; full matrix 15/15 with desktop/phone screenshots. Evidence: `verification/phase-3.md`, `verification/phase-4.md`. |
| FR-5; NFR-1, NFR-2; AC-4, AC-5 | `conductor/workflow.md`, `conductor/tech-stack.md`, `scripts/ui-regression/README.md` synced; full `verify && build && test:ui` passed with parity diff classification showing no gameplay/save/sim/voxel/server/dependency changes. Evidence: `verification/phase-4.md`. |

## Artifacts

- `.conductor/evidence/20261130-responsive-ui-regression/report.json` — `status: pass`, 15/15
- `.conductor/evidence/20261130-responsive-ui-regression/a11y.json` — 15 cells, 1,206 pairs
- `.conductor/evidence/20261130-responsive-ui-regression/*__*.png` — all 15 final cell screenshots
- `conductor/tracks/20261221-ui-harness-structure/verification/phase-{1,2,3,4}.md`

## Conclusion

All four phases are verified, the integrated tree passes static, unit, determinism, build, and full visual/a11y verification, and behavior parity is evidenced with no runtime/dependency changes. Integrated verification passes with no blockers.
