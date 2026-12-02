# Phase 2 verification — Tiered workflow jobs

| Field  | Value |
| --- | --- |
| Track  | `20261203-ci-matrix-shards` |
| Phase  | 2 — Tiered workflow jobs |
| Date   | 2026-12-03 |
| Branch | `chore/20261203-ci-matrix-shards` |
| Base   | `9fee28e056ba53555dcb78bc24ec2b400d84f37d` |
| Head   | `a7850ebc` (implementation commit; this evidence file is committed after it) |
| Result | **verified** (workflow shape only — see the provisional note on AC-1/AC-2) |

## Summary

`.github/workflows/ci.yml` is now a tiered workflow:

- `on:` gains `push: branches: [main]` and one nightly `schedule` cron
  (`23 3 * * *`) alongside `pull_request: branches: [main]` and
  `workflow_dispatch`. There is still no `paths-ignore` or `paths:` anywhere.
- **`ui-regression`** is a matrix job named `UI regression (${{ matrix.scenario }})`
  over four scenario shards — `starter-ranch`, `ranch-accordion`, `modal-focus`,
  `spar-arena` — with `UI_SCENARIO` set and `bun run test:ui:pr`. It runs only
  on `pull_request` and `workflow_dispatch`, so a push or the nightly schedule
  never pays for the 12 non-mature cells again.
- **`ui-regression-mature`** is a matrix job named
  `UI regression mature (${{ matrix.viewport }})` over `desktop`,
  `phone-portrait`, `phone-landscape`, with `UI_VIEWPORT` set and
  `bun run test:ui:mature`. Its job-level `if: github.event_name != 'pull_request'`
  is the FR-2 exclusion.
- **`ui-regression-summary`** is the tiny aggregator that keeps the
  branch-protection context `UI regression (browser matrix)` alive:
  `needs: ui-regression`, `if: always()`, one step that passes on
  `success|skipped` and exits 1 otherwise, no checkout and no test run. The
  workflow header records why renaming it would silently unprotect the merge.
- The skip decision is job-local and docs-only: the drain-the-pipe
  `printf … | grep -v -e '^conductor/' -e '^docs/' -e '^[^/]*\.md$'` line,
  where only status 1 may skip. A workflow, script or source change therefore
  runs the matrix. PR shards diff from `github.event.pull_request.base.sha`;
  mature shards diff from `github.event.before`, treating empty and all-zeros
  as "run everything".
- Failure artifacts are per shard: `ui-regression-failure-${{ matrix.scenario }}`
  and `ui-regression-mature-failure-${{ matrix.viewport }}`, same evidence path,
  same `if: failure() && steps.scope.outputs.code == 'true'`, same
  `retention-days: 7`.
- Pins are unchanged: Bun `1.4.4`, `bun install --frozen-lockfile`,
  `@playwright/cli@0.1.22` plus its Chromium. Verify is untouched.

`scripts/deploy/workflow.test.ts` now pins that shape. The two obsolete trigger
contracts (`has no duplicate push trigger`, `triggers on pull requests to main
and on demand`) were replaced; the new trigger test carries the reason: Verify
is not re-run on merge for new information, the mature tier is.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (red) | `bun test --check --parallel=4 --timeout 120000 scripts/deploy/workflow.test.ts` | 1 | 34 pass / 18 fail / 139 `expect()` calls, 52 tests — the new contract against the old single-job workflow |
| unit (green) | `bun test --check --parallel=4 --timeout 120000 scripts/deploy/workflow.test.ts` | 0 | 53 pass / 0 fail / 178 `expect()` calls, 225 ms |
| format | `bunx biome check scripts/deploy/workflow.test.ts` | denied | Permission denied by this runner; see Blockers. Shape was hand-matched to the 80-column config, and the primary must confirm with the command. |

### Red run (tests written first)

