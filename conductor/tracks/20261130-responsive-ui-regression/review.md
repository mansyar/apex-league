# Review: 20261130-responsive-ui-regression

## Verdict

**BLOCK** - Round 1. One High finding (empty-selection run reports pass 0/0),
two Medium (forced cup click bypasses the occlusion contract; the FR-11 resize
check cannot fail) and two Low. Fix round 1/2 opens below as Phase R1.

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

The blocking issue is in the harness's own exit contract, not in the product:
a filter value that matches no cell produces an empty report and exit 0, which
contradicts the README and would make the AC-8 fixture silently green.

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
| FR-11 | partial (F3) | toggle focus; resize clause unfalsifiable |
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

| ID | Severity | Where | Issue |
| --- | --- | --- | --- |
| F1 | High | `scripts/ui-regression/run.ts` ~1225-1233 | A non-empty `UI_SCENARIO`/`UI_VIEWPORT` that matches nothing filters the matrix to zero cells, and `buildReport([])` returns `pass`, `RESULT pass 0/0`, exit 0. A mistyped `UI_FORCE_FAIL` target is likewise a silent no-op, so the AC-8 evidence path can be green while proving nothing. `README.md` promises the opposite. |
| F2 | Medium | `scripts/ui-regression/ranch.ts` ~920-926 | `PLAY_CUP` falls back to `node.click({ force: true })`. Forced clicks skip the hit test and would still be routed to whatever covers the chip, so a real occlusion becomes a bypass and the harness loses the evidence it exists to produce. It is the harness's only `force: true`; `spar.test.ts` forbids it for spar sources and `ranch.test.ts` does not. |
| F3 | Medium | `scripts/ui-regression/run.ts` ~934-946 | The FR-11 hidden-control resize check cannot fail: the preceding close step leaves focus on `.dock-head`, which is visible at phone width too, so the "hidden control traps focus" clause is never exercised. |
| F4 | Low | `scripts/ui-regression/run.ts` ~830 | `stableBefore` is read before the stable modal has ever been painted, so it is structurally 0 and "hatching did not add a pet" degenerates to `stableAfter > 0`. |
| F5 | Low | `scripts/ui-regression/run.ts` 5-9, 73-74 | Header claims a per-cell probe log that does not exist; `CELL_CONCURRENCY` is 1 while its comment claims three keeps the suite under ten minutes. |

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

## Doc sync

`conductor/tech-stack.md` gained the harness entry; `metadata.json` records
`doc_sync: updated`.
