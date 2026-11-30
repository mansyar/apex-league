# Phase 2 verification — mature ranch, accordion, and modal scenarios

Branch: `chore/20261130-responsive-ui-regression`
Phase base: `ac598d07ef705ee48ecd3a052f00866c2ebc4d2b`
Scope: Phase 2 of `conductor/tracks/20261130-responsive-ui-regression/plan.md`
Status: implementation complete; two named checks were denied by tool permissions and remain for the primary to run.

## What changed

- `scripts/ui-regression/ranch.ts` — pure opening-order permutations, panel/modal/ranch observation contracts, assertion helpers, and generated action-script sources for the real Advance Day, panel toggles, training picker, Stable chip, and scrim gestures.
- `scripts/ui-regression/ranch.test.ts` — RED-first pure tests for scenario order, six opening orders, panel open/close, order convergence, modal open/close and mature-ranch observations.
- `scripts/ui-regression/ranch-probe.js` — page observations for panel visibility, bounds and pointer hit-testing, picker state, modal focus/inertness, ranch maturity signals, and layout overflow.
- `scripts/ui-regression/report.ts` — `SCENARIO_ORDER` extended to the four required scenarios.
- `scripts/ui-regression/run.ts` — 12-cell driver (`SCENARIO_ORDER × VIEWPORTS`), generated action files written to `.conductor/evidence/`, scenario-specific flows, per-cell result and screenshot capture, independent later cells.

No application source, CSS, simulation, save data, dependencies, lockfiles, or Conductor state were touched.

## TDD record

RED — pure scenario logic did not exist yet:

```text
$ bun test scripts/ui-regression/ranch.test.ts
error: Cannot find module './ranch' from '.../ranch.test.ts'
0 pass, 1 fail, 1 error, exit 1
```

GREEN — after adding `ranch.ts`, the four-scenario `SCENARIO_ORDER`, and fixing one nested test override:

```text
$ bun test scripts/ui-regression/ranch.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/run.test.ts
34 pass, 0 fail, 101 expect() calls
```

A later GREEN confirmation after a missing import fix and assertion hardening:

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts
34 pass, 0 fail, 101 expect() calls
```

One transient type-check failure was found and fixed during integration:

```text
scripts/ui-regression/run.ts:665 TS2304: Cannot find name 'orderMatrixViolations'.
```

The symbol was added to the `./ranch` import; the scoped command above then passed.

## Named verification commands

1. Scoped tests — **passed**:

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts
34 pass, 0 fail, 101 expect() calls (exit 0)
```

2. Biome — **not executed**, tool permission denied (`Permission denied: shell`) for:

```text
bunx biome check scripts/ui-regression/run.ts scripts/ui-regression/report.ts scripts/ui-regression/probe.js scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/ranch-probe.js
```

3. Real browser matrix — **not executed**, tool permission denied (`Permission denied: shell`) for:

```text
bun run test:ui
```

The primary must run checks 2 and 3. Because check 3 could not run, the exact cell totals, elapsed runtime, console/request counts, opening-order results and screenshot names cannot be reported here. No screenshot commits were made (none were explicitly assigned); generated reports and PNGs remain gitignored under `.conductor/evidence/20261130-responsive-ui-regression/` once the harness runs.

## Implementation notes for the primary

- Scenario/viewport order is `starter-ranch`, `mature-ranch`, `ranch-accordion`, `modal-focus`, each at `desktop`, `phone-portrait`, `phone-landscape` (12 cells). Each cell opens a fresh session, verifies empty storage, and writes `<scenario>-<viewport>.png` through `artifactName`.
- Mature ranch uses only the visible `Advance Day` CTA (four days, bounded before cup day 7) plus a re-run of the real care action; it never imports sim code or injects save data. If the CTA cannot be found, the cell fails with `scenario blocker: the visible Advance Day control could not mature the ranch`.
- Accordion cells drive all six opening orders with real taps. Conflicting panels are closed through their visible toggles first, since `ranch.css` hides a panel whose peer is open on phone tiers; no state is injected. Closing Actions also asserts the training picker disappears.
- Modal cells open the Stable modal through the real More chip path, assert focus entry, `aria-modal` plus scrim interception (ranch modals do not set the HTML `inert` attribute), Tab trapping, Escape and scrim close, and focus return to the chip. Desktop also checks that a focused toggle is not trapped when resized to a phone.
- Focus-label comparison is normalized (case-insensitive substring) because chips expose either text content or an `aria-label`.
- Panel bounds assert left/top and right edges against the viewport; a panel taller than a short landscape viewport is allowed if its controls remain hit-testable.

## Acceptance boundary

This report does not mark Phase 2 accepted. The primary owns the independent rerun, screenshot inspection, and `bun run verify && bun run build`.