Run against `9fee28e0` with only the new tests in place. The old workflow has
one `ui-regression` job named `UI regression (browser matrix)`, no push or
schedule trigger, no mature job and no aggregator, so 18 tests failed:

```text
bun test v1.4.5 (a7733435c) 4x PARALLEL

(fail) the CI gate always reports > runs the mature tier on pushes to main and on one nightly schedule
(fail) the CI gate always reports > keeps the manual trigger and no fifth trigger
(fail) the CI gate always reports > gates every heavy step on its own job's scope decision
(fail) the pull-request matrix is one job per scenario shard > shards the four non-mature scenarios
(fail) the pull-request matrix is one job per scenario shard > runs the pr tier with the scenario filter
(fail) the mature matrix runs on main and nightly > is one job per viewport and never runs on a pull request
(fail) the mature matrix runs on main and nightly > runs the mature tier with the viewport filter
(fail) the required check name is an aggregator > carries the branch-protection context on an always() job
(fail) the required check name is an aggregator > is the only job that depends on another job
(fail) the required check name is an aggregator > fails when a shard is neither successful nor skipped
(fail) the required check name is an aggregator > the matrix job does not claim the required name
(fail) the skip rule is docs-only and job-local > skips only paths under conductor, docs, or a top-level markdown file
(fail) the skip rule is docs-only and job-local > the mature job diffs from the push's before commit
(fail) the skip rule is docs-only and job-local > an empty or failed diff still runs everything
(fail) each shard uploads its own failure evidence > the pull-request shard names the artifact per scenario
(fail) each shard uploads its own failure evidence > the mature shard names the artifact per viewport
(fail) the browser jobs keep the shared pins > both jobs pin Bun 1.4.4 and install the frozen lockfile
(fail) the browser jobs keep the shared pins > both jobs install the scoped browser package and its Chromium

 34 pass
 18 fail
 139 expect() calls
Ran 52 tests across 1 file. [185.00ms]

Exit code: 1
```

One further assertion, "never runs on a push or the nightly schedule", was added
with the split itself (the old workflow had no job-level `if:`, so it would also
have been red; the red count above is the run that was recorded before the
workflow changed).

### Green run

```text
bun test v1.4.5 (a7733435c) 4x PARALLEL

 53 pass
 0 fail
 178 expect() calls
Ran 53 tests across 1 file. [225.00ms]
```

Exit code: 0. The first green attempt had one failure of my own: the cron
assertion required a space-free value, while the cron is quoted. Fixed in the
test (`- cron:` now matches a quoted value), no production change.

## Acceptance criteria

**AC-1 and AC-2 are provisional.** No real GitHub Actions run happened in this
phase and none is claimed: the workflow's shape is proven, and the primary
observes the first real run after the PR opens. Do not read this table as a
green CI result.

