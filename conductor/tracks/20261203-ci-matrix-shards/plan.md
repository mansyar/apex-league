# Shard and tier the UI regression matrix so pull requests get fast feedback - Implementation Plan

> **Branch:** `chore/20261203-ci-matrix-shards`
> **Base:** `main` @ `08475fcd5f183542f2a7c688b3749acb0c2cdd52`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them. Acceptance for every phase is
> `bun run verify && bun run build`; the per-phase command below narrows the
> implementation loop.

## Phase 1: Tier selector and filter lists

- **Goal:** `run.ts` selects cells by tier and by comma-separated lists, and the
  three local scripts exist, with zero-cell and unknown-value paths still failing.
- **Depends on:** none
- **Covers:** FR-3, FR-7, NFR-3, AC-3, AC-7
- **Touches:** `scripts/ui-regression/run.ts`, `scripts/ui-regression/run.test.ts`,
  `scripts/ui-regression/README.md`, `package.json`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts`
- **Status:** verified

- [x] **P1.T1: Parse list filters and the tier flag** - covers: FR-3, FR-7
  - [x] **P1.T1.1: Split, trim and de-duplicate `UI_SCENARIO` / `UI_VIEWPORT` lists**
  - [x] **P1.T1.2: Add `--tier smoke|pr|mature|all` with one exported tier table**
  - [x] **P1.T1.3: Intersect tier with list filters; reject unknown tier, empty entries and unknown tokens with the accepted values named**
- [x] **P1.T2: Pin the selection contract in tests** - covers: AC-3, AC-7
  - [x] **P1.T2.1: Cover `smoke` (exactly three named cells), `pr` (12), `mature` (3), `all` (15)**
  - [x] **P1.T2.2: Cover whitespace, duplicates, empty entry, unknown token in a list, unknown tier, tier∩filter intersection**
  - [x] **P1.T2.3: Keep the existing unknown-value and `UI_FORCE_FAIL` failure messages intact**
- [x] **P1.T3: Expose the local scripts and document them** - covers: FR-7
  - [x] **P1.T3.1: Add `test:ui:smoke`, `test:ui:pr`, `test:ui:mature` to `package.json`**
  - [x] **P1.T3.2: Document tiers, filters and the smoke's coverage in the README**

**Result:** verified
**Checkpoint:** d0ce8cf6
**Evidence:** conductor/tracks/20261203-ci-matrix-shards/verification/phase-1.md

## Phase 2: Tiered workflow jobs

- **Goal:** CI runs the 12 non-mature cells in four scenario jobs of three cells
  on pull requests, the 3 mature cells in three viewport jobs on `main` and
  nightly, and skips browsers for diffs that touch no code path. (The approved
  spec said three jobs of four cells; rebalanced to 4x3 on 2026-12-03 because the
  specified third job summed to 568.5 s on the runner, over NFR-1 - see the
  FR-1/AC-1 amendment in `spec.md`.)
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-2, FR-4, FR-5, FR-6, NFR-1, NFR-2, NFR-4, AC-1, AC-2, AC-4, AC-5, AC-6
- **Touches:** `.github/workflows/ci.yml`, `scripts/deploy/workflow.test.ts`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 scripts/deploy/workflow.test.ts`
- **Status:** verified

- [x] **P2.T1: Write the workflow contract tests first** - covers: FR-6, AC-6
  - [x] **P2.T1.1: Pin job names, matrix entries and the tier→cell mapping**
  - [x] **P2.T1.2: Pin triggers (pull request vs `push: main` + `schedule`), the skip rule, artifact names, Bun and browser pins, no `paths-ignore`, no `needs:`**
  - [x] **P2.T1.3: Confirm the new tests fail against the current single-job workflow**
- [x] **P2.T2: Split the workflow into tiers** - covers: FR-1, FR-2, FR-4, FR-5
  - [x] **P2.T2.1: Replace `ui-regression` with a matrix job running `--tier pr` shards**
  - [x] **P2.T2.2: Add the mature job for `main` and nightly, one viewport per job**
  - [x] **P2.T2.3: Derive the skip flag from the diff against `apps/`, `packages/`, `scripts/` and upload per-shard artifacts**
- [x] **P2.T3: Check the split against measured cost** - covers: NFR-1, NFR-2
  - [x] **P2.T3.1: Confirm no pull-request shard exceeds 10 min and no mature job exceeds 60 min from the recorded timings**

