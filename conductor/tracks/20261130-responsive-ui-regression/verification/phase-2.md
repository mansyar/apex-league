# Phase 2 verification — mature ranch, accordion, and modal scenarios

Branch: `chore/20261130-responsive-ui-regression`
Original phase base: `ac598d07ef705ee48ecd3a052f00866c2ebc4d2b`
Rework base: `b6682af2` (review rejected day-4 "mature" flow and the scrim proxy for background inertness)
Scope: Phase 2 of `conductor/tracks/20261130-responsive-ui-regression/plan.md`
Status: rework implementation complete; Biome and the real browser matrix were denied by tool permissions and remain for the primary.

## What changed

- `scripts/ui-regression/ranch.ts` — pure opening-order permutations, panel/modal/ranch observation contracts, assertion helpers, and generated action-script sources for real Advance Day, cup entry/bracket/coach/speed/back, gift hatch, panel toggles, training picker, Spar setup and scrim gestures.
- `scripts/ui-regression/ranch.test.ts` — RED-first pure tests for scenario order, six opening orders, panel open/close, order convergence, real inert/aria-hidden/restoration of the modal background, real cup/gift hatch observations, and precise scenario blockers.
- `scripts/ui-regression/ranch-probe.js` — page observations for panel visibility, bounds and pointer hit-testing, picker state, Spar modal focus and **real** `inert`/`aria-hidden` background siblings (plus restoration), cup screen state, gift chip, stable count, ranch maturity signals and layout overflow.
- `scripts/ui-regression/report.ts` — `SCENARIO_ORDER` extended to the four required scenarios.
- `scripts/ui-regression/run.ts` — 12-cell driver (`SCENARIO_ORDER × VIEWPORTS`), generated action files written to `.conductor/evidence/`, scenario-specific flows, per-cell result and screenshot capture, independent later cells.

No application source, CSS, simulation, save data, dependencies, lockfiles, or Conductor state were touched. No save/locale state is injected: every scenario starts from an empty `localStorage` and uses only visible controls.

## TDD record

Original RED — pure scenario logic did not exist yet:

```text
$ bun test scripts/ui-regression/ranch.test.ts
error: Cannot find module './ranch' from '.../ranch.test.ts'
0 pass, 1 fail, 1 error, exit 1
```

Original GREEN after implementation:

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts
34 pass, 0 fail, 101 expect() calls
```

Rework RED — new assertions were written first; the old observation contracts no longer had the new fields/actions:

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts
scripts/ui-regression/ranch.test.ts: TS2561 'backgroundCount' does not exist in type 'ModalObservation'
scripts/ui-regression/ranch.test.ts: TS2353 'cupCycles' does not exist in type 'RanchObservation'
scripts/ui-regression/ranch.test.ts: TS2322 '"enter-cup"' is not assignable to type 'ActionName'
... 23 errors in 1 file, exit 1
```

Rework GREEN — after replacing the scrim proxy with real background isolation, replacing the day-4 flow with the bounded real cup/hatch flow, and fixing one optional-boolean wait predicate:

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts
38 pass, 0 fail, 138 expect() calls (exit 0)
```

## Named verification commands

1. Scoped tests + type-check — **passed**:

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts
38 pass, 0 fail, 138 expect() calls (exit 0)
```

2. Biome — **not executed**, tool permission denied (`Permission denied: shell`) for:

```text
bunx biome check scripts/ui-regression/run.ts scripts/ui-regression/report.ts scripts/ui-regression/probe.js scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/ranch-probe.js
```

The primary reproduced five findings previously; formatting was kept conventional by hand, and the mechanical `biome check --write` and recheck remain with the primary.

3. Real browser matrix — **not executed**, tool permission denied (`Permission denied: shell`) for:

```text
bun run test:ui
```

Because check 3 could not run, no cell totals, console/request counts, opening-order results or screenshot names are claimed here. No screenshot commits were made; generated reports and PNGs stay gitignored under `.conductor/evidence/20261130-responsive-ui-regression/`.

## Implementation notes for the primary

- Scenario/viewport order remains `starter-ranch`, `mature-ranch`, `ranch-accordion`, `modal-focus` × `desktop`, `phone-portrait`, `phone-landscape` (12 independent cells). Each cell opens a fresh session, verifies empty storage, and writes `<scenario>-<viewport>.png` via `artifactName`.
- Mature ranch advances days with the visible `Advance Day` CTA to each cup day (day % 7 === 0), clicks the real `Enter Cup` chip, plays bracket → coach → arena → results with real CTAs, optionally taps the visible cup speed control, clicks `Back to the ranch`, then opens the pending gift chip and clicks `Hatch the egg`. It asserts the stable grew and the gift cleared. No sim code, save fixture or hidden markup is used. Cup cycles are bounded at six: if no Silver gift appears, the cell fails with `scenario blocker: no Silver league gift after N real cup cycles; missing stage: Silver tier promotion` (and likewise for an unclickable CTA/chip). Reaching Silver requires several non-forfeit wins; this path is deliberately bounded and reports failure rather than weakening the requirement.
- The rich-ranch care action, lineage/stage/HUD growth checks and geometry checks are still re-run after the mature flow.
- Accordion cells drive all six opening orders with real taps. Conflicting panels are closed through their visible toggles first, since `ranch.css` hides a panel whose peer is open on phone tiers; no state is injected. Closing Actions still asserts the training picker disappears. Panel bounds assert left/top and right edges; a panel taller than short landscape is allowed when its controls remain hit-testable.
- Modal cells open the **Spar setup modal** through the real `.spar-button` (opening More first on phones) and never click `Start bout`. They assert focus entry, `aria-modal`, Tab trapping, Escape and scrim close, focus return to the Spar chip, **real `inert` + `aria-hidden="true"` on every `#app` sibling** while open, and restoration of both attributes after close. The old scrim-only proxy and Stable modal were removed.
- Focus-label comparison is normalized (case-insensitive substring) because chips expose either text content or an `aria-label`.

## Acceptance boundary

This report does not mark Phase 2 accepted. The primary owns the independent Biome/browser reruns, screenshot inspection, and `bun run verify && bun run build`.
