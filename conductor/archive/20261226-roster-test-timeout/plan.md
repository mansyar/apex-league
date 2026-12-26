# Remove hardcoded 20s timeouts in apps/client/src/roster.test.ts — Implementation Plan

> **Branch:** `chore/20261226-roster-test-timeout`
> **Base:** `main` @ `130c577a89992a55ab2eec4fb8a6bd3faecea9db`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Remove hardcoded 20s timeouts and verify

- **Goal:** Remove all six hardcoded `20_000` ms per-test timeout arguments in `apps/client/src/roster.test.ts` and verify full suite stability.
- **Depends on:** `20261225-live-pvp-rosters-tick`
- **Covers:** FR-1, FR-2, NFR-1, NFR-2, AC-1, AC-2, AC-3
- **Touches:** `apps/client/src/roster.test.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 732ed287
- **Evidence:** conductor/tracks/20261226-roster-test-timeout/verification/phase-1.md

- [x] **P1.T1: Remove the six `20_000` timeout arguments from `apps/client/src/roster.test.ts`** — covers: FR-1, FR-2
  - [x] **P1.T1.1: Remove `, 20_000` at lines `119`, `151`, `202`, `321`, `394`, and `437` without altering any test logic or assertions**
  - [x] **P1.T1.2: Confirm zero remaining `20_000` overrides in `apps/client/src/roster.test.ts` and run `bun test apps/client/src/roster.test.ts --timeout 120000`**
- [x] **P1.T2: Run full verification gate and record phase evidence** — covers: NFR-1, NFR-2, AC-3
  - [x] **P1.T2.1: Run `bun run verify && bun run build` and record standalone + full parallel timing in `conductor/tracks/20261226-roster-test-timeout/verification/phase-1.md`**