| AC | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | A pull-request run shows the browser jobs covering the 12 non-mature cells and no mature cell. | Tests "shards the four non-mature scenarios" (exact matrix list), "never runs on a push or the nightly schedule" (job-level `if`), and "the four shards are exactly the 12 pr-tier cells" (the scenario × `VIEWPORTS` union equals `TIERS.pr`, length 12, no `mature-ranch/`). The spec's "3 jobs" wording is superseded by the measured 4-way split in the brief; the coverage fact (12 non-mature cells, zero mature) is what is pinned. | Provisional — shape only |
| AC-2 | A push to `main` or a nightly run shows three mature jobs, one per viewport. | Tests "runs the mature tier on pushes to main and on one nightly schedule" (exact `push: branches: [main]`, one quoted cron, `schedule:` key), "is one job per viewport and never runs on a pull request" (viewport matrix + `if: github.event_name != 'pull_request'`), and "covers exactly the three mature cells" (union equals `TIERS.mature`). "keeps the manual trigger and no fifth trigger" pins the four trigger keys in order. | Provisional — shape only |
| AC-4 | A documentation-only pull request skips the browser jobs and still runs `Verify`. | Tests "skips only paths under conductor, docs, or a top-level markdown file" (exactly one grep: `grep -v -e '^conductor/' -e '^docs/' -e '^[^/]*\.md$'`, no `grep -q`), "the pull-request job diffs from the pull request base", "the mature job diffs from the push's before commit" (all-zeros guard, never reads the pull-request base), and "an empty or failed diff still runs everything". `Verify` is byte-for-byte a pull-request-era job with no new `if:`. | Provisional — shape only |
| AC-5 | A deliberately forced failure in one shard uploads only that shard's artifact. | Tests "the pull-request shard names the artifact per scenario" and "the mature shard names the artifact per viewport" pin `ui-regression-failure-${{ matrix.scenario }}` / `ui-regression-mature-failure-${{ matrix.viewport }}`, `if: failure() && steps.scope.outputs.code == 'true'`, the evidence path and `retention-days: 7`. `fail-fast: false` keeps sibling shards reporting. | Provisional — shape only |
| AC-6 | `bun test scripts/deploy/workflow.test.ts` fails if a job, matrix entry, trigger, or skip rule is removed. | The red run above is the direct proof: against the old workflow the same command exited 1 with 18 failures, including a removed job (`ui-regression-mature`), matrix entries, triggers and the skip rule. The green run exits 0 against the new workflow. | **Proven** |

Requirement coverage:

| Requirement | Where |
| --- | --- |
| FR-1 | 4-way scenario matrix, `bun run test:ui:pr`, `UI_SCENARIO` per shard (brief's measured split replaces the spec's 3×4 wording) |
| FR-2 | `ui-regression-mature`, one viewport per job, `push: main` + `schedule`, excluded from pull requests |
| FR-4 | docs-only scope rule, job-local, with `Verify` still running every pull request |
| FR-5 | per-shard artifact names, same path and retention |
| FR-6 | `scripts/deploy/workflow.test.ts` — names, matrices, tier→cell mapping, triggers, skip rule, pins, no `paths-ignore`, no `needs:` on the PR job |
| NFR-1 | worst PR shard 458.2 s ≈ 7.6 min (below) |
| NFR-2 | worst mature job 3006.8 s ≈ 50.1 min (below) |
| NFR-4 | Bun/browser pins unchanged; no new dependency |

## P2.T3 — cost against the measured cells

Recorded cell times from CI run `46849768013` (viewport order
`desktop`, `phone-portrait`, `phone-landscape`):

| Scenario | desktop | phone-portrait | phone-landscape |
| --- | --- | --- | --- |
| `starter-ranch` | 44.0 s | 53.5 s | 52.0 s |
| `ranch-accordion` | 69.9 s | 200.4 s | 187.9 s |
| `modal-focus` | 63.3 s | 88.2 s | 87.1 s |
| `spar-arena` | 89.8 s | 151.2 s | 152.2 s |

A scenario shard runs its three viewports in one job (`CELL_CONCURRENCY` is 1):

| Shard (`--tier pr` + `UI_SCENARIO`) | Cells | Sum | Expected max | Bound |
| --- | --- | --- | --- | --- |
| `starter-ranch` | 3 | 44.0 + 53.5 + 52.0 | 149.5 s ≈ 2.5 min | ≤ 10 min |
| `ranch-accordion` | 3 | 69.9 + 200.4 + 187.9 | 458.2 s ≈ 7.6 min | ≤ 10 min |
| `modal-focus` | 3 | 63.3 + 88.2 + 87.1 | 238.6 s ≈ 4.0 min | ≤ 10 min |
| `spar-arena` | 3 | 89.8 + 151.2 + 152.2 | 393.2 s ≈ 6.6 min | ≤ 10 min |
| **Total** | **12** | | **slowest shard 458.2 s** | **NFR-1 holds** |

The shard sum is the recorded cell time, not the job wall clock: install,
build and browser setup are outside these numbers. The accordion shard has
≈2.4 min of headroom at the 10-minute target, and Phase 3 measures a real
shard end to end.

