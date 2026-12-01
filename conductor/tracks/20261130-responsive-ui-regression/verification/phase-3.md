# Phase 3 verification — spar arena and the complete interaction matrix

Branch: `chore/20261130-responsive-ui-regression`
Scope: Phase 3 of `conductor/tracks/20261130-responsive-ui-regression/plan.md`
Status: **verified** — the spar-to-arena scenario runs at all three reference
viewports, the full 15-cell matrix passes, and the controlled failure fixture
produces a real failing report. The history below keeps the subagent's
"partial" state as the starting point of this phase.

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
  exit, callouts, overflow and viewport. `ranchHudVisible` reads the
  `.creature-plate`, because `.hud-stack` is `display: contents` on desktop and
  in short landscape and therefore reports a 0×0 box there.
- `scripts/ui-regression/report.ts` — `SCENARIO_ORDER` is now the five
  scenarios, with `spar-arena` last.
- `scripts/ui-regression/run.ts` — `spar-arena` flow, the spar probe and
  action-file wiring, plus `parseForceFail` / `applyForcedFailure` /
  `FORCED_VIOLATION` and the `UI_FORCE_FAIL` integration in `main()`. The cell
  also captures mid-flow stills (`spar-setup__*`, `spar-bout__*`) through a
  small `shot()` helper, so evidence shows the screen under test and not only
  where the cell finished.
- `scripts/ui-regression/run.test.ts` — fixture tests: selector parsing,
  matching-cell selection, unchanged neighbours, and a report that is `fail`,
  exits 1, keeps the forced violation text and the cell's
  `spar-arena__phone-portrait.png` screenshot name.

No application source, CSS, simulation, save data, lockfile or Conductor state
file was touched.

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
   closed and the creature plate visible; callouts are dismissed again and the
   existing console/request/overflow checks run on the final gather.

## Controlled failure fixture

`UI_FORCE_FAIL="<scenario>/<viewport>"` is parsed by `parseForceFail` (exactly
two non-empty segments, trimmed; anything else is ignored). `main()` applies
it to the matching `RunResult` after `driveCell` has already written that
cell's screenshot: the result keeps its counters and screenshot, gains
`pass: false` and the single violation `forced failure for evidence`. The
report therefore lists the cell under `failures` with that text and
`exitCode(report)` is `1`. The env is only read, never set, by the harness; a
normal run without it is unaffected.

End-to-end proof (fresh run at final code):

```text
$env:UI_SCENARIO='spar-arena'; $env:UI_VIEWPORT='phone-portrait'
$env:UI_FORCE_FAIL='spar-arena/phone-portrait'; bun run test:ui
ui: forcing failure for spar-arena/phone-portrait
ui: RESULT fail 0/1
{"ui":"fail","summary":{"total":1,"passed":0,"failed":1},
 "failures":[{"scenario":"spar-arena","viewport":"phone-portrait",
              "violations":["forced failure for evidence"]}]}
forced-exit=1
```

`spar-arena__phone-portrait.png` was written by that run, so the artifact
contract (report text + per-cell screenshot + nonzero exit) holds.

## Browser matrix at final code

Full `bun run test:ui`, production build, five scenarios × three viewports,
one fresh context per cell:

| Scenario | 1440×900 | 393×852 | 852×393 |
| --- | --- | --- | --- |
| starter-ranch | pass 28.2 s | pass 30.5 s | pass 30.6 s |
| mature-ranch | pass 654.5 s | pass 654.7 s | pass 659.0 s |
| ranch-accordion | pass 44.8 s | pass 27.1 s | pass 24.4 s |
| modal-focus | pass 52.1 s | pass 52.9 s | pass 53.1 s |
| spar-arena | pass 53.3 s | pass 54.4 s | pass 54.7 s |

```text
ui: RESULT pass 15/15
{"ui":"pass","summary":{"total":15,"passed":15,"failed":0},"failures":[]}
ui-exit=0
```

Report facts for all 15 cells: `console.errors = 0`, `console.total = 0`,
`console.warnings = 0`, `requests.failed = 0`, `layout.overflow = false`, and
`touch = true` for both phone viewports.