**Result:** verified
**Checkpoint:** d63f4928
**Evidence:** conductor/tracks/20261203-ci-matrix-shards/verification/phase-2.md

Note on P2.T2.3: the skip flag is derived as "documentation-only" (every
changed path matches `conductor/**`, `docs/**` or a top-level `*.md`), which is
stricter than the plan's "nothing under `apps/`, `packages/`, `scripts/`"
phrasing — a workflow or config change must still run the matrix rather than
slip through the narrower reading.

## Phase 3: Measured proof and documentation

- **Goal:** the tiers are fast in fact, with timings recorded for the smoke, the
  pull-request shards and the mature jobs.
- **Depends on:** Phase 2
- **Covers:** NFR-5, AC-7
- **Touches:** `conductor/tech-stack.md`, `scripts/ui-regression/README.md`,
  `conductor/tracks/20261203-ci-matrix-shards/verification/`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P3.T1: Time the local smoke from a cold build** - covers: NFR-5, AC-7
- [x] **P3.T2: Time one pull-request shard and one mature viewport through their exact filters** - covers: NFR-1, NFR-2
- [x] **P3.T3: Record the tier table, the skip rule and the limits in the README and tech stack** - covers: NFR-5

**Result:** verified
**Checkpoint:** 8f1d1dec
**Evidence:** conductor/tracks/20261203-ci-matrix-shards/verification/phase-3.md, scripts/ui-regression/README.md, conductor/tech-stack.md


## Phase R1: Review fixes after round 1

- **Goal:** close the review's High finding (the aggregator ignored the mature
  job) and its contract, spec-drift and CLI-spelling findings without weakening
  any assertion.
- **Depends on:** Phase 3
- **Covers:** FR-1, FR-4, FR-6, FR-7, AC-4, AC-6
- **Touches:** `.github/workflows/ci.yml`, `scripts/deploy/workflow.test.ts`,
  `scripts/ui-regression/run.ts`, `scripts/ui-regression/run.test.ts`,
  `conductor/tracks/20261203-ci-matrix-shards/spec.md`,
  `conductor/tracks/20261203-ci-matrix-shards/verification/`,
  `conductor/tech-stack.md`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 scripts/deploy/workflow.test.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts`
- **Status:** verified

- [x] **R1.T1: Make the required context read both browser jobs** - covers: AC-2
- [x] **R1.T2: Restore Verify's own gate for documentation changes** - covers: FR-4, AC-4
- [x] **R1.T3: Tighten the aggregator and shard contracts** - covers: FR-6, AC-6
- [x] **R1.T4: Parse the `--tier=<value>` spelling** - covers: FR-7
- [x] **R1.T5: Amend the spec and the integrated evidence table** - covers: AC-1
- [x] **R1.T6: Correct the stale comment and the machine labels** - covers: none, docs

**Result:** verified
**Checkpoint:** see the acceptance commit
**Evidence:** conductor/tracks/20261203-ci-matrix-shards/verification/phase-R1.md

## Phase R2: Close the confirmation round's findings

- **Goal:** Make the aggregator's contract test fail if the required context
  could go green on a red shard again, and bring the plan, spec and evidence back
  into agreement with the shipped four-shard workflow.
- **Depends on:** Phase R1
- **Covers:** FR-4, FR-6, FR-8, AC-1, AC-8, NFR-4
- **Touches:** `scripts/deploy/workflow.test.ts`, `conductor/tracks/20261203-ci-matrix-shards/spec.md`, `plan.md`, `verification/integrated.md`, `verification/phase-R2.md`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 scripts/deploy/workflow.test.ts`
- **Status:** verified

- [x] **R2.T1:** Pin the aggregator's evaluation, not its declarations — covers: FR-8, AC-8
  - [x] R2.T1.1: Assert the literal loop list, `status=1` and `exit "$status"`
  - [x] R2.T1.2: Forbid a hard-coded success exit
- [x] **R2.T2:** Correct the plan, spec and evidence drifts — covers: FR-4, AC-1, NFR-4
  - [x] R2.T2.1: Phase 2 goal and the dated rebalance note
  - [x] R2.T2.2: FR-4 states the conductor carve-out; FR-8/AC-8 added
  - [x] R2.T2.3: NFR-4 and FR-8/AC-8 rows in `integrated.md`
- [x] **R2.T3:** Re-run the contract suite and the full gate — covers: FR-6

**Result:** verified
**Checkpoint:** the R2 fix commit
**Evidence:** conductor/tracks/20261203-ci-matrix-shards/verification/phase-R2.md