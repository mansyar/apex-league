# Speed up local and CI feedback loops with a fast test lane and in-process Playwright UI tests — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

This track makes Apex League's local and CI feedback loops fast and trustworthy without reducing test coverage. It adds a fast unit test lane, missing developer commands, a single strict root typecheck, and an in-process async Playwright UI regression harness with committed v26 fixtures. It also modernizes CI browser jobs, scopes production workflow triggers to real inputs, and brings workflow, agent, and README documentation in line with the new commands.

## Problem / Motivation

Developers currently wait roughly 55 seconds for the default unit loop because 135 voxel fuzz files run by default, lack root commands for linting, formatting, and running the API server, and cannot typecheck scripts or harness tests with the root check. The UI regression harness shells out synchronously to the global `playwright-cli`, serializes cells, writes action snippets under `.conductor/evidence/`, and takes 25–50 minutes per cell on the mature-ranch scenario. CI reinstalls Playwright browsers per shard, and deploy/server-image workflows rerun the full verify gate for changes that cannot affect them. If left unfixed, every change carries avoidable wait time and fragile feedback, slowing delivery and encouraging weaker local checks.

## Goals & Success Metrics

- **Goal:** Give developers a fast, complete local loop and move expensive checks to appropriate gates.
- **Metric:** `bun run test:fast` completes in ≤~10s warm; local UI smoke ≤~60s; PR UI shard ≤~5 min; mature cell ≤~5 min on the local dev machine.
- **Goal:** Preserve all existing test and UI regression coverage and contracts while removing duplicate work.
- **Metric:** Full `bun test` still runs voxel fuzz; all 15 UI cells and existing report/a11y/evidence contracts pass; `verify` runs exactly one typecheck and one test pass.
- **Goal:** Reduce CI cost and unnecessary production workflow triggers.
- **Metric:** UI jobs use repo Playwright with browser caching; deploy/server-image use explicit path allowlists; workflow contract tests pass.

## Scope

### In Scope

- Root scripts `test:fast`, `test:phase` (fast lane), `lint`, `format`, `dev:server`, `dev:full`; keep `bun test` full.
- Single strict root typecheck covering workspaces, tests, and scripts, with browser source separated from Bun test globals.
- Remove duplicate inline `--check` typechecking from `verify`, `test:fuzz`, and fast phase execution; keep full `verify_phase`.
- Rewrite `scripts/ui-regression/` to use the local async `playwright` library and in-process static server with bounded parallel cells.
- Committed deterministic synthetic v26 mature-ranch fixture plus one short fresh-save progression smoke.
- Preserve all UI matrix scenarios, viewports, tiers, filters, `UI_FORCE_FAIL`, report/a11y schemas, evidence paths, and exit semantics.
- Modernize CI UI browser jobs to use repo Playwright and cached browsers while preserving shard layout and required check names.
- Replace deploy/server-image `paths-ignore` with explicit input allowlists; keep nightly fuzz coverage with explicit typecheck.
- Update `conductor/workflow.md`, `.opencode/agents/conductor-{phase,reviewer}.md`, and `scripts/ui-regression/README.md` for the new DX.
- Measure and record before/after timings as phase evidence.

### Out of Scope

