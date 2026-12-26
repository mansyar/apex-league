## Summary

Removes all six hardcoded `20_000` ms per-test timeout overrides in `apps/client/src/roster.test.ts` (lines `119`, `151`, `202`, `321`, `394`, `437`) so the repository's configured global `--timeout 120000` ceiling governs uniformly under 20x parallel CPU contention, resolving `RM-38` with zero runtime, dependency, save-schema, or `package.json` changes.

## Track

- **ID:** `20261226-roster-test-timeout`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261226-roster-test-timeout/spec.md`](conductor/archive/20261226-roster-test-timeout/spec.md)
- **Plan:** [`conductor/archive/20261226-roster-test-timeout/plan.md`](conductor/archive/20261226-roster-test-timeout/plan.md)
- **Review:** [`conductor/archive/20261226-roster-test-timeout/review.md`](conductor/archive/20261226-roster-test-timeout/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Remove hardcoded 20s timeouts and verify | Remove all six hardcoded `20_000` ms per-test timeout arguments in `apps/client/src/roster.test.ts` and verify full suite stability. | verified | `732ed287` | Primary formatted pre-existing multiline `depends_on` in `metadata.json` for Biome before re-running `bun run verify && bun run build` to exit `0`. |
| R1: Review Fixes | Resolve Low doc-consistency finding `F1` in `verification/phase-1.md`. | verified | `phase-R1.md` | Trivial-Fix Fast Path (docs only; zero code change). |

## Requirements

- [x] `FR-1` — Remove all six hardcoded `20_000` ms per-test timeout arguments from `apps/client/src/roster.test.ts` (lines `119`, `151`, `202`, `321`, `394`, `437`) (test: `apps/client/src/roster.test.ts`)
- [x] `FR-2` — Preserve all existing test descriptions, setup, assertions, and cleanup logic with no behavioral changes
- [x] `NFR-1` — Zero production-code changes, zero new dependencies, no edits to CI or `package.json`
- [x] `NFR-2` — Full repository verification passes cleanly
- [x] `AC-1` — Zero hardcoded `20_000` per-test timeout arguments remain in `apps/client/src/roster.test.ts`
- [x] `AC-2` — All 12 tests pass standalone with `--timeout 120000` (`5.00s`) and identical assertions
- [x] `AC-3` — `bun run verify && bun run build` exits `0` with no timeout failure in `roster.test.ts`

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` (via `verify`) | pass | `No type errors in 2,140 files across 6 projects [612.50ms]` — `conductor/archive/20261226-roster-test-timeout/verification/integrated.md` |
| unit (standalone) | `bun test apps/client/src/roster.test.ts --timeout 120000` | pass | `12 pass, 0 fail, 143 expect() calls [5.00s]` |
| unit (full parallel) | `bun test --parallel --timeout 120000` (via `verify`) | pass | `6041 pass, 2 skip, 0 fail` across 565 files `[86.39s]` |
| lint | `biome check` (via `verify`) | pass | `Checked 1362 files in 932ms. No fixes applied. Found 25 warnings.` (0 errors) |
| determinism | `bun run gate:determinism` (via `verify`) | pass | All 72 seed-42 creature GLBs and 5 prop digests match byte-identical |
| build | `bun run build` | pass | `511 modules transformed`, `✓ built in 408ms` |
| visual | N/A | n/a | Test-only chore; zero player-facing or rendered changes |

## Review

- **Verdict:** `PASS`
- **Rounds:** 1 (`PASS WITH FINDINGS` -> `F1` resolved in R1 -> `PASS`)
- **Fixed:** 1 finding (`F1`, Low doc-consistency nit in `verification/phase-1.md`)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- Formatted pre-existing multiline `depends_on` array in `conductor/tracks/20261226-roster-test-timeout/metadata.json` onto one line so `biome check` inside `bun run verify` exits `0`.
- Test-only change; no runtime risk.

## Follow-ups

- None (`RM-38` retired in the completion commit).

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No save-schema, migration, feature-flag, or data rollback steps apply.
