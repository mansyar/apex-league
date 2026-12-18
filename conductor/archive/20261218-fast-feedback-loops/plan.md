# Speed up local and CI feedback loops with a fast test lane and in-process Playwright UI tests — Implementation Plan

> **Branch:** `chore/20261218-fast-feedback-loops`
> **Base:** `main` @ `8f6a520a29403c10fbd91672d78a02f04e563310`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Fast local loop, DX scripts, single typecheck

- **Goal:** Add the fast test lane and missing DX scripts, unify strict typechecking, and remove duplicate typecheck execution without losing full test coverage.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, NFR-1, NFR-3, NFR-5, NFR-7, AC-1, AC-2, AC-3, AC-4
- **Touches:** `package.json`, `tsconfig*.json`, `apps/*/tsconfig*.json`, `packages/*/tsconfig*.json`, `scripts/dev/**`, `scripts/dx/**`, workspace manifests if required for typecheck scripts
- **Verification:** `bun run test:fast && bun run verify && bun run build`
- **Status:** verified

- [x] **P1.T1: Fast lane and script surface** — covers: FR-1, FR-2, FR-4
  - [x] **P1.T1.1: Add fast test lane and remove duplicate typecheck flags** — configure `test:fast` excluding voxel fuzz, point `test:phase` at it, keep `bun test` full, and remove `--check` from `verify`/`test:fuzz`.
  - [x] **P1.T1.2: Add lint, format, and dev root scripts** — add `lint`, `format`, `dev:server`, and `dev:full` while keeping existing `dev` and build/verify scripts intact.
- [x] **P1.T2: Cross-platform dev orchestration** — covers: FR-2, NFR-3, NFR-6
  - [x] **P1.T2.1: Implement server/full-dev launch** — launch the API with scratch SQLite, local port/CORS defaults, client dev coordination, and clean signal shutdown on Windows and POSIX shells.
  - [x] **P1.T2.2: Add dev orchestration tests** — cover config resolution, missing/failed process errors, signal cleanup, and no lingering process/port behavior.
- [x] **P1.T3: Single root typecheck and type boundaries** — covers: FR-3, FR-4, NFR-7
  - [x] **P1.T3.1: Establish root typecheck covering workspaces, tests, and scripts** — make root `check` cover all workspaces/tests `scripts/` under strict settings and fix revealed type errors without weakening strictness.
  - [x] **P1.T3.2: Separate client browser types from Bun test types** — prevent Bun globals in client browser source while preserving Bun types in client tests, and update workspace check scripts.
  - [x] **P1.T3.3: Add type-boundary and command contract tests** — prove the client Bun-global boundary and verify scripts/config contain one typecheck and expected fast/full lane behavior.
- [x] **P1.T4: Measure and prove the fast loop** — covers: AC-1, AC-4, NFR-1
  - [x] **P1.T4.1: Measure warm timings** — record warm `test:fast` (≤~10s target), `verify`, and `build` timings with evidence.
  - [x] **P1.T4.2: Prove full coverage remains** — prove `bun test` still includes voxel fuzz and `test:fast` excludes it.

**Result:** verified
**Checkpoint:** 2ccf70f3
**Evidence:** conductor/tracks/20261218-fast-feedback-loops/verification/phase-1.md

## Phase 2: In-process Playwright UI harness core

- **Goal:** Replace synchronous `playwright-cli` snippets with an async in-process Playwright harness while preserving every UI regression contract.
- **Depends on:** Phase 1
- **Covers:** FR-5, FR-7, NFR-2, NFR-4, NFR-6, NFR-7, AC-5, AC-7
- **Touches:** `scripts/ui-regression/**`, `package.json`
- **Verification:** `bun run verify && bun run build && bun run test:ui:smoke`
- **Status:** verified

- [x] **P2.T1: Playwright dependency, in-process server, and browser adapter** — covers: FR-5
  - [x] **P2.T1.1: Ensure root UI scripts resolve local Playwright** — make the existing `playwright` dev dependency resolvable from root scripts without adding a new runtime dependency.
  - [x] **P2.T1.2: Replace the child static server with an in-process server** — reuse/integrate loopback static serving with clean startup/shutdown lifecycle.
  - [x] **P2.T1.3: Add an injectable async browser/context/page adapter** — support timeout handling, isolated contexts, console/request capture, and deterministic test seams.
