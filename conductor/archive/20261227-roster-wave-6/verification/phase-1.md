# Verification — Phase 1: Sim catalog, specials, and same-element mastery recipes

- **Track:** `20261227-roster-wave-6`
- **Phase:** 1
- **Date:** 2026-12-27
- **Branch:** `feat/20261227-roster-wave-6`
- **Base:** `b6ff97bc86937a43b78cf7ffcf412aac77a17297`
- **Head (phase squash):** `1ff17e49f9d5cefd4c2214a122c10d387cb68939`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| static | `bun run check` | 0 | Strict typecheck of 2,157 files across 6 projects |
| lint/format | `bun run lint` / `bun run format` | 0 | Biome clean (pre-existing warnings only) |
| unit | `bun test packages/sim --timeout 120000` | 0 | Sim suite green including breeding, moves, frames, sustained-band and boss probes |
| gate | `bun run verify` | 0 | Full suite, typecheck, Biome and determinism gate |
| build | `bun run build` | 0 | Production client build |
| balance | `bun run balance` | 0 | 30/30 species rows inside unchanged statistical bounds |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-1 | `ALL_SPECIES.length === 30`, 5 per element, nursery-only, `SAVE_VERSION` 27 | `packages/sim/src/species/discovery-wave6.ts` joined in `species/discovery.ts`; `species.test.ts` | pass |
| AC-2 | 6 same-element mastery recipes, both parent orders, no RNG draw, 15 cross-element recipes unchanged | `packages/sim/src/breeding/discovery.ts`, `breeding/discovery.test.ts`, `breeding.test.ts` | pass |
| AC-4 | `CATALOG` 60 specials with first 48 IDs in unchanged order; distinct in-band kits | `packages/sim/src/battle/moves.ts`, `frames.ts`, `moves.test.ts`, `frames.test.ts`, `species-discovery-balance.test.ts` | pass |

## Notes and deviations

- Each of the 6 approved signatures pairs a reliable 14/99/1 row and a heavy 15/80/2 row appended after the existing 48; all 61 frame rows pass `validateFrameData` and the cooldown-band ordering rule.
- New kits recompose 6 of each element's original 8 specials in distinct sorted sets; all 6 score 30.757 inside the self-calibrating sustained-score band `[29.0167%, 32.6967%]` derived from the 9 starter/reward kits.
- Authored stat envelopes sit inside the spec's approved ranges and were tuned only on the 6 new lines to keep all 30 species inside the unchanged matrix win-rate bounds; no existing species row was re-tuned.
- To keep `bun run verify` green at every phase acceptance, the diagnostic telemetry/fixture-audit re-pins, the wind_falcon identity-fence exceptions for the two authored co-frail/co-light Wave 6 lines, and the docs/UI truth pins were updated alongside Phase 1–2 work rather than deferred to Phase 4; they are recorded here and in `phase-4.md`.
