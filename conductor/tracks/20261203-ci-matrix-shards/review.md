# Review

Track: `20261203-ci-matrix-shards` — Shard and tier the UI regression matrix so
pull requests get fast feedback
Reviewer: `conductor-reviewer` (read-only subagent), strict mode
Range reviewed: `08475fcd5f183542f2a7c688b3749acb0c2cdd52..b83767dd`

## Verdict

**Round 1: BLOCK.** One High and four Medium findings, plus two Low. All seven
were fixed in Phase R1 (`verification/phase-R1.md`) and re-reviewed in Round 2.

## Summary

The tier selector, list filters and the shard layout are correct, and no filter
can widen a selection into a pull request. The High finding was in the
aggregator: `ui-regression-summary` read only the pull-request job's result, so
on `push`, `schedule` and `workflow_dispatch` — where that job is skipped by its
own `if` — the required context `UI regression (browser matrix)` reported green
without ever looking at the mature shards.

## Verification recorded at review time

| Command | Result | Summary |
| --- | --- | --- |
| `bun test --timeout 120000 scripts/deploy/workflow.test.ts` | pass | 53 pass / 0 fail / 178 expect() |
| `bun test --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts` | pass | 62 pass / 0 fail / 111 expect() |
| `bun run verify` | not re-run | recorded at the review head: exit 0, 4896 pass / 1 skip / 0 fail |
| `bun run build` | not re-run | recorded: exit 0 |

## Round 1 findings

| ID | Severity | Where | What | Disposition |
| --- | --- | --- | --- | --- |
| F1 | High | `.github/workflows/ci.yml` `ui-regression-summary` | `needs: ui-regression` only: on push/schedule/dispatch the PR job is `skipped`, so the required check passed while a mature shard could be red | Fixed: `needs: [ui-regression, ui-regression-mature]` and both results are evaluated; contract test asserts both variables and the exact `success|skipped` arm |
| F2 | Medium | `ci.yml` `verify` scope step | The predicate was widened to the docs-only pattern, so a docs-only PR concluded `Verify` without running anything, contradicting FR-4/AC-4 and the README | Fixed: Verify reverted to its conductor-only predicate, with a comment saying why it stays narrower, and a new contract test pins it (one grep, no `grep -q`, no `docs/`) |
| F3 | Medium | `scripts/deploy/workflow.test.ts` aggregator suite | The assertion `toContain("success|skipped")` also passed for `success|skipped|failure|cancelled`, and nothing forbade `continue-on-error` | Fixed: the arm is matched exactly, `not.toMatch(/success\|skipped\|/)` and `expect(ci).not.toContain("continue-on-error")` were added, and the misleading comment was corrected |
| F4 | Medium | `scripts/deploy/workflow.test.ts` shard suites | Adding `UI_VIEWPORT: desktop` to the PR job would have run 4 of 12 cells with every test green | Fixed: the PR job asserts no `UI_VIEWPORT`; the mature job asserts no `UI_SCENARIO` |
| F5 | Medium | `verification/integrated.md`, `spec.md` | The evidence table redefined AC-1 ("four shard jobs") and mis-mapped several FR/NFR IDs against the approved spec | Fixed: `spec.md` FR-1/AC-1/FR-4 amended with dated notes recording the 4-shard rebalance and the docs-only skip, and the integrated table now quotes each spec statement |
| F6 | Low | `scripts/ui-regression/run.ts` `parseTierArgv` | `--tier=smoke` was ignored and fell back to `all`, running all 15 cells | Fixed: the `--tier=<value>` spelling is parsed and validated; tests cover it including an unknown value |
| F7 | Low | `scripts/deploy/workflow.test.ts` trigger suite | A comment claimed a merge does not re-run Verify, which is false since `push: main` exists | Fixed: comment reworded to match the workflow header |

## Plan compliance

Every phase task in `plan.md` maps to a committed change and a verification
command. The rebalance from 3×4 to 4×3 PR shards is a recorded spec amendment
(FR-1/AC-1), not an unrecorded drift: the specified third job summed to 568.5 s
on the runner, over NFR-1's bound, while the scenario shards peak at 458.2 s.

## Debt and residual risk

- AC-1, AC-2, AC-4 and AC-5 remain workflow-shape proofs until GitHub runs the
  new jobs for real (`ci.yml` has never executed; the workspace has no YAML
  parser). The PR's own checks are the first observation.
- The required context depends on `ui-regression-summary` keeping its name.
  Documented in the workflow, the README and the integrated report; not
  enforceable from inside the repository.
- Mature coverage now lands on `main` rather than on the pull request, by
  design, with the nightly run as backstop.
- The docs-only skip is a heuristic: a behaviour change hidden in a `*.md` would
  skip the browser jobs.

## History

| Round | Verdict | Findings |
| --- | --- | --- |
| 1 | BLOCK (strict) | F1 High (aggregator ignored mature on push/schedule), F2/F3/F4/F5 Medium, F6/F7 Low |
| 2 | PASS WITH FINDINGS | Round 1 High closed in behaviour; one Medium aggregator-test gap and four Low drifts, all fixed in the R2 commit |

## Doc sync

`conductor/tech-stack.md` carries the `2026-12-03` tiering entry and the corrected
`2026-12-01` job-shape wording; `scripts/ui-regression/README.md` carries the
tier table, the CI shape, the skip rule and the measured costs.

## Round 2 (confirmation of the Round 1 fixes) — PASS WITH FINDINGS

Reviewed `b83767dd..e27c7a1a`. The required context is closed in behaviour: on
`pull_request` the mature job is `skipped` and the PR shards decide; on
`push`, `schedule` and `dispatch` the PR job is `skipped` and the mature shards
decide (or both decide, on a dispatch); `cancelled`/`failure`/empty fall to the
failure arm. No trigger leaves both jobs skipped, there is no `needs` cycle.

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| R2-F1 | Medium | The aggregator test could not distinguish an evaluated result from a declared one: deleting `"pr:$PULL_REQUEST_RESULT"` from the loop or flipping `status=1` to `status=0` kept it green | Fixed: loop list, `status=1`, `exit "$status"` and a hard-coded-success negative are pinned (190 expects) |
| R2-F2 | Low | `plan.md` Phase 2 still said three jobs | Fixed: four scenario jobs + dated rebalance note |
| R2-F3 | Low | `integrated.md` NFR-4 claimed three browser jobs | Fixed: two browser jobs, three Bun-pinned jobs |
| R2-F4 | Low | FR-4 promised `Verify` on every PR while its predicate keeps a conductor-only carve-out | Fixed: requirement states the carve-out (docs/markdown still run `Verify`) |
| R2-F5 | Low | No FR/AC covered the aggregator semantics | Fixed: added FR-8/AC-8 and mapped them |

Round 1 disposition after Round 2: F1 closed, F2 closed, F3 closed (arm) and
closed for the loop/failure path by R2-F1's repair, F4 closed, F5 closed, F6
closed, F7 closed, F8 closed.
