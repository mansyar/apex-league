# Verification — Phase 2: Branch catalog and 30/30 balance

- **Track:** `20261227-roster-wave-6`
- **Phase:** 2
- **Date:** 2026-12-27
- **Branch:** `feat/20261227-roster-wave-6`
- **Base:** `b6ff97bc86937a43b78cf7ffcf412aac77a17297`
- **Head (phase squash):** `d30b8760c77b43fd1701bddc092cba2a407859de`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| balance | `bun run balance` | 0 | 30/30 species rows `ok`, 3480 matrix fights, cap share 19.6%, decisive share 95.8%, cap-win quality 79.4%, median 32.27 s, p05 15.86 s, max 45.00 s, damage band 61/61, 6/6 bosses beatable |
| unit | `bun test packages/sim/src/branch-catalog packages/sim/src/branches.test.ts packages/sim/src/battle/continuous/balance-report.test.ts` | 0 | 42 discovery forms / 60 total branches, 60/60 unique signatures, 11/22 boost budgets, 870 pairings × 4 seeds |
| static | `bun run check` | 0 | Strict typecheck |
| gate | `bun run verify && bun run build` | 0 | 6190 pass, 2 skip, 0 fail; production build |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-3 | `DISCOVERY_BRANCHES` 42 forms; 60/60 unique signatures; own-kit exclusion; 11/22 boost budgets | `packages/sim/src/branch-catalog/discoveries-wave6.ts`, `discoveries.ts`, `branches.test.ts` | pass |
| AC-6 / NFR-1 | 30/30 rows inside unchanged balance bands; no threshold moved | `.conductor/evidence/balance-p3.txt` (captured from `bun run balance`) and `balance-report.test.ts` | pass |

## Notes and deviations

- The 12 new branches claim the 12 appended signatures exclusively; none appears in its species' kit.
- Sample-size and observed-value pins in `balance-report.test.ts`, `telemetry.test.ts`, `fixture-audit.test.ts`, `pacing.test.ts` and `battle/species-discovery-boss.balance.test.ts` were re-baselined for the widened 30-species matrix. Every threshold constant (`SPECIES_MIN/MAX`, `DISTINCT_FLOOR`, `CAP_MAX`, `DECISIVE_SHARE_MIN`, `BOUNDS`, `SAVE_VERSION = 27`) is unchanged.
- The `pacing.test.ts` knockout-majority debt marker was removed as its own comment directs once the widened sample returned a majority (38/42 KO); it is now an ordinary passing assertion.
