# Integrated Verification — Real Live PvP: Player-raised rosters, server tick timer, and match-ready casting

- **Track:** `20261225-live-pvp-rosters-tick`
- **Branch:** `feat/20261225-live-pvp-rosters-tick`
- **Base commit:** `1a3f316358c9bd61a0ed3a8bf38ec031551eeaa8`
- **Code checkpoint:** `4e8c83d8` (Phase 3 checkpoint; `git diff --name-only 4e8c83d8..HEAD -- . ':!conductor'` is empty)
- **Date:** `2026-12-26`
- **Result:** `pass`

## Verification Layers (reused from Phase 3 checkpoint `4e8c83d8`)

No non-`conductor/` file changed after Phase 3 checkpoint `4e8c83d8`; all four verification layers are reused directly from [phase-3.md](./phase-3.md) and primary verification:

| Layer | Command | Exit | Source | Summary |
| --- | --- | --- | --- | --- |
| static (types) | `bun run check` | 0 | Phase 3 primary (`4e8c83d8`) | 0 type errors in 2,140 files across 6 projects (1.22s) |
| static (lint/format) | `bunx biome check` | 0 | Phase 3 primary (`4e8c83d8`) | 1,361 files checked; 0 errors, 25 pre-existing warnings |
| static (deploy gate) | `bun test scripts/deploy/workflow.test.ts` | 0 | Phase 3 primary (`4e8c83d8`) | 65 pass, 0 fail; `VITE_ENABLE_LIVE_PVP` remains unset in production |
| static (build) | `bun run build` | 0 | Phase 3 primary (`4e8c83d8`) | Vite production build in 853ms (`index-CtAPUAyk.js`, `index-BzYQQIQJ.css`) |
| unit (targeted + size) | `bun test apps/client/src/live/ apps/client/src/battleUI.test.ts apps/client/src/module-size.test.ts` | 0 | Phase 3 primary (`4e8c83d8`) | All live client, battleUI, and module-size cap checks pass |
| unit (full parallel) | `bun test --parallel --timeout 120000` | 1 (RM-38 only) | Phase 3 (`4e8c83d8`) | 6,037 pass, 2 skip, 1 fail — solely unrelated `RM-38` (`apps/client/src/roster.test.ts:119` hardcoded 20s timeout under 20x parallel contention) |
| unit (RM-38 standalone) | `bun test apps/client/src/roster.test.ts` | 0 | Phase 3 (`4e8c83d8`) | 12 pass, 0 fail (143 expects, 12.56s; `bodyRadius` 6.54s) |
| determinism | `bun run gate:determinism` | 0 | Phase 3 (`4e8c83d8`) | All committed creature GLBs and 5 props seed-42 digests matched byte-identically |
| visual | `bun run test:ui:smoke` | 0 | Phase 3 (`4e8c83d8`) | 3/3 cells pass (`starter-ranch/desktop`, `ranch-accordion/phone-portrait`, `spar-arena/phone-portrait`), a11y 3 cells / 162 pairs, 0 console errors, 0 failed requests |

## Cross-Phase Summary

- **Phase 1 (`68844afb`):** `@apex/sim` live protocol v2 (`LIVE_PROTOCOL_VERSION = 2`), `StartMessage`, `LiveFighterCast`, `no_save`/`invalid_save` error codes, strict parsing/validation, and pure `buildLiveFighter` + `liveFighterSeed`.
- **Phase 2 (`2443628b`):** `@apex/server` cloud-save `dbRosterLoader` (`readSave` + in-memory `migrate()`, `no_save`/`invalid_save`), injectable 20 Hz `createRoomTicker`, seat-claim snapshotting, `start` frame emitted before step-0 bootstrap `snapshot`, dummy `sidesForMatch` removed, shutdown cleanup wired in `app.ts`/`main.ts`.
- **Phase 3 (`4e8c83d8`):** `@apex/client` v2 `start` decoding (reusing `validateMessage`), coach copy for `no_save`/`invalid_save`, `castFighter` optional `branch` forwarding, `createLiveFrameController` buffering pre-start snapshots and casting purely from `start.fighters` (zero hardcoded `fire_drake`/`water_axolotl`), `conductor/tech-stack.md` synced.
- **Follow-up captured:** `RM-38` (`83920885`) — raise or remove hardcoded 20s timeout in `apps/client/src/roster.test.ts:119,151`.

## Post-Review Fix Verification (R1 + R2)

- **Phase R1 (`ef9e9185`):** Resolved F1–F6; verified via `bun run check` (0 errors, 2,140 files), 236/236 live/module-size/deploy tests, `bunx biome check` (0 errors), and `bun run build` (787ms) — see [phase-R1.md](./phase-R1.md).
- **Phase R2 (F7):** Removed duplicate `.onStop` hook from `apps/server/src/app.ts`; verified via `bun run check` (0 errors, 2,140 files), `bun test apps/server/` (312 pass, 1 skip, 0 fail, including `app.test.ts` `stopped === 1`), `bunx biome check` on touched files (0 errors), and `bun run build` (788ms) — see [phase-R2.md](./phase-R2.md).
