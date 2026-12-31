# Phase R1 Verification — Review Fixes (F1–F4, F7)

- **Track:** `20261230-battle-readability-telemetry`
- **Phase:** R1 — Review Fixes (Round 1)
- **Date:** 2026-12-30
- **Branch:** `feat/20261230-battle-readability-telemetry`
- **Result:** `verified`

## Findings Resolved

| ID | Fix | Files |
| --- | --- | --- |
| F1 | Changed `.battle-telemetry-layer` to `z-index: 0` and added `z-index: var(--z-battle)` on `.battle-hud-top`, `.battle-hud-lower` (with `position: relative`), and `.battle-stamp` so plates, Apex Feed, and KO verdict stamp always paint above lingering popups/cut-ins. | `apps/client/src/battle-telemetry.css`, `apps/client/src/battle-hud.css` |
| F2 | Excluded `:not(.bt-popup):not(.bt-cutin)` from `animation: none !important` in `ui/kit-meters.css` and added `body.is-reduced .bt-popup, body.is-reduced .bt-cutin` static-fade rules in `battle-telemetry.css` so both OS and in-app reduced motion run the gentle opacity-only fade in place. | `apps/client/src/ui/kit-meters.css`, `apps/client/src/battle-telemetry.css` |
| F3 | Changed legacy no-telemetry fallback attribution to `(step.actorKey ?? step.actor) === lastFight.owned.key ? 1 : 0`. | `apps/client/src/battle-session.ts` |
| F4 | Added mirror-match guard `if (lastFight.owned.key === lastFight.rival.key) return side` in `hudSideFor` so same-name Cup mirrors preserve distinct left/right attribution. | `apps/client/src/battle-session.ts` |
| F7 | Added regression tests for F1/F2 CSS invariants, F3 legacy `actorKey` fallback, F4 mirror-match attribution, and `session.replay()` telemetry reset. | `apps/client/src/battle-telemetry.test.ts`, `apps/client/src/battleHud.test.ts` |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| targeted + size caps + timing | `bun test apps/client/src/battleHud.test.ts apps/client/src/battle-telemetry.test.ts apps/client/src/battle-timing.test.ts apps/client/src/module-size.test.ts apps/client/src/css-size.test.ts` | 0 | 95 pass, 0 fail (413 expect() calls, 215 ms). |
| typecheck | `bun run check` | 0 | 0 type errors in 2,263 files across 6 projects (1,233.63 ms). |
| lint | `bun run lint` | 0 | `biome check` exit 0 (0 errors, pre-existing warnings only). |
| build | `bun run build` | 0 | `@apex/client` Vite production build clean. |
| fast suite | `bun run test:fast` | 0 | 5,921 pass, 2 skip, 0 fail (927,041 expect() calls across 408 files, 34.99 s). |
