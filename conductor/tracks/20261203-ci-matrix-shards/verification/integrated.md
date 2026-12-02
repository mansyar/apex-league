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

| ID | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| FR-1 | Pull requests run the 12 non-mature cells as parallel shards | covered (shape) | `ci.yml` `ui-regression` matrix of four scenario jobs; `workflow.test.ts` pins the matrix and `--tier pr` |
| FR-2 | Mature cells run in shards on `main` and nightly, never on a PR | covered (shape) | `ui-regression-mature` matrix of three viewports, `if: github.event_name != 'pull_request'`, `push: main` + `schedule` |
| FR-3 | Selection by tier and by list filters, tier authoritative | covered | `run.test.ts` tier/list/intersection suites; measured runs above used both |
| FR-4 | Each shard reports its own evidence | covered | `fail-fast: false`; artifact names `ui-regression-failure-<scenario>` and `ui-regression-mature-failure-<viewport>`; README documents both |
| FR-5 | The required check name is preserved | covered (shape) | `ui-regression-summary` `name: UI regression (browser matrix)`, `needs: ui-regression`, `if: always()`, passes only on `success|skipped` |
| FR-6 | Skip the browser work for a diff that touches no code | covered | docs-only grep (`conductor/`, `docs/`, top-level `*.md`); workflow and script changes still run |
| FR-7 | Local fast tier and scripts | covered | `--tier smoke` + three `test:ui:*` scripts; smoke measured at 147.9 s |
| NFR-1 | No pull-request shard exceeds 10 min | covered | worst recorded shard `ranch-accordion` 69.9+200.4+187.9 = 458.2 s ≈ 7.6 min (+~25 s build, ~40 s setup) |
| NFR-2 | No mature job exceeds 60 min | covered | worst recorded viewport 3006.8 s ≈ 50.1 min |
| NFR-3 | Selection errors never degrade to a green empty run | covered | `run.test.ts` zero-cell, unknown tier, unknown token, empty entry, `UI_FORCE_FAIL` cases |
| NFR-4 | The existing single-job behaviour stays available | covered | `test:ui` unchanged, default tier `all` = 15 cells |
| NFR-5 | Local smoke completes in ≤3 min | covered | 147.9 s measured, cold build included |
| AC-1 | A PR run shows four shard jobs | **provisional** | workflow shape pinned; needs one real PR run on this branch |
| AC-2 | A `main` push or the nightly run shows three mature jobs | **provisional** | shape pinned; needs one real `push`/schedule run |
| AC-3 | Tier and filter selection is exact | covered | `smoke` 3 named cells, `pr` 12, `mature` 3, `all` 15; list/whitespace/duplicate/intersection tests |
| AC-4 | Documentation-only diff runs no browser work | covered (shape) | docs-only grep in both browser jobs; `workflow.test.ts` pins it |
| AC-5 | A failing shard uploads only its own artifact | covered (shape) | per-shard artifact names + `fail-fast: false`; upload step gated on `failure()` |
| AC-6 | The contract tests fail against the old single-job workflow | covered | red run 34 pass / 18 fail recorded in `phase-2.md` |
| AC-7 | Local smoke is the three named cells and finishes in ≤3 min | covered | measured `RESULT pass 3/3` at 147.9 s |

AC-1, AC-2, AC-4 and AC-5 are workflow-shape proofs until GitHub runs the new
jobs; `ci.yml` has never been executed. They are recorded as provisional rather
than claimed, and the PR's own checks are the first real observation.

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
