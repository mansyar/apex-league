# Phase R1 Verification — Review Fixes (F1–F6)

- **Track:** `20261230-wire-dead-audio-cues`
- **Phase:** `R1` — Review Fixes
- **Branch:** `fix/20261230-wire-dead-audio-cues`
- **Base:** `a9ebf614f393904a99806dfae0a4b8022a6a6045`
- **Status:** `verified`

## Findings Resolved

| Finding | Task | Commit | Summary |
| --- | --- | --- | --- |
| F1 | R1.T1 | `55ddd26e` | Added `if (typeof document !== "undefined" && document.hidden) beds.setPaused(true)` immediately before `beds.setScene("ranch")` in `apps/client/src/app/audio.ts` so background-tab boots never eagerly create an `<audio>` element, call `play()`, start a fade interval, or latch `resumeOnUnpause`. Added regression test in `apps/client/src/app/audio.test.ts` verifying hidden-tab boot waits for both unpause and unlock. |
| F4 | R1.T1 | `55ddd26e` | Moved `lastKoBellTick = step.tick` inside `if (bell)` in `apps/client/src/app/audio.ts` so a muted KO step at tick T does not suppress a subsequent unmuted KO bell at tick T. Added regression test in `apps/client/src/app/audio.test.ts` covering unmuting mid-double-KO at the same tick. |
| F2 | R1.T2 | `17830619` | Updated `apps/client/src/cup/arena.ts` so mirror-name matches (`owned.name === rival.name`) with `battle.winner !== null` inspect the last `time` event's `actorKey` (`=== mem.fightNow.owned.key`) before falling back to `winningSideKey(battle)` when no `time` event exists. |
| F5 | R1.T2 | `17830619` | Added `let replaying = false` in `apps/client/src/cup/arena.ts` (reset to `false` in `fight()`, set to `true` in `onReplayStart`) and passed `replaying ? false : instant` to `handlers.onVerdict` in `onFinish` so replaying a reduced-motion instant-dumped KO cup bout plays its verdict jingle without touching `playbackDriver.ts`. |
| F3 | R1.T2 | `17830619` | Added optional `options?: { resolveMatch?: typeof resolvePlayerMatch }` test seam to `createArena` (defaulting to `resolvePlayerMatch`, keeping all production callers unchanged) and added direct `createArena` unit tests in `apps/client/src/cup/audio-hooks.test.ts` covering: `fight()` `confirm` cue, judge-ending single `onVerdict` dedup across `onStep("judge")` + `onFinish` + replay reset, KO-ending `onFinish` verdict and reduced-motion replay `instant = false` (F5), loss and draw (`winner: null` → `"win"`) mapping, and mirror-name `time` event `actorKey` vs raw `finalHp` plus fallback (F2). |
| F6 | R1.T3 | `a6cb662e` | Replaced the no-op `normal.hud.update(base)` call in `apps/client/src/app/hud-screen.test.ts` with the real `withAdvanceSummary(withMorningAfterDebrief(normal.hud, () => normal.store.pendingMorningAfter()))` wrapper stack from `createHudScreen`, asserting zero presentation cues on passive update, and documented that `createHud`'s DOM update stays outside this handler-level test. |

## Verification Run

### Command

```sh
bun run check && bun run lint && bun run build && bun test apps/client/src/app/audio.test.ts apps/client/src/app/hud-screen.test.ts apps/client/src/app/screens.test.ts apps/client/src/app/runtime.test.ts apps/client/src/audio/ apps/client/src/cup/audio-hooks.test.ts apps/client/src/module-size.test.ts
```

### Exit Code

`0`

### Results

| Step | Result | Details |
| --- | --- | --- |
| `bun run check` | pass | `No type errors in 2,252 files across 6 projects [1.61s]` |
| `bun run lint` | pass | `biome check`: 1,441 files checked, 0 errors, 25 pre-existing warnings (0 warnings in touched files) |
| `bun run build` | pass | `@apex/client` built 523 modules in 711ms (`dist/assets/index-DrvNbm-l.js`, `dist/index.html`) |
| `bun test ...` | pass | `105 pass`, `0 fail`, `481 expect() calls` across 13 files `[1026.00ms]` (including `module-size.test.ts` confirming all non-test modules under `apps/client/src` are `<= 16 KB`) |

### Earlier Run Note

- First run failed `biome check` format on 3 long lines in `apps/client/src/cup/audio-hooks.test.ts`; wrapped to Biome formatting.
- Second run passed `check`, `lint`, and `build`, and failed 1 new test (`KO-ending bout ... replay after reduced-motion dump`) because the auto-exit `hold.begin` timer queued by the initial instant-dumped `onFinish` fired before the replay's `onFinish` and cleared `mem.fightNow`. Fixed the test to call `ctx.shared.battle.hold.cancel()` before `ctx.shared.battle.replay()`.

## Deviations

- Added an optional `options?: { resolveMatch?: typeof resolvePlayerMatch }` parameter to `createArena` in `apps/client/src/cup/arena.ts` so `apps/client/src/cup/audio-hooks.test.ts` can deterministically test mirror-name `time` decisions, draws, losses, judge endings, and KO endings without global `mock.module` leakage across Bun test files. Existing callers remain unchanged.

## Files Changed

- `apps/client/src/app/audio.ts`
- `apps/client/src/app/audio.test.ts`
- `apps/client/src/cup/arena.ts`
- `apps/client/src/cup/audio-hooks.test.ts`
- `apps/client/src/app/hud-screen.test.ts`
- `conductor/tracks/20261230-wire-dead-audio-cues/verification/phase-R1.md`

## Primary verification

- **Date:** 2026-12-30
- **Squashed checkpoint:** `43c442a4` (from task commits `55ddd26e`, `17830619`, `a6cb662e`, `0d7f83ee`)
- **Command:** `bun run check && bun run lint && bun run build && bun test apps/client/src/app/audio.test.ts apps/client/src/app/hud-screen.test.ts apps/client/src/app/screens.test.ts apps/client/src/app/runtime.test.ts apps/client/src/audio/ apps/client/src/cup/audio-hooks.test.ts apps/client/src/module-size.test.ts`
- **Exit code:** `0`
- **Result:** `verified` — typecheck clean (2,252 files, 0 errors), Biome clean (1,441 files, 0 errors, 25 pre-existing warnings), client production build succeeded, and 105/105 tests passed (481 expect calls across 13 files). Optional `options.resolveMatch` seam in `createArena` accepted as minimal testability deviation.

