# Phase R2 — Review fix round 2/2

Review round 2 returned **BLOCK** (strict). Round-1 F1/F2/F4/F5 were accepted as
closed; round-1 F3 was found still open, plus two new Lows. This phase closes all
three without weakening a scenario.

Range: `a22b2df7..HEAD` (implementation commit `4802fc08`).

## Round 2 findings and their fixes

### F1 (Medium) — the phone panel swap could not fail

**What review found.** The phone branch opened More and then ran the ordinary
`panel-open-dock` action, which begins with `CLOSE_OTHERS`. The harness therefore
shut More itself before clicking `.dock-head`, so nothing ever asserted that focus
had been inside More, and `focusHidden` read `false` by construction. The
desktop `393 -> back` resize round trip had also been deleted, so no live tier
change was exercised at all.

**Fix.** A dedicated `focus-swap` action (`scripts/ui-regression/ranch.ts`):

- opens More itself when it is closed, and waits for `aria-expanded="true"`;
- records `focusInsideBefore` (is `document.activeElement` inside
  `.hud-overflow`?) and the active element's label;
- clicks **only** `.dock-head` — never a toggle that `CLOSE_OTHERS` would touch;
- returns the post-swap observation `{ overflowOpen, dockOpen, focusHidden,
  survivorVisible }`, where `focusHidden` is
  `document.activeElement.getClientRects().length === 0` and
  `survivorVisible` is a real visible control in the surviving surface.

`focusSwapViolations` now takes those fields and reports four distinct
violations, including the missing precondition
(`focus was not inside More before Actions opened`) which makes the old
false-negative impossible. `swapViolations` maps an `ActionOutcome` into them, and
`tierRoundTripViolations({ width, expectedWidth, focusHidden })` covers the desktop
round trip.

The accordion cell now runs `swapViolations(runAction("focus-swap"))` on both
phone tiers, and on desktop shrinks to 393, waits for `viewport.width === 393`,
runs the swap, grows back to the cell width, and asserts the restored width plus
`focusHidden === false`.

**Live proof that the precondition now bites.** Both new cells pass, and a pass is
only possible when `focusInsideBefore` was true, More closed, focus was not on a
CSS-hidden control, and a survivor was visible:

```
ui: starter-ranch... (not part of this proof)
ui: target http://localhost:58599
ui: RESULT pass 1/1
{"ui":"pass","summary":{"total":1,"passed":1,"failed":0},"failures":[],...}
exit=0            <- ranch-accordion / phone-portrait
ui: target http://localhost:56493
ui: RESULT pass 1/1
{"ui":"pass","summary":{"total":1,"passed":1,"failed":0},"failures":[],...}
exit=0            <- ranch-accordion / desktop (includes the 393 round trip)
```

Logs: `r2-accordion-phone-portrait.log`, `r2-accordion-desktop.log`.

### F2 (Low) — a zero-cell run could still report a pass

**What review found.** The zero-cell guard inside `resolveSelection` was
unreachable (any unknown value already threw earlier), while the real hole was
`buildReport([])`, which returned `status: "pass"`.

**Fix.** The dead branch is deleted from `resolveSelection`; the invariant now
lives at the report layer:

```ts
if (runs.length === 0) {
  throw new Error("no cells to report: a regression run is never empty");
}
```

pinned by a new `report.test.ts` case `refuses to report an empty run as a pass`.

### F3 (Low) — SVG occluders were named `[object SVGAnimatedString]`

**Fix.** `PLAY_CUP`'s occlusion message reads `node.getAttribute("class")`
instead of `String(node.className)`, so an SVG occluder reports its real class.
The cup source test now asserts the attribute form and that `force: true` stays
absent.

## Scoped checks

```
$ bunx biome check --write scripts/ui-regression/{run.ts,run.test.ts,ranch.ts,ranch.test.ts,report.ts,report.test.ts}
Checked 6 files in 62ms. Fixed 2 files.

$ bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/spar.test.ts
 87 pass
 0 fail
 454 expect() calls
```

## Full matrix

`bun run test:ui` on `4802fc08`, 15/15 cells, `ui-exit=0`:

| Scenario | desktop | phone-portrait | phone-landscape |
| --- | --- | --- | --- |
| starter-ranch | 27.0s | 31.1s | 30.3s |
| mature-ranch | 618.0s | 641.0s | 700.6s |
| ranch-accordion (incl. focus swap + 393 round trip on desktop) | 46.2s | 28.2s | 25.4s |
| modal-focus | 51.3s | 53.1s | 52.4s |
| spar-arena | 54.0s | 57.4s | 56.8s |

```
ui: RESULT pass 15/15
{"ui":"pass","summary":{"total":15,"passed":15,"failed":0},"failures":[],
 "report":"...\\report.json"}
ui-exit=0
```

Cell time totals 2472.8s (41.2 min) plus the production build, still far above the
NFR-4 "should" target; recorded as an open deviation, not hidden by weaker
assertions. Log: `phase-R2-full-matrix.log`.

## Acceptance gate

```
$ bun run verify
 4846 pass
 1 skip
 0 fail
 686199 expect() calls
Ran 4847 tests across 453 files. [108.35s]
Checked 1084 files in 1488ms. No fixes applied.
verify-exit=0

$ bun run build
build-exit=0
```

Log: `phase-R2-verify.log`.


