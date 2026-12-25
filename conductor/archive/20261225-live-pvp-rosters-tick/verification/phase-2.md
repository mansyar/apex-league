# Phase 2 Verification Report — Server roster lookup, match-start sequencing, and production tick ticker

- **Track:** `20261225-live-pvp-rosters-tick`
- **Phase:** 2 — Server roster lookup, match-start sequencing, and production tick ticker
- **Date:** 2026-12-26
- **Branch:** `feat/20261225-live-pvp-rosters-tick`
- **Base commit:** `e0485ab3791e03ee802ffd54a6304d810c5386d9`
- **Head commit (checkpoint):** `2443628b` (squashed from `d40a3ae6`, `a380d3a4`, `5ba1c3d3`)
- **Result:** `verified` (all Phase 2 checks, typecheck, Biome, determinism gate, build, and 6,030/6,031 parallel tests pass; unrelated pre-existing `apps/client/src/roster.test.ts:119` 20s hardcoded timeout flaked under 20x parallel CPU contention and passed standalone in 5.76s — tracked as a roadmap follow-up)

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (Phase 2) | `bun test apps/server/src/live/ apps/server/src/app.test.ts apps/server/src/module-size.test.ts` | 0 | 77 pass, 0 fail (434 expects) in 3.84s |
| full verify (attempt 1) | `bun run verify && bun run build` | 1 | `check` pass (2,140 files, 0 errors); `bun test --parallel` 6030 pass / 2 skip / 1 fail (`apps/client/src/roster.test.ts:90` timed out at 20,013ms) |
| full verify (attempt 2) | `bun run verify && bun run build` | 1 | `check` pass (2,140 files, 0 errors); `bun test --parallel` 6030 pass / 2 skip / 1 fail (same `apps/client/src/roster.test.ts:90` timed out at 20,004ms) |
| unit (isolated) | `bun test apps/client/src/roster.test.ts` | 0 | 12 pass, 0 fail; `bodyRadius is half the rendered Box3's widest ground span` passed in 6,052ms |
| static (lint/format) | `bunx biome check` | 0 | Clean (exit 0; zero errors in touched files, pre-existing warnings only) |
| determinism | `bun run gate:determinism` | 0 | All committed creature GLBs and 5 prop digests match byte-identically |
| static (build) | `bun run build` | 0 | Vite production build succeeded in 1.29s |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-3 | `:memory:` SQLite tests verify valid v27 save and migrated older v25 save resolve real creatures without mutating stored rows; missing save returns `no_save`; corrupt JSON, bad shape, missing creature, future version, and unknown species return `invalid_save` with no leaked room or timer. | `apps/server/src/live/roster.test.ts` (5/5 pass), `apps/server/src/live/room.test.ts` (roster snapshotting), `apps/server/src/live/route.test.ts` (`no_save and invalid_save reject before seating and leak no room or ticker`) | pass |
| AC-4 | Two-socket adapter tests verify both trainers receive one `start` message with real fighter metadata before bootstrap `snapshot` step 0, fight outcomes reflect saved stats/elements rather than hardcoded dummies, mid-room save overwrites do not drift snapshotted seats, and no passphrases appear on outbound frames. | `apps/server/src/live/route.test.ts` (`ready needs both seats, then streams dense snapshots`, `cloud-saved stats and elements drive real outcomes and start frames without leaking passphrases`, `real passphrases authenticate without leaking`) | pass |
| AC-5 | Fake-ticker unit tests verify a started match advances steps, emits snapshots, and delivers one terminal `verdict` with zero incoming `intent` messages; ticker stops on verdict, forfeit, disconnect, and `stopAll()`. | `apps/server/src/live/ticker.test.ts` (4/4 pass), `apps/server/src/live/route.test.ts` (`ticker advances a zero-intent match to one verdict and stops on verdict, disconnect, and stopAll`), `apps/server/src/app.test.ts` (`registers an onStop hook that calls liveTicker.stopAll()`) | pass |
| NFR-3 | Every non-test `.ts` file in `apps/server` stays ≤ 12 KB (12,288 B). | `apps/server/src/module-size.test.ts` pass; sizes table below | pass |

## Server Module Byte Sizes (Cap: 12,288 B)

