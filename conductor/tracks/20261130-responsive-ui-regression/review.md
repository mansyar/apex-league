# Review: 20261130-responsive-ui-regression

## Verdict

**BLOCK** - Round 3 (final). Round-2 F2 and F3 are genuinely closed, but F1 is
only half closed: the retained clauses `focusInsideBefore` and `overflowOpen` are
real and falsifiable, yet the hidden-focus clauses the finding is named after are
still decided by the harness itself. The swap ends with a real
`click()` on the focusable `.dock-head`, so Chromium moves focus there before the
accordion hides More; `focusHidden` therefore reads `false` and `survivorVisible`
`true` for **any** application behaviour, and the desktop `393 -> back` round trip
resizes while focus sits on a control both tiers keep visible. Deleting
`keepFocusVisible` would leave all 15 cells green, so FR-11 and AC-5 are `partial`
rather than covered. Two Lows remain (unasserted `dockOpen`; an overstated
`survivorVisible` sentence in the R2 evidence). Strict mode is on; the Medium
blocks; both permitted fix rounds are spent, so the track stops for the owner
instead of opening a PR.

## Summary

The harness is well built and its scope and CI work are clean: only `.github`,
`.gitignore`, `package.json` (`test:ui`), `scripts/**` and `conductor/**`
changed; no `apps/**`, `packages/**`, dependency, lockfile, sim or save change.
The reviewer confirmed the phase slices (shared CLI seam and child-process
server; ranch/modal matrix with real hit tests and real Got-it taps; spar arming
and inertness; the separate `ui-regression` CI job with a job-local
drain-the-pipe scope decision, Bun `1.4.4`, scoped `@playwright/cli@0.1.22`, and
failure-only artifact upload, `Verify` untouched, no `paths-ignore`, no
`needs:`).

Round 1 blocked the exit contract (an unknown filter reported `pass 0/0`, exit
0). Round 2 blocked the responsive hidden-focus clause and two Lows. Round 3
confirms the exit contract, the empty-report invariant and the SVG naming fix,
and blocks on the same hidden-focus clause, now narrowed to the one thing still
missing: a surface change that the harness does **not** itself perform with a
click that moves focus.


## Verification recorded (primary, on the final tree)

| Check | Result |
| --- | --- |
| `bun run test:ui` | `ui: RESULT pass 15/15`, `ui-exit=0` |
| `bun test --check --parallel=4 --timeout 120000` (workflow + harness suites) | 105 pass / 0 fail / 510 expect() |
| `bunx biome check scripts/deploy/workflow.test.ts scripts/ui-regression/README.md` | `Checked 1 file ... No fixes applied.` |
| `bun run verify` | 4828 pass / 1 skip / 0 fail / 686134 expect(), Biome 1084 files clean, determinism OK |
| `bun run build` | exit 0 |
| `UI_FORCE_FAIL=spar-arena/phone-portrait` | `RESULT fail 0/1`, exit 1, violation `forced failure for evidence`, screenshot written |
| Diff scope audit | 50 files, +6618/-79; outside `conductor/` only `.github`, `.gitignore`, `package.json`, `scripts/**` |

## Requirements coverage

| ID | Status | Verified by |
| --- | --- | --- |
| FR-1 | covered (F1) | `run.test.ts`, 15/15, forced-failure exit 1 |
| FR-2 | covered | `cli.test.ts`, `workflow.test.ts` |
| FR-3 | covered | fresh session + empty storage per cell |
| FR-4 | covered | starter-ranch x3 |
| FR-5 | covered (F4) | mature-ranch x3 |
| FR-6 | covered | six opening orders x2 phones |
| FR-7 | covered | modal-focus x3 |
| FR-8 | covered | spar-arena x3 |
| FR-9 | covered | `VIEWPORTS` pin, coarse-pointer/no-hover |
| FR-10 | covered (F2) | geometry/hit probes |
| FR-11 | partial (Round 3 F1) | toggle focus and swap precondition are real; the hidden-focus clauses still cannot fail |
| FR-12 | covered | console/request gates |
| FR-13 | covered | report + screenshots + fixture |
| FR-14 | covered (real run pending) | `ci.yml`, workflow tests |
| FR-15 | covered | conductor-only skip contracts |
| FR-16 | covered | Verify diff-unchanged |
| NFR-1 | covered | `waitFor` on observables, no waits-for-timeout |
| NFR-2 | covered | canonical ordering, isolation |
| NFR-3 | covered | loopback-only URL, static 404s |
| NFR-4 | partial (recorded deviation) | ~47.9 min measured |
| NFR-5 | covered (F5 comments) | module split + README |
| NFR-6 | covered | real controls, real Got-it taps |
| NFR-7 | covered | bounded artifact names |
| AC-1..AC-7 | covered, except AC-5 partial (Round 3 F1) | matrix 15/15; AC-5 hidden-focus clause unexercised |
| AC-8 | covered (F1) | forced-failure run |
| AC-9 | covered (real run pending) | job contracts |
| AC-10 | covered | verify/build |
| AC-11 | covered | diff audit |
| AC-12 | partial | `integrated.md`; GitHub run pending |

## Findings

### Round 3 (final)

