# Phase R1 — Harden the harness contract after review round 1

Review Round 1 returned **BLOCK** with one High, two Medium and two Low
findings against the harness itself (no application code). R1 fixes all five
in `scripts/ui-regression/`.

## Findings and fixes

### F1 (High) — an unknown filter produced a green `pass 0/0`

`main()` filtered `SCENARIO_ORDER` / `VIEWPORTS` and never checked that the
result was non-empty, so `UI_SCENARIO=typo` (or a `UI_FORCE_FAIL` naming a cell
outside the selection) built zero cells, wrote `status: "pass"`, printed
`RESULT pass 0/0` and exited 0 — the opposite of what `README.md` promised.

`resolveSelection(onlyScenario, onlyViewport, forceFail)` now validates every
value against the canonical orders, rejects a forced target outside the
selected matrix, refuses an empty matrix, and throws a message that names the
accepted values. `main()` catches it into `selectionError` and fills the report
with that one violation for every scenario × viewport, so the run exits 1.

Live proof (exit code observed by the caller):

```
$ UI_SCENARIO=nope bun run test:ui
ui: modal-focus/phone-landscape: unknown UI_SCENARIO "nope"; expected one of starter-ranch, mature-ranch, ranch-accordion, modal-focus, spar-arena
...
{"ui":"fail","summary":{"total":15,"passed":0,"failed":15},...}
error: script "test:ui" exited with code 1
exit=1
```

`README.md` now states the enforced behaviour.

### F2 (Medium) — the forced cup click hid real occlusions

`PLAY_CUP.clickLabel` fell back to `node.click({ force: true })` when the normal
click timed out, which dispatches input at the element's centre and lets the
browser route it to whatever is on top: the harness's own occlusion evidence
was bypassed on exactly the phone-landscape cell it exists to guard. The
fallback is gone. A failed click now reads the real hit target with
`document.elementFromPoint` and reports `the <label> control was occluded by
<tag.class>` through the existing per-step failure channel.

Live proof: `mature-ranch/phone-landscape` — the cell that previously needed
the forced click — now passes with no force at all:

```
ui: mature-ranch/phone-landscape: pass 698.4s
ui: RESULT pass 1/1
exit=0
```

`ranch.test.ts` pins `not.toContain("force: true")` for every generated ranch
source and asserts the occlusion message exists in `play-full-cup`.

### F3 (Medium) — the FR-11 resize clause could not fail

The accordion cell focused a desktop toggle, resized to 393×852 and asserted
`focusHidden` — but the toggle is visible at both widths, so the assertion was
always satisfied regardless of what the responsive CSS did. It is replaced by
a phone-tier check that focuses a control inside More, lets Actions take the
surface (which hides More), and requires focus to leave the hidden panel and
More to be closed.

Live proof: both phone tiers pass with the new clause running:

```
ui: ranch-accordion/phone-portrait: pass  (RESULT pass 1/1, exit=0)
ui: ranch-accordion/phone-landscape: pass (RESULT pass 1/1, exit=0)
```

### F4 (Low) — the stable baseline was structurally zero

`stableBefore` was read from `.stable-list .stable-pet-action` while the stable
modal had never been opened, so the delta check degenerated to
`stableAfter > 0`. The flow now opens the stable once, reads the painted list
as the baseline, and closes it again; a stable that cannot open is a named
violation. (A fresh save legitimately has zero rows — its only partner is the
active creature — so the baseline is the painted list, not a non-zero count.)

Live proof: the `mature-ranch/phone-landscape` pass above includes the hatch
delta against the real baseline.

### F5 (Low) — comments contradicted the code

The file header claimed a per-cell probe log (none is written) and
`CELL_CONCURRENCY`'s comment claimed three workers keep the matrix under ten
minutes while it is 1 and the suite measures ~48 minutes. Both now describe
the artifacts that exist and the real reason cells serialise (the synchronous
`Bun.spawnSync` CLI seam blocks the single JS thread).

## Scoped verification

```
$ bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/spar.test.ts
 76 pass
 0 fail
 433 expect() calls

$ bunx biome check scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/README.md
Checked 4 files in 82ms. No fixes applied.
```

New tests: `resolveSelection` full matrix, narrowed selection, unknown
scenario, unknown viewport, forced target outside the selection, forced target
inside it; generated-source `force: true` ban; occlusion message presence.

## Full matrix and gate

Full 15-cell matrix on the R1 tree (`download`-free run, Chrome sessions killed
first so no stale browser shares the port):

```
ui: starter-ranch/desktop: pass 28.4s
ui: starter-ranch/phone-portrait: pass 31.7s
ui: starter-ranch/phone-landscape: pass 31.4s
ui: mature-ranch/desktop: pass 746.1s
ui: mature-ranch/phone-portrait: pass 647.9s
ui: mature-ranch/phone-landscape: pass 693.1s
ui: ranch-accordion/desktop: pass 40.1s
ui: ranch-accordion/phone-portrait: pass 34.0s
ui: ranch-accordion/phone-landscape: pass 30.5s
ui: modal-focus/desktop: pass 51.7s
ui: modal-focus/phone-portrait: pass 54.3s
ui: modal-focus/phone-landscape: pass 53.3s
ui: spar-arena/desktop: pass 53.6s
ui: spar-arena/phone-portrait: pass 57.9s
ui: spar-arena/phone-landscape: pass 58.9s
ui: RESULT pass 15/15
ui-exit=0
```

Cell time ≈ 43.5 min (build ≈ 0.6 s excluded), still above NFR-4's ten-minute
target; the deviation stays recorded in `phase-3.md` / `integrated.md` and is
not weakened by R1.

Acceptance gate `bun run verify && bun run build` at `cd2fa818` (final head after
extracting `focusSwapViolations` and adding the two unit cases):

```
 4838 pass
 1 skip
 0 fail
 686182 expect() calls
Ran 4839 tests across 453 files. [98.23s]
Checked 1084 files in 1434ms. No fixes applied.
verify-exit=0
build-exit=0
```

The two phone accordion cells were re-run after that extraction and still pass
(`RESULT pass 1/1`, `exit=0` each). Scoped suite at the final head: `79 pass /
0 fail / 437 expect()`.

## Commits

- `19fdb7a6` `fix(ui): fail unknown selections and drop the forced cup click`
- `cd2fa818` `test(ui): cover the focus swap and the real stable baseline`