- [x] **P2.T2: Port probes, actions, and scheduler** — covers: FR-5, FR-7
  - [x] **P2.T2.1: Port all probes and actions in-process** — move smoke/ranch/spar/a11y probes and actions to async page functions and stop writing generated action snippet files.
  - [x] **P2.T2.2: Preserve all assertions and observations** — keep existing layout, touch, console, request, contrast, modal, accordion, starter/mature, and spar assertions and observed fields.
  - [x] **P2.T2.3: Add bounded parallel cell execution** — run cells with configurable bounded concurrency, isolated storage/contexts, deterministic report ordering, and cleanup in finally paths.
- [x] **P2.T3: Contract tests and smoke validation** — covers: FR-5, FR-7, AC-5, AC-7
  - [x] **P2.T3.1: Update and extend harness unit tests** — cover selection, tiers, filters, force-fail, report/a11y schemas, failure paths, setup errors, and cleanup.
  - [x] **P2.T3.2: Add source-level transport guards** — prove the harness has no `spawnSync`, `@playwright/cli`, or generated action-file transport while leaving deploy smoke's seam intact.
  - [x] **P2.T3.3: Run UI smoke and record evidence** — run `bun run test:ui:smoke` against production build, capture timing, report, and screenshots.

**Result:** verified
**Checkpoint:** 441650f3
**Evidence:** conductor/tracks/20261218-fast-feedback-loops/verification/phase-2.md

## Phase 3: Seeded v26 fixtures and mature speed targets

- **Goal:** Seed mature-ranch from a committed deterministic v26 fixture while retaining fresh starter progression coverage and meeting UI speed targets.
- **Depends on:** Phase 2
- **Covers:** FR-6, FR-7, NFR-1, NFR-2, NFR-4, AC-6, AC-7, AC-8
- **Touches:** `scripts/ui-regression/**`
- **Verification:** `bun run verify && bun run build && bun run test:ui:smoke && bun run test:ui:mature`
- **Status:** verified

- [x] **P3.T1: Committed mature fixture and loader** — covers: FR-6
  - [x] **P3.T1.1: Create deterministic synthetic v26 mature-ranch fixture** — add a PII-free Silver-capable fixture with documented generation and schema/loadSave validation.
  - [x] **P3.T1.2: Seed clean contexts through the real save loader** — seed fixture before boot with clear fixture-version/parse errors, leaving other scenarios on empty storage.
  - [x] **P3.T1.3: Add fixture tests** — validate schema/version, loader seeding, mismatch/corrupt failure behavior, and no external dependencies.
- [x] **P3.T2: Fresh progression smoke and scenario parity** — covers: FR-6, FR-7
  - [x] **P3.T2.1: Keep fresh starter progression and mature parity** — keep `starter-ranch` on fresh-save progression and preserve mature scenario assertions after seeding.
  - [x] **P3.T2.2: Preserve full matrix contracts** — verify all 15 cells, tiers, filters, `UI_FORCE_FAIL`, evidence artifacts, and report/a11y schemas remain covered.
  - [x] **P3.T2.3: Run smoke, PR, and mature coverage** — execute representative PR shard, smoke, and mature tiers; capture reports and evidence.
- [x] **P3.T3: Performance validation** — covers: AC-8, NFR-1
  - [x] **P3.T3.1: Measure targets against baseline** — record local smoke ≤~60s, PR shard ≤~5 min, mature cell ≤~5 min, and full matrix timings.
  - [x] **P3.T3.2: Tune only safe harness settings** — adjust concurrency/waits without weakening assertions or skipping cells if targets are missed, then rerun.

**Result:** verified
**Checkpoint:** 3613977b
**Evidence:** conductor/tracks/20261218-fast-feedback-loops/verification/phase-3.md

## Phase 4: CI workflow scoping and browser job modernization

