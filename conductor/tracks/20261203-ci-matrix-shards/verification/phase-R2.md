# Phase R2 — the confirmation round's findings

**Status:** verified
**Base:** `e27c7a1a`
**Range reviewed by Round 2:** `b83767dd..e27c7a1a`

Round 2 returned **PASS WITH FINDINGS**: the Round 1 High is closed in
behaviour — on `pull_request`, `push: main`, `schedule` and `workflow_dispatch`
at least one browser job genuinely runs, and its result decides the required
context — with one Medium contract-test gap and four Low drifts.

## F1 (Medium) — the aggregator test could not tell "evaluated" from "declared"

`toContain("needs.ui-regression.result")` was satisfied by the `env:` line alone,
and `toContain("exit")` by `exit 0`. Deleting `"pr:$PULL_REQUEST_RESULT"` from the
loop, or flipping `status=1` to `status=0`, kept the suite green while turning the
required check green on a red shard.

Fixed by pinning the evaluation rather than the declaration:

- the literal loop list `for pair in "pr:$PULL_REQUEST_RESULT" "mature:$MATURE_RESULT"`;
- `status=1` on its own line (the failure arm);
- `exit "$status"` (the final exit);
- `not.toMatch(/exit 0(?!"?\$)/)`, so a hard-coded success exit fails.

Combined with the existing exact arm regex, any of the three reintroductions now
fails the suite.

## F2 (Low) — the plan still described three jobs

Phase 2's goal now says four scenario jobs of three cells, with a dated note
recording why the approved 3x4 split was rebalanced (the specified third job
summed to 568.5 s on the runner, over NFR-1) and pointing at the `spec.md`
amendment.

## F3 (Low) — the NFR-4 evidence row miscounted jobs

`ci.yml` has two browser jobs, not three. The row now says all three Bun-pinned
jobs (Verify and both browser jobs) pin `1.4.4`, and both browser jobs install
the scoped `@playwright/cli@0.1.22`.

## F4 (Low) — FR-4 over-promised `Verify`

FR-4 said `Verify` runs on every pull request; its scope predicate has carried a
conductor-only carve-out since before this track. The requirement now states the
carve-out explicitly instead of contradicting the pinned behaviour. Docs and
top-level markdown still run `Verify`, so AC-4 is unaffected.

## F5 (Low) — no requirement covered the aggregator's semantics

The property that produced the only High finding had no FR or AC behind it. Added
FR-8 (the required context needs both browser jobs and fails on anything that is
not `success`/`skipped`) and AC-8 (dropping a job from `needs`, or widening the
pass arm, fails the contract suite), and mapped both in `integrated.md`.

## Verification

| Check | Result |
| --- | --- |
| `bun test --check --parallel=4 --timeout 120000 scripts/deploy/workflow.test.ts` | 55 pass / 0 fail / **190** expect() (was 187; the new pins) |
| `bun run verify` | exit 0 — 4899 pass / 1 skip / 0 fail / 686351 expect(), 4900 tests / 453 files, Biome 1086 files clean, determinism OK |
| `bun run build` | exit 0 (pre-existing chunk-size advisory only) |
| Biome on the changed test | clean apart from the six deliberate `noTemplateCurlyInString` warnings on `${{ }}` assertions |

Log: `.conductor/evidence/20261203-ci-matrix-shards/phase-R2-verify.log`.

## Falsification of the new pins

Each Round 1 regression shape was reintroduced in the real workflow and the suite
was run against it, then the file was restored with `git checkout --`:

| Mutation of `.github/workflows/ci.yml` | Result |
| --- | --- |
| `status=1` -> `status=0` in the failure arm | **54 pass / 1 fail** on `expect(step).toMatch(/^\s+status=1$/m)` |
| `"pr:$PULL_REQUEST_RESULT"` deleted from the `for` list (the env declaration kept) | **54 pass / 1 fail** on the loop-list assertion; the received text shows `for pair in "mature:$MATURE_RESULT"` only |