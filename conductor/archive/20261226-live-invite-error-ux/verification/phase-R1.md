# Phase R1 Verification — Review Fixes (F1, F2, F3)

- **Track:** `20261226-live-invite-error-ux`
- **Round:** `1` (Trivial-Fix Fast Path)
- **Date:** `2026-12-26`
- **Branch:** `fix/20261226-live-invite-error-ux`
- **Findings resolved:** `F1` (Medium), `F2` (Low), `F3` (Low)
- **Files changed:** `apps/client/src/live/panel.ts` (8,769 B, <= 16 KB cap), `apps/client/src/live/panel.test.ts`
- **Result:** `verified`

## Fixes Applied

| ID | Severity | Fix |
| --- | --- | --- |
| F1 | Medium | `LivePanel.room(code)` now clears `result.textContent = ""` and adds `"is-hidden"` so retrying inside the same open modal does not keep the prior rejection error visible; asserted in `apps/client/src/live/panel.test.ts`. |
| F2 | Low | Added `spyOn(announcer(), "say")` assertion in `apps/client/src/live/panel.test.ts` confirming `panel.reject("room_not_found")` speaks `errorCopy("room_not_found")` exactly once without also speaking `statusCopy("error")`. |
| F3 | Low | `LivePanel.reject(code)` now resets `readyButton.disabled = false` to match `reset()`; updated `apps/client/src/live/panel.test.ts` to test `status("connecting")` → `reject("room_not_found")` transitions `Ready` from disabled back to enabled. |

## Verification

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| targeted unit | `bun test apps/client/src/live/` | `0` | 67 pass, 0 fail across 5 files |
| static + unit + determinism | `bun run verify` | `0` | `bun check`: 0 errors; `bun test`: 6,048 pass, 2 skip, 0 fail across 565 files (78.47 s); Biome: 1,363 files checked, 0 errors, 25 pre-existing warnings; determinism gate OK (all creatures + 5 props byte-identical) |
| build | `bun run build` | `0` | `@apex/client` Vite production build succeeded in 420 ms |
| visual smoke | `bun run test:ui:smoke` | `0` | Reused from Phase 1 (`96a85916`) — Live PvP UI is behind opt-in `VITE_ENABLE_LIVE_PVP` and unchanged in production smoke builds |
