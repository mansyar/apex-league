# Phase 2 verification — mature ranch, accordion, and modal scenarios

Branch: `chore/20261130-responsive-ui-regression`
Original phase base: `ac598d07ef705ee48ecd3a052f00866c2ebc4d2b`
Rework base: `b6682af2` (review rejected day-4 "mature" flow and the scrim proxy for background inertness)
Rework 2 base: `bd9eab81` (primary's 600 s browser run passed starter 3/3 but mature stayed on day 1 behind the tutorial callout and the per-step accordion matrix timed out)
Scope: Phase 2 of `conductor/tracks/20261130-responsive-ui-regression/plan.md`
Status: **verified** — the final, owner-authorized recovery run is green at 12/12; the earlier failure record below is retained as history (see "Recovery and final acceptance").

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

Rework 2 RED — callout/batch assertions were written before the implementation:

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts
scripts/ui-regression/ranch.test.ts: TS2305 Module '"./ranch"' has no exported member 'batchedOrderViolations'
scripts/ui-regression/ranch.test.ts: TS2305 Module '"./ranch"' has no exported member 'calloutViolations'
scripts/ui-regression/ranch.test.ts: TS2353 'calloutVisible' does not exist in type 'Partial<PanelObservation>'
scripts/ui-regression/ranch.test.ts: TS2322 '"dismiss-hints"' is not assignable to type 'ActionName'
... 16 errors in 1 file, exit 1
```

Rework 2 GREEN — after the real-action batching, callout dismissal and observable waits:

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts
43 pass, 0 fail, 196 expect() calls (exit 0)
```

## Named verification commands

1. Scoped tests + type-check — **passed**:

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts
43 pass, 0 fail, 196 expect() calls (exit 0)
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
- Rework 2: the real `.hud-callout button` ("Got it") is tapped before direct gestures and after draft, care, day advances, each cup, the hatch and each modal opening. Every generated action prepends that real dismissal; `calloutViolations` fails any cell where a hint is still visible after a transition.
- Rework 2: the phone accordion matrix is one `run-code --filename` call with six real-click opening orders and per-step `page.evaluate` observations; `batchedOrderViolations` reuses the unchanged step/close/order assertions, so all six orders, exclusivity, picker cleanup, hit targets, bounds and focus checks remain. No fixed `waitForTimeout` remains; all waits observe `aria-expanded`, picker display, day number, cup screens or overlay state.
- Rework 2: day advances to cup day are one real-click script that waits on each observable day increment; per-cell and per-scenario elapsed seconds are logged by `main()` so the primary can confirm the 12-cell run stays under ten minutes.

## Primary verification — FAILED after two rework attempts

Final tested head: `80aeac06`.

Scoped checks passed:

```text
bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts
43 pass, 0 fail, 196 expect() calls

bunx biome check scripts/ui-regression/run.ts scripts/ui-regression/report.ts scripts/ui-regression/probe.js scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/ranch-probe.js
Checked 6 files. No fixes applied.
```

The real production-build browser matrix failed:

```text
bun run test:ui
ui: RESULT fail 3/12
ui-exit=1
```

Only the three `starter-ranch` cells passed. The nine failures were:

- `mature-ranch` at all three viewports: `scenario blocker: the visible Advance Day control could not be clicked`.
- `ranch-accordion/desktop`: `creature panel to open did not happen within 30s`.
- `ranch-accordion/phone-portrait` and `phone-landscape`: `playwright-cli run-code failed: {`.
- `modal-focus` at all three viewports: focus returned to the visible Spar invoker label, but the normalized comparison against the longer `SPAR / FREE MATCH · NO AP / Ready` label failed.

The aggregate report is `.conductor/evidence/20261130-responsive-ui-regression/report.json`; the full log is `.conductor/evidence/20261130-responsive-ui-regression/phase-2-primary-ui-final.log`. Per-cell screenshots were produced for all 12 cells. Console errors/warnings, failed local requests, and horizontal overflow were zero in every reported cell.

The earlier 600-second run timed out before producing an aggregate report. The final run completed within the observation limit but did not meet acceptance. Because both allowed Phase 2 rework attempts are exhausted, Phase 2 is **failed**. The mandatory full `bun run verify && bun run build` acceptance gate was not run, and no review, PR, archive, completion, or merge is claimed.

**This failure record is superseded by the recovery below.** The owner directed the run to continue until success, authorising further attempts. Every failure above was a harness contract bug, not a product defect: no application source, CSS, sim or save code was changed to make a cell pass.

## Recovery (owner-authorized beyond the two-attempt cap)

Each root cause was reproduced in a real browser session before it was fixed, and each fix keeps the real gesture: no save injection, no hidden markup, no direct sim calls.

| Symptom | Root cause | Fix |
| --- | --- | --- |
| `the visible Advance Day control could not be clicked` | The Actions dock collapses after every advance, so the CTA is not on screen for the next day | The advance script folds the creature plate when needed and reopens the dock before each click |
| Case-sensitive CTA mismatch | The HUD renders CTA labels uppercase (`ADVANCE DAY`) | Generated matching lowercases both sides |
| Day 7 stops the flow | Day 7 replaces the CTA with `CONTINUE PAST CUP` | Both labels are accepted |
| `creature panel to open did not happen` | Panel open/close helpers clicked unconditionally, closing an already-open panel | Helpers act only on the observed `aria-expanded` state |
| Mature pet too sick to progress | Training was assigned after care and could pick a disabled/capped row; no daily care | Training is assigned first from an enabled program, then every day runs treat/feed/play/rest care before advancing |
| `no Silver league gift` | The Silver grind needs ~5 weekly cups; the day budget stopped at day 70, one day short of the day-77 promotion cup, and the cup screen reader treated stale hidden results markup as live | Budget is `MAX_CUP_CYCLES * 7 + 63`; `screen()` reports `ranch` unless the cup overlay is open; the dock is collapsed before entering a cup |
| Cup chip click timed out | The open Actions dock covers the chip on short landscape | The dock is collapsed first; the click falls back to a forced click only for a visible control |
| Gift never pending on phones | The probe measured layout visibility, but the chip is folded inside the closed More panel | The probe reads the chip's own `is-hidden` class |
| Hatch left a gift pending | Silver grants more than one egg | Every pending egg is hatched through the real control before the stable is checked |
| `playwright-cli run-code failed: {` | Generated sources contained a duplicate helper declaration, or an unescaped selector/label | Sources are generated once from a single helper; selectors and labels are `JSON.stringify`-quoted |
| Focus-label false negative | The chip's text concatenates its label lines | Labels are normalised to alphanumeric tokens |

Two batching changes cut runtime without removing any real step. Consecutive ranch days now run as one page-side `advance-days-N` action, and a whole cup runs as one `play-full-cup` action; both repeat the same real clicks the single-step actions perform.

## Final acceptance

Final code head: `55464842` (`perf(ui): play a whole cup per browser round trip`).

Named checks on the final code:

```text
$ bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/ranch.test.ts scripts/ui-regression/run.test.ts
37 pass, 0 fail, 260 expect() calls

$ bunx biome check --write scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/run.ts
Checked 3 files. No fixes applied.
```

Real production-build matrix (`bun run test:ui`, log `phase-2-primary-ui-final-12cell.log`):

```text
ui: starter-ranch/desktop: pass 28.1s
ui: starter-ranch/phone-portrait: pass 31.1s
ui: starter-ranch/phone-landscape: pass 30.8s
ui: mature-ranch/desktop: pass 696.5s
ui: mature-ranch/phone-portrait: pass 648.6s
ui: mature-ranch/phone-landscape: pass 756.1s
ui: ranch-accordion/desktop: pass 45.3s
ui: ranch-accordion/phone-portrait: pass 26.6s
ui: ranch-accordion/phone-landscape: pass 24.5s
ui: modal-focus/desktop: pass 51.0s
ui: modal-focus/phone-portrait: pass 53.3s
ui: modal-focus/phone-landscape: pass 52.8s
ui: RESULT pass 12/12
ui-exit=0
```

Total wall clock was about 41 minutes for the 12 cells. In every cell the report recorded zero console errors, zero console warnings, zero failed local requests and zero horizontal-scroll states; the aggregate is `.conductor/evidence/20261130-responsive-ui-regression/report.json`.

The mature flow proves AC-3 end to end: a fresh starter is trained, cared for through real days to the second cup day, plays real cups until Silver, hatches the league gift through the real control, and finishes with stage, lineage and HUD growth signals re-checked at both phone orientations. The accordion cells drive all six opening orders with real taps, and the modal cells prove real `inert`/`aria-hidden` isolation, focus entry, Tab trap, Escape/scrim close and focus return.

Committed representative stills: `phase-2-mature-desktop.png`, `phase-2-mature-phone-portrait.png`, `phase-2-accordion-phone-portrait.png`, `phase-2-modal-desktop.png`.

## Deviation: NFR-4 runtime target

NFR-4 asks for the full suite in about ten minutes on the Actions runner. The measured local run is about 41 minutes, dominated by the mature scenario (648–756 s per viewport) because AC-3 requires a real, unseeded run to the day-56+ Silver league and roughly ten seconds of genuine UI gesture time per in-game day. The batching changes above removed CLI round trips but no real step, so the target is not reachable while AC-3's real-flow requirement stands. This is recorded as an explicit deviation for Phase 3 to re-measure and for review; the flow was not shortened and the requirement was not weakened.

Acceptance gate: `bun run verify && bun run build` on `55464842` — `verify-exit=0`, `build-exit=0`, **4794 pass / 1 skip / 0 fail**, 685,986 `expect()` calls across 4,795 tests in 452 files, Biome clean across 1,081 files, determinism green, Vite build exit 0 (pre-existing chunk-size advisory only). Log: `.conductor/evidence/20261130-responsive-ui-regression/phase-2-acceptance-verify.log`.
