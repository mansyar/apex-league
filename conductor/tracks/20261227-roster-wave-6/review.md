# Review: Roster Wave 6 toward 40 species

- **Track:** `20261227-roster-wave-6`
- **Type:** `feature`
- **Branch:** `feat/20261227-roster-wave-6`
- **Range:** `b6ff97bc86937a43b78cf7ffcf412aac77a17297..9bb9e88c8544153c009a0c34136e22f692a22169`
- **Date:** 2026-12-27
- **Verdict:** `PASS`

## Summary

All six approved Wave 6 identities, 21 pure recipes, 60 specials with 60/60 unique signatures, 12 appended branch forms, six voxel archetypes, 18 seed-42 artifact baselines, README/Handbook copy, and three-viewport UI evidence are implemented and verified green with unchanged gate thresholds, `SAVE_VERSION` 27, and `LIVE_PROTOCOL_VERSION` 2. A single Low stale-header-comment finding (F1) was resolved in the trivial-fix fast path; no Critical, High, or Medium findings remain.

## Verification

| Layer | Command | Result | Evidence |
|---|---|---|---|
| test / full gate | `bun run verify` | pass | 6,190 pass, 2 skip, 0 fail across 609 files; 90 determinism pairs + props; `.conductor/evidence/verify-p3.txt` |
| typecheck | `bun run check` | pass | 2,226 files / 6 projects, 0 errors |
| lint / format | `bun run lint` / `bun run format` | pass | Biome 0 errors (25 pre-existing warnings) |
| build | `bun run build` | pass | `.conductor/evidence/build-p3.txt` |
| balance | `bun run balance` | pass | 30/30 species ok, 3,480 fights, unchanged constants |
| fuzz | `bun run test:fuzz` | pass | 202 pass, 0 fail |
| doc truth | `bun test scripts/doc-truth.test.ts` | pass | 49 pass |
| module caps | module-size / css-size suites | pass | inside `bun run verify` |
| visual | `bun run test:ui:pr` + `bun run test:ui:mature` | pass | 15/15 cells across 1440×900, 393×852, 852×393; 0 console errors / appWarnings |

## Requirements

| ID | Implemented by | Verified by | Status |
|---|---|---|---|
| FR-1 | P1.T2 (`species/discovery-wave6.ts`, `discovery.ts`) | `species.test.ts`, `roster-wave-4.sweep.test.ts`, `bun run verify` | covered |
| FR-2 | P1.T3 (`breeding/discovery.ts`) | `breeding/discovery.test.ts`, `breeding.test.ts`, `species.test.ts` | covered |
| FR-3 | P2.T1 (`branch-catalog/discoveries-wave6.ts`, `discoveries.ts`) | `branches.test.ts`, `bun run balance` | covered |
| FR-4 | P1.T1 (`battle/moves.ts`, `frames.ts`) | `moves.test.ts`, `frames.test.ts`, `species-discovery-balance.test.ts` | covered |
| FR-5 | P3.T1–T3 (voxel archetypes, artifacts, client art registry, fuzz) | `wave_archetypes.test.ts`, `manifests.test.ts`, `gate:determinism`, `test:fuzz`, caps suites | covered |
| FR-6 | P4.T1–T2 (`README.md`, `handbook/discovery.ts`, `doc-truth.test.ts`) | `doc-truth.test.ts`, `handbook.test.ts`, `test:ui:pr`, `test:ui:mature` | covered |
| NFR-1 | P2.T2 (observed-value re-pins only) | `bun run balance` (30/30), `balance-report.test.ts`, `telemetry.test.ts` | covered |
| NFR-2 | P3.T2–T3 | `gate:determinism` (90 pairs + props), `save/schema.ts`, `manifests.test.ts` | covered |
| NFR-3 | P3.T3 | module-size / css-size suites | covered |
| NFR-4 | P4.T2 | 15 UI cells, 0 console errors / appWarnings | covered |
| AC-1 | P1.T2 | `species.test.ts`, `SAVE_VERSION` 27 / `LIVE_PROTOCOL_VERSION` 2 | covered |
| AC-2 | P1.T3 | `breeding/discovery.test.ts` (both orders, purity, cross precedence) | covered |
| AC-3 | P2.T1 | `branches.test.ts` (42 forms, 60/60 signatures, own-kit exclusion, 11/22 budgets) | covered |
| AC-4 | P1.T1 | `moves.test.ts`, `frames.test.ts` | covered |
| AC-5 | P3.T1–T3 | `gate:determinism`, `test:fuzz`, caps suites | covered |
| AC-6 | P2.T2, P4.T1 | `verify`, `build`, `balance`, `doc-truth` | covered |
| AC-7 | P4.T2 | `test:ui:pr`, `test:ui:mature` | covered |

## Findings

### Critical

- <none>

### High

- <none>

### Medium

- <none>

### Low

- **F1 (resolved in Phase R1)** — `apps/client/src/choreo_wave.ts:1-5`, `packages/sim/src/battle/frames.ts:119-125`, `packages/sim/src/species/discovery.ts:1-17`: umbrella headers still described Wave 2/5 only, two branch signatures per element, and archetypes through pangolin. Updated to include Wave 6 profiles, four appended mastery signatures per element, and the six new archetypes. Documentary only; no runtime or contract impact.

## Overrides

- <none>

## Plan compliance

Phases 1–4 are all `verified` with `Result`, `Checkpoint` (`1ff17e49`, `d30b8760`, `ebc6578e`, `9bb9e88c`), and `verification/phase-<n>.md` evidence; `verification/integrated.md` records the full integrated gate. Every `[x]` task traces to code/tests; only the commented-out Phase R1 template remains `[ ]`. Recorded deviations (new-line stat tuning inside approved envelopes, two wind_falcon identity-fence exceptions, diagnostic observed-value re-pins with unchanged thresholds, early docs/UI truth pins, client art manifest registry) stay within spec allowances and are documented in phase evidence.

## Out of scope

Species 31–40, ranked/matchmaking Live PvP, async ghost PvP, audio expansion, physical mobile device-lab pass, and reviewer-policy changes remain deferred by `spec.md`.

## Debt

- <none>

## Doc sync

`updated` — `conductor/tech-stack.md:64-75` synced to 30 species, 21 recipes, 60 specials and 60/60 unique signatures; `README.md:408` and `docs/save-schema.md` (v27 unchanged) agree with source, pinned by `scripts/doc-truth.test.ts`.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
|---|---|---|---|---|---|---|
| 1 | PASS | 0 | 0 | 0 | 1 | F1 (Phase R1, `verification/phase-R1.md`) |
