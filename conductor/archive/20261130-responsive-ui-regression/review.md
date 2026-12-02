# Review: 20261130-responsive-ui-regression

## Verdict

**PASS WITH FINDINGS** - Round 6. Round 5's technical conclusion stands (the
round-3 Medium is genuinely closed: `focus-swap` dispatches a bubbled
`MouseEvent` on `.dock-head` so the precondition is set by the app's focus move
and only `keepFocusVisible` can satisfy the outcome; a body fallback or a
non-focusable survivor fails; `dockOpen` is consumed; the desktop tier round
trip starts on `.rename-button` inside a plate the 393 px tier hides and the
cell refuses to judge unless the plate is closed and not laid out). Round 6
reviewed the CI-scale repair after the first real run of the new job lost five
cells to runner scale and found one Medium and two Lows, all fixed in
`379d6614`: the `.cup-speed` tap is idempotent again (a two-way toggle now
converges on `aria-pressed === "true"` instead of counting taps), the wait that
governs that path is the named `CUP_RESULT_TIMEOUT_MS = 120_000` rather than a
literal mis-cited as `BOUT_TIMEOUT_MS`, and a killed CLI reports
`timed out after 300000 ms` instead of `(no output)`. Pins moved to the live
`play-full-cup` source. Re-proof at `379d6614`: 15/15 cells (2168.1 s) and
`4859 pass / 1 skip / 0 fail`.

## Summary

The harness is well built and its scope and CI work are clean: only `.github`,
`.gitignore`, `package.json` (`test:ui`), `scripts/**` and `conductor/**`
changed; no `apps/**`, `packages/**`, dependency, lockfile, sim or save change.
The reviewer confirmed the phase slices (shared CLI seam and child-process
server; ranch/modal matrix with real hit tests and real Got-it taps; spar arming
and inertness; the separate `ui-regression` CI job with a job-local
drain-the-pipe scope decision, Bun `1.4.4`, scoped `@playwright/cli@0.1.22`, and
failure-only artifact upload, `Verify` untouched, no `paths-ignore`, no
`needs:`). Round 4 also confirmed the cup-CTA readiness fix (`5fe9f403`) does not
force a click or mask an occlusion.

Round 1 blocked the exit contract (an unknown filter reported `pass 0/0`, exit
0). Round 2 blocked the responsive hidden-focus clause and two Lows. Round 3
confirms the exit contract, the empty-report invariant and the SVG naming fix,
and blocks on the same hidden-focus clause, now narrowed to the one thing still
missing: a surface change that the harness does **not** itself perform with a
click that moves focus.


## Verification recorded (primary, on the final tree)

| Check | Result |
| --- | --- |
| `bun run test:ui` | `ui: RESULT pass 15/15`, `ui-exit=0`, cell time 2169.4 s (~36.2 min) at `76b8e15b` |
| `bun test --check --parallel=4 --timeout 120000` (workflow + harness suites) | 124 pass / 0 fail / 535 expect() (plus 65 pass / 111 expect() on smoke + run) |
| `bunx biome check scripts/deploy/workflow.test.ts scripts/ui-regression/README.md` | `Checked 1 file ... No fixes applied.` |
| `bun run verify` | 4857 pass / 1 skip / 0 fail / 686236 expect(), Biome 1084 files clean, determinism OK |
| `bun run build` | exit 0 |
| `UI_FORCE_FAIL=spar-arena/phone-portrait` | `RESULT fail 0/1`, exit 1, violation `forced failure for evidence`, screenshot written |
| Diff scope audit | 55 files, +8234/-80 (22 files, +6236/-79 outside `conductor/`); outside `conductor/` only `.github`, `.gitignore`, `package.json`, `scripts/**` and the out-of-track phase-agent model pin `.opencode/agents/conductor-phase.md` |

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
| FR-11 | covered (Round 4) | swap and round trip are falsifiable: the harness never focuses the survivor, the plate is proven folded-and-not-laid-out, and `focusOnBody`/`survivorFocusable`/`dockOpen` are all consumed |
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
| AC-1..AC-7 | covered | matrix 15/15; AC-5 hidden-focus clause exercised live in the desktop accordion cell |
| AC-8 | covered (F1) | forced-failure run |
| AC-9 | covered (real run pending) | job contracts |
| AC-10 | covered | verify/build |
| AC-11 | covered | diff audit |
| AC-12 | partial | `integrated.md`; GitHub run pending |

## Findings

### Round 6 (CI-scale repair review)

