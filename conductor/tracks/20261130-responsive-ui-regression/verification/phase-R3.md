# Phase R3 verification — prove the focus rescue

Status: **in progress** (matrix and acceptance gate pending)

Round 3 of `conductor-review` blocked on one Medium finding: the phone
focus-swap clauses could not fail, because the swap's own Playwright `click()`
on the focusable `.dock-head` moved focus before the app's `keepFocusVisible`
ran, and the desktop tier round trip resized while focus sat on a control both
tiers keep visible. The owner authorised a third fix round; this phase closes
that finding without weakening any scenario.

## What changed

| Finding | Fix | Where |
| --- | --- | --- |
| R3 F1 — the swap decided its own focus | `focus-swap` dispatches a bubbled `MouseEvent` on `.dock-head` instead of calling `dock.click()`, so the harness never focuses the survivor | `scripts/ui-regression/ranch.ts` (`FOCUS_SWAP`) |
| R3 F1 — hidden-focus clauses were tautological | The swap now returns `focusOnBody` and `survivorFocusable`; `focusSwapViolations` fails focus on `document.body` and fails a non-focusable survivor | `ranch.ts`, `run.ts` (`focusSwapViolations`), `run.test.ts` |
| R3 F1 — the round trip never hid the focused control | New `focus-hidden-control` action opens the plate and the dock with the same non-focusing event and focuses `.creature-plate .rename-button`, a control the phone tier folds away | `ranch.ts` (`FOCUS_HIDDEN_CONTROL`) |
| R3 F1 — the round trip could stay vacuous | The desktop cell asserts the phone tier really folded the plate before judging the focus outcome | `run.ts` (desktop `ranch-accordion` cell) |
| R3 F2 — `dockOpen` returned but unused | `focusSwapViolations` now requires Actions to have opened in More's place | `run.ts`, `run.test.ts` |
| R3 F1 — survivor evidence unverified | `ranch-probe.js` reports `focusOnBody`, `focusVisible` and `focusFocusable`; both round-trip checks consume them | `ranch-probe.js`, `run.ts` |

The probe is only a reader: no application source, CSS, package, lockfile or
save data changed in this phase.

## Scoped verification

```
bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/spar.test.ts

91 pass
0 fail
478 expect() calls
Ran 91 tests across 4 files. [197.00ms]
```

```
bunx biome check scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/ranch-probe.js scripts/ui-regression/report.ts scripts/ui-regression/report.test.ts

Checked 7 files in 52ms. No fixes applied.
```

New unit coverage pins the falsifiable contract: a swap that reports no state
fails six named violations (including `More stayed open when Actions opened`,
`Actions did not open when it replaced More`, `focus fell back to the document
body after the swap` and `focus survived on a non-focusable element after the
swap`), and a round trip that keeps 393px or strands focus fails both named
clauses.

## Live accordion proof (implementation head `330daa3a`)

| Cell | Result | Time | Log |
| --- | --- | --- | --- |
| `ranch-accordion/desktop` (includes the 393 round trip) | pass | 48.9 s | `r3-accordion-desktop.log` |
| `ranch-accordion/phone-portrait` | pass | — | `r3-accordion-phone-portrait.log` |
| `ranch-accordion/phone-landscape` | pass | — | `r3-accordion-phone-landscape.log` |

Each cell printed `ui: RESULT pass 1/1` and exited 0. The desktop cell passing
means, in order: the rename button took focus while visible, the phone tier
folded the plate that held it, and after the shrink focus was neither hidden,
nor on `document.body`, nor on a non-focusable element — then the same again
after returning to 1440 px. Removing `keepFocusVisible` or the resize rescue
now fails these cells instead of passing silently.

## Full matrix

First full pass at `330daa3a`: **14/15**. Every cell passed except
`mature-ranch/desktop`, which stopped at 385 s with

```
scenario blocker: the step into the arena control has no box
```

That is a harness readiness gap rather than a product regression: the bracket
screen paints before its CTA is laid out, and the click helper judged the CTA
by selector presence, so it reported a missing control within milliseconds of
the screen appearing. The other two mature cells (which take the same path at a
different viewport) passed in the same run.

Two harness fixes follow, both keeping the failure honest:

| Fix | Detail |
| --- | --- |
| Wait for a laid-out CTA (`6e010316`, refined after) | `clickLabel` now waits up to 10 s for a node whose label matches **and** whose box is non-empty, instead of racing the animation; if it never appears the failure names the nodes it saw (`WxH "text"`) |
| Retry a re-rendered handle | After that wait, the locator is re-queried across three animation frames before reporting `lost its box before the click` |
| Precise failure context | The evidence gather no longer appends ranch-soundness rules while a cup owns the screen, where the ranch HUD is hidden by design |

Re-run in progress; the table below is filled from the pass at that head.

## Acceptance gate

Pending.
