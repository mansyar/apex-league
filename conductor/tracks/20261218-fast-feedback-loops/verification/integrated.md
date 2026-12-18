# Integrated Verification — Speed up local and CI feedback loops

- **Track:** 20261218-fast-feedback-loops
- **Date:** 2026-12-18
- **Branch:** t3/fast-feedback-loops
- **Base:** 8f6a520a29403c10fbd91672d78a02f04e563310 (main)
- **Head:** 475c5484
- **Result:** verified (with one disclosed flake, rerun green — see Notes)

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| typecheck + full tests + lint + determinism | `bun run verify` | 0 | 5,133 pass / 1 skip / 0 fail across 471 files (95.72 s); one strict root typecheck (1,826 files, 6 projects); Biome 0 errors, 15 pre-existing warnings; determinism gate OK |
| build | `bun run build` | 0 | Client build OK (449 modules) |
| UI smoke | `bun run test:ui:smoke` | 0 | 3/3 pass (7.6 s / 30.3 s / 26.8 s cells; a11y 3 cells, 138 pairs) |
| UI mature (attempt 1) | `bun run test:ui:mature` | 1 | 2/3 — `mature-ranch/desktop` failed: "the step into the arena control never settled for a click" (84.6 s) |
| UI mature (isolated rerun) | `bun run test:ui:mature` | 0 | 3/3 pass (89.2 s / 104.3 s / 65.0 s; a11y 3 cells, 221 pairs) |

Evidence: `verification/phase-1.md` … `phase-5.md`; UI reports under
`.conductor/evidence/20261130-responsive-ui-regression/`.

## Acceptance criteria

| AC | Requirement | Evidence |
| --- | --- | --- |
| AC-1 | Authoritative fast lane (`test:fast`) excludes voxel fuzz; full `bun test` unchanged | phase-1.md (4,721 tests/317 files, fuzz excluded; full suite 5,070 incl. fuzz) |
| AC-2 | Root `lint`/`format` scripts; `dev:server`/`dev:full` cross-platform, scratch SQLite, no manual DSN; Biome green (0 errors) | phase-1.md (integration test boots real server on scratch DB); integrated Biome 0 errors, 15 pre-existing warnings |
| AC-3 | One strict root typecheck covering workspaces/tests/scripts; Bun globals barred from client browser source, allowed in test config | phase-1.md; integrated `bun run check` output (1,826 files, 6 projects, no errors); `scripts/dx/contracts.test.ts` |
| AC-4 | `verify` = one typecheck + full suite incl. fuzz + Biome + determinism; no duplicate `--check`; `verify_phase` stays the full gate; `test:phase` aliases the fast lane | phase-1.md; integrated `bun run verify` (5,133 pass / 1 skip / 0 fail) |
| AC-5 | In-process async Playwright: no `spawnSync`/`@playwright/cli`/generated snippets; bounded parallel, isolated contexts, ordered reports | phase-2.md + `transport-guard.test.ts` |
| AC-6 | Deterministic v26 fixture through real `loadSave`; starter progression retained; mature parity | phase-3.md (fixture sha256 `3e4605c2…`, 1,434 bytes; starter-ranch fresh; mature assertions unchanged) |
| AC-7 | All 15 cells/tiers/filters/`UI_FORCE_FAIL`/report+a11y schemas/exit codes preserved | phase-2.md, phase-3.md (full matrix 15/15 measured in phase 3) |
| AC-8 | Speeds: smoke ≤~60 s, PR shard ≤~5 min, mature cell ≤~5 min | phase-3.md measurements (smoke ~23 s wall, PR shard ~32 s, mature cells 54–104 s); integrated rerun confirms |
| AC-9 | CI UI jobs: cached repo Playwright, no global `@playwright/cli`; aggregator name preserved | phase-4.md (`workflow.test.ts` contract tests) |
| AC-10 | Deploy/server-image allowlists; nightly keeps determinism + check + fuzz | phase-4.md (`server-image.test.ts`, nightly contract) |
| AC-11 | Docs/agents/README synced; markers/pins intact; no stale claims | phase-5.md (invariant greps) |

## Notes

- **Flake disclosure:** the first integrated `test:ui:mature` attempt failed
  `mature-ranch/desktop` on a settle timeout ("step into the arena control
  never settled for a click"). The same cell passed in Phase 3 (twice), in
  the full-matrix run (15/15), and in the isolated integrated rerun (3/3).
  No assertion failed in any run; the failure is timing/load-sensitive
  (cells in the rerun ran slower than earlier measurements). Recorded here
  rather than retried silently; the reviewer may judge whether a hardened
  settle wait is warranted.
- No game, sim, schema, wire-protocol, or deployment-target behavior changed;
  voxel changes are limited to the pure-TS SHA-256 transport (hashes/digests
  unchanged, determinism gate green).