| ID | Severity | Where | Issue | Status |
| --- | --- | --- | --- | --- |
| F1 | Medium | `scripts/ui-regression/ranch.ts` `PLAY_CUP` coach branch | The bounded speed tap was not idempotent: `.cup-speed` is a two-way toggle (`aria-pressed` true = already fast, labelled "Normal speed"), so counting taps flips parity and `break` on the first miss could leave the bout paced — and the comment cited `BOUT_TIMEOUT_MS` for a path actually bounded by a literal 60 s wait. | fixed in `379d6614`: both the `PLAY_CUP` and standalone `cup-speed` sources converge on `aria-pressed === "true"` (bounded 5 s per try) and report `speedMissed`; the wait is now `CUP_RESULT_TIMEOUT_MS = 120_000`, interpolated into the generated source |
| F2 | Low | `scripts/browser/cli.ts` | A spawn killed at `CLI_TIMEOUT_MS` (null exit code, empty streams) still reported the opaque `(no output)`, so the next CI failure would be undiagnosable. | fixed in `379d6614`: branches on `proc.exitCode === null` and reports `timed out after 300000 ms`, pinned in `cli.test.ts` |
| F3 | Low | `scripts/ui-regression/ranch.test.ts` | Two new pins asserted text inside `actionSource("cup-speed")`, an action no scenario invokes, so the live `play-full-cup` shape was unpinned. | fixed in `379d6614`: the live source is asserted to contain the convergence, `speedMissed`, `timeout: 5000` and `timeout: 120000`; the `cup-speed` pins now assert the same convergence |

### Round 5

| ID | Severity | Where | Issue | Status |
| --- | --- | --- | --- | --- |
| F1 | Low | `plan.md` R3 Result, `verification/phase-R3.md`, `verification/integrated.md` | The `76b8e15b` head was not propagated: plan still quoted 15/15 @ `1ecb0775`, 92/485 and gate 4851; `phase-R3.md` still named `5fe9f403` as the acceptance head; `integrated.md` ended at the `5fe9f403` matrix. | fixed: plan Result/Checkpoint now `76b8e15b` with the final numbers; `phase-R3.md` acceptance head, commit list and status corrected; `integrated.md` gained the round-4/final-head section |
| F2 | Low | `verification/phase-R3.md` | One sentence conflated the 195-232 s and 176.29 s gate durations and asserted the stale-process residency as causation rather than correlation. | fixed: split into the two durations and labelled the residency a suspected cause, with the established facts stated instead |
| F3 | Low | `review.md` | Verification table still carried round-1 numbers (4828 / 686134, 105 / 510, "50 files, +6618/-79"), a "Blocking (Round 3 F1) … third fix round required" debt bullet sat under a PASS verdict, and the scope sentence omitted the out-of-track phase-agent model pin. | fixed: numbers now 4857 / 686236, 124 / 535, 55 files +8234/-80; the blocking bullet is closed; the scope sentence names `.opencode/agents/conductor-phase.md` |
| F4 | Low | `metadata.json` | Still `review_verdict: "BLOCK"` with `review_rounds: 4` under a PASS review. | fixed: `review_verdict: "PASS"`, `review_rounds: 5`, `doc_sync: "complete"` |

### Round 4

| ID | Severity | Where | Issue | Status |
| --- | --- | --- | --- | --- |
| F1 | Low | `scripts/ui-regression/run.ts:1119-1124` | The shrink guard asserted the plate's collapsed class, but a collapsed plate keeps its head row laid out and the real hide comes from the sibling-open `:has` rule. Forward-only risk: if that rule moved, the rename button would stay visible and the cell would pass while claiming the hidden-control case. | fixed in `bd0107c6` via `foldViolations` (fails when the plate is open **or** still `visible`) |
| F2 | Low | `scripts/ui-regression/run.ts:1345-1353` | The cup-open failure path dropped `violations()` wholesale, which also removed the console-error and failed-request rules. | fixed in `bd0107c6` via `transportViolations()` in `smoke.ts`, reused inside `violations()` and appended in that branch |
| F3 | Low | `verification/phase-R3.md:3-34` | Status still said "in progress" and the scoped block showed the pre-fix snapshot. | fixed: status, head and snapshots corrected |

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

### Round 7 — the real CI runs (harness only, no product finding)

The new job ran four times on GitHub's 2-core runner and each run exposed
harness assumptions calibrated to a fast machine. Every fix below raises a
wait or converts a forced count into a state check; none weakens an assertion,
and `force: true` stays banned.

