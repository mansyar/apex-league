# Review: Real Live PvP: Player-raised rosters, server tick timer, and match-ready casting

- **Track:** `20261225-live-pvp-rosters-tick`
- **Type:** `feature`
- **Branch:** `feat/20261225-live-pvp-rosters-tick`
- **Range:** `1a3f316358c9bd61a0ed3a8bf38ec031551eeaa8..a0ee9857fa700703d1c884604d79abec0d11080e`
- **Date:** `2026-12-25T21:47:41.553Z`
- **Verdict:** `BLOCK`

## Summary

All three phases (`68844afb`, `2443628b`, `4e8c83d8`) deliver a clean, well-scoped implementation of Live PvP protocol v2, server-authoritative cloud-save roster snapshotting, an injectable 20 Hz ticker with proper teardown, and client `start`-driven casting with pre-start snapshot buffering. Wire format parity for `LIVE_PROTOCOL_VERSION === 2`, `start`, and `LiveFighterCast` holds end-to-end across `@apex/sim`, `@apex/server`, and `@apex/client`. No passphrases leak on any outbound frame, `createLiveServer` / `createRoomRegistry` / `createMatchLoop` remain timer-free when uninjected, auth-yield races are cleanly guarded, all module byte sizes stay under their caps, `SAVE_VERSION` stays `27`, and `VITE_ENABLE_LIVE_PVP` remains off in production. Strict mode (`review.strict: true`) blocks merge on two verified Medium correctness/resilience findings (**F1**, **F2**); all six findings (**F1–F6**) are queued for Phase R1.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | Reused from `integrated.md` (`4e8c83d8`): 0 errors in 2,140 files across 6 projects |
| unit | `bun test --parallel --timeout 120000` + standalone `roster.test.ts` | pass (RM-38 tracked) | Reused from `integrated.md` (`4e8c83d8`): 6,037/6,038 pass, 2 skip, RM-38 standalone 12/12 pass |
| coverage | `none` | n/a | Not configured |
| lint/format | `bunx biome check` | pass | Reused from `integrated.md` (`4e8c83d8`): 1,361 files, 0 errors, 25 pre-existing warnings |
| determinism | `bun run gate:determinism` | pass | Reused from `integrated.md` (`4e8c83d8`): GLBs and 5 props digests byte-identical |
| deploy contract | `bun test scripts/deploy/workflow.test.ts` | pass | Reused from `integrated.md` (`4e8c83d8`): 65/65 pass |
| build | `bun run build` | pass | Reused from `integrated.md` (`4e8c83d8`): built in 853ms |
| visual | `bun run test:ui:smoke` | pass | Reused from `integrated.md` (`4e8c83d8`): 3/3 cells, 0 console errors, 0 failed requests |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `packages/sim/src/live/parse.test.ts`, `types.test.ts` | covered |
| FR-2 | P1.T2 | `packages/sim/src/live/roster.test.ts` | partial (F1) |
| FR-3 | P2.T1, P2.T3 | `apps/server/src/live/roster.test.ts`, `room.test.ts`, `route.test.ts` | partial (F1) |
| FR-4 | P2.T3 | `apps/server/src/live/route.test.ts` | covered (F3) |
| FR-5 | P2.T2, P2.T3 | `apps/server/src/live/ticker.test.ts`, `route.test.ts`, `app.test.ts` | covered (F4) |
| FR-6 | P3.T1, P3.T2 | `apps/client/src/live/protocol.test.ts`, `state.test.ts`, `invite.test.ts` | partial (F2, F6) |
| NFR-1 | P1, P2 | Pure sim, fake clocks/tickers, `:memory:` SQLite | covered (F5) |
| NFR-2 | P1, P2 | Extra-field stripping, static error details, no passphrase leaks | covered |
| NFR-3 | P1–P3 | `module-size.test.ts` (server max 11,304 B, sim 8,538 B, client 10,596 B) | covered |
| NFR-4 | P3.T3 | `SAVE_VERSION = 27`, `scripts/deploy/workflow.test.ts` (65/65) | covered |
| AC-1 | P1.T1, P3.T1 | `packages/sim/src/live/parse.test.ts`, `apps/client/src/live/protocol.test.ts` | covered |
| AC-2 | P1.T2 | `packages/sim/src/live/roster.test.ts` | partial (F1) |
| AC-3 | P2.T1, P2.T3 | `apps/server/src/live/roster.test.ts`, `room.test.ts`, `route.test.ts` | covered (F1) |
| AC-4 | P2.T3 | `apps/server/src/live/route.test.ts` | covered |
| AC-5 | P2.T2, P2.T3 | `apps/server/src/live/ticker.test.ts`, `route.test.ts`, `app.test.ts` | covered |
| AC-6 | P3.T1–P3.T3 | `apps/client/src/live/*.test.ts`, `battleUI.test.ts`, `test:ui:smoke` | partial (F2) |
| AC-7 | P3.T3 | `integrated.md` (typecheck, Biome, determinism, deploy, build, RM-38 standalone) | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- **F1 — `resolveLiveLoadout` throws `TypeError` when `creature.loadout` is `undefined`**
  - **File:** `packages/sim/src/live/roster.ts:62`
  - **What:** `resolveLiveLoadout` checks `if (chosen !== null)` instead of `if (Array.isArray(chosen))`, while `isValidCreature` (`packages/sim/src/save/validators/creature.ts:165-169`) explicitly permits `loadout === undefined`.
  - **Why:** A valid v27 cloud save whose `creature.loadout` field is omitted passes `migrate()` and `isValidSaveState()`, then crashes on `loadout.length`, causing `loadFighterFromDb` to wrongly return `invalid_save` instead of falling back to `defaultLoadout`.
  - **Fix:** Change line 62 to `if (Array.isArray(chosen))`.
  - **Requirement:** FR-2, FR-3, AC-2, AC-3
  - **Test gap:** Add `loadout: null` and `loadout: undefined` cases to `packages/sim/src/live/roster.test.ts`.

