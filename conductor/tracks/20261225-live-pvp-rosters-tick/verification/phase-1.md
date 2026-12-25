# Phase 1 Verification — Sim protocol v2 and pure fighter builder

- **Track:** `20261225-live-pvp-rosters-tick`
- **Phase:** 1 — Sim protocol v2 and pure fighter builder
- **Date:** 2026-12-25
- **Branch:** `feat/20261225-live-pvp-rosters-tick`
- **Base commit:** `da3d63f9`
- **Head commit (checkpoint):** `68844afb`
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `bun run check` (inside `bun run verify`) | 0 | No type errors in 2,136 files across 6 projects (664.70ms) |
| unit | `bun test --parallel --timeout 120000` (inside `bun run verify`) | 0 | 6016 pass, 0 fail, 6018 tests across 563 files (92.56s) |
| static | `biome check` (inside `bun run verify`) | 0 | Checked 1357 files in 1040ms, no fixes applied |
| determinism | `bun run gate:determinism` (inside `bun run verify`) | 0 | All creature GLBs and 5 props seed 42 digests matched byte-identically |
| static | `bun run build` | 0 | Built `@apex/client` in 435ms (`index-Db6ZZVAk.js`, `index-BzYQQIQJ.css`) |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `LIVE_PROTOCOL_VERSION === 2`; v1 frames return `bad_version`; valid `start` frames round-trip; malformed `start` frames rejected; `no_save` and `invalid_save` are valid error codes | `packages/sim/src/live/types.ts`, `parse.ts`, `types.test.ts`, `parse.test.ts` (including v1 rejection, 19 malformed `start` cases, extra-field stripping, `no_save`/`invalid_save` checks) | pass |
| AC-2 | Pure builder verifies `effectiveStats`, `affinity`, `branch`, `stage`, `element`, `temperament`, and validated `loadout` (fallback to `defaultLoadout` on empty/illegal moves) across starter, evolved, and wave-5 species | `packages/sim/src/live/roster.ts`, `roster.test.ts`, `index.ts` (starter baby, evolved branch + affinity + signature move, `loam_badger`/`surge_frog`/`flint_pangolin`, 8 illegal loadout fallback cases, immutability + unknown species throw) | pass |

## Module Sizes (`packages/sim/src/live`, cap 16 KB)

- `fight.ts`: 6,857 B
- `index.ts`: 963 B
- `parse.ts`: 8,538 B
- `roster.ts`: 3,461 B
- `types.ts`: 5,489 B

## Deviations

- `apps/server/src/live/loop.test.ts` (1-line assertion change + import): replaced hardcoded `expect(frames[1]?.v).toBe(1)` with `expect(frames[1]?.v).toBe(LIVE_PROTOCOL_VERSION)` so the existing server loop test stays green after bumping `LIVE_PROTOCOL_VERSION` to `2`.

## Primary verification

- Primary agent inspected the full implementation diff (`da3d63f9..HEAD`), verified working tree cleanliness, zero state/secret violations, and module byte sizes via `phase_guard.py`, then ran `bun run verify && bun run build` synchronously (exit 0: 0 type errors, 6016 pass / 0 fail, Biome clean, determinism gate OK, client build 435ms).
- Note: Original Phase 1 subagent (`ea8f519f-f7d4-49c2-bede-96e01d5cff80`) committed all 3 task commits (`927ed7a1`, `2d9f5d55`, `5a5d966c`) before hitting an API quota error prior to writing this evidence file; commits were verified independently and squashed cleanly onto `da3d63f9` as `68844afb`.
