# Phase R2 Verification — Review Fix F7

- **Track:** `20261225-live-pvp-rosters-tick`
- **Phase:** `R2` (Trivial-Fix Fast Path for F7)
- **Branch:** `feat/20261225-live-pvp-rosters-tick`
- **Finding resolved:** **F7** (High) — removed duplicate `.onStop(() => { liveTicker.stopAll() })` from `apps/server/src/app.ts:62-64` so `liveRoutes` owns ticker shutdown once for both standalone and `createApp` callers.

## Verification

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| typecheck | `bun run check` | 0 | No type errors in 2,140 files across 6 projects (1,077.77ms) |
| unit (all server) | `bun test apps/server/` | 0 | 312 pass, 1 skip, 0 fail across 31 files (32.90s), including `app.test.ts` `registers an onStop hook that calls liveTicker.stopAll()` (`stopped === 1`) and `route.test.ts` `onStop` |
| lint/format | `bunx biome check apps/server/src/app.ts apps/server/src/live/` | 0 | Checked 11 files in 68ms; 0 errors |
| build | `bun run build` | 0 | `@apex/client` built in 788ms |