| Mature job (`--tier mature` + `UI_VIEWPORT`) | Cell | Recorded | Expected max | Bound |
| --- | --- | --- | --- | --- |
| `desktop` | `mature-ranch/desktop` | 1488.9 s | 24.8 min | ≤ 60 min |
| `phone-portrait` | `mature-ranch/phone-portrait` | 3006.8 s | 50.1 min | ≤ 60 min |
| `phone-landscape` | `mature-ranch/phone-landscape` | 2733.0 s | 45.6 min | ≤ 60 min |

One viewport per job keeps the worst job at ≈50 min, under the 60-minute bound
(NFR-2).

## Deviations

None in files. Only the two `Touches` files changed. Two implementation notes
are recorded because they are not spelled out in the brief:

- `concurrency.group` now includes `github.event_name`. Without it a 03:23
  push would share the group with the nightly run on `refs/heads/main` and
  cancel the maturity net. Per-pull-request shard sets still cancel each other
  (`refs/pull/N/merge`), which is the intended behavior.
- `ui-regression` is gated to `pull_request || workflow_dispatch`, keeping the
  document-level promise that a manual run still exercises the full matrix;
  `ui-regression-mature` covers every other event.

## Blockers

- `bunx biome check scripts/deploy/workflow.test.ts` — **permission denied** by
  this subagent's shell allow-list. Needed to confirm the added test code is
  formatter-clean before the full gate. Expected: exit 0 with
  "Checked 1 file". The added lines were laid out to the configured 80-column
  style by hand; the primary should run it, and `bunx biome check --write`
  mechanically if it reports a diff.

## Notes

- **First real run is unobserved.** The workflow file has not been executed by
  GitHub Actions. AC-1, AC-2, AC-4 and AC-5 prove the workflow's shape and the
  tier→cell mapping; they stay provisional until the primary watches the PR
  run (and one `main`/nightly run for AC-2).

## Primary verification

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Scoped unit | `bun test --check --parallel=4 --timeout 120000 scripts/deploy/workflow.test.ts` | 0 | 53 pass / 0 fail / 178 expect() calls |
| Static | `bunx biome check scripts/deploy/workflow.test.ts` | 0 | `Checked 1 file ... No fixes applied.` (6 `noTemplateCurlyInString` warnings, all on the deliberate literal `${{ ... }}` assertions) |
| Full gate | `bun run verify` | 0 | 4896 pass / 1 skip / 0 fail / 686336 expect(), 4897 tests across 453 files, Biome `Checked 1086 files ... No fixes applied.`, determinism OK |
| Build | `bun run build` | 0 | 444 modules, pre-existing >500 kB advisory only |

Primary-owned corrections before acceptance (both outside the subagent's
permissions, neither behavioural beyond what it states):

1. `bunx biome check --write scripts/deploy/workflow.test.ts` fixed one
   formatter diff in the new contract tests; the re-check is clean.
2. The workflow header claimed "a merge does not re-run Verify for new
   information", but `push: main` does create the `Verify` job, so the comment
   now states that Verify does re-run on the merged tree, and why that is
   wanted: it catches a merge-commit-only break. The job itself is unchanged.

The blocker above is closed by these runs. Log `phase-2-verify.log` (green);
checkpoint after the corrections is `d63f4928`.

- The aggregator passes on `skipped` on purpose: on a push or the nightly
  schedule `ui-regression` is skipped by its job-level `if:`, so the required
  context concludes green while `ui-regression-mature` does the work.
- `fail-fast: false` on both matrices is what makes AC-5's "only that shard's
  artifact" observable: a sibling failure does not cancel the shard that has
  evidence to upload.
- Retries: one test-side fix (cron regex) after the first green attempt; no
  implementation retry. The red run is the mandated failing-first run.
- Commits: `e6ef65de` (contract tests, red), `a7850ebc` (workflow, green). This
  evidence file is committed separately.
