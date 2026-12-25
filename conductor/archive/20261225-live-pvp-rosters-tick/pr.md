## Summary

Replaces the hardcoded `fire`/`water` dummy fighters and intent-only pumping on `/live` with server-authoritative rosters loaded from each authenticated trainer's cloud save (`readSave` + in-memory `migrate()`), a v2 wire protocol (`LIVE_PROTOCOL_VERSION = 2`) carrying a `start` frame with real casting metadata, and an injectable 20 Hz server tick ticker cleaned up on verdict, forfeit, disconnect, and shutdown. `VITE_ENABLE_LIVE_PVP` remains off in production and `SAVE_VERSION` stays `27`.

## Track

- **ID:** `20261225-live-pvp-rosters-tick`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261225-live-pvp-rosters-tick/spec.md`](conductor/archive/20261225-live-pvp-rosters-tick/spec.md)
- **Plan:** [`conductor/archive/20261225-live-pvp-rosters-tick/plan.md`](conductor/archive/20261225-live-pvp-rosters-tick/plan.md)
- **Review:** [`conductor/archive/20261225-live-pvp-rosters-tick/review.md`](conductor/archive/20261225-live-pvp-rosters-tick/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Sim protocol v2 and pure fighter builder | Bump `LIVE_PROTOCOL_VERSION` to `2`, add `start` frame + `no_save`/`invalid_save`, and pure `buildLiveFighter` + `liveFighterSeed` | verified | `68844afb` | Updated hardcoded `v: 1` assertion in `apps/server/src/live/loop.test.ts` |
| 2: Server roster lookup, match-start sequencing, and production tick ticker | Add `dbRosterLoader`, injectable 20 Hz `createRoomTicker`, seat-claim snapshotting, `start` before step-0 `snapshot`, remove dummy `sidesForMatch`, wire shutdown cleanup | verified | `2443628b` | Added `onStop` test in `apps/server/src/app.test.ts`; removed `sidesForMatch`/`SidesForMatch` |
| 3: Client v2 decoding, real-creature casting, coach copy, and visual/doc sync | Decode `start` via `validateMessage`, coach copy for `no_save`/`invalid_save`, `castFighter` optional `branch`, `createLiveFrameController` pre-start buffering, zero dummy fallbacks, sync `conductor/tech-stack.md` | verified | `4e8c83d8` | `conductor/workflow.md` and `panel.ts` required no changes |
| R1: Review fixes | Resolve F1–F6 (`loadout: undefined` crash, unknown `speciesId` in `start`, fail-closed `!fighters`, standalone `liveRoutes` `onStop`, `createRoomTicker` overloads, `verdictCopy` when `selfSeat === null`) | verified | `ef9e9185` | All 6 findings fixed with regression tests |
| R2: Review fix F7 | Remove duplicate `.onStop` hook from `apps/server/src/app.ts` so `liveRoutes` is the single owner of ticker shutdown | verified | `9c05a0f3` | 312/312 server tests pass (`app.test.ts` `stopped === 1`) |

## Requirements

- [x] `FR-1` — Protocol v2, `start` frame, `LiveFighterCast`, `no_save`/`invalid_save`, strict validation (`packages/sim/src/live/parse.test.ts`, `types.test.ts`)
- [x] `FR-2` — Pure `Creature → { side, cast }` builder reusing sim helpers (`packages/sim/src/live/roster.test.ts`)
- [x] `FR-3` — Server cloud-save roster loader (`apps/server/src/live/roster.test.ts`, `room.test.ts`, `route.test.ts`)
- [x] `FR-4` — Snapshot before match start, one `start` before step-0 `snapshot` (`apps/server/src/live/route.test.ts`)
- [x] `FR-5` — Injectable 20 Hz room ticker, cleaned up on verdict/forfeit/disconnect/shutdown (`apps/server/src/live/ticker.test.ts`, `route.test.ts`, `app.test.ts`)
- [x] `FR-6` — Client v2 decoding, real casting without dummy fallbacks, pre-start buffering, coach copy (`apps/client/src/live/*.test.ts`, `battleUI.test.ts`)
- [x] `NFR-1` — Purity & determinism, fake clocks/tickers, `:memory:` SQLite
- [x] `NFR-2` — Server-authoritative rosters, no passphrases on outbound frames
- [x] `NFR-3` — Module size caps (server max `route.ts` 11,904 B ≤ 12 KB; sim max `parse.ts` 8,538 B ≤ 16 KB; client max `battleUI.ts` 10,596 B ≤ 16 KB)
- [x] `NFR-4` — `SAVE_VERSION = 27`, `VITE_ENABLE_LIVE_PVP` off in production (`scripts/deploy/workflow.test.ts` 65/65 pass)
- [x] `AC-1`–`AC-7` — All covered and verified

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | 0 errors in 2,140 files across 6 projects (`phase-R2.md`) |
| unit (server, post-R2) | `bun test apps/server/` | pass | 312 pass, 1 skip, 0 fail (`phase-R2.md`) |
| unit (sim/client/size/deploy, post-R1) | `bun test packages/sim/src/live/ apps/server/src/live/ apps/client/src/live/ ... scripts/deploy/workflow.test.ts` | pass | 236 pass, 0 fail (`phase-R1.md`) |
| unit (full parallel, P3) | `bun test --parallel --timeout 120000` | pass (RM-38 tracked) | 6,037/6,038 pass, 2 skip; sole flake `RM-38` (`apps/client/src/roster.test.ts:119`, standalone 12/12 pass) |
| lint/format | `bunx biome check` | pass | 0 errors, 25 pre-existing warnings (`phase-R1.md`, `phase-R2.md`) |
| determinism | `bun run gate:determinism` | pass | All creature GLBs and 5 props seed-42 digests matched (`integrated.md`) |
| build | `bun run build` | pass | `@apex/client` built in 788ms (`phase-R2.md`) |
| visual | `bun run test:ui:smoke` | pass | 3/3 cells (`starter-ranch/desktop`, `ranch-accordion/phone-portrait`, `spar-arena/phone-portrait`), a11y 162 pairs, 0 console errors, 0 failed requests (`phase-3.md`) |

## Media

Default flag-off production build smoke captures at commit `4e8c83d8` (Live PvP chip remains hidden in production because `VITE_ENABLE_LIVE_PVP` is unset):

![Starter ranch desktop smoke capture at 4e8c83d8](https://github.com/user-attachments/assets/ebbb0b69-fa13-436d-8d01-45f0af869526)
![Spar arena phone-portrait smoke capture at 4e8c83d8](https://github.com/user-attachments/assets/73c6a574-8a99-4adf-9337-29d375a29d28)

## Review

- **Verdict:** `PASS`
- **Rounds:** 2 (strict mode)
- **Fixed:** 7 findings (F1–F6 in Round 1 `ef9e9185`; F7 in Round 2 `9c05a0f3`)
- **Accepted/deferred:** 0

## Deviations and risks

- `apps/server/src/live/loop.test.ts` (Phase 1): updated hardcoded `v: 1` assertion to `LIVE_PROTOCOL_VERSION`.
- `apps/server/src/app.test.ts` (Phase 2): added minimal `onStop` ticker cleanup test; `sidesForMatch`/`SidesForMatch` removed in favor of required `loadFighter: RosterLoader`.
- `apps/client/src/battleUI.test.ts` (Phase 3): added unit coverage for optional `branch` forwarding on `castFighter`.
- Risk: `VITE_ENABLE_LIVE_PVP` remains disabled in production until post-soak approval.

## Follow-ups

- `RM-38`: raise or remove hardcoded 20s timeout in `apps/client/src/roster.test.ts` (lines 119, 151) to avoid 20x parallel CPU contention flake (committed on this branch at `83920885`).

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No save schema bump (`SAVE_VERSION = 27`), no database migration, and no production flag change (`VITE_ENABLE_LIVE_PVP` remains unset).