| ID | Severity | Where | Issue |
| --- | --- | --- | --- |
| F1 | Medium | `scripts/ui-regression/ranch.ts:511-528`, `scripts/ui-regression/run.ts:1075-1088` | The hidden-focus clauses are still decided by the harness. `focus-swap` ends with a real `click()` on the focusable `.dock-head` (`apps/client/src/hud/dock.ts:202-206`), so Chromium focuses it before the accordion hides More; `focusHidden` is therefore always `false` and `survivorVisible` always `true`, and deleting `keepFocusVisible` (`apps/client/src/hud/shell.ts:223-249`) would leave all 15 cells green. The desktop round trip resizes while focus sits on the dock head, which both tiers keep visible, so the spec edge case "desktop-to-phone resize while a surface control is focused" (`spec.md:123-124`, AC-5) is unexercised. The `focusInsideBefore` and `overflowOpen` clauses are real and stay. |
| F2 | Low | `scripts/ui-regression/run.ts:520-540` | `focus-swap` returns `dockOpen`, but `focusSwapViolations` never consumes it, so a swap where More closes without Actions opening still passes the desktop path. |
| F3 | Low | `verification/phase-R2.md:26-29` | The evidence says `survivorVisible` is "a real visible control in the surviving surface"; the code accepts any laid-out element outside `.hud-overflow`, including `document.body`. |

### Round 2

| ID | Severity | Where | Issue | Round 3 status |
| --- | --- | --- | --- | --- |
| F1 | Medium | `scripts/ui-regression/run.ts` (phone swap block), `ranch.ts` (`panelOpenSource`) | `panel-open-dock` ran `CLOSE_OTHERS` first, so More was closed by the harness before Actions opened and nothing asserted focus was inside More; the last focus change was the visible `.dock-head` click, so `focusHidden` read false for every application behaviour. The desktop `393 -> back` round trip had also been removed. | **partially closed** (Round 3 F1): precondition and tier change are now real; the hidden-focus clauses are not |
| F2 | Low | `scripts/ui-regression/run.ts` `resolveSelection` | The `scenarios.length * viewports.length === 0` guard was unreachable while `buildReport([])` returned `pass`. | closed |
| F3 | Low | `scripts/ui-regression/ranch.ts` occlusion message | `String(node.className)` is `"[object SVGAnimatedString]"` on an SVG occluder. | closed |


### Round 1

| ID | Severity | Where | Issue | Round 2 status |
| --- | --- | --- | --- | --- |
| F1 | High | `scripts/ui-regression/run.ts` selection | A non-empty `UI_SCENARIO`/`UI_VIEWPORT` that matched nothing filtered the matrix to zero cells and `buildReport([])` returned `pass`, exit 0; a mistyped `UI_FORCE_FAIL` target was a silent no-op. | closed |
| F2 | Medium | `scripts/ui-regression/ranch.ts` `PLAY_CUP` | `click({ force: true })` bypassed the harness's own hit test. | closed |
| F3 | Medium | `scripts/ui-regression/run.ts` resize clause | The FR-11 hidden-control check could never fail. | **not closed** (Round 2 F1) |
| F4 | Low | `scripts/ui-regression/run.ts` mature flow | `stableBefore` was read before the stable ever painted, so the hatch delta was structurally zero. | closed |
| F5 | Low | `scripts/ui-regression/run.ts` header comments | Header claimed a per-cell probe log; `CELL_CONCURRENCY` comment contradicted the code. | closed |

## Plan compliance

Four phases, 12 tasks, all delivered as planned. Phase 2 and Phase 3 needed
checkpoint repairs to the harness contracts (documented in their recovery
tables); no application source changed at any point.

## Debt

- NFR-4 runtime (~41-48 min vs a ten-minute target) is recorded as a deviation in
  the phase evidence and README, not met and not weakened. A follow-up could
  reduce round trips further or move the mature cell to a schedule, but the
  spec's own "should" was not bought by skipping cells.
- A real GitHub run of the `ui-regression` job is exercised by this track's PR.
- **Blocking (Round 3 F1):** the responsive hidden-focus clauses are still
  tautological. A third fix round is required before a PR, but both rounds the
  goal allowed are spent, so the track stops for the owner with the repair
  direction recorded below.
  - Replace the focus-setting click with a surface change that does not move
    focus (bubbled `MouseEvent` on `.dock-head`, or focus a More chip and press
    Escape), and treat `document.activeElement === document.body` as a failure.
  - For the desktop round trip, focus a control the phone tier hides (a care
    button inside an open creature plate), resize to 393, and assert focus moved
    to a visible control.
  - Consume `dockOpen` in `focusSwapViolations` (Round 3 F2) and correct or
    tighten the `survivorVisible` sentence in `phase-R2.md` (Round 3 F3).

## History

| Round | Verdict | Findings |
| --- | --- | --- |
| 1 | BLOCK | F1 High, F2/F3 Medium, F4/F5 Low |
| 2 | BLOCK (strict) | F1 Medium (Round-1 F3 not closed), F2/F3 Low; Round-1 F1/F2/F4/F5 closed |
| 3 | BLOCK (strict, final) | F1 Medium (Round-2 F1 only half closed), F2/F3 Low; Round-2 F2/F3 closed |


## Doc sync

`conductor/tech-stack.md` gained the harness entry; `metadata.json` records
`doc_sync: updated`.
