# Phase 2 Verification — Floating Damage Popups, Projection Helper & Move Cut-In Banners

- **Track:** `20261230-battle-readability-telemetry`
- **Phase:** 2 — Floating Damage Popups, Projection Helper & Move Cut-In Banners
- **Date:** 2026-12-30
- **Branch:** `feat/20261230-battle-readability-telemetry`
- **Base Commit:** `50b77c2f879498fccf493328258f1e7d538f50f5`
- **Head Commit:** `6cc6d37c` (plus this evidence file commit, if committed)
- **Result:** `verified`

## Summary

Built the pure 3D-to-2D telemetry projection helper, popup tier formatter, and
special move cut-in windup detector in `apps/client/src/battle-telemetry-parts.ts`;
the capped `pointer-events: none` floating popup pool and per-side move cut-in
banner DOM overlay manager in `apps/client/src/battle-telemetry.ts`; the Espresso
Trailkeeper stylesheet in `apps/client/src/battle-telemetry.css` (all
`font-size >= 11px`, no raw hexes, no `!important`, and `prefers-reduced-motion`
static fade fallback); and unit tests in `apps/client/src/battle-telemetry.test.ts`.

No files outside the 4 Phase 2 `Touches` files were modified; wiring into
`battleHud.ts`, `battle-hud.css`, `arena-hud-lanes.css`, and `dense-playback.ts`
is reserved for Phase 3.

## Commits

- `b9b1fc1e` — `feat(client): add battle telemetry projection, popup, and cut-in helpers` (P2.T1)
- `6120e33e` — `feat(client): add battle telemetry overlay manager and stylesheet` (P2.T2)
- `6cc6d37c` — `test(client): add unit tests for battle telemetry helpers and overlay` (P2.T3)

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (TDD red) | `bun test apps/client/src/battle-telemetry.test.ts` | 1 | Failed as expected before implementation (`Cannot find module './battle-telemetry'`). |
| unit (targeted) | `bun test apps/client/src/battle-telemetry.test.ts` | 0 | 18 pass, 0 fail, 120 expect() calls (90.00 ms). |
| static (size caps) | `bun test apps/client/src/module-size.test.ts apps/client/src/css-size.test.ts` | 0 | 11 pass, 0 fail; all non-test TS and CSS files under `apps/client/src/` are `<= 16 KB`. |
| format | `bunx biome check --write apps/client/src/battle-telemetry.ts apps/client/src/battle-telemetry-parts.ts apps/client/src/battle-telemetry.css apps/client/src/battle-telemetry.test.ts` | 0 | Checked 4 files in 31 ms; formatted 3 files. |
| static (lint/format) | `bun run lint` | 0 | `biome check` across 1,450 files: 0 errors, 25 pre-existing warnings (0 in Phase 2 files). |
| static (typecheck) | `bun run check` | 0 | `bun check --no-script`: no type errors in 2,263 files across 6 projects (1,354.09 ms). |
| unit (phase gate) | `bun run test:fast` | 0 | 5,912 pass, 2 skip, 0 fail, 926,969 expect() calls across 408 files (20.55 s). |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-3 | Client unit test verifies projection clamping inside viewport bounds (including behind-camera / off-screen guards) and fallback anchors when projection is omitted. | `battle-telemetry.test.ts` (`projectWorldAnchor` suite) verifies center/arbitrary NDC mapping, `yOffsetPct`, clamping to `VIEWPORT_PAD_PCT`, fallback to `PLATE_ANCHOR_PCT` when `world`/`project` are missing, and fallback on `null`, `NaN`, `±Infinity`, or `z < -1` / `z > 1`. | pass |
| AC-4 | Client unit test verifies floating popup formatting/classes across normal, super-effective, resisted, counter, and guard-break events plus popup pool cap enforcement. | `battle-telemetry.test.ts` (`formatPopup`, `createBattleTelemetryOverlay`, and `battle-telemetry.css invariants` suites) verifies priority (`break > counter > super > resist > normal`), secondary `extraTag`, deterministic `--bt-jitter-x`, `MAX_ACTIVE_POPUPS === 12` FIFO eviction, `animationend` cleanup, `pointer-events: none`, and `font-size >= 11px`. | pass |
| AC-5 | Client unit test verifies special move windups trigger a cut-in banner with the move's label and element tint while basic/none states stay silent. | `battle-telemetry.test.ts` (`detectSpecialCutIn` and `createBattleTelemetryOverlay` suites) verifies rising-edge `startup` detection with `getMove()` label and `elementHue()`, silence for repeated `startup`, non-startup phases, `moveIdx <= 0`, `BASIC_MOVE_ID === "basic"`, and out-of-range indices, plus per-side single-banner replacement and `prefers-reduced-motion` static fade. | pass |

## Module Sizes

| File | Bytes | Cap |
| --- | --- | --- |
| `apps/client/src/battle-telemetry-parts.ts` | 6,306 | 16,384 |
| `apps/client/src/battle-telemetry.ts` | 4,807 | 16,384 |
| `apps/client/src/battle-telemetry.css` | 5,199 | 16,384 |
| `apps/client/src/battle-telemetry.test.ts` | 17,283 | exempt (`*.test.ts`) |

## Evidence Paths

- `conductor/tracks/20261230-battle-readability-telemetry/verification/phase-2.md`
- `apps/client/src/battle-telemetry-parts.ts`
- `apps/client/src/battle-telemetry.ts`
- `apps/client/src/battle-telemetry.css`
- `apps/client/src/battle-telemetry.test.ts`

## Deviations

- `BASIC_MOVE_ID` is `"basic"` rather than the brief note's `"strike"`. Verified directly against `packages/sim/src/battle/moves.ts` (`BASIC_MOVE.id === "basic"`, `displayName: "Strike"`).

## Notes

- Left `main.ts`, `battleHud.ts`, `battle-hud.css`, `arena-hud-lanes.css`, `dense-playback.ts`, and all `packages/sim` files untouched (Phase 3 wires the overlay and HUD micro-bars).
- All CSS colors consume `--espresso-*` tokens from `apps/client/src/ui/tokens.css` and `hsl(var(--hue) ...)` driven by `elementHue()` from `apps/client/src/element.ts`; zero raw hex colors and zero `!important` rules.
- `battle-telemetry.css` contains only `font-size` values `>= 11px` (`11px`, `12px`, `14px`, `16px`, `21px`, `23px`, `25px`).
- `prefers-reduced-motion: reduce` collapses both `.bt-popup` and `.bt-cutin` animations to `bt-static-fade` with static transforms.
- `phase-2.md` is left uncommitted for the primary agent's state commit (or can be committed cleanly as docs).

## Primary verification

- **Checkpoint:** `6614c59f`
- **Result:** `verified`
- **Accepted deviations:**
  - `BASIC_MOVE_ID = "basic"` used instead of the brief note's `"strike"` (verified against `packages/sim/src/battle/moves.ts`).
- **Commands executed by primary:**
  - `bun run check` — exit 0 (0 type errors across 2,263 files).
  - `bun run lint` (`biome check`) — exit 0 (0 errors, 25 pre-existing warnings).
  - `bun run test:fast` — exit 0 (5,912 pass, 2 skip, 0 fail, 21.47 s).
  - `bun run build` — exit 0 (built in 605 ms).
  - Working tree clean, zero files outside `Touches`, zero state/secret violations.
  - Note: Phase 3 will run the full `bun run verify && bun run build` (including fuzz and determinism gate) once the overlay is wired into `main.ts` and `BattleHud`.
