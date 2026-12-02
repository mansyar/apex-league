# Phase 1 Verification — Reusable browser command and reporting foundation

- **Track:** `20261130-responsive-ui-regression`
- **Phase:** 1 — Reusable browser command and reporting foundation
- **Date:** 2026-11-30
- **Branch:** `chore/20261130-responsive-ui-regression`
- **Base:** `456763929d9fdda18c7f7708600768cea5378d4b`
- **Head:** `ca5221395d3d13187439dff711e22d10ebdcadfb`
- **Result:** verified

## Commits

| Commit | Scope |
| --- | --- |
| `99345148` | `refactor(smoke): share playwright-cli resolution and error reporting` (P1.T1) |
| `ce895c1f` | `feat(ui): add production three-viewport regression command` (P1.T2, P1.T3 implementation) |
| `ac1cc9d6` | Phase 1 initial evidence |
| `ca522139` | `fix(ui): keep production server responsive during browser run` (primary corrective pass) |

## Commands and results

| # | Command | Exit | Result |
| --- | --- | --- | --- |
| 1 | `bun test --check --parallel=4 --timeout 120000 scripts/browser/cli.test.ts scripts/ui-regression/report.test.ts` (RED, before implementation) | 1 | 8 type errors: missing `./cli` and `./report` modules with cascading implicit-any diagnostics |
| 2 | same command after implementation (GREEN) | 0 | 16 pass, 0 fail, 30 expect() calls in 2 files |
| 3 | `bun test --check --parallel=4 --timeout 120000 scripts/smoke/smoke.test.ts` | 0 | 29 pass, 0 fail, 47 expect() calls — shared CLI seam preserved deploy-smoke behavior |
| 4 | initial four-file scoped command | 0 | 53 pass, 0 fail, 91 expect() calls across 4 files |
| 5 | `bun test --check scripts/ui-regression/run.test.ts` before child-server fix (RED) | 1 | `TS2307 Cannot find module './server'` from the added server-banner regression tests |
| 6 | final exact four-file scoped command | 0 | 55 pass, 0 fail, 93 expect() calls |
| 7 | `bunx biome check scripts/browser/cli.ts scripts/browser/cli.test.ts scripts/smoke/smoke.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.ts scripts/ui-regression/report.test.ts scripts/ui-regression/probe.js scripts/ui-regression/server.ts package.json` | 0 | Checked 11 files; no fixes applied |
| 8 | `bun run test:ui` | 0 | `ui: RESULT pass 3/3`; report contains three passing cells and zero failures |
| 9 | `bun run verify && bun run build` | 0 | 4767 pass, 1 skip, 0 fail; 685742 expect() calls; 4768 tests across 451 files; Biome checked 1078 files clean; determinism green; build exit 0 |

The initial browser run exposed a harness deadlock. The UI runner hosted the static server in the same Bun process while making synchronous Playwright CLI calls, so the event loop could not answer Chromium's `GET /`; the first `open` timed out after 60 seconds. The primary added RED-first server-banner tests, moved serving into `scripts/ui-regression/server.ts` as a child process, and re-ran the real command successfully. No retry loop or browser workaround was used.

## Exact three-viewport totals

| Scenario | Viewport | Size | Touch emulation | Pass | Console errors / warnings | Failed requests | Horizontal overflow |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `starter-ranch` | desktop | 1440x900 | no | yes | 0 / 0 | 0 / 6 | no |
| `starter-ranch` | phone-portrait | 393x852 | yes | yes | 0 / 0 | 0 / 6 | no |
| `starter-ranch` | phone-landscape | 852x393 | yes | yes | 0 / 0 | 0 / 6 | no |

Generated report: `.conductor/evidence/20261130-responsive-ui-regression/report.json`.

## Acceptance criteria