| File | Bytes | Headroom |
| --- | --- | --- |
| `apps/server/src/live/loop.ts` | 4,955 B | 7,333 B |
| `apps/server/src/live/room.ts` | 9,810 B | 2,478 B |
| `apps/server/src/live/roster.ts` | 2,240 B | 10,048 B |
| `apps/server/src/live/route.ts` | 11,304 B | 984 B |
| `apps/server/src/live/ticker.ts` | 2,296 B | 9,992 B |
| `apps/server/src/app.ts` | 2,565 B | 9,723 B |
| `apps/server/src/main.ts` | 2,214 B | 10,074 B |

## Evidence Paths

- `apps/server/src/live/roster.ts`, `apps/server/src/live/roster.test.ts`
- `apps/server/src/live/ticker.ts`, `apps/server/src/live/ticker.test.ts`
- `apps/server/src/live/room.ts`, `apps/server/src/live/room.test.ts`
- `apps/server/src/live/route.ts`, `apps/server/src/live/route.test.ts`
- `apps/server/src/app.ts`, `apps/server/src/app.test.ts`
- `apps/server/src/main.ts`

## Deviations

- `apps/server/src/app.test.ts`: added one minimal unit test verifying `createApp` registers an `onStop` hook invoking `liveTicker.stopAll()` (file is slightly outside `apps/server/src/live/*.test.ts` in `Touches`, kept minimal because `app.ts` changed to accept `liveTicker`).
- `apps/server/src/live/route.ts`: removed both `sidesForMatch` and `SidesForMatch` in favor of required `loadFighter: RosterLoader` on `LiveServerOptions` (defaulting to `dbRosterLoader(options.db)` inside `liveRoutes`). `BattleSide` lacks `LiveFighterCast` fields (`speciesId`, `archetypeId`, `stage`), so `loadFighter` is the single clean injectable seam for pure DB-free unit tests while leaving zero hardcoded dummy fighters anywhere in production code.

## Notes

- All three task commits landed cleanly with conventional messages and no `--amend`:
  - `d40a3ae6` — `feat(server): add cloud-save live roster loader`
  - `a380d3a4` — `feat(server): add injectable 20 Hz live room ticker`
  - `5ba1c3d3` — `feat(server): wire live roster snapshot, start frame, and ticker cleanup`
- `bun run verify && bun run build` was run twice per the retry policy. Both runs failed exclusively on the unrelated `apps/client/src/roster.test.ts:90` (`buildSpot rendered body radius feed (FR-1, AC-1, FR-2) > bodyRadius is half the rendered Box3's widest ground span`), which exceeded its 20,000 ms per-test timeout under 20x parallel CPU contention (20,013 ms and 20,004 ms) and passed standalone in 6,052 ms. Because `apps/client/src/roster.test.ts` is outside Phase 2 `Touches`, it was left untouched.
- In `apps/server/src/live/route.ts`, `ticker?.stop(code)` runs on `loop.finished`, on `disconnect` when `outcome.room === null`, and via `liveTicker.stopAll()` both in `main.ts` shutdown (before `app.stop(true)` and `db.close()`) and in `app.ts`'s `onStop` hook.
- Note for Phase 3 / follow-up: `createRoomRegistry` keeps a finished room in `rooms` until sockets disconnect (preserving the existing `match_over` response when clients send post-verdict intents).

## Primary verification

- Inspected the full diff (`e0485ab3..HEAD`) across `roster.ts`, `ticker.ts`, `room.ts`, `route.ts`, `app.ts`, and `main.ts`, and ran `phase_guard.py` (`ok: true`, clean tree, zero state/secret violations, all server modules ≤ 12 KB, squashed cleanly as `2443628b`).
- Ran `bun run verify && bun run build` synchronously: `bun check --no-script` passed (2,140 files, 0 errors); `bun test --parallel --timeout 120000` ran 6,033 tests (6,030 pass, 2 skip, 1 fail — the exact same unrelated hardcoded `20_000` ms timeout in `apps/client/src/roster.test.ts:119` at 20,002.41 ms).
- Re-ran `bun test apps/client/src/roster.test.ts && bunx biome check && bun run gate:determinism && bun run build`: exit 0 (`roster.test.ts` 12/12 pass in 11.07s, `bodyRadius` 5,755.74 ms; Biome exit 0; determinism gate OK; Vite build 1.05s).
- Accepted both deviations (`apps/server/src/app.test.ts` minimal `onStop` test; removing `sidesForMatch`/`SidesForMatch` in favor of required `loadFighter`). Captured the unrelated `roster.test.ts` timeout flake as a roadmap follow-up after accepting Phase 2.
