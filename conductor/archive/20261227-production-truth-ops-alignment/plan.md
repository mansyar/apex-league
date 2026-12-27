# Production Truth & Ops Alignment - Implementation Plan

> **Branch:** `chore/20261227-production-truth-ops-alignment`
> **Base:** `main` @ `755d96c377f8593ec700be0f2001164ec0ca6f01`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Canonical origin in contributor docs and README roadmap

- **Goal:** All contributor/player docs outside the runbook name `https://apex-api.ansyar.dev` with zero retired-origin mentions, and README roadmap Phase 3/4 match shipped Live PvP.
- **Depends on:** none
- **Covers:** FR-1, FR-5, AC-1, AC-5
- **Touches:** `README.md`, `conductor/tech-stack.md`, `conductor/workflow.md`, `.env.example`
- **Verification:** `git grep -c 'https://apex-api.ansyar.dev' -- README.md conductor/tech-stack.md conductor/workflow.md .env.example && ! git grep -q 'apex-api.ansyar-world.top' -- README.md conductor/tech-stack.md conductor/workflow.md .env.example`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** b64117b9
- **Evidence:** conductor/tracks/20261227-production-truth-ops-alignment/verification/phase-1.md

- [x] **P1.T1: Replace the retired API origin in all four contributor docs** - covers: FR-1
  - [x] **P1.T1.1:** Update all four `apex-api.ansyar-world.top` occurrences in `README.md` (table, hosting intro, deploy env, `APEX_API_ORIGIN` description).
  - [x] **P1.T1.2:** Update `conductor/tech-stack.md`, the three `conductor/workflow.md` references, and the commented example in `.env.example`.
- [x] **P1.T2: Align README roadmap Phase 3 and Phase 4 with shipped state** - covers: FR-5

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/<track-id>/verification/phase-1.md
-->

## Phase 2: Runbook truth and dated production-check ops log

- **Goal:** The Live PvP runbook reflects the completed production soak and current owner-controlled flag, and links to a durable dated ops record.
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-3, FR-4, AC-1, AC-3, AC-4
- **Touches:** `docs/runbooks/live-pvp-launch.md`, `docs/ops/production-checks.md`
- **Verification:** `! git grep -q 'apex-api.ansyar-world.top' -- docs/runbooks/live-pvp-launch.md docs/ops/production-checks.md && git grep -q 'production-checks.md' -- docs/runbooks/live-pvp-launch.md`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 1d36d284
- **Evidence:** conductor/tracks/20261227-production-truth-ops-alignment/verification/phase-2.md

- [x] **P2.T1: Bring runbook §4, §6, and troubleshooting into line with production** - covers: FR-1, FR-3
  - [x] **P2.T1.1:** Point §4 branch-soak evidence at `conductor/archive/20261227-live-pvp-production-launch/verification/phase-3.md` and mark the production soak complete.
  - [x] **P2.T1.2:** Replace the "keep the flag off" instruction with the current owner-controlled state (`APEX_ENABLE_LIVE_PVP=1`) and update every troubleshooting origin reference.
- [x] **P2.T2: Record the 2026-12-27 production check in `docs/ops/production-checks.md` and link it from runbook §6** - covers: FR-4
  - [x] **P2.T2.1:** Include variables, deploy runs `52024918839` / `52054778159`, API health `0004_ghost_preview.sql`, bout/forfeit/rejection results, v1→v2 server recovery, and hygiene; no secret values.

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/<track-id>/verification/phase-2.md
-->

## Phase 3: Pure contract guard and integrated verification

- **Goal:** `scripts/doc-truth.test.ts` fails CI on retired-origin or missing-canonical-origin drift in living docs while leaving archives untouched, and the full gate passes.
- **Depends on:** Phase 2
- **Covers:** FR-2, AC-2, AC-6, NFR-1, NFR-2, NFR-3, NFR-4
- **Touches:** `scripts/doc-truth.test.ts`
- **Verification:** `bun test scripts/doc-truth.test.ts && bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** beb6eb04
- **Evidence:** conductor/tracks/20261227-production-truth-ops-alignment/verification/phase-3.md

- [x] **P3.T1: Add an exported canonical-origin check and living-doc assertions** - covers: FR-2
  - [x] **P3.T1.1:** Pin `https://apex-api.ansyar.dev` as the single canonical constant and the retired host as forbidden across the five living docs plus `docs/ops/production-checks.md`.
  - [x] **P3.T1.2:** Assert every living doc names the canonical origin and excludes the retired host, including case/URL variants; exclude `conductor/archive/**`.
- [x] **P3.T2: Add negative drift fixtures naming responsible files and run the full gate** - covers: FR-2, AC-2, AC-6

<!--
Review fixes are appended by `conductor-review` as:

## Phase R1: Review Fixes

- **Goal:** Resolve review findings ...
- **Depends on:** Phase 2
- **Covers:** review findings
- **Touches:** ...
- **Verification:** ...
- **Status:** pending

- [ ] **R1.T1: Resolve <finding ID>** - covers: <finding ID>
-->
