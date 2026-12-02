# Shard and tier the UI regression matrix so pull requests get fast feedback - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

The responsive harness runs fifteen cells (five scenarios × three viewports)
serially in one CI job that takes 2 h 21 m, of which 85% is `mature-ranch`
(1488.9 + 3006.8 + 2733.0 s on run `46849768013`). This track splits that work
into tiers: a pull request runs the twelve non-mature cells across four scenario
jobs of three cells (rebalanced from three of four on 2026-12-03 - see FR-1),
`mature-ranch` runs on `main` and nightly one job per viewport, and a
developer gets a three-cell end-to-end smoke in minutes instead of half an hour.
Diff-aware skipping stops documentation-only pull requests from paying anything.

## Problem / Motivation

Every pull request waits on a check whose slowest part is one scenario simulating
roughly fifty-six in-game days. The cost is concrete: six redundant full-matrix
re-runs were spent chasing runner-only failures in the track that introduced the
harness, and RM-23 exists only because of this wait. Locally the same problem
appears in miniature — `bun run test:ui` takes ~36 minutes, far too slow for the
inner loop, so developers either skip it or run nothing.

## Goals & Success Metrics

- **Goal:** pull-request feedback under ~15 minutes, with no coverage lost
  overall, and a local end-to-end smoke that finishes in about three minutes.
- **Metric:** measured wall clock of the slowest browser job on a PR run; the
  mature trio on `main`; and `bun run test:ui:smoke` locally.

## Scope

### In Scope

- Workflow matrix jobs with tiered triggers (pull request vs `main` + nightly).
- A tier selector in the harness: `--tier smoke | pr | mature | all`, exposed as
  `bun run test:ui:smoke`, `test:ui:pr`, `test:ui:mature`.
- Comma-separated `UI_SCENARIO` / `UI_VIEWPORT` lists so one job can run a shard.
- Diff-aware skip when nothing under `apps/`, `packages/`, or `scripts/` changed.
- Per-shard failure artifacts and workflow contract tests.

### Out of Scope

- Parallel child processes inside one harness run; the smoke tier answers the
  local need without orchestrating subprocesses.
- Shortening the mature flow, weakening any assertion, or changing cells and
  viewports.
- Application code, new dependencies, or a browser other than
  `@playwright/cli@0.1.22` with bundled Chromium.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | A pull request runs exactly the 12 non-mature cells, split into 4 jobs of 3 cells, one per scenario (`starter-ranch`, `ranch-accordion`, `modal-focus`, `spar-arena`), each on its own runner. Rebalanced on 2026-12-03 from the original 3 jobs of 4 cells: the specified third job summed to 568.5 s on the runner, over NFR-1's bound, while scenario shards peak at 458.2 s. | must |
