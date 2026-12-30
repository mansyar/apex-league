# Phase 3 Verification — Battle HUD Micro-Bars, Mobile Range Chip & Dense Playback Wiring

- **Track:** `20261230-battle-readability-telemetry`
- **Phase:** 3 — Battle HUD Micro-Bars, Mobile Range Chip & Dense Playback Wiring
- **Date:** 2026-12-30
- **Branch:** `feat/20261230-battle-readability-telemetry`
- **Base Commit:** `345d854e6226f575887e20630a4d37c71235516e`
- **Head Commit:** `1a602b5c` (leaving this evidence file uncommitted for the primary state commit)
- **Result:** `verified`

## Summary

Mounted the Phase 2 `createBattleTelemetryOverlay` layer inside `createBattleHud`
(ordered before `.battle-stamp` so verdict stamps always paint on top), added
poise (with pulsing `"BROKEN"` state, disabled under `prefers-reduced-motion`)
and stamina micro-bars beneath both fighter HP bars (hidden via `.is-hidden`
until `updateMeters` runs so legacy verdicts show no empty tracks), kept a
compact `At range` / `In close` chip visible on phone viewports in
`arena-hud-lanes.css` while hiding `.battle-hud-chevrons`, added
`scene.projectWorld` with a single preallocated `Vector3` scratch, imported
`battle-telemetry.css` from `main.ts`, and wired `FightTelemetry`,
`hitsInRange`, and `detectSpecialCutIn` through `battle-session.ts` for both
Spar and Cup while leaving `staging.ts`, `dense-playback.ts`, `dense-runner.ts`,
`battleUI.ts`, `battle-timing.test.ts`, and `packages/sim/**` completely untouched.

## Commits

- `2f489226` — `feat(client): add poise/stamina micro-bars and mobile range chip` (P3.T1)
- `dcb53ffb` — `feat(client): wire FightTelemetry and world projection through dense playback` (P3.T2)
- `1a602b5c` — `test(client): add battle HUD telemetry and session wiring tests` (P3.T3)

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (TDD red) | `bun test apps/client/src/battleHud.test.ts` | 1 | Failed as expected before implementation (`Export named 'meterFraction' not found`). |
| unit (targeted + size caps + timing) | `bun test apps/client/src/battleHud.test.ts apps/client/src/battle-telemetry.test.ts apps/client/src/battle-timing.test.ts apps/client/src/module-size.test.ts apps/client/src/css-size.test.ts` | 0 | 93 pass, 0 fail across 5 files (all timing constants pinned and all non-test TS/CSS `<= 16 KB`). |
| format | `bunx biome format --write apps/client/src/battleHud.test.ts` | 0 | Formatted 1 file (remaining 13 touched files already clean). |
| static (lint/format) | `bun run lint` | 0 | `biome check` across 1,450 files: 0 errors, 25 pre-existing warnings (0 in Phase 3 files). |
| static (typecheck) | `bun run check` | 0 | `bun check --no-script`: no type errors in 2,263 files across 6 projects (1,313.19 ms). |
| build | `bun run build` | 0 | `@apex/client` production Vite build clean in 638 ms (`527 modules transformed`). |
| unit (phase gate) | `bun run test:fast` | 0 | 5,919 pass, 2 skip, 0 fail, 927,025 expect() calls across 408 files (22.58 s). |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-6 | Client unit test verifies `BattleHud` renders and updates poise/stamina micro-bars (including broken state) when telemetry is present and hides them cleanly when absent. | `battleHud.test.ts` (`meterFraction and subBarState`, `BattleHud poise/stamina micro-bars and telemetry overlay`) verifies clamping, initial `.is-hidden`, `updateMeters` widths, `"BROKEN"` tag and `.battle-poise-broken` toggle/clear, reset on `show()`, and telemetry cleanup on `show()`/`hide()`. | pass |
| AC-7 | `arena-hud-lanes.css` preserves a compact visible range indicator at mobile breakpoints without clipping or overlap, and all telemetry CSS uses `font-size >= 11px`. | `battleHud.test.ts` (`mobile range indicator visibility`, `announcer wraps without ellipsis and HUD text stays at least 11 px`) and `battle-telemetry.test.ts` verify `.battle-hud-range` stays visible (`display: flex; font-size: 11px`), `.battle-hud-chevrons` hides on phone, and all CSS `font-size` values are `>= 11px`. | pass |
| AC-8 | `bun run test:fast`, `bun run check`, `bun run lint`, `bun run build`, and `battle-timing.test.ts` all pass with zero size-cap violations. | `test:fast` (5,919 pass, 0 fail), `battle-timing.test.ts` (pass), `module-size.test.ts` (pass), `css-size.test.ts` (pass), `check` (0 type errors), `lint` (0 errors), `build` (clean). Full `bun run verify` + visual browser pass deferred to primary per brief. | pass |

## Module Sizes