**NFR-4 (deviation, measured):** the spec asks for the suite to finish within
ten minutes on the CI runner. Measured here: about **47.9 min** of cell time
plus a ~25 s build, because the mature-ranch cells must play the real Silver
league (five cup-weeks, ~56 in-game days) through real controls at roughly
10 s per in-game day. Day batching (`advance-days-N`) and whole-cup batching
(`play-full-cup`) already cut this from ~67 min. Shrinking it further would
mean skipping in-game days or injecting a save, both of which the spec forbids.
The deviation stands recorded; the CI job runs as its own check so `Verify`
keeps its fast signal.

## Stills committed

| File | What it shows |
| --- | --- |
| `phase-3-spar-setup-desktop.png` | setup modal, sticky footer naming `Circle · Save the heavy`, Start in bounds |
| `phase-3-spar-setup-phone-portrait.png` | 393×852 setup with the same footer inside the viewport |
| `phase-3-spar-setup-phone-landscape.png` | 852×393 setup with tactics, notes and Start all visible |
| `phase-3-spar-bout-desktop.png` | arena bout, both fighters and plates fully in frame |
| `phase-3-spar-bout-phone-portrait.png` | 393×852 bout, two fighters inside the frame |
| `phase-3-spar-bout-phone-landscape.png` | 852×393 bout, plates readable, fighters contained |
| `phase-3-spar-return-*.png` | returned ranch after the real Back to the ranch |
| `phase-3-forced-failure-phone-portrait.png` | the fixture run's own screenshot |

An independent read of the portrait setup still raised a suspicion that panel
content spilled above the panel border. Direct geometry measured in the app
settled it: `.spar-panel` is the scroll container (`overflow: auto`,
`top 164`, `bottom 840`) and the child rects beyond it are ordinary scrolled
content clipped by that box; no node renders above the panel's top edge. No
defect, and no application change was made.

## Commands actually run

1. Scoped tests + type-check — **passed**:

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/browser/cli.test.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/spar.test.ts
 106 pass
 0 fail
 446 expect() calls
Ran 106 tests across 6 files. [248.00ms]
```

(The two `smoke:` lines in that suite's output are its own expected negative
case, not a failing test.)

2. Biome — the subagent's shell denied the command; the primary applied the
   mechanical formatting pass with `biome check --write` on the touched files
   and then ran the exact phase command:

```text
$ bunx biome check scripts/browser/cli.ts scripts/browser/cli.test.ts scripts/smoke/smoke.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.ts scripts/ui-regression/report.test.ts scripts/ui-regression/probe.js scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/ranch-probe.js scripts/ui-regression/spar.ts scripts/ui-regression/spar.test.ts scripts/ui-regression/spar-probe.js
Checked 15 files in 74ms. No fixes applied.
```

3. Full matrix — `ui: RESULT pass 15/15`, `ui-exit=0` (table above).
4. Fixture — `ui: RESULT fail 0/1`, `forced-exit=1`, violation
   `forced failure for evidence`.

## TDD record

`spar.test.ts` and `run.test.ts` were authored before the `run.ts` wiring; the
first executed run of the scoped command was GREEN, so no RED log is claimed
for the scenario itself. The harness-contract fixes made during this phase
were driven by real failing cells, each recorded above with its observed
violation text.

## Deviations

- `scripts/ui-regression/ranch.test.ts` was edited outside the phase's
  `Touches`: it pins `SCENARIO_ORDER` to the four old names, and the fifth
  scenario would otherwise fail that test. The change is the minimal
  expected-array update plus the test name.
- The code for P3.T1 and P3.T3 landed in one commit (`96dfc55c`): both concerns
  edit `run.ts` and the same test file, and the agent may not stage partial
  files or reset the worktree.
- `runner` gained mid-flow stills after the matrix run, a screenshot-only
  change (`test(ui): capture spar setup and bout stills`); the three
  `spar-arena` cells were re-run at that head, 3/3 pass, and the stills above
  come from those runs. The 15/15 numbers are from the matrix at the preceding
  head.
