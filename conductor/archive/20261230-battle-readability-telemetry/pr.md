## Summary

Adds live battle readability telemetry across Spar and Cup fights: a companion `WeakMap<BattleResult, FightTelemetry>` sim sidecar recording per-step poise, stamina, break windows, effectiveness tier, rear-angle counter, and guard-break metadata without modifying the 9-field `FightStream` or replay hashes; clamped 3D-to-2D projected floating damage/effectiveness/counter/break popups and special move cut-in banners; poise/stamina micro-bars (with `BROKEN` highlight, hidden when telemetry is absent); and a compact visible range chip on phone viewports.

## Track

- **ID:** `20261230-battle-readability-telemetry`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261230-battle-readability-telemetry/spec.md`](conductor/archive/20261230-battle-readability-telemetry/spec.md)
- **Plan:** [`conductor/archive/20261230-battle-readability-telemetry/plan.md`](conductor/archive/20261230-battle-readability-telemetry/plan.md)
- **Review:** [`conductor/archive/20261230-battle-readability-telemetry/review.md`](conductor/archive/20261230-battle-readability-telemetry/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Companion Sim Telemetry Sidecar | Record per-step poise, stamina, break, effectiveness, rear-counter, and guard-break metadata in `WeakMap<BattleResult, FightTelemetry>` without altering `FightStream`. | verified | `0c536c06` | Tests in `fight-telemetry.test.ts` (avoiding existing pacing gate `telemetry.test.ts`); exported via `battle/index.ts` and `src/index.ts`. |
| 2: Floating Damage Popups, Projection Helper & Move Cut-In Banners | Build pure world-to-screen projection, popup tier formatting, capped `pointer-events: none` overlay pool, element-tinted cut-in banners, and `>= 11px` reduced-motion CSS. | verified | `6614c59f` | Used `BASIC_MOVE_ID = "basic"` matching `moves.ts`. |
| 3: Battle HUD Micro-Bars, Mobile Range Chip & Dense Playback Wiring | Add poise/stamina micro-bars on both plates, keep compact phone range chip visible, add `scene.projectWorld`, and wire `FightTelemetry` through `battle-session.ts`. | verified | `0116f5e3` | Wired in `battle-session.ts` + `battleHud.ts` (leaving `staging.ts` at 15 KB and `battle-timing.test.ts` untouched). |
| R1: Review Fixes | Resolve Round 1 review findings `F1`–`F4` and test gap `F7`. | verified | `88b3ff8f` | Fixed stacking order, reduced-motion `kit-meters.css` cascade + `body.is-reduced`, legacy `actorKey` fallback, and Cup mirror-match key mapping. |

## Requirements

- [x] `FR-1` — Companion `WeakMap<BattleResult, FightTelemetry>` sidecar with 9-field `FightStream` intact (`packages/sim/src/battle/continuous/fight-telemetry.test.ts`)
- [x] `FR-2` — Read-only hit classification metadata (`effectiveness`, `rearCounter`, `poiseBreak`, move label) (`packages/sim/src/battle/continuous/fight-telemetry.test.ts`)
- [x] `FR-3` — Pure 3D-to-2D projection with clamping, behind-camera guard, and plate-anchor fallback (`apps/client/src/battle-telemetry.test.ts`)
- [x] `FR-4` — Floating damage popups with distinct tiers and capped pool (`apps/client/src/battle-telemetry.test.ts`, `apps/client/src/battleHud.test.ts`)
- [x] `FR-5` — Element-tinted special move cut-in banners with reduced-motion static fade (`apps/client/src/battle-telemetry.test.ts`, `apps/client/src/battleHud.test.ts`)
- [x] `FR-6` — Poise & stamina micro-bars with `BROKEN` state, hidden when telemetry absent (`apps/client/src/battleHud.test.ts`)
- [x] `FR-7` — Compact visible range indicator on phone viewports (`apps/client/src/battleHud.test.ts`, `arena-hud-lanes.css`)
- [x] `NFR-1` — Replay determinism and `FightStream` hashes bit-for-bit identical
- [x] `NFR-2` — `battle-timing.test.ts` constants unchanged and passing
- [x] `NFR-3` — All new/edited client & sim modules `<= 16 KB` raw bytes
- [x] `NFR-4` — `pointer-events: none`, popup cap (`12`), OS + in-app reduced motion, `font-size >= 11px`
- [x] `AC-1`–`AC-8` — Verified across unit, static, determinism, build, and UI regression smoke

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | 0 errors in 2,263 files (`verification/phase-R1.md`) |
| unit + fuzz | `bun test --parallel --timeout 120000` | pass | 6,361 pass, 2 skip, 0 fail at `0116f5e3` (`verification/integrated.md`) |
| fast suite (post-R1) | `bun run test:fast` | pass | 5,921 pass, 2 skip, 0 fail at `88b3ff8f` (`verification/phase-R1.md`) |
| lint | `biome check` | pass | 0 errors (25 pre-existing warnings) (`verification/phase-R1.md`) |
| determinism | `bun run gate:determinism` | pass | All creature GLBs and 5 prop digests byte-identical (`verification/integrated.md`) |
| build | `bun run build` | pass | `@apex/client` Vite build clean (`verification/phase-R1.md`) |
| visual | `bun run test:ui:smoke` | pass | 3/3 pass, 159 a11y contrast pairs, 0 console errors (`verification/integrated.md`) |

## Media

![Phone portrait spar bout showing poise/stamina micro-bars, compact IN CLOSE range chip, and projected floating SUPER popup (captured at 0116f5e3)](https://github.com/user-attachments/assets/78bbf90f-6dde-4137-89f5-032c8835a9a1)

## Review

- **Verdict:** `PASS WITH FINDINGS`
- **Rounds:** 2
- **Fixed:** 5 findings (`F1`–`F4`, `F7`)
- **Accepted/deferred:** 3 Low nits (`F5`, `F6`, `F8` — see `review.md`)

## Deviations and risks

- `packages/sim/src/battle/continuous/fight-telemetry.test.ts` used instead of `telemetry.test.ts` (existing 42-fight pacing gate).
- `packages/sim/src/battle/index.ts` used instead of `continuous/index.ts` (no barrel in `continuous/`).
- `BASIC_MOVE_ID = "basic"` matching `packages/sim/src/battle/moves.ts`.
- Wired `FightTelemetry`, popups, and cut-ins directly in `battle-session.ts` + `battleHud.ts` (leaving `staging.ts` at 15,000 B, `dense-playback.ts`, `dense-runner.ts`, and `battleUI.ts` untouched).
- `F1` (`z-index` layering) and `F2` (`kit-meters.css` reduced-motion cascade exception) were caught and resolved in Phase R1.

## Follow-ups

- None blocking. `packages/sim/src/live/fight.ts` telemetry attachment and height-derived cut-in anchor Y (`F6`) are optional future polish.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No save schema changes or migrations; rollback cleanly removes the sidecar, overlay, and micro-bars.
