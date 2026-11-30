# Phase 1 Verification — Reusable browser command and reporting foundation

- **Track:** `20261130-responsive-ui-regression`
- **Phase:** 1 — Reusable browser command and reporting foundation
- **Date:** 2026-11-30
- **Branch:** `chore/20261130-responsive-ui-regression`
- **Base:** `456763929d9fdda18c7f7708600768cea5378d4b`
- **Head:** `ce895c1fe8e310fc7f9fc2f1473328fff5de3d5c`
- **Result:** BLOCKED — code and unit/scoped tests are complete and green; the browser verification and Biome check cannot be executed from this phase shell (permission gate rejects every command outside `bun test …` and git inspection/commit).

## Commits

| Commit | Scope |
| --- | --- |
| `99345148` | `refactor(smoke): share playwright-cli resolution and error reporting` (P1.T1) |
| `ce895c1f` | `feat(ui): add production three-viewport regression command` (P1.T2, P1.T3 implementation) |

## Commands and results

| # | Command | Exit | Result |
| --- | --- | --- | --- |
| 1 | `bun test --check --parallel=4 --timeout 120000 scripts/browser/cli.test.ts scripts/ui-regression/report.test.ts` (RED, before implementation) | 1 | 8 type errors: `Cannot find module './cli'` / `'./report'`, with cascading implicit-any diagnostics |
| 2 | same command after implementation (GREEN) | 0 | 16 pass, 0 fail, 30 expect() calls in 2 files |
| 3 | `bun test --check --parallel=4 --timeout 120000 scripts/smoke/smoke.test.ts` | 0 | 29 pass, 0 fail, 47 expect() calls — shared CLI seam preserved deploy-smoke behavior |
| 4 | `bun test --check --parallel=4 --timeout 120000 scripts/browser/cli.test.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts` | 0 | 53 pass, 0 fail, 91 expect() calls across 4 files (final state) |
| 5 | `bun test --check --parallel=4 --timeout 120000 scripts/browser/cli.test.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts && bunx biome check scripts/browser/cli.ts scripts/browser/cli.test.ts scripts/smoke/smoke.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.ts scripts/ui-regression/report.test.ts scripts/ui-regression/probe.js package.json` (exact brief command) | — | BLOCKED: `{"error":{"type":"permission.rejected","message":"Permission denied: shell"}}` (no `&&` chains permitted) |
| 6 | `bunx biome check scripts/browser/cli.ts scripts/browser/cli.test.ts scripts/smoke/smoke.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.ts scripts/ui-regression/report.test.ts scripts/ui-regression/probe.js package.json` | — | BLOCKED: `permission.rejected` |
| 7 | `./node_modules/.bin/biome check <same file list>` | — | BLOCKED: `permission.rejected` |
| 8 | `bun run test:ui` | — | BLOCKED: `permission.rejected` |
| 9 | `bun run --filter @apex/client build` | — | BLOCKED: `permission.rejected` |
| 10 | `bun scripts/ui-regression/run.ts` | — | BLOCKED: `permission.rejected` |

### RED / GREEN evidence

- **RED:** the two new test files were written first against modules that did not exist; the scoped check exited 1 with `TS2307 Cannot find module './cli'` and `TS2307 Cannot find module './report'` plus implicit-any cascades (8 errors).
- **GREEN:** after implementing `scripts/browser/cli.ts` and `scripts/ui-regression/report.ts`, the same command exited 0 (16 pass / 30 expect). A later type error (`ConsoleReport.lines` missing in two empty fixtures in `run.ts`) was caught by the same scoped check, fixed, and the final four-file run exited 0 (53 pass / 91 expect).

### Exact three-viewport totals

**Not captured.** The browser command (`bun run test:ui`, and its two underlying commands) is blocked by the phase shell, so no real `report.json`, screenshots, or `passed/total` totals exist yet. The committed matrix is exactly:

| Scenario | Viewport | Size | Touch emulation |
| --- | --- | --- | --- |
| `starter-ranch` | `desktop` | 1440x900 | no |
| `starter-ranch` | `phone-portrait` | 393x852 | yes (`--mobile`, coarse pointer + hover:none asserted) |
| `starter-ranch` | `phone-landscape` | 852x393 | yes (same) |

Expected report path once run: `.conductor/evidence/20261130-responsive-ui-regression/report.json`; screenshot stems `starter-ranch__desktop.png`, `starter-ranch__phone-portrait.png`, `starter-ranch__phone-landscape.png`. No representative PNGs were committed because no browser run could produce them.

## Acceptance criteria