| ID | Where | Issue | Fix |
| --- | --- | --- | --- |
| F1 | `scripts/ui-regression/ranch.ts` `PLAY_CUP` | A 30 s `getAttribute` on a pill that re-renders became a cell failure; a 5 s occlusion wait aborted when the previous cup screen was still dismissing. | Bounded `pressed()` read; occlusion retried while the cover is inside `.cup-overlay` (`f6172e3c`). |
| F2 | `scripts/ui-regression/ranch.ts` `ACCORDION_ORDERS` | The panel was sampled at the start of its CSS slide. | Wait (bounded 20 s) for the opened panel's rect to enter the viewport (`f6172e3c`, `391b1986`). |
| F3 | `scripts/ui-regression/ranch.ts` `PLAY_CUP` | The click retried three frames, then reported a settling control as a defect. | Retry against a 30 s deadline; `never settled for a click` only after it expires (`391b1986`). |
| F4 | `scripts/ui-regression/run.ts` tier round trip | The probe was read before the app's focus rescue landed a frame later. | `settleFocus()` polls (bounded 20 s) before judging; the two violations still fire if the rescue never happens (`691ee2b1`). |
| F5 | `scripts/ui-regression/spar.ts` `SPAR_SPEED` | A cosmetic speed pill could throw a 30 s timeout and fail the cell. | Bounded read and click, miss returns `clicked: false` (`691ee2b1`). |
| F6 | `scripts/browser/cli.ts` | The 300 s CLI budget expired on a 340 s batched accordion action. | `CLI_TIMEOUT_MS = 600_000`, with the observed time named in the comment (`691ee2b1`). |

Runtime is recorded as debt, not hidden: at CI speed the three `mature-ranch`
cells are 175 min of a 204 min job. RM-23 carries sharding, PR tiering and the
conductor-only skip.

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
- **Closed (Round 3 F1).** The responsive hidden-focus clauses are no longer
  tautological: the swap dispatches a non-focusing `MouseEvent`, the survivor
  must be visible and focusable and not `document.body`, `dockOpen` is consumed,
  and the desktop round trip starts on `.creature-plate .rename-button` inside a
  plate the 393 px tier folds and hides. Deleting `keepFocusVisible` or the
  `onViewportChange` rescue now fails the cell.
- Open follow-up, not blocking: a host with slow disks can push the sim
  `gatekeeper-reach` climb test past its 60 s timeout when stale browser
  processes are still resident. It passes standalone in ~18 s and green in the
  final gate; recorded in `phase-R3.md`.

## History

| Round | Verdict | Findings |
| --- | --- | --- |
| 1 | BLOCK | F1 High, F2/F3 Medium, F4/F5 Low |
| 2 | BLOCK (strict) | F1 Medium (Round-1 F3 not closed), F2/F3 Low; Round-1 F1/F2/F4/F5 closed |
| 3 | BLOCK (strict, final) | F1 Medium (Round-2 F1 only half closed), F2/F3 Low; Round-2 F2/F3 closed |
| 4 | PASS WITH FINDINGS | Round-3 F1 closed; F1/F2/F3 Low, all fixed in `bd0107c6` |
| 5 | PASS WITH FINDINGS | No technical finding; four Lows, all evidence/state only, fixed before the PR |
| 6 | PASS WITH FINDINGS | One Medium (speed-tap parity) and two Lows, all fixed in `379d6614`; verdict PASS with the fixes recorded |
| 7 | PASS (no product finding) | Harness-only races found by four real CI runs (F1–F6 above), fixed in `f6172e3c`, `391b1986`, `691ee2b1`; runtime debt carried by RM-23 |
| 8 | PASS WITH FINDINGS (scope amendment) | Fifth CI run found one real product defect — focus recovery bailed when a slow device had already moved focus to `<body>` — plus one harness timing race, both fixed in `dcfb3836`. Sixth/seventh runs isolated a second real defect: the phone `.hud-ranch` implicit grid column sized to min-content, so sheets overhung the right edge by 13 px on Linux; fixed in `7d6c922f` and `da71c177` and proved by a one-cell run on the runner. Both changes sit outside the original `scripts/`+CI scope; flagged here and in the PR |
| — | CI green | Run `46849768013` at `57c72fbc`: `Verify` ✓ 2 m 17 s and `UI regression` ✓ `RESULT pass 15/15` (2 h 21 m), job conclusion `success`. The matrix is green on the platform that found the defects |


## Doc sync

`conductor/tech-stack.md` gained the harness entry; `metadata.json` records
`doc_sync: updated`.
