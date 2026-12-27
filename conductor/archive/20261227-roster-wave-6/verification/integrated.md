# Integrated verification — `20261227-roster-wave-6`

- **Date:** 2026-12-27
- **Branch:** `feat/20261227-roster-wave-6`
- **Base:** `b6ff97bc86937a43b78cf7ffcf412aac77a17297`
- **Final phase head:** `9bb9e88c8544153c009a0c34136e22f692a22169`
- **Result:** pass

## Gate results

| Gate | Command | Exit | Result |
|---|---|---|---|
| full verify | `bun run verify` | 0 | `bun run check`: 2,157 files / 6 projects, 0 type errors; `bun test --parallel --timeout 120000`: 6,190 pass, 2 skip, 0 fail (609 files); Biome: 0 errors; `bun run gate:determinism`: 90 pairs + 5 prop digests byte-identical |
| build | `bun run build` | 0 | Production client build green |
| balance | `bun run balance` | 0 | 30/30 species rows ok; 3,480 matrix fights; cap share 19.6% ≤ 33.3%; decisive share 95.8% ≥ 66.7%; cap-win quality 79.4% ≥ 66.7%; median 32.27 s in 25–45 s; p05 15.86 s ≥ 8 s; max 45.00 s; damage band 61/61; 6/6 bosses beatable |
| fuzz | `bun run test:fuzz` | 0 | 202 pass, 0 fail across 198 files (42 new Wave 6 shards) |
| doc truth | `bun test scripts/doc-truth.test.ts` | 0 | 49 pass; README roster 30, 60 unique signatures, 21 discovery names, `SAVE_VERSION` 27 |
| module caps | module-size / css-size suites inside `bun run verify` | 0 | 16 KB sim/client/UI-harness/CSS, 24 KB voxel, 12 KB server all held |
| visual PR tier | `bun run test:ui:pr` | 0 | 12/12 cells across 1440×900, 393×852, 852×393; 1,040 a11y pairs; 0 console errors / appWarnings |
| visual mature tier | `bun run test:ui:mature` | 0 | 3/3 mature v27 fixture cells across all three viewports; 187 a11y pairs; 0 console errors / appWarnings |

Evidence logs are under gitignored `.conductor/evidence/` (`verify-p3.txt`, `build-p3.txt`, `balance-p3.txt`, `fuzz-p3.txt`, `doc-truth-p3.txt`, `ui-pr.txt`, `ui-mature.txt`, `20261130-responsive-ui-regression/report.json` and PNG captures).

## Invariants

- `SAVE_VERSION` 27 and `LIVE_PROTOCOL_VERSION` 2 unchanged; no migration.
- 72 pre-existing seed-42 GLB+manifest pairs and 5 prop digests byte-identical; 18 new pairs added (90 total).
- 30 species (5 per element), 60 specials (first 48 unchanged in order), 21 recipes (15 cross-element unchanged + 6 same-element mastery, pure and RNG-free), 42 discovery branch forms (60/60 unique signatures, own-kit exclusion, 11/22 boost budgets), 30 voxel archetypes.
- No existing species row was re-tuned; all stat-bound tuning was confined to the 6 new lines inside approved envelopes.