- **F2 — Unknown `speciesId` in a `start` frame throws uncaught out of `ws.onmessage` and leaves controller half-started**
  - **File:** `apps/client/src/live/invite.ts:154-160`
  - **What:** `createLiveFrameController.onEvent` sets `started = true` before calling `castingFor(event)` → `castFighter(...)`, which throws on an unknown `speciesId` with no `try/catch` in `invite.ts` or `transport.ts`.
  - **Why:** Leaves `inArena === false`, never sets `fighting` or starts intents, shows no error, and applies subsequent snapshots against an unentered arena.
  - **Fix:** Compute `castingFor(event)` inside `try/catch` before setting `started = true`, `selfSeat`, and `names`. On error, set `finished = true`, clear `pendingFrames`, call `hooks.error("malformed")`, and call `hooks.closeTransport()`.
  - **Requirement:** FR-6, AC-6
  - **Test gap:** Add unknown-`speciesId` `start` frame test to `apps/client/src/live/invite.test.ts`.

### Low

- **F3 — Unreachable defensive `!fighters` branch leaves room stuck in `"fighting"`**
  - **File:** `apps/server/src/live/route.ts:220-224`
  - **What:** If `!fighters` ever triggers, `room.phase` is already `"fighting"` in `room.ts:231`, no loop/ticker starts, and only the second socket receives `invalid_save`.
  - **Why:** Unreachable via typed `createLiveServer`, but inconsistent with fail-closed room cleanup.
  - **Fix:** Broadcast `invalid_save` to `message.code` and disconnect/clear the room in the `!fighters` branch (keeping `route.ts` ≤ 12,288 B).
  - **Requirement:** FR-4
  - **Test gap:** Optional guard test if reachable via `createLiveServer` cast.

- **F4 — Standalone `liveRoutes({ db })` creates a default ticker without an `onStop` hook**
  - **File:** `apps/server/src/live/route.ts:346-352`
  - **What:** When `options.ticker` is omitted, `createRoomTicker()` is created inline without registering `.onStop(() => ticker.stopAll())`.
  - **Why:** Production always mounts through `createApp` (which registers `onStop`), so deploys are safe, but standalone callers stopping the Elysia instance could leak timers.
  - **Fix:** Bind `const ticker = options.ticker ?? createRoomTicker()` in `liveRoutes` and attach `.onStop(() => ticker.stopAll())`.
  - **Requirement:** FR-5, AC-5
  - **Test gap:** Add `liveRoutes({ db })` `onStop` test in `apps/server/src/live/route.test.ts`.

- **F5 — Unchecked `as unknown as TickerTimers<Handle>` cast in `createRoomTicker`**
  - **File:** `apps/server/src/live/ticker.ts:44`
  - **What:** `createRoomTicker<number>()` compiles without passing `timers`, casting `DEFAULT_TIMERS` to `TickerTimers<number>`.
  - **Why:** Current callers omit the generic with defaults, but function overloads satisfy the TypeScript style guide without an unsafe cast.
  - **Fix:** Add overloads requiring `timers` when `<Handle>` is customized.
  - **Requirement:** NFR-1
  - **Test gap:** Typecheck-only (`bun run check`).

- **F6 — Pre-`start` `verdict` with `reason: "forfeit"` displays `"You forfeited"` when `selfSeat === null`**
  - **File:** `apps/client/src/live/state.ts:89-99,106`
  - **What:** `verdictCopy` evaluates `winner === selfSeat` (`false`) when `selfSeat === null`, producing `"You forfeited"` / `"Defeat"`.
  - **Why:** Unreachable in normal server sequencing, but misleading on out-of-order pre-start verdict frames.
  - **Fix:** Handle `selfSeat === null` explicitly (`{ title: "Bout ended", sub: "The bout ended before seating completed." }`).
  - **Requirement:** FR-6, AC-6
  - **Test gap:** Add `selfSeat === null` cases to `apps/client/src/live/state.test.ts`.

## Overrides

- none

## Plan compliance

All 3 phases are marked `verified` with checkpoints (`68844afb`, `2443628b`, `4e8c83d8`), all 8 tasks checked `[x]`, and evidence files `phase-1.md`, `phase-2.md`, `phase-3.md`, and `integrated.md` present. Deviations are accurate and minimal.

## Out of scope

- **RM-38:** Hardcoded 20s timeout flake in `apps/client/src/roster.test.ts:119,151` under 20x parallel CPU contention (already captured as `RM-38`).
- **Pre-existing invite error UX:** `apps/client/src/live/invite.ts:262` calls `panel.room(roomCode)` immediately on `create`/`join`, leaving `Create`/`Join` disabled until "Back to ranch" after a server rejection.

## Debt

- none (strict mode: all findings F1–F6 are scheduled for Phase R1)

## Doc sync

`pending` — will update after Phase R1 completes.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 0 | 2 | 4 | 0 |
