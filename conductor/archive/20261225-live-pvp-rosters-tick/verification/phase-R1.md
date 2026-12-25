# Phase R1 Verification — Review Fixes (F1–F6)

- **Track:** `20261225-live-pvp-rosters-tick`
- **Phase:** `R1`
- **Branch:** `feat/20261225-live-pvp-rosters-tick`
- **Phase base:** `89821cbf7b3f89b797c3053038305319ee869786`

## Findings Resolved

| Finding | File(s) | Fix |
| --- | --- | --- |
| **F1** | `packages/sim/src/live/roster.ts`, `packages/sim/src/live/roster.test.ts` | Replaced `if (chosen !== null)` with `if (Array.isArray(chosen))` in `resolveLiveLoadout` so `loadout: undefined` falls back to `defaultLoadout`; added unit tests for `loadout: null` and `loadout: undefined`. |
| **F2** | `apps/client/src/live/invite.ts`, `apps/client/src/live/invite.test.ts` | Computed `castingFor(event)` inside `try/catch` before setting `started = true`, `selfSeat`, and `names`; on throw, sets `finished = true`, clears `pendingFrames`, calls `hooks.error("malformed")`, and calls `hooks.closeTransport()`. Added unit test for unknown `speciesId` in `start`. |
| **F3** | `apps/server/src/live/route.ts` | In the defensive `!fighters` branch, broadcast `invalid_save` (`"roster unavailable"`) to `message.code`, stop ticker, delete loop/bindings/audience, and disconnect both identities so the room never hangs in `"fighting"`. |
| **F4** | `apps/server/src/live/route.ts`, `apps/server/src/live/route.test.ts` | Bound `const ticker = options.ticker ?? createRoomTicker()` in `liveRoutes` and attached `.onStop(() => { ticker.stopAll() })`. Added `onStop` regression test in `route.test.ts`. |
| **F5** | `apps/server/src/live/ticker.ts` | Replaced the unchecked `as unknown as TickerTimers<Handle>` cast with function overloads requiring `timers` when `<Handle>` is customized and a typed `buildTicker` helper. |
| **F6** | `apps/client/src/live/state.ts`, `apps/client/src/live/state.test.ts` | Added explicit `selfSeat === null` handling (for non-null winners) in `verdictCopy`, returning `{ title: "Bout ended", sub: "The bout ended before seating completed." }` while preserving draw and double-leave copy. Added unit tests for `ko` and `forfeit` with `selfSeat === null`. |

## Module Byte Sizes

| File | Exact Size (bytes) |
| --- | --- |
| `apps/server/src/live/route.ts` | 11,904 |
| `apps/server/src/live/ticker.ts` | 2,551 |
| `packages/sim/src/live/roster.ts` | 3,467 |
| `apps/client/src/live/invite.ts` | 7,966 |
| `apps/client/src/live/state.ts` | 3,621 |

## Verification Command & Output

Command:

```sh
bun run check && bun test packages/sim/src/live/ apps/server/src/live/ apps/client/src/live/ apps/server/src/module-size.test.ts apps/client/src/module-size.test.ts packages/sim/src/module-size.test.ts scripts/deploy/workflow.test.ts && bunx biome check && bun run build
```

Exit code: `0`

| Step | Exit | Summary |
| --- | --- | --- |
| `bun run check` | 0 | No type errors in 2,140 files across 6 projects (1193.26ms) |
| `bun test ...` | 0 | 236 pass, 0 fail across 18 files (3.43s) |
| `bunx biome check` | 0 | Checked 1,361 files (1853ms); 0 errors, 25 pre-existing warnings |
| `bun run build` | 0 | `@apex/client` built in 924ms |