| File | Bytes | Cap |
| --- | --- | --- |
| `apps/client/src/battleHud.ts` | 14,935 | 16,384 |
| `apps/client/src/battleHudParts.ts` | 5,369 | 16,384 |
| `apps/client/src/battle-hud.css` | 13,081 | 16,384 |
| `apps/client/src/arena-hud-lanes.css` | 6,065 | 16,384 |
| `apps/client/src/battle-session.ts` | 12,243 | 16,384 |
| `apps/client/src/scene.ts` | 11,162 | 16,384 |
| `apps/client/src/scene/types.ts` | 8,021 | 16,384 |
| `apps/client/src/app/screens.ts` | 11,079 | 16,384 |
| `apps/client/src/spar.ts` | 12,378 | 16,384 |
| `apps/client/src/spar/types.ts` | 3,559 | 16,384 |
| `apps/client/src/cup/shared.ts` | 6,218 | 16,384 |
| `apps/client/src/cup/arena.ts` | 9,459 | 16,384 |
| `apps/client/src/main.ts` | 13,447 | 16,384 |

## Evidence Paths

- `conductor/tracks/20261230-battle-readability-telemetry/verification/phase-3.md`
- `apps/client/src/battleHud.ts`
- `apps/client/src/battleHudParts.ts`
- `apps/client/src/battle-hud.css`
- `apps/client/src/arena-hud-lanes.css`
- `apps/client/src/battle-session.ts`
- `apps/client/src/battleHud.test.ts`
- `apps/client/src/main.ts`
- `apps/client/src/scene.ts`
- `apps/client/src/scene/types.ts`
- `apps/client/src/app/screens.ts`
- `apps/client/src/spar.ts`
- `apps/client/src/spar/types.ts`
- `apps/client/src/cup/shared.ts`
- `apps/client/src/cup/arena.ts`

## Deviations

- Wired `FightTelemetry`, floating combat popups, and move cut-in banners directly through `battle-session.ts` + `battleHud.ts` instead of modifying `staging.ts` (already 15,000 / 16,384 B), `dense-playback.ts`, `dense-runner.ts`, or `battleUI.ts`. This covers Spar and Cup uniformly with minimal diff, keeps `staging.ts` well clear of the size cap, and leaves Live PvP (`live/invite.ts`) backward-compatible (micro-bars remain hidden until `updateMeters` is called).
- Mounted `.battle-telemetry-layer` immediately before `.battle-stamp` inside `.battle-hud` so verdict stamps always paint cleanly above any lingering popup fade.
- Consolidated the `battle-session.ts` dense telemetry wiring unit tests inside `apps/client/src/battleHud.test.ts` so `files_changed` remains strictly within Phase 3 `Touches`.

## Notes

- Zero edits to `packages/sim/**`, `apps/client/src/battle-timing.test.ts`, `staging.ts`, `dense-playback.ts`, `dense-runner.ts`, or `battleUI.ts`.
- All new `BattleHud` methods (`updateMeters`, `showTelemetryPopup`, `showCutIn`, `clearTelemetry`) and `projectWorld` props are optional and called with optional chaining (`?.`), preserving compatibility with existing test stubs and Live PvP.
- Legacy/restored verdicts without `FightTelemetry` keep micro-bars hidden and emit fallback plate-side normal damage popups during paced non-instant `onStep` playback; `reducedMotion` instant dumps suppress all popups and cut-ins.
- `battle-session.ts` handles flipped stream/HUD key order cleanly when mapping both cut-in sides and `hitsInRange` target world coordinates.
- `scene.ts` switches from `import type * as THREE` to `import { type Group, Vector3 } from "three"` to allocate a single `projectScratch` vector with zero per-frame allocations.
- `phase-3.md` is left uncommitted for the primary agent's state commit.

## Primary verification

- **Checkpoint:** `0116f5e3`
- **Result:** `verified`
- **Accepted deviations:**
  - Wired `FightTelemetry`, popups, and cut-ins directly through `battle-session.ts` + `battleHud.ts` (avoiding `staging.ts` at 15,000 / 16,384 B, `dense-playback.ts`, `dense-runner.ts`, and `battleUI.ts`), keeping Live PvP backward-compatible.
  - Mounted `.battle-telemetry-layer` immediately before `.battle-stamp` inside `.battle-hud` so verdict stamps always paint on top of lingering popup fades.
  - Consolidated `battle-session.ts` telemetry wiring unit tests into `apps/client/src/battleHud.test.ts`.
- **Commands executed by primary:**
  - `bun run verify` — exit 0:
    - `bun run check` — 0 type errors in 2,263 files across 6 projects (1,443.47 ms).
    - `bun test --parallel --timeout 120000` — 6,361 pass, 2 skip, 0 fail (1,015,429 expect() calls across 620 files, 164.72 s).
    - `biome check` — checked 1,450 files, exit 0 (0 errors, pre-existing warnings only).
    - `bun run gate:determinism` — exit 0 (all creature GLBs and 5 prop digests byte-identical).
  - `bun run build` — exit 0 (527 modules transformed, built in 660 ms).
  - Working tree clean, zero state/secret violations, all modules/stylesheets `<= 16 KB`.
