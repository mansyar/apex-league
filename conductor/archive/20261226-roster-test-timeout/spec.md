# Remove hardcoded 20s timeouts in apps/client/src/roster.test.ts — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Remove all six hardcoded `20_000` ms per-test timeout overrides in `apps/client/src/roster.test.ts` (lines `119`, `151`, `202`, `321`, `394`, `437`) so the test runner's configured global `--timeout 120000` ceiling governs uniformly under parallel CPU contention.

## Problem / Motivation

The repository's full test and verification scripts pass `--timeout 120000`, but six tests in `apps/client/src/roster.test.ts` explicitly override that timeout downward to `20_000` ms. Under 20x parallel CPU contention (observed during `20261225-live-pvp-rosters-tick` integrated verification: 1/6,038 flake; passed 12/12 standalone), those tests can exceed 20 s and fail CI or `bun run verify` spuriously.

## Goals & Success Metrics

- **Goal:** Eliminate spurious 20 s timeout flakes in `apps/client/src/roster.test.ts` under parallel execution without weakening assertions or modifying runtime code.
- **Metric:** Zero hardcoded `20_000` per-test timeout overrides remain in `apps/client/src/roster.test.ts`, standalone `bun test apps/client/src/roster.test.ts --timeout 120000` passes, and `bun run verify && bun run build` exits `0`.

## Scope

### In Scope

- Remove the six hardcoded `, 20_000` timeout arguments from `apps/client/src/roster.test.ts` (lines `119`, `151`, `202`, `321`, `394`, `437`).

### Out of Scope

- Production / runtime code changes.
- `package.json` scripts or global `--timeout` values.
- `apps/client/src/live/invite.ts` error UX follow-up.
- Other test files.
- Save schema, voxel pipeline, or committed artifacts.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Remove all six hardcoded `20_000` ms per-test timeout arguments from `apps/client/src/roster.test.ts` (lines `119`, `151`, `202`, `321`, `394`, `437`) so each test inherits the runner timeout (`--timeout 120000` in `test` / `verify`). | must |
| FR-2 | Preserve all existing test descriptions, setup, assertions, and cleanup logic in `apps/client/src/roster.test.ts` with no behavioral changes. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Zero production-code changes, zero new dependencies, and no edits to global CI or `package.json` test commands. |
| NFR-2 | Full repository verification (`bun run check`, full parallel `bun test --timeout 120000`, Biome, `bun run gate:determinism`, `bun run build`) passes cleanly. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `apps/client/src/roster.test.ts` contains zero hardcoded `20_000` per-test timeout arguments (all 6 sites removed). | FR-1 |
| AC-2 | All tests in `apps/client/src/roster.test.ts` pass standalone with `--timeout 120000` and identical assertions (`git diff` modifies only the 6 timeout arguments in that file). | FR-1, FR-2 |
| AC-3 | `bun run verify && bun run build` exits `0` with no timeout failure in `roster.test.ts`. | FR-1, NFR-1, NFR-2 |

## Edge Cases

- Running `bun test apps/client/src/roster.test.ts` without `--timeout` uses Bun's 5 s default; standalone verification must run with `--timeout 120000` (and note observed runtime in phase evidence without re-adding a hardcoded override).
- Removing `, 20_000` must remain Biome-formatted cleanly.

## Dependencies

- **Tracks:** `20261225-live-pvp-rosters-tick` (merged to `main` at `130c577a89992a55ab2eec4fb8a6bd3faecea9db`)
- **External:** none

## Open Questions & Assumptions

- **Assumption:** Scope expanded from RM-38's listed lines `119, 151` to all six identical `20_000` overrides in `apps/client/src/roster.test.ts` (`119`, `151`, `202`, `321`, `394`, `437`) per owner approval; `RM-38` will be retired in the completion commit as usual.
- **Assumption:** No browser/visual pass is required because this is a test-only chore with zero player-facing or rendered changes (`pr.media` recorded as N/A — test-only change).

## References

- `conductor/roadmap.md` (`RM-38`)
- `conductor/archive/20261225-live-pvp-rosters-tick/review.md` (Out of scope: RM-38)
- `apps/client/src/roster.test.ts`
