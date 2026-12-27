# Production Truth & Ops Alignment - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Align living documentation and the ops record with the shipped production state after PR #132 (Live PvP launch) and PR #133 (automatic Coolify backend deploy): one canonical API origin, an accurate launch runbook, a dated production-check log, updated roadmap status, and a pure contract guard that fails CI on origin drift.

## Problem / Motivation

Thirteen references across five living docs still name the dead `https://apex-api.ansyar-world.top`, while `APEX_API_ORIGIN` and the deployed bundle use `https://apex-api.ansyar.dev`. The runbook says the production soak has not happened and tells the owner to keep the Live flag off, though the two-trainer soak passed on 2026-12-27 with the flag enabled. README Phase 3 still lists that check as remaining. PR #133's reviewer flagged the stale origin as pre-existing debt. Left unfixed, future tracks, troubleshooting, and releases build on a broken URL and a false launch record.

## Goals & Success Metrics

- **Goal:** Living docs and ops records match verified production reality, and CI prevents recurrence.
- **Metric:** Zero retired-origin occurrences in living docs; 100% of the 5 living docs name the canonical origin; `scripts/doc-truth.test.ts` fails on deliberate drift fixtures; dated production check recorded with variables, deploy runs, results, and recovery.

## Scope

### In Scope

- Replace the retired origin with `https://apex-api.ansyar.dev` in `README.md`, `conductor/tech-stack.md`, `conductor/workflow.md`, `docs/runbooks/live-pvp-launch.md`, `.env.example`.
- Extend `scripts/doc-truth.test.ts` with a pure, exported canonical-origin check plus negative drift fixtures naming responsible files.
- Correct runbook §4/§6 (archived branch-soak path, completed production soak, owner-controlled flag currently enabled, troubleshooting origin).
- Add `docs/ops/production-checks.md` with the dated 2026-12-27 check and link it from runbook §6.
- Update README roadmap Phase 3 and Phase 4 status to reflect shipped Live PvP and what remains.

### Out of Scope

- Rewriting `conductor/archive/**` or historical verification evidence; changing `APEX_ENABLE_LIVE_PVP` / `APEX_API_ORIGIN` or any deploy workflow; runtime/gameplay/schema/protocol changes; changing `agents.reviewer` pin; live network calls from tests; recording secret values.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | All 5 living docs name `https://apex-api.ansyar.dev` as the production API origin and contain zero occurrences of `apex-api.ansyar-world.top`. | must |
| FR-2 | `scripts/doc-truth.test.ts` pins the canonical origin via a single exported constant, fails when any living doc contains the retired origin or omits the canonical origin, and includes negative fixtures that name the offending file. `conductor/archive/**` is excluded. | must |
| FR-3 | `docs/runbooks/live-pvp-launch.md` §4/§6 and troubleshooting reflect shipped state: branch soak evidence path under `conductor/archive/20261227-live-pvp-production-launch/verification/phase-3.md`, production soak completed, flag enabled by owner (`1`), and canonical API origin. | must |
| FR-4 | `docs/ops/production-checks.md` records the dated 2026-12-27 production check (variable state, deploy runs `52024918839` and `52054778159`, API health `0004_ghost_preview.sql`, bout/forfeit/rejection results, initial v1 server mismatch and Coolify redeploy recovery, zero console/page/request errors), and runbook §6 links to it. | must |
| FR-5 | README roadmap Phase 3 and Phase 4 reflect that production Live PvP is live (owner-controlled flag) and that wider roster, matchmaking/ranked, mobile hardware pass, and audio expansion remain. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Doc/test-only change: no runtime source, CI behavior, `SAVE_VERSION` (27), or `LIVE_PROTOCOL_VERSION` (2) changes. |
| NFR-2 | Archives and historical verification evidence remain immutable. |
| NFR-3 | Contract guard is pure, offline, deterministic, and records no tokens, passphrases, or webhook URLs. |
| NFR-4 | All existing doc-truth invariants (Bun pin, species count, save version, module caps, verification command) stay green. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `git grep 'apex-api.ansyar-world.top' -- README.md conductor/tech-stack.md conductor/workflow.md docs/runbooks/live-pvp-launch.md .env.example` returns no matches, and each of those files contains `https://apex-api.ansyar.dev`. | FR-1 |
| AC-2 | `bun test scripts/doc-truth.test.ts` passes, including new negative fixtures proving retired-origin and missing-canonical-origin drift fail with the responsible filename; `conductor/archive/**` is not scanned. | FR-2 |
| AC-3 | Runbook §4 points at the archived branch-soak evidence, §6 no longer says the production soak is unrun or instructs keeping the flag off, and all troubleshooting origin references use the canonical string. | FR-3 |
| AC-4 | `docs/ops/production-checks.md` exists with the dated 2026-12-27 result, variables, deploy runs, bout/forfeit/rejection outcomes, v1→v2 recovery, and hygiene; runbook §6 links to it; no secret values appear. | FR-4 |
| AC-5 | README Phase 3 no longer lists the production Live PvP check as remaining; Phase 4 distinguishes shipped Live PvP from remaining async ghost/matchmaking/ranked, mobile hardware, and audio work. | FR-5 |
| AC-6 | `bun run verify && bun run build` passes with zero runtime module changes, `SAVE_VERSION` 27, `LIVE_PROTOCOL_VERSION` 2, and no workflow contract drift. | FR-1, FR-2, NFR-1, NFR-4 |

## Edge Cases

- Case/protocol variants or query-suffixed mentions of the retired host must still fail the guard.
- Historical mentions inside `conductor/archive/**` are intentionally excluded so archive immutability holds.
- If the production origin changes later, the single constant in `scripts/doc-truth.test.ts` is updated in the same commit as the living docs.
- No network, GitHub CLI, or secrets in tests; deploy runs and variable state are recorded as dated facts, not live queried.

## Dependencies

- **Tracks:** none
- **External:** none (verified values from GitHub variables, deploy runs, and production soak already in hand)

## References

- [PR #132](https://github.com/mansyar/apex-league/pull/132)
- [PR #133](https://github.com/mansyar/apex-league/pull/133)
- [docs/runbooks/live-pvp-launch.md](/D:/Projects/battle-pets/docs/runbooks/live-pvp-launch.md)
- `conductor/archive/20261227-live-pvp-production-launch/verification/phase-3.md`
- Deploy runs `52024918839` (client) and `52054778159` (backend auto-deploy)
