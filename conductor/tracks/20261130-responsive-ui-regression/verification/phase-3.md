# Phase 3 verification — spar arena and the controlled failure fixture

Branch: `chore/20261130-responsive-ui-regression`
Brief base: `63a49b63` (the branch head was already `c330b283` when this phase
started; no reset or rebase was performed)
Scope: Phase 3 of `conductor/tracks/20261130-responsive-ui-regression/plan.md`
Status: **partial** — the pure harness is implemented and its scoped checks
pass; no browser cell was run and Biome was denied by the tool sandbox. The
primary owns the production matrix and the final lint.

## What changed

- `scripts/ui-regression/spar.ts` — `SparObservation` contract, pure
  `setupViolations` / `armViolations` / `arenaViolations` / `exitViolations` /
  `returnViolations` decisions, and five generated action sources
  (`spar-arm`, `spar-rule`, `spar-start`, `spar-speed`, `spar-exit`) written
  to `.conductor/evidence/20261130-responsive-ui-regression/`.
- `scripts/ui-regression/spar.test.ts` — pure tests for the action names,
  generated-source shape (real selectors, callout dismissal, no
  `waitForTimeout`, under 12,000 characters), the setup modal/footer, the
  tactic+note arming, the arena HUD fit and the real exit back to the ranch.
- `scripts/ui-regression/spar-probe.js` — page observations for the overlay,
  sticky footer summary, tactic/rule `.on` state, HUD plates, the in-battle
  exit, callouts, overflow and viewport.
- `scripts/ui-regression/report.ts` — `SCENARIO_ORDER` is now the five
  scenarios, with `spar-arena` last.
- `scripts/ui-regression/run.ts` — `spar-arena` flow, the spar probe and
  action-file wiring, plus `parseForceFail` / `applyForcedFailure` /
  `FORCED_VIOLATION` and the `UI_FORCE_FAIL` integration in `main()`.
- `scripts/ui-regression/run.test.ts` — fixture tests: selector parsing,
  matching-cell selection, unchanged neighbours, and a report that is
  `fail`, exits 1, keeps the forced violation text and the cell's
  `spar-arena__phone-portrait.png` screenshot name.

No application source, CSS, simulation, save data, lockfile or Conductor
state file was touched.

## Scenario as implemented

1. Fresh session, empty-storage assertion, starter drafted with the existing
   focused-card `Enter` flow, callouts dismissed.
2. `.spar-button` is opened through the existing `open-spar` action, which
   opens the closed More panel on phones first.
3. `.spar-overlay` / `.spar-panel` must be open with an accessible label,
   `aria-modal`, focus inside the panel, and a visible, hit-testable,
   in-bounds `.spar-start` in the sticky `.spar-start-footer` whose summary
   names the single armed `.spar-tactic`.
4. `spar-arm` taps the first visible tactic that is not `.on` (the default
   `Press` is pre-armed), scrolling it to the middle of the scrollport so the
   sticky footer cannot sit over it; `spar-rule` taps the first visible rule
   that is not `No note`. The footer must then name both, and the summary must
   have changed.
5. `spar-start` clicks the real `.spar-start`; the arena is awaited as
   `#app.app-in-arena` plus `.battle-hud`.
6. The arena check requires both `.battle-plate` plates visible and inside the
   viewport, a sized HUD, and no horizontal page scroll.
7. `spar-speed` taps the visible `.spar-fast` pill (paced runs only); the
   harness waits for the verdict, then `exitViolations` requires the real
   `.spar-close` ("Back to the ranch") to be visible, hit-testable and in
   bounds before `spar-exit` clicks it.
8. The ranch must come back with `#app` lacking `app-in-arena`, the overlay
   closed and `.hud-stack` visible; callouts are dismissed again and the
   existing console/request/overflow checks run on the final gather.

The per-cell screenshot is taken by the existing `shoot()` after the flow, so
the committed-style still for this scenario is the returned ranch, not the
arena.

## Controlled failure fixture

`UI_FORCE_FAIL="<scenario>/<viewport>"` is parsed by `parseForceFail` (exactly
two non-empty segments, trimmed; anything else is ignored). `main()` applies
it to the matching `RunResult` after `driveCell` has already written that
cell's screenshot: the result keeps its counters and screenshot, gains
`pass: false` and the single violation `forced failure for evidence`. The
report therefore lists the cell under `failures` with that text and
`exitCode(report)` is `1`. The env is only read, never set, by the harness; a
normal run without it is unaffected.

## Commands actually run

1. Scoped tests + type-check — **passed**:

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/browser/cli.test.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/spar.test.ts
bun test v1.4.4 (38afee6c8) 4x PARALLEL

scripts\smoke\smoke.test.ts:
smoke: RESULT fail (the check could not complete)
smoke: not an http(s) URL: file:///tmp/x
{"smoke":"fail","target":null,"reason":"not an http(s) URL: file:///tmp/x"}

 106 pass
 0 fail
 445 expect() calls
Ran 106 tests across 6 files. [190.00ms]
```

(The two `smoke:` lines are the smoke suite's own expected output for its
negative case, not a failing test.)

2. Biome — **not executed**, the shell denied the command:

```text
$ bunx biome check scripts/browser/cli.ts scripts/browser/cli.test.ts scripts/smoke/smoke.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.ts scripts/ui-regression/report.test.ts scripts/ui-regression/probe.js scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/ranch-probe.js scripts/ui-regression/spar.ts scripts/ui-regression/spar.test.ts scripts/ui-regression/spar-probe.js
Permission denied: shell
```

No substitute lint command was run. Formatting was kept conventional by hand;
`biome check --write` and the recheck remain with the primary.

3. Browser matrix — **not executed**. No `UI_SCENARIO=spar-arena` cell, no
   forced-failure run and no full matrix were run in this phase, so no cell
   totals, timings, console/request counts or screenshots are claimed here.

## TDD record

`spar.test.ts` and `run.test.ts` were authored before the `run.ts` wiring and
the first executed run of the scoped command was the GREEN run above. A RED
log was not captured: the pure modules already existed when the command was
first run, so no failing output is claimed.

## Left for primary

- Run the full 15-cell production matrix (`bun run test:ui`) and record
  totals/timings; in particular the first real execution of `spar-arena` at
  desktop, phone-portrait and phone-landscape, including the paced bout
  duration against the 90 s wait.
- Prove the fixture end to end, for example
  `UI_SCENARIO=spar-arena UI_VIEWPORT=phone-portrait UI_FORCE_FAIL="spar-arena/phone-portrait" bun run test:ui`
  and confirm nonzero exit, the `forced failure for evidence` text in
  `report.json`, and the `spar-arena__phone-portrait.png` still.
- Run `bunx biome check` with the exact command above (or
  `biome check --write` first) and commit any mechanical formatting.
- Measure NFR-4 for the now-larger matrix; the 15-cell runtime is not measured
  here.
- Commit representative arena/ranch stills if the review needs them.

## Deviations

- `scripts/ui-regression/ranch.test.ts` was edited outside the phase's
  `Touches`: it pins `SCENARIO_ORDER` to the four old names, and the fifth
  scenario would otherwise fail that test. The change is the minimal
  expected-array update plus the test name.
- The code for P3.T1 and P3.T3 landed in one commit
  (`96dfc55c`): both concerns edit `run.ts` and the same test file, and the
  agent may not stage partial files or reset the worktree.
