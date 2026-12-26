# Phase 1 Verification — Align deploy smoke probe with Espresso Trailkeeper HUD & add regression tests

- **Track:** `20261226-deploy-smoke-hud-selectors` — Fix stale `.hud-stack` selector breaking the production Deploy smoke check
- **Phase:** 1 — Align deploy smoke probe with Espresso Trailkeeper HUD & add regression tests
- **Date:** 2026-12-26
- **Branch:** `fix/20261226-deploy-smoke-hud-selectors`
- **Base commit:** `c8c187d89366a4958f8041607f791a01500cf9a3`
- **Head commit (code):** `d5ec029e` (`1884e800` for `P1.T1`, `d5ec029e` for `P1.T2`)
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| setup | `bun install --frozen-lockfile` | 0 | Installed 83 packages in 3.75s (fresh worktree had no `node_modules`). |
| unit (TDD red) | `bun test scripts/smoke/smoke.test.ts` (before fixing `probe.js` and `smoke.ts`) | 1 | 33 pass, 8 fail across 41 tests; all 7 new `probe.js` / selector-drift tests and the updated violation-copy assertion failed against the old `.hud-stack` probe and message. |
| unit + static (targeted) | `bun test scripts/smoke/smoke.test.ts && bun run lint -- scripts/smoke/probe.js scripts/smoke/smoke.ts scripts/smoke/smoke.test.ts && bun run check` | 0 | 41 pass / 0 fail (74 expects); Biome checked 3 files with 0 errors; `bun check --no-script` found 0 type errors in 2,147 files across 6 projects. |
| phase gate (`static` + `unit` + `determinism` + `build`) | `bun test scripts/smoke/smoke.test.ts && bun run verify && bun run build` | 0 | `smoke.test.ts`: 41 pass / 0 fail (132.00ms); `check`: 0 type errors in 2,147 files (1,293.38ms); full `bun test --parallel --timeout 120000`: 6,076 pass / 0 fail across 566 files (6,078 total, 146.99s); `biome check`: 1,368 files checked, 0 issues (1,844ms); `gate:determinism`: all seed-42 creature GLBs and 5 props byte-identical; `@apex/client build`: built in 1.51s. |
| visual / live local smoke | `scripts/smoke/serve.ts --port 4173` (child process) + `bun scripts/smoke/smoke.ts --url http://127.0.0.1:4173` | 0 | `playwright-cli.exe` drove a fresh context against `apps/client/dist`: `boot ok · title "Apex League" · canvas 1280x720 · hud 100 nodes`, `console messages 0 · errors 0 · warnings 0`, `requests 7 · failed 0 · assets woff2=2 js=2 css=1 ogg=1`, `RESULT pass` (15s). Server stopped cleanly in `finally`. |

## TDD Red Evidence (against old `scripts/smoke/probe.js` and `scripts/smoke/smoke.ts`)

Running `bun test scripts/smoke/smoke.test.ts` immediately after editing `scripts/smoke/smoke.test.ts` (before editing `scripts/smoke/probe.js` or `scripts/smoke/smoke.ts`) exited `1` with `33 pass, 8 fail`:

1. `a HUD with no visible nodes fails` — received `"no HUD element rendered inside .hud-stack"`
2. `remains a single bare async expression with Biome format-ignore` — `.hud-stack` still present in `probe.js`
3. `detects the Espresso ranch shell and counts visible descendants` — expected `hudStack: true`, received `false`
4. `returns hudStack false when .compass-ribbon is missing` — expected `hudNodes: 2`, received `0`
5. `returns hudStack false when .hud-rail is missing` — expected `hudNodes: 2`, received `0`
6. `rejects a legacy .hud-stack-only DOM` — expected `hudStack: false`, received `true`
7. `deduplicates overlapping shell roots and excludes hidden elements` — expected `hudStack: true`, received `false`
8. `every HUD selector referenced by probe.js exists in apps/client/src/` — `selector .hud-stack missing from apps/client/src/`

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `scripts/smoke/probe.js` evaluates cleanly on an Espresso ranch DOM with `hudStack: true` and deduplicated `hudNodes > 0`, and returns `hudStack: false` when `.compass-ribbon` or `.hud-rail` is absent. | `scripts/smoke/probe.js` (`1884e800`) matches `scripts/ui-regression/probe.ts` identically (`Set`-based deduplication across `.hud-identity, .hud-day-meter, .hud-rail, .compass-wrap`; readiness check `.compass-ribbon` && `.hud-rail`); 5 `probe.js` evaluation tests in `scripts/smoke/smoke.test.ts` (`d5ec029e`) pass, plus live local smoke reported `hud 100 nodes`. | pass |
| AC-2 | Violation text for `!probe.hudStack \|\| probe.hudNodes === 0` no longer mentions `.hud-stack`, and `scripts/smoke/smoke.test.ts` asserts the new message. | `scripts/smoke/smoke.ts` now emits `"no Espresso ranch HUD rendered (.compass-ribbon + .hud-rail with visible nodes in .hud-identity, .hud-day-meter, .hud-rail, .compass-wrap)"`; `scripts/smoke/smoke.test.ts` asserts that exact string (`d5ec029e`). | pass |
| AC-3 | New regression tests fail against the old `probe.js`, pass after the fix, and verify the probe's HUD selectors exist in `apps/client/src/`. | TDD red run failed 8/41 tests against the old `probe.js`/`smoke.ts`; after fixes, 41/41 pass including the dynamic `querySelector(All)` selector-presence check against non-test `apps/client/src/**/*.{ts,css,html}`. | pass |
| AC-4 | `bun run verify && bun run build` succeeds; `scripts/smoke/probe.js` remains a bare async expression; local smoke run against `apps/client/dist` via `scripts/smoke/serve.ts` passes if `playwright-cli` is installed locally. | Exact phase command exited `0`; Biome check passed with `biome-ignore format` preserved and bare expression test verifies `async (page) =>` with no leading semicolon; local `playwright-cli.exe` smoke run exited `0` with `RESULT pass`, 0 console errors/warnings, and 0 failed requests. | pass |

## Evidence Paths

- `conductor/tracks/20261226-deploy-smoke-hud-selectors/verification/phase-1.md` (this report)
- `scripts/smoke/probe.js` (`1884e800`)
- `scripts/smoke/smoke.ts` (`d5ec029e`)
- `scripts/smoke/smoke.test.ts` (`d5ec029e`)

## Deviations

- None. Only the three files in `Touches` (`scripts/smoke/probe.js`, `scripts/smoke/smoke.ts`, `scripts/smoke/smoke.test.ts`) were modified.

## Notes

- All five Espresso HUD classes referenced by `scripts/smoke/probe.js` exist in non-test `apps/client/src/` files (`compass-ribbon`: 3 files, `hud-rail`: 6 files, `hud-identity`: 5 files, `hud-day-meter`: 5 files, `compass-wrap`: 5 files); `hud-stack` has 0 hits in `apps/client/src/` and 0 remaining hits in `scripts/`.
- First attempt at the local smoke run imported `startStaticServer` into the same Bun process as `smoke.main()`, which deadlocked because `callCli` uses `Bun.spawnSync` and blocked the event loop serving HTTP. Re-running with `scripts/smoke/serve.ts --port 4173` in a separate child process (killed in `finally`) passed cleanly in 15s.
- Post-merge `Deploy` workflow on `main` will provide live production confirmation against `https://apex-league.pages.dev`.
- No `apps/client/**`, `scripts/ui-regression/**`, or `.github/workflows/deploy.yml` files were modified, and no new dependencies were added.

## Primary verification

- **Checkpoint:** `bcb6078e` (squashed from `1884e800`, `d5ec029e`, `093f03d0`)
- **Command:** `bun test scripts/smoke/smoke.test.ts && bun run verify && bun run build`
- **Exit code:** `0`
- **Result:** `verified`
- **Summary:**
  - `bun test scripts/smoke/smoke.test.ts`: 41 pass, 0 fail (74 expects, 85.00ms).
  - `bun run check`: 0 type errors in 2,147 files across 6 projects (1,334.10ms).
  - `bun test --parallel --timeout 120000`: 6,076 pass, 0 fail across 566 files (6,078 total, 140.66s).
  - `biome check`: 1,368 files checked, 0 issues (1,750ms).
  - `bun run gate:determinism`: all seed-42 creature GLBs and 5 props regenerated byte-identical.
  - `bun run build`: `@apex/client build` succeeded in 741ms.
  - Phase guard verified clean working tree, 0 state/secret violations, 0 files outside `Touches`, and `can_squash: true`.