- Changing game behavior, UI layouts, balance, or save schema v26.
- Fixing unrelated server security, cloud-save, SQLite, or backend issues (covered by RM-25/RM-26/RM-27).
- Reworking the 12 KB module-size cap or splitting oversized CSS/harness modules (RM-31).
- Moving voxelization to a Web Worker (RM-29).
- Full repo/documentation truth sweep (RM-24).
- Reducing UI assertions, skipping cells, or changing required branch-protection check names.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Provide `bun run test:fast` covering the fast unit suite while excluding voxel fuzz; set `test:phase` to the fast lane and keep `bun test` as the full suite including voxel fuzz. | must |
| FR-2 | Provide root `bun run lint`, `bun run format`, `bun run dev:server`, and `bun run dev:full` commands; server dev uses a scratch SQLite database and local CORS defaults and shuts down cleanly. | must |
| FR-3 | Make root `bun run check` perform one strict typecheck covering all workspaces, tests, and `scripts/`, and keep Bun globals out of client browser source while allowing them in tests. | must |
| FR-4 | Make `bun run verify` run one typecheck, the full test suite, Biome, and determinism gate; remove duplicate `--check` typechecking from verify/fuzz/fast phase commands; keep `verify_phase` as the full gate. | must |
| FR-5 | Rewrite the UI regression runner to drive the production build with an async local Playwright library and an in-process loopback server, with bounded parallel cells, isolated contexts, and deterministic report ordering; no `spawnSync`, `@playwright/cli`, or generated action snippet files. | must |
| FR-6 | Add a committed deterministic synthetic v26 mature-ranch fixture seeded through the real save loader, while keeping a short fresh-save progression smoke. | must |
| FR-7 | Preserve all UI regression contracts: 5 scenarios × 3 viewports = 15 cells, smoke/pr/mature/all tiers, `UI_SCENARIO`/`UI_VIEWPORT` filters, `UI_FORCE_FAIL`, report and a11y schemas, evidence artifacts, and exit codes. | must |
| FR-8 | Update CI UI jobs to install the repo Playwright Chromium browser with caching instead of global `@playwright/cli`, preserving the 4 PR scenario shards, 3 mature viewport shards, aggregator check name, artifact names, and scope skips. | must |
| FR-9 | Scope deploy and server-image workflow triggers with explicit path allowlists derived from their real inputs; preserve manual dispatch and ensure nightly runs determinism, typecheck, and full fuzz. | must |
| FR-10 | Sync `conductor/workflow.md` config/DX guidance, phase/reviewer agent allowlists, and the UI regression README with the new scripts, fast lane, fixtures, and Playwright/CI behavior; preserve agent template markers and model pins. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Performance targets on the local dev machine: `test:fast` ≤~10s warm, local UI smoke ≤~60s, PR UI shard ≤~5 min, mature cell ≤~5 min; measured and recorded in evidence. |
| NFR-2 | Tests and fixtures are deterministic, synthetic/PII-free, and require no external network services; report ordering is independent of parallel completion order. |
| NFR-3 | New developer commands work on Windows and POSIX shells from the repo root and do not add a new runtime dependency. |
| NFR-4 | No weakening of existing assertions, no skipped cells, and failure evidence/reporting remains intact. |
| NFR-5 | CI workflow safety is preserved: pinned Bun version, frozen installs, required check names, shard matrices, artifact names, and one verify per applicable workflow run. |
| NFR-6 | Harness and dev scripts handle failures and cleanup reliably: invalid filters, fixture mismatch, missing browser, timeouts, and signals produce clear errors and clean up processes/contexts. |
| NFR-7 | Strict TypeScript settings remain enabled; scripts/tests are typechecked and browser source cannot rely on Bun globals. |
| NFR-8 | Preserve Conductor policy values, `<!-- Conductor agent template: v2.3 -->` markers, and agent model pins; do not add blanket shell allow rules. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `bun run test:fast` passes and completes within the local warm target while excluding voxel fuzz, and `bun test` still runs voxel fuzz. | FR-1 |
| AC-2 | `lint`, `format`, `dev:server`, and `dev:full` commands exist and work; automated tests cover dev config, error handling, and clean process shutdown. | FR-2 |
| AC-3 | Root `bun run check` validates workspaces, tests, and scripts; contract tests prove Bun globals are rejected in client browser source and accepted in client tests. | FR-3, NFR-7 |
| AC-4 | `bun run verify` runs one typecheck, full tests including fuzz, Biome, and determinism; verify/fuzz/fast phase commands contain no duplicate `--check` typechecking. | FR-4 |
| AC-5 | UI regression uses local async Playwright and an in-process server with parallel isolated contexts and deterministic report order; source guards prove no synchronous CLI, `spawnSync`, or action files remain. | FR-5 |
| AC-6 | Mature-ranch boots from the committed v26 fixture through the real loader; the fresh starter progression smoke remains and fixture validation/error tests pass. | FR-6 |
| AC-7 | All 15 UI cells, tiers, filters, `UI_FORCE_FAIL`, report/a11y schemas, evidence paths, and exit semantics are covered and pass. | FR-7, NFR-4 |
| AC-8 | Recorded local measurements meet smoke, PR shard, and mature cell targets and are compared against baseline. | FR-5, FR-6, NFR-1 |
| AC-9 | CI UI jobs use repo Playwright with browser cache, no global CLI, and preserve matrices, shard names, aggregator name, artifact names, and scope skips, verified by workflow tests. | FR-8, NFR-5 |
| AC-10 | Deploy and server-image workflows trigger only on their explicit input allowlists and preserve manual dispatch; nightly runs determinism, typecheck, and fuzz, verified by workflow tests. | FR-9 |
| AC-11 | Workflow config, agent allowlists, and README reflect the new commands/lane/fixtures/CI behavior; template markers and model pins remain intact and no stale DX claims remain. | FR-10, NFR-8 |

## Edge Cases

- Invalid, empty, or unknown `UI_SCENARIO`/`UI_VIEWPORT` filters must fail as setup errors with exit 1.
- `UI_FORCE_FAIL=<scenario>/<viewport>` must still fail that selected cell and write failure evidence.
- Missing Playwright browser installation must fail clearly with install guidance.
- Corrupt or wrong-version mature fixture must fail fast before browser launch.
- Parallel cell failures must still report all ordered results and clean up contexts/browser/server.
- Dev server/full commands must release the port and SQLite scratch file/process on SIGINT/SIGTERM and Windows Ctrl+C.
- `test:fast` must not silently drop voxel fuzz from the full suite; nightly must typecheck even when the fuzz script no longer uses `--check`.
- Docs/conductor-only changes must keep CI required-check semantics intact; deploy/server-image must not run for unaffected app changes.
- Client browser source importing Bun-only globals must fail typecheck while client tests may keep Bun types.

## Dependencies

- **Tracks:** none
- **External:** none; uses existing `playwright` dev dependency and GitHub Actions caching.

## Open Questions & Assumptions

- **Assumption:** Timing targets are verified on the local dev machine with warm caches; slower CI hardware is compared against the same targets where applicable and recorded.
- **Assumption:** The committed mature-ranch fixture is synthetic and represents a Silver-capable v26 save accepted by the real loader; no PII or runtime API dependency is needed.
- **Assumption:** Existing `playwright` remains a dev dependency and may be promoted to the root workspace for script resolution without adding a new runtime dependency.
- **Assumption:** Deploy and server-image allowlists are derived from their existing build/Docker inputs and checked by workflow tests; manual dispatch remains available.
- **Assumption:** Phase 5 docs/agent changes are primary-executed because the phase agent policy denies `conductor/**` and `.opencode/agents/**`.

## References

- [Antigravity Neon project critique](../../../docs/reviews/2026-12-18-antigravity-neon-critique.md)
- [Roadmap RM-28](../../roadmap.md)
- [Conductor workflow](../../workflow.md)
- [UI regression README](../../../scripts/ui-regression/README.md)
- [Root package scripts](../../../package.json)
