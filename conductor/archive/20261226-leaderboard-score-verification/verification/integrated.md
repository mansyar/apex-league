# Integrated Verification — Verify Leaderboard Scores Against Server-Held Cloud Saves

- **Track:** `20261226-leaderboard-score-verification`
- **Date:** 2026-12-26
- **Branch:** `fix/20261226-leaderboard-score-verification`
- **Base commit:** `fcc87cf901a51a89ebb2e8b11516e11491e3d1b2`
- **Code checkpoint:** `23519350` (Phase 2) + Phase R1 review fixes (`F1`, `F2`)
- **Result:** `pass`

## Verification Layers

| Layer | Command | Exit | Source | Summary |
| --- | --- | --- | --- | --- |
| static (typecheck) | `bun run check` | 0 | Phase R1 (`verification/phase-R1.md`) | 0 type errors in 2,147 files across 6 projects (2.12s) |
| unit (full suite) | `bun test --parallel --timeout 120000` | 0 | Phase 2 @ `23519350` (`verification/phase-2.md`) | 6,067 pass, 2 skip, 0 fail, 846,015 expect() calls across 566 files (201.23s) |
| unit (post-review targeted) | `bun test apps/client/src/cloud/ scripts/doc-truth.test.ts apps/client/src/module-size.test.ts` | 0 | Phase R1 (`verification/phase-R1.md`) | 195 pass, 0 fail, 688 expect() calls across 17 files (345.00ms) |
| unit (sim & server targeted) | `bun test packages/sim/src/scores.test.ts apps/server/src/leaderboard/` | 0 | Phase 1 @ `1be225bb` (`verification/phase-1.md`) | 39 pass, 0 fail, 183 expect() calls across 5 files (7.90s) |
| static (lint/format) | `bun run lint` (`biome check`) | 0 | Phase R1 (`verification/phase-R1.md`) | Checked 1,367 files, 0 errors (25 pre-existing warnings) |
| determinism | `bun run gate:determinism` (via `bun run verify`) | 0 | Phase 2 @ `23519350` (`verification/phase-2.md`) | All committed creature GLBs and 5 seed-42 prop digests matched byte-identically |
| static (build) | `bun run build` | 0 | Phase R1 (`verification/phase-R1.md`) | `@apex/client` production build succeeded (`vite build`, 996ms) |
| visual | N/A | N/A | — | Backend/sim/cloud-sync change only; no UI, layout, or rendering changes |

## Summary

- Every acceptance criterion (`AC-1` through `AC-6`) and both Round 1 review fixes (`F1` post-await `onStored` guard race in `sync-upload.ts` and `F2` stale `README.md` text) pass all affected checks.
- Note: Full voxel fuzz / determinism suite was proven at `23519350` and unchanged by Phase R1 (`apps/client/src/cloud/sync-upload.ts`, `sync.test.ts`, `README.md`).
- Module-size caps and doc-truth checks pass cleanly.
- No DB schema migration, no new dependencies, and no trainer data logged.
