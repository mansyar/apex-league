# Integrated Verification

Track: `20261203-ci-matrix-shards` — Shard and tier the UI regression matrix so
pull requests get fast feedback
Base: `08475fcd5f183542f2a7c688b3749acb0c2cdd52` (`origin/main`)
Phase checkpoints: P1 `d0ce8cf6`, P2 `d63f4928`, P3 `8f1d1dec`

## End-to-end wiring

The three pieces are one chain, and each link was exercised locally:

1. **Selection** (`scripts/ui-regression/run.ts`) — `--tier smoke|pr|mature|all`
   plus comma-separated `UI_SCENARIO`/`UI_VIEWPORT`. The tier is the authority:
   filters intersect it and can never widen it, so a job that sets
   `UI_SCENARIO` cannot pull a mature cell back into a pull request. Unknown
   tier, unknown token, empty list entry, zero-cell intersection and an
   out-of-selection `UI_FORCE_FAIL` all fail loudly; the matrix can never report
   `pass 0/0`.
2. **Scripts** (`package.json`) — `test:ui:smoke`, `test:ui:pr`, `test:ui:mature`
   build once and pass the tier; `test:ui` is unchanged and still runs all 15.
3. **Workflow** (`.github/workflows/ci.yml`) — four scenario shards on
   `pull_request` (12 cells, `--tier pr` ∩ `UI_SCENARIO`), three viewport shards
   on `push: main` and the nightly `23 3 * * *` schedule (3 cells,
   `--tier mature` ∩ `UI_VIEWPORT`), and `ui-regression-summary` carrying the
   required branch-protection name `UI regression (browser matrix)` with
   `needs` + `if: always()`. Browser jobs are skipped only for a
   documentation-only diff.

Measured together on this branch (20-core / 32 GB workstation, stale Playwright
processes killed first):

| Tier | Command | Cells | Exit | Wall clock |
| --- | --- | --- | --- | --- |
| Smoke | `bun run test:ui:smoke` | 3/3 pass | 0 | 147.9 s (2 min 28 s), cold build included |
| PR shard | `UI_SCENARIO=modal-focus bun run test:ui:pr` | 3/3 pass | 0 | 179.8 s (3 min 0 s) |
| Mature viewport | `UI_VIEWPORT=desktop bun run test:ui:mature` | 1/1 pass | 0 | 710.5 s (11 min 51 s) |

Cell detail: `starter-ranch/desktop 30.2 s`, `ranch-accordion/phone-portrait
34.6 s`, `spar-arena/phone-portrait 79.5 s`; `modal-focus 56.9/60.2/60.5 s`;
`mature-ranch/desktop 708.6 s`.

## Requirements

