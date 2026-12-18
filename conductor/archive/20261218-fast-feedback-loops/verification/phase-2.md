# Phase 2 Verification — In-process Playwright UI harness core

- **Track:** 20261218-fast-feedback-loops
- **Phase:** 2
- **Date:** 2026-12-18
- **Branch:** `t3/fast-feedback-loops`
- **Base:** `8f6a520a29403c10fbd91672d78a02f04e563310`
- **Head:** `fa16b52d` (implementation commits; evidence committed after)

## Result

`verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Static | `bun run check` | 0 | One strict `bun check --no-script` over 6 referenced projects / 1,689 files. Internal time ~445 ms. |
| Harness unit | `bun test scripts/ui-regression` | 0 | 185 tests / 11 files, 185 pass, 0 fail, 1,063 expect() calls in 628 ms; no real browser required (injectable adapter + fake server/page). |
| Full gate | `bun run verify` | 0 | 5,105 tests / 470 files (5,104 pass, 1 skip, 0 fail) in 65.47 s; Biome checked 1,125 files (0 errors, 7 pre-existing warnings); determinism gate OK (all archetypes/stages + 5 props). |
| Build | `bun run build` | 0 | Vite built 449 modules into `dist/index.html`, CSS and JS bundles; build ~0.36 s. |
| Smoke | `bun run test:ui:smoke` | 0 | 3/3 cells pass: `starter-ranch/desktop` 4.9 s, `spar-arena/phone-portrait` 15.6 s, `ranch-accordion/phone-portrait` 22.5 s; a11y 3 cells / 138 pairs; `report.json` schema `ui-regression/v1`, `a11y.json` schema `ui-regression/a11y/v1`. |
| Smoke timing | `bun run test:ui:smoke` (stopwatch) | 0 | Wall-clock **25.0 s** including the client build and all 3 cells (5.1 s / 14.8 s / 23.8 s); a11y 3 cells / 138 pairs; final evidence artifacts overwritten by this passing run. |
| Phase verification | `bun run verify && bun run build && bun run test:ui:smoke` | 0 | Exact command ran end-to-end at `fa16b52d`: verify → build → smoke 3/3 pass. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-5 | UI regression uses local async Playwright and an in-process server with parallel isolated contexts and deterministic report order; source guards prove no synchronous CLI, `spawnSync`, or action files remain. | Root `package.json` devDependency `playwright ^1.64.1`; `scripts/ui-regression/browser.ts` dynamically imports local `playwright` (`chromium.launch({ headless: true })`) and wraps an injectable async browser/context/page adapter; `scripts/ui-regression/server.ts` serves the production build from an in-process `Bun.serve` loopback server (`127.0.0.1:0`) with async `stop()`; `run.ts` runs cells through a bounded worker pool (`UI_CONCURRENCY`, default 2, max 8), one isolated context per cell (`newContext({ viewport, hasTouch, isMobile })`), and writes results at matrix indexes so report/a11y order is deterministic regardless of completion order; `transport-guard.test.ts` scans non-test harness `.ts` files for `spawnSync`, `Bun.spawn`, `playwright-cli`, `@playwright/cli`, `run-code`, `--filename`, `../browser/cli`, and generated action/probe file symbols, and asserts no `.js` files remain; deploy smoke seam (`scripts/smoke/**`, `scripts/browser/cli.ts`) is asserted intact. | pass |
| AC-7 | All 15 UI cells, tiers, filters, `UI_FORCE_FAIL`, report/a11y schemas, evidence paths, and exit semantics are covered and pass. | 5 scenarios × 3 viewports = 15 cells in `SCENARIO_ORDER`/`VIEWPORT_ORDER`; `run.test.ts` covers matrix, `smoke`/`pr`/`mature` tiers, `UI_SCENARIO`/`UI_VIEWPORT` filters, intersections, force-fail parsing/application, and setup errors; `harness.test.ts` covers setup errors (exit 1 + 15 ordered failure cells + report/a11y written), missing browser guidance, missing module script/index, `UI_FORCE_FAIL` cell failure with evidence, bounded parallel deterministic ordering, and cleanup; `report.test.ts` / `a11y-report.test.ts` cover schemas/exit codes; smoke passed 3/3 with `report.json` (`ui-regression/v1`) and `a11y.json` (`ui-regression/a11y/v1`) written to the evidence directory. | pass |

## Evidence artifacts

Under `.conductor/evidence/20261130-responsive-ui-regression/` (gitignored):

- `report.json` — schema `ui-regression/v1`, `status: "pass"`, summary `{ total: 3, passed: 3, failed: 0 }`, ordered results `starter-ranch/desktop`, `ranch-accordion/phone-portrait`, `spar-arena/phone-portrait` with console/request/layout/touch fields and screenshot paths.
- `a11y.json` — schema `ui-regression/a11y/v1`, 3 cells / 138 contrast pairs, sorted skipped rules.
- `starter-ranch__desktop.png`
- `ranch-accordion__phone-portrait.png`
- `spar-arena__phone-portrait.png`
- `spar-setup__phone-portrait.png`
- `spar-bout__phone-portrait.png`

## Deviations

- `bun.lock` — outside the Phase 2 Touches list. Adding `"playwright": "^1.64.1"` to root `package.json` devDependencies (promoted from `packages/voxel`, no new runtime dependency) updated the root workspace `devDependencies` entry in `bun.lock` by one line via `bun install --offline`. No other lockfile changes.

## Notes

- Playwright Chromium was already present in the local Playwright cache for the repo Playwright version (1.64.1, chromium revision 1248 under `%LOCALAPPDATA%\ms-playwright`), so no browser download/install was needed.
- Added a bounded `settleAnimations()` wait before a11y sampling and before the final gather/screenshot in `driveCell`. Without it the faster in-process harness occasionally sampled `.command-dock` text mid `settle-up` fade (ancestor opacity folded into contrast), producing spurious contrast failures (e.g. 2.95–3.98:1); the wait observes finite `document.getAnimations()` entries up to 5 s and ignores infinite pulses. Assertions and thresholds are unchanged.
- No fixture seeding or mature-ranch scenario semantics were changed (Phase 3 scope); game behavior, UI layouts, and save schema were untouched.
- `scripts/smoke/**` and `scripts/browser/cli.ts` were not modified; deploy smoke tests remain green in the full suite.
- Biome exits 0 with 7 pre-existing warnings (unchanged from Phase 1); `scripts/ui-regression` itself checks clean.
- Evidence artifacts are produced under `.conductor/evidence/` (gitignored); the only tracked evidence is this file.
