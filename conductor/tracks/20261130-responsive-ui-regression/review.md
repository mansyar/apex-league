# Review: 20261130-responsive-ui-regression

## Verdict

**BLOCK** - Round 2. Round-1 F1, F2, F4 and F5 are closed, but F3 is not: the
replacement phone focus-swap check is decided by the harness's own More-toggle
click and reads focus after a click on the visible dock head, so it cannot
fail, and the desktop resize round trip that was the only live tier change was
deleted. Two new Lows (dead zero-cell guard; SVG occluder naming). Strict mode
is on, so the Medium blocks. Fix round 2/2 opens below as Phase R2.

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
0). Round 2 confirms that contract and the forced-click removal, and blocks on
the one remaining blind spot: the responsive hidden-focus clause still cannot
fail, so FR-11 and AC-5 would be recorded as covered without evidence.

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
| FR-11 | partial (Round 2 F1) | toggle focus; hidden-focus clause still unfalsifiable until R2 lands |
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
| AC-1..AC-7 | covered | matrix 15/15 |
| AC-8 | covered (F1) | forced-failure run |
| AC-9 | covered (real run pending) | job contracts |
| AC-10 | covered | verify/build |
| AC-11 | covered | diff audit |
| AC-12 | partial | `integrated.md`; GitHub run pending |

## Findings

### Round 2

| ID | Severity | Where | Issue |
| --- | --- | --- | --- |
| F1 | Medium | `scripts/ui-regression/run.ts` (phone swap block), `ranch.ts` (`panelOpenSource`) | `panel-open-dock` runs `CLOSE_OTHERS` first, so More is closed by the harness before Actions is opened and nothing asserts focus was inside More; the last focus change is the visible `.dock-head` click, so `focusHidden` reads false for every application behaviour. The desktop `393 -> back` resize round trip was also removed, leaving no cell that exercises `onViewportChange`. |
| F2 | Low | `scripts/ui-regression/run.ts` `resolveSelection` | The `scenarios.length * viewports.length === 0` guard is unreachable after the two throws, while `buildReport([])` still returned `pass`, so the "never 0/0" invariant lived only in `main()`. |
| F3 | Low | `scripts/ui-regression/ranch.ts` occlusion message | `String(node.className)` is `"[object SVGAnimatedString]"` on an SVG occluder, so the message can read `occluded by svg.[object`. |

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

- NFR-4 runtime (~47.9 min vs a ten-minute target) is recorded as a deviation in
  the phase evidence and README, not met and not weakened. A follow-up could
  reduce round trips further or move the mature cell to a schedule, but the
  spec's own "should" was not bought by skipping cells.
- A real GitHub run of the `ui-regression` job is exercised by this track's PR.

## History

| Round | Verdict | Findings |
| --- | --- | --- |
| 1 | BLOCK | F1 High, F2/F3 Medium, F4/F5 Low |
| 2 | BLOCK (strict) | F1 Medium (Round-1 F3 not closed), F2/F3 Low; Round-1 F1/F2/F4/F5 closed |

## Doc sync

`conductor/tech-stack.md` gained the harness entry; `metadata.json` records
`doc_sync: updated`.
