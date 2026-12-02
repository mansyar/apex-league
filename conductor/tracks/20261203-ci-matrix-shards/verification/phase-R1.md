# Phase R1 — Review fixes

Track: `20261203-ci-matrix-shards`
Branch: `chore/20261203-ci-matrix-shards`
Base: `b83767dd` (reviewed head)
Round: 1 of 2 allowed fix rounds

## What the review found

Two independent reviewer runs read the committed range and both returned
**BLOCK**. Their findings overlap; this phase answers the union:

| Finding | Severity | Defect |
| --- | --- | --- |
| F1 | High | `ui-regression-summary` read only the pull-request job, so on `push`, `schedule` and `workflow_dispatch` the required context `UI regression (browser matrix)` was green while a mature shard could be red |
| F2 | High/Medium | The `verify` job's scope predicate had been widened to the docs-only pattern, so a `docs/**` or root-`*.md` PR concluded the required `Verify` check without running typecheck, tests, Biome or determinism |
| F3 | Medium | The aggregator's contract test matched the pass arm as a substring, so widening it to `success\|skipped\|failure` stayed green; `continue-on-error` was unconstrained |
| F4 | Medium | Nothing stopped `UI_VIEWPORT` being added to the PR shard job (4 of 12 cells) or `UI_SCENARIO` to the mature job |
| F5 | Medium | `spec.md` still said 3 jobs of 4 cells while the workflow ships 4 of 3, and `integrated.md` restated AC-1 instead of amending the spec |
| F6 | Low | `--tier=smoke` was ignored and fell back to `all` (15 cells) |
| F7 | Low | A test comment claimed a merge does not re-run `Verify`, which `push: main` made false |
| F8 | Low | `tech-stack.md` gave a local and a runner per-viewport figure without saying which machine each belonged to |

## What changed

1. **Aggregator reads both browser jobs** — `needs: [ui-regression, ui-regression-mature]`,
   and the step evaluates `needs.ui-regression.result` *and*
   `needs.ui-regression-mature.result`, failing on anything that is not
   `success` or `skipped`. A pull request is unaffected (mature is `skipped`
   there); a red mature shard now fails the required context on `main` and on a
   dispatch.
2. **`Verify` restored to its conductor-only predicate** — `grep -v '^conductor/'`,
   with a comment saying why it stays narrower than the browser jobs: it is
   cheap, it is the context every PR is judged on, and a docs change can still
   break a docs test or the build.
3. **Aggregator contract tightened** — the pass arm is matched exactly
   (`/^\s+success\|skipped\)$/m`), `not.toMatch(/success\|skipped\|/)` forbids
   widening it, `exit` is asserted, and `expect(ci).not.toContain("continue-on-error")`
   closes the other way to soften the check.
4. **Shard env pinned negatively** — the PR job asserts it has no
   `UI_VIEWPORT`; the mature job asserts it has no `UI_SCENARIO`.
5. **`Verify`'s predicate pinned** — a new test asserts the conductor-only grep,
   the absence of `docs/`, exactly one grep line, and no `grep -q`; it looks at
   script lines only, because the comments quote `grep -q` to explain the ban.
6. **`--tier=<value>` parsed** — the joined spelling is read and validated like
   the spaced one; `--tier=fast` still names the accepted values.
7. **Spec amended, not restated** — `spec.md` FR-1/AC-1 now say four scenario
   jobs with the measured reason (the specified third job summed to 568.5 s,
   over NFR-1's bound; scenario shards peak at 458.2 s), FR-4 records the
   docs-only skip as shipped, and `integrated.md`'s table quotes each spec
   statement instead of redefining one.
8. **Comment and doc corrections** — the trigger-test comment now matches the
   workflow, and the tech-stack entry labels the workstation figures and the
   runner figures explicitly.

Declined: making any unrecognised `--` argument throw. The spec requires an
unknown `--tier` *value* to fail, which it does; rejecting unknown flags would
also reject the `UI_SCENARIO`/`UI_VIEWPORT` environment plumbing some callers
pass through, and the real hazard (a tier silently widening) is closed by
parsing `--tier=`.

## Verification

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Contract suites | `bun test --check --parallel=4 --timeout 120000 scripts/deploy/workflow.test.ts` | 0 | 55 pass / 0 fail / 187 expect() |
| Tier suites | `bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts` | 0 | 63 pass / 0 fail / 114 expect() |
| Full gate | `bun run verify` | 0 | 4899 pass / 1 skip / 0 fail / 686348 expect(), 4900 tests across 453 files, Biome `Checked 1086 files ... No fixes applied.`, determinism OK |
| Build | `bun run build` | 0 | 445 modules, pre-existing >500 kB advisory only |

The new assertions were written against the *old* code first where a red state
was reachable: the aggregator and `Verify`-predicate tests failed against the
committed workflow (`needs: ui-regression`, docs-only verify grep) and the
`--tier=smoke` test failed against the committed parser before the fix.