| ID | Requirement (from `spec.md`) | Status | Evidence |
| --- | --- | --- | --- |
| FR-1 | A PR runs the 12 non-mature cells in 4 scenario jobs of 3 cells each | covered (shape) | `ci.yml` `ui-regression` matrix of `starter-ranch`, `ranch-accordion`, `modal-focus`, `spar-arena`; `workflow.test.ts` pins the matrix and `--tier pr` |
| FR-2 | The 3 mature cells run on `push: main` and nightly, one job per viewport, never on a PR | covered (shape) | `ui-regression-mature` matrix of three viewports, `if: github.event_name != 'pull_request'`, `push: main` + `schedule` |
| FR-3 | `UI_SCENARIO`/`UI_VIEWPORT` take comma-separated lists; an unknown token fails loudly | covered | `run.test.ts` list, whitespace, duplicate, empty-entry and unknown-token suites |
| FR-4 | Browser jobs skip a documentation-only diff (as amended 2026-12-03); `Verify` still runs on every PR | covered (shape) | docs-only deny-list in both browser jobs; `Verify` keeps its own conductor-only predicate, now pinned; `workflow.test.ts` covers both |
| FR-5 | Each browser job uploads its own per-shard failure artifact | covered (shape) | `ui-regression-failure-<scenario>`, `ui-regression-mature-failure-<viewport>`, `fail-fast: false`, `if: failure()` |
| FR-6 | `workflow.test.ts` pins jobs, matrix, triggers, skip rule and pins; no `paths-ignore`, no `needs:` on Verify | covered | red 34/18 then green 55/0; `paths-ignore` and `needs`-on-Verify assertions |
| FR-7 | `--tier smoke\|pr\|mature\|all` (default `all`), the three smoke cells, three `test:ui:*` scripts | covered | `run.test.ts` tier suites, `parseTierArgv` (both spellings), `package.json`, measured smoke |
| FR-8 | The required context is reported by a job needing both browser jobs, failing when either is not `success`/`skipped` | covered (shape) | `ci.yml` `ui-regression-summary`; `workflow.test.ts` pins the loop, `status=1`, `exit "$status"`, the exact pass arm, and forbids `continue-on-error` |
| NFR-1 | Slowest PR browser job <= 10 min from measured cell costs | covered | worst recorded shard 458.2 s + ~65 s overhead ≈ 8.7 min |
| NFR-2 | Mature trio <= 60 min on `main`, every viewport covered per run | covered | worst recorded viewport 3006.8 s + ~65 s ≈ 51.2 min; three jobs cover all viewports |
| NFR-3 | No change to cell coverage, assertions or report schema; bare `test:ui` runs all 15 | covered | `report.ts` untouched, cell count asserted at 15, `test:ui` unchanged |
| NFR-4 | No new dependencies; Bun and browser pins preserved | covered | `package.json` has no new dependency; all three Bun-pinned jobs (Verify, both browser jobs) pin `1.4.4`, and both browser jobs install the scoped `@playwright/cli@0.1.22` |
| NFR-5 | `test:ui:smoke` <= 3 min on the 20-core / 32 GB workstation, cold build | covered | 147.9 s measured (`phase-3-timings.log`) |
| AC-1 | A PR run shows 4 browser jobs, 12 non-mature cells, no mature cell | **provisional** | workflow shape pinned; needs one real PR run |
| AC-2 | A `main` push or nightly run shows 3 mature jobs, one per viewport | **provisional** | shape pinned; needs one real `push`/schedule run |
| AC-3 | `UI_SCENARIO=ranch-accordion,modal-focus bun run test:ui` runs 6 cells; unknown token fails all | covered | `run.test.ts` six-cell intersection and unknown-token cases |
| AC-4 | A documentation-only PR skips the browser jobs and still runs `Verify` | **provisional** | both predicates pinned in `workflow.test.ts`; needs one real docs-only PR run |
| AC-5 | A forced failure in one shard uploads only that shard's artifact | **provisional** | per-shard names + `fail-fast: false`; needs one real failing run |
| AC-6 | `bun test scripts/deploy/workflow.test.ts` fails if a job, matrix entry, trigger or skip rule is removed | covered | red run 34 pass / 18 fail against the old workflow, green 55 / 0 after |
| AC-7 | `test:ui:smoke` runs exactly the three named cells, exits 0, under 3 minutes | covered | `RESULT pass 3/3` at 147.9 s |
| AC-8 | Dropping either job from the aggregator's `needs`, or widening its pass arm, fails the contract suite | covered | `workflow.test.ts` aggregator suite (loop, `status=1`, `exit "$status"`, exact arm) |

Amendments recorded during implementation (both approved by the spec's own
rebalance/assumption notes, and both reflected in `spec.md`): FR-1/AC-1 changed
from 3 jobs of 4 cells to 4 scenario jobs of 3 cells because the specified third
job summed to 568.5 s on the runner and would have breached NFR-1; FR-4's skip
clause was written as the documentation-only deny-list actually shipped.
## Scope audit

`git diff --stat 08475fcd..HEAD` — 16 files, +1845/−158. Outside `conductor/`
(6 files, +952/−152):

- `.github/workflows/ci.yml` — tiered jobs, aggregator, triggers, docs-only scope
- `package.json` — three tier scripts
- `scripts/deploy/workflow.test.ts` — job-aware contract tests
- `scripts/ui-regression/run.ts`, `run.test.ts` — tier table, list filters, tests
- `scripts/ui-regression/README.md` — tiers, filters, measured costs, CI shape

No `apps/**`, `packages/**`, lockfile, save-format, dependency or sim change; the
application surface is untouched, so the product behaviour cannot regress. This
track changes the harness and the pipeline that guards it.

## Gate

| Command | Exit | Summary |
| --- | --- | --- |
| `bun run verify` | 0 | 4896 pass / 1 skip / 0 fail / 686336 expect(); 4897 tests across 453 files; Biome `Checked 1086 files ... No fixes applied.`; determinism OK |
| `bun run build` | 0 | 445 modules; pre-existing >500 kB chunk-size advisory only |

Phase-level gates, all green: P1 4879/1/0 (`phase-1-verify2.log`), P2 4896/1/0
(`phase-2-verify.log`), P3 4896/1/0 (`phase-3-verify.log`).

## Residual risks and debt

1. **The workflow has not run on GitHub yet.** A YAML or expression mistake is
   only detectable there; there is no YAML parser in the workspace and the
   contract tests read the file as text. The first PR run is the check.
2. **The required context depends on the aggregator.** If someone renames
   `ui-regression-summary`, or deletes it, branch protection silently loses its
   required check. The workflow comments and a contract test both say so, but
   nothing can enforce it from inside the repository.
3. **Mature coverage is no longer on the pull request.** A regression that only
   the mature-ranch cells can see now lands on `main` before it is caught, and
   the nightly run is the backstop. This is the deliberate trade recorded in the
   spec, not an oversight.
4. **Docs-only skip is a heuristic.** A change that alters behaviour while
   touching only `*.md` (for example a fixture embedded in Markdown that a test
   reads) would skip the browser jobs.
