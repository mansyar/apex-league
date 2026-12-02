# Pull request

- URL: https://github.com/mansyar/apex-league/pull/107
- Title: chore(ci): shard and tier the UI regression matrix for fast PR feedback
- Base: `main` (base sha `08475fcd5f183542f2a7c688b3749acb0c2cdd52`)
- Head: `chore/20261203-ci-matrix-shards`
- Opened: 2026-12-03

## Why

The 15-cell responsive harness was one job: ~36 min locally and 2 h 21 m on the
runner, paid on every pull request. It is now tiered (`--tier
smoke|pr|mature|all`) and sharded in CI, with a three-cell local smoke for the
development loop.

## What the PR itself proved

The workflow had never executed before this PR - the contract tests read it as
text - so its own checks were the first real observation (run `46931926997`):

| Job | Result | Wall clock |
| --- | --- | --- |
| `Verify (types, tests, biome, voxel determinism)` | success | 114 s |
| `UI regression (starter-ranch)` | success | 161 s |
| `UI regression (modal-focus)` | success | 341 s |
| `UI regression (spar-arena)` | success | 433 s |
| `UI regression (ranch-accordion)` | success | 692 s |
| `UI regression mature (${{ matrix.viewport }})` | skipped (no mature work on a PR) | 0 s |
| `UI regression (browser matrix)` | success | 4 s |

End to end: **11.5 min** instead of ~2 h 21 m. The required context concluded
green only after every shard did, which is the point of the aggregator.

## Carry-over

`NFR-1` asked for ≤10 min per pull-request job and the worst shard landed at
11.5 min; the estimate that chose four shards used cell times from the old
single-job run, before the cells competed with six other jobs for two cores.
Recorded in `review.md`, `verification/integrated.md` and `spec.md` as debt, with
the remedy being one viewport per job for the heavy scenario.

`AC-2`, `AC-4` and `AC-5` remain workflow-shape proofs - a `main` push, a
docs-only PR and a failing shard each need their own run.