| ID | Status | Evidence / reason |
| --- | --- | --- |
| AC-1 (`bun run test:ui` builds, serves, runs, exits 0) | covered | Production build and command exit 0; report summary `3/3`; child static server avoids the event-loop deadlock |
| AC-2 (fresh starter reaches ranch + valid care at all three viewports) | covered | Real visible draft picker, Enter draft, real dock/care gestures, AP decrease, and three passing report cells |
| FR-1 (one local command, ephemeral port, report, exit status) | covered | `package.json` `test:ui`; `startBuildServer(root, 0)`; `buildReport`/`exitCode` tests and live report |
| FR-2 (existing `@playwright/cli@0.1.22`, no new deps) | covered | Shared `scripts/browser/cli.ts`; no dependency or lockfile change |
| FR-3 (fresh context per scenario/viewport) | covered | Unique session per cell, `--mobile` for phone cells, empty-localStorage assertion, explicit close in `finally` |
| FR-4 (real starter flow) | covered | `probe.js` and `run.ts` use the visible picker and focused card; no tracked save or app-state injection |
| FR-9 (three exact viewports, touch semantics) | covered | `VIEWPORTS`; live widths/heights and phone `pointer:coarse`/`hover:none` assertions |
| FR-10 (viewport equality, overflow, hit-testable controls) | covered | `layoutViolations`, `pickerViolations`, `careViolations`; live care and starter hit tests |
| FR-12 (console/request failures, narrow noise only) | covered | Reuses smoke `violations`, `isEnvironmentNoise`, `statusOk`, `parseRequests`; 29 smoke tests remain green |
| FR-13 (per-cell failure result + screenshot + context) | covered | `driveCell` writes a screenshot on success and failure, records reasons/counts; `report.test.ts` pins failure ordering and bounded names |
| NFR-1 (observable waits, species-agnostic) | covered | Polling `waitFor`; focused first starter; care chosen from live `Ready · 1 AP` state |
| NFR-2 (stable order, independent cells) | covered | `SCENARIO_ORDER`/`VIEWPORT_ORDER` and `orderRuns`; every cell runs independently |
| NFR-3 (no external network, no SPA fallback) | covered | Loopback child server over production `dist`; real 404s; module-script index check |
| NFR-7 (bounded artifacts, no profile/save data) | covered | `artifactName` caps/slugifies; ignored evidence directory; fresh browser sessions |
| AC-10 (`bun run verify && bun run build`) | covered | Primary gate exit 0 with totals above |
| AC-11 (no `apps/`, `packages/`, lockfile or save changes) | covered | Diff audit from phase base contains only `.gitignore`, `package.json`, smoke/browser/UI scripts, and phase evidence |

## Evidence paths

- Committed visual evidence:
  - `conductor/tracks/20261130-responsive-ui-regression/verification/phase-1-desktop.png`
  - `conductor/tracks/20261130-responsive-ui-regression/verification/phase-1-phone-portrait.png`
  - `conductor/tracks/20261130-responsive-ui-regression/verification/phase-1-phone-landscape.png`
- Runtime report and screenshots (ignored): `.conductor/evidence/20261130-responsive-ui-regression/`
- Primary gate log (ignored): `.conductor/evidence/20261130-responsive-ui-regression/phase-1-primary-verify.log`

## Primary verification

The primary independently reproduced the final scoped tests, Biome check, real three-viewport command, and full acceptance gate. The three screenshots were reviewed: starter/draft chrome is expected at this stage, all cells show a readable ranch HUD with the key controls in frame, and no crop or horizontal overflow is visible. The full build warning remains the pre-existing chunk-size advisory only.

## Deviations

- Added `scripts/ui-regression/server.ts` to Phase 1 scope after the same-process server deadlock. This is the smallest fix and reuses the existing `scripts/smoke/serve.ts` without introducing a server framework.
- Mechanical primary fixes removed Biome import/format findings and normalized `.gitignore` trailing whitespace.
- Task commits were retained rather than squash-reset because the explicit goal forbids `git reset`; `ca522139` is the accepted checkpoint.