- **Goal:** Use local Playwright with browser caching in CI, scope deploy/server-image triggers to real inputs, and keep required check contracts intact.
- **Depends on:** Phase 3
- **Covers:** FR-8, FR-9, NFR-3, NFR-4, NFR-5, NFR-7, NFR-8, AC-9, AC-10
- **Touches:** `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `.github/workflows/server-image.yml`, `.github/workflows/nightly.yml`, `scripts/deploy/**`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P4.T1: Modernize CI UI browser jobs** — covers: FR-8
  - [x] **P4.T1.1: Use local Playwright and browser cache** — replace global `@playwright/cli` installs with repo Playwright Chromium install and cached browser binaries; keep pinned Bun and frozen installs.
  - [x] **P4.T1.2: Preserve matrix and reporting contracts** — keep 4 PR scenario shards, 3 mature viewport shards, tiers, artifact names, scope skips, and required aggregator name `UI regression (browser matrix)`.
  - [x] **P4.T1.3: Update workflow tests** — assert local Playwright install, cache configuration, no global CLI in UI jobs, and preserved shard/aggregator/artifact invariants.
- [x] **P4.T2: Scope production workflow triggers** — covers: FR-9
  - [x] **P4.T2.1: Scope deploy workflow triggers** — replace `paths-ignore` with explicit client build/deploy/smoke input allowlist while preserving manual dispatch, guards, and single verify.
  - [x] **P4.T2.2: Scope server-image workflow triggers** — replace `paths-ignore` with explicit Dockerfile/lock/manifest input allowlist while preserving manual dispatch, guards, and single verify.
  - [x] **P4.T2.3: Update workflow and nightly tests** — assert exact allowlists, independent triggers, manual dispatch, and nightly determinism + explicit typecheck + full fuzz.
- [x] **P4.T3: Workflow contract validation** — covers: FR-8, FR-9, AC-9, AC-10
  - [x] **P4.T3.1: Run workflow tests plus full verify/build** — execute the workflow/server-image test suites and full `verify`/`build`.
  - [x] **P4.T3.2: Record workflow evidence** — document one verify per applicable run, allowlist rationale, and absence of duplicate verify triggers.

**Result:** verified
**Checkpoint:** 246cb890
**Evidence:** conductor/tracks/20261218-fast-feedback-loops/verification/phase-4.md

## Phase 5: Workflow, agent, and README DX sync (primary-executed)

- **Goal:** Align `conductor/workflow.md`, agent allowlists, and the UI regression README with the new fast lane, scripts, fixtures, and Playwright architecture while preserving policy pins and markers.
- **Depends on:** Phase 4
- **Covers:** FR-10, NFR-8, AC-11
- **Touches:** `conductor/workflow.md`, `.opencode/agents/conductor-phase.md`, `.opencode/agents/conductor-reviewer.md`, `scripts/ui-regression/README.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P5.T1: Update workflow config and DX docs** — covers: FR-10
  - [x] **P5.T1.1: Update workflow config commands and command docs** — point `test_phase`, `lint`, and `format` at new root scripts; document `test:fast`, `dev:server`, and `dev:full`; preserve existing policy values.
  - [x] **P5.T1.2: Update phase tiers, quality gates, fixtures, and timings** — document fast-lane phase legs, single root check, committed v26 fixture + fresh progression smoke, local Playwright UI jobs, and measured timings.
  - [x] **P5.T1.3: Update deployment and CI guidance** — reflect scoped deploy/server-image triggers, independent verify gates, and nightly check+fuzz without unrelated doc sweep.
- [x] **P5.T2: Update agent allowlists** — covers: FR-10, NFR-8
  - [x] **P5.T2.1: Update phase shell allowlist** — add new root test/UI/lint/format/dev commands while preserving git rules, template marker, and model pin; no blanket allow.
  - [x] **P5.T2.2: Update reviewer read-only allowlist** — add read-only verification commands while preserving read-only posture and template marker.
- [x] **P5.T3: Rewrite UI regression README** — covers: FR-10
  - [x] **P5.T3.1: Document local Playwright and harness architecture** — update prerequisites, in-process architecture, seeding, concurrency, preserved tiers/filters/report/evidence contracts.
  - [x] **P5.T3.2: Update CI and timing guidance** — replace stale runtime/global-CLI claims with measured timings, cache, and shard behavior.
  - [x] **P5.T3.3: Verify documentation invariants and evidence** — check template markers/model pins and stale-claim greps, then record evidence.

**Result:** verified
**Checkpoint:** d6ac2dc3
**Evidence:** conductor/tracks/20261218-fast-feedback-loops/verification/phase-5.md

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/<track-id>/verification/phase-1.md
-->