| FR-2 | The 3 mature cells run on pushes to `main` and on a nightly schedule, one job per viewport, and never on pull requests. | must |
| FR-3 | `UI_SCENARIO` and `UI_VIEWPORT` accept comma-separated lists; an unknown token still fails every selected cell loudly and exits 1. | must |
| FR-4 | Browser jobs are skipped when every changed path is `conductor/**`, `docs/**` or a top-level `*.md` (stricter than "nothing under `apps/`, `packages/`, `scripts/`" so a workflow or script change always runs them); `Verify` keeps its pre-existing conductor-only carve-out, so it runs on every pull request that touches a path outside `conductor/`. | must |
| FR-5 | Each browser job uploads its own failure artifact (report JSON, screenshots, generated actions) named per shard. | must |
| FR-6 | `scripts/deploy/workflow.test.ts` pins the job names, matrix dimensions, tier triggers, skip rule, and the Bun/browser pins; no `paths-ignore`, no `needs:` on `Verify`. | must |
| FR-7 | `scripts/ui-regression/run.ts` accepts `--tier smoke \| pr \| mature \| all` (default `all`); `smoke` is exactly `starter-ranch/desktop`, `ranch-accordion/phone-portrait`, `spar-arena/phone-portrait`; `package.json` exposes `test:ui:smoke`, `test:ui:pr`, `test:ui:mature`. | must |
| FR-8 | The branch-protection context `UI regression (browser matrix)` is reported by a job that needs both browser jobs and fails whenever either result is not `success` or `skipped` (2026-12-03, after review found the required check went green while a mature shard was red). | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Slowest pull-request browser job ≤ 10 min on the standard runner, from measured cell costs. Measured on the first real run (PR #107, 2026-12-03): worst shard `ranch-accordion` **692 s = 11.5 min**. Recorded as debt with the remedy being per-viewport sharding of the heavy scenario; the cells themselves slow down under seven concurrent jobs, which the single-job estimate could not see. |
| NFR-2 | Mature trio wall clock ≤ 60 min on `main`, every viewport covered per run. |
| NFR-3 | No change to cell coverage, assertions, or the report schema; `bun run test:ui` with no tier runs all 15 cells exactly as today. |
| NFR-4 | No new dependencies; existing Bun and browser pins preserved. |
| NFR-5 | `bun run test:ui:smoke` completes in ≤ 3 min on the 20-core / 32 GB workstation, from a cold build. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | A pull-request run shows 4 browser jobs, one per scenario, totalling the 12 non-mature cells and no mature cell. | FR-1 |
| AC-2 | A push to `main` or a nightly run shows 3 mature jobs, one per viewport. | FR-2 |
| AC-3 | `UI_SCENARIO=ranch-accordion,modal-focus bun run test:ui` runs 6 cells; an unknown token inside a list fails all cells and exits 1. | FR-3 |
| AC-4 | A `docs/**` or top-level-`*.md` pull request skips the browser jobs and still runs `Verify`; a conductor-only pull request skips both browser jobs and `Verify`'s gate steps, while both jobs still conclude. | FR-4 |
| AC-5 | A deliberately forced failure in one shard uploads only that shard's artifact. | FR-5 |
| AC-6 | `bun test scripts/deploy/workflow.test.ts` fails if a job, matrix entry, trigger, or skip rule is removed. | FR-6 |
| AC-7 | `bun run test:ui:smoke` runs exactly the three named cells, exits 0, and finishes within 3 minutes locally. | FR-7 |
| AC-8 | Deleting either the pull-request job or the mature job from that aggregator's `needs`, or widening its pass arm beyond `success\|skipped`, fails `scripts/deploy/workflow.test.ts`. | FR-8 |

## Edge Cases

- Comma lists containing whitespace, duplicates, or an empty entry.
- A tier or filter selection that yields zero cells (must fail, never pass).
- An unknown `--tier` value (must fail loudly and name the accepted values).
- `--tier` combined with `UI_SCENARIO` / `UI_VIEWPORT` (intersection, never a
  silent widening).
- Nightly run with an unchanged `main` (must still run; maturity coverage is the
  point).
- New push on the same pull request cancelling the previous shard set — the
  cancellation must never be reported as a coverage pass.
- Failure-artifact name collisions across shards on the same SHA.

## Dependencies

- **Tracks:** `20261130-responsive-ui-regression` — complete, merged in
  `08475fcd`.
- **External:** GitHub Actions runners, existing `@playwright/cli@0.1.22`.

## Open Questions & Assumptions

- **Assumption:** the pull-request split is sized from measured cells. It was
  originally specified as 4/4/4 and shipped as 4x3 on 2026-12-03 because the
  third group summed to 568.5 s (FR-1 amendment); if a real run shows one shard
  dominated by `spar-arena`, the split may be rebalanced again
  without changing any criterion.
- **Assumption:** a nightly schedule is an acceptable maturity safety net; this
  repository has no merge queue.
- **Assumption:** the smoke tier's three cells are a proxy for end-to-end health,
  not exhaustive coverage; the full matrix stays the pre-merge gate on `main`.

## References

- Roadmap item RM-23.
- `conductor/archive/20261130-responsive-ui-regression/verification/phase-R3.md`
  — per-cell runner timings and the six matrix runs behind this track.
- `.github/workflows/ci.yml` — current single `ui-regression` job.