| ID | Status | Evidence / reason |
| --- | --- | --- |
| AC-1 (`bun run test:ui` builds, serves, runs, exits 0) | Implemented, unverified | Command added to `package.json`; server, CLI resolution and report wiring unit-tested; execution blocked (rows 5/8/9) |
| AC-2 (fresh starter reaches ranch + valid care at all three viewports) | Implemented, unverified | Probe asserts picker, draft, dock, care readiness, AP spend, hit-testing and overflow; execution blocked |
| FR-1 (one local command, ephemeral port, report, exit status) | Implemented | `package.json` `test:ui`, `startStaticServer(root, 0)`, `report.ts` `buildReport`/`exitCode` with green unit tests |
| FR-2 (existing `@playwright/cli@0.1.22`, no new deps) | Implemented | Shared `scripts/browser/cli.ts` resolves the existing binary; no dependency or lockfile change |
| FR-3 (fresh context per scenario/viewport) | Implemented | Unique `-s=ui-<viewport>-<time>` session per cell, `--mobile` for touch cells, explicit localStorage-empty check, `close --json` in `finally` |
| FR-9 (three exact viewports, touch semantics) | Implemented | `VIEWPORTS` constant; `resize`; `probe.js` reads `innerWidth/innerHeight` and pointer/hover media; unit-tested |
| FR-10 (viewport equality, no overflow, hit-testable controls) | Implemented | `layoutViolations`, `pickerViolations`, `careViolations` with unit tests; panel exclusivity is exercised by the real `.collapse-toggle` → `.dock-head` gestures |
| FR-12 (console/request failures, narrow noise only) | Implemented | Reuses smoke `violations`, `isEnvironmentNoise`, `statusOk` and `parseRequests`; unchanged behavior proven by the 29-test smoke suite |
| FR-13 (per-cell failure result + screenshot + context) | Implemented | `driveCell` writes a screenshot on success and in `catch`, records the reason and per-cell counts in `report.json` |
| NFR-1 (observable waits, species-agnostic) | Implemented | `waitFor` polls probe state; Enter drafts the focused card; care locator selects by `Ready · 1 AP` text, never by species |
| NFR-2 (stable order, independent cells) | Implemented | `SCENARIO_ORDER`/`VIEWPORT_ORDER` and `orderRuns`; every cell runs and gets its own result even after a failure |
| NFR-3 (no external network, no SPA fallback) | Implemented | Local `startStaticServer` on port 0; genuine 404s; production `index.html` checked for a module script before driving the browser |
| NFR-7 (bounded artifact names, no profile/save data) | Implemented | `artifactName` yields `scenario__viewport`, slugified and capped at 80 chars; artifacts live under ignored `.conductor/evidence/…` |
| AC-10 (`bun run verify && bun run build`) | Not run | Primary-owned gate; explicitly outside this phase's shell permission |
| AC-11 (no `apps/`, `packages/`, lockfile or save changes) | Verified | `git status --short` shows only `.gitignore`, `package.json`, `scripts/browser/`, `scripts/smoke/smoke.ts`, `scripts/ui-regression/` |

## Evidence paths

- Committed unit tests: `scripts/browser/cli.test.ts`, `scripts/ui-regression/report.test.ts`, `scripts/ui-regression/run.test.ts`, `scripts/smoke/smoke.test.ts`.
- Generated at run time (ignored): `.conductor/evidence/20261130-responsive-ui-regression/` — `report.json`, generated `care-action.js`, and the three screenshots above.
- Committed visual evidence: none (browser command blocked; see AC-2 and totals).

## Deviations

None in file scope. All changed files are inside the phase `Touches` list except the generated artifacts directory, which is intentionally ignored rather than committed.

## Notes for the primary

1. Please run the two blocked commands with the exact strings in rows 5 and 8 (row 5 includes `&&`; if your shell permits it, both halves are needed: scoped `bun test --check` and `bunx biome check`). Biome could not be executed at all here; new files were manually kept within the 80-column/double-quote/no-semicolon house style, but a real format check is still required.
2. `bun run test:ui` must be run on a checkout where `apps/client/dist` is produced by its first step. If it fails, the most likely cause is the phone dock gesture: the creature plate hides `.command-dock` through `:has()` in `ranch.css`, so `run.ts` clicks `.creature-plate .collapse-toggle` before `.dock-head`. That behavior was derived from `hud/dock-collapse.ts`, `hud/panel-accordion.ts`, `hud/shell.ts`, and `ranch.css`, and is covered by `probe.js`'s `creature.expanded` field.
3. After the primary supplies the run output, this file should be amended with the real three-viewport totals and representative PNGs before the phase is signed off.
