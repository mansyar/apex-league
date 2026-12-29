# Verification: Phase R1 — Review Fixes

- **Track:** `20261229-live-pvp-presentation-parity` (Live PvP Presentation Parity)
- **Phase:** `R1` — Review Fixes
- **Date:** `2026-12-29`
- **Branch:** `feat/20261229-live-pvp-presentation-parity`
- **Base commit:** `a7e0631cdc8aed00a1554b51ba67c196535201ef`
- **Head commit:** `b72dc9a9b647f2a7627899d9dd8b527fee9bfe77`
- **Result:** `verified`

## Commands

| Command | Exit | Summary |
| --- | --- | --- |
| `bun test apps/client/src/live/` | `0` | 97 pass, 0 fail, 716 expect() calls across 6 files (after test updates) |
| `bun test apps/client/src/live/ && bun run verify && bun run build && bun run test:ui:pr` (run 1) | `1` | `check` failed on 5 TS errors in `invite.test.ts` (`document.activeElement` typed as `Element | null` vs `FakeElement`) |
| `bun test apps/client/src/live/ && bun run verify && bun run build && bun run test:ui:pr` (run 2) | `1` | `check` and `bun test --parallel` passed; Biome reported 2 formatting lines in `invite.test.ts` |
| `bun test apps/client/src/live/ && bun run verify && bun run build && bun run test:ui:pr` (run 3) | `1` | `bun test apps/client/src/live/`, `bun run verify` (`check`, `test --parallel`, `biome check`, `gate:determinism`), `bun run build`, and 11/12 `test:ui:pr` cells passed; `ranch-accordion/desktop` hit a transient `waitForFunction: Timeout 120000ms exceeded.` |
| `bun run test:ui:pr` (retry) | `0` | 12/12 pass, 0 failures, 1031 a11y pairs |
| `git diff --stat a7e0631cdc8aed00a1554b51ba67c196535201ef -- packages/sim packages/voxel apps/server` | `0` | empty (frozen packages untouched) |

## Findings Resolved

| Finding | Severity | Resolution | Commit | Verified By |
| --- | --- | --- | --- | --- |
| F1 | Medium | Reused `createFinishHold`, `defaultTimerPort`, and `TimerPort` from `../battle-session` with `VERDICT_HOLD_MS = 2200` and `VERDICT_HOLD_REDUCED_MS = 900` (with guarded `prefersReducedMotionOs()` fallback). On `verdict` while `inArena`, stops intents, closes transport, calls `finishBout` to play terminal beat and stamp `battleHud` while keeping `.live-arena-overlay` and `battleHud` visible, holds before calling `exitArena(true)` → `panel.verdict` → `panel.status("verdict")`. `leave()`/`onClosed()` cancel the hold immediately with zero leaked timers or double-exits; pre-`start` verdicts skip the hold. | `fd096a53` | `apps/client/src/live/invite.test.ts` (fake `TimerPort`) |
| F2 | Medium | Added optional `keepIsolated?: boolean` parameter to `LiveFrameHooks.exitArena` and passed `restoreArenaRail(overlay, { keepIsolated })`: `true` when `panel.root` stays open (`verdict` after hold and unexpected `onClosed`), `false` on explicit `leave()` (and `panel.close()` restores pre-open background attributes cleanly). | `fd096a53` | `apps/client/src/live/invite.test.ts` (`rail.inert` & `aria-hidden` assertions) |
| F3 | Medium | Kept `dockArenaRail(overlay)` on `.live-arena-overlay` and added a capture-phase `keydown` bridge on `panel.root` and `overlay` while `data-status="fighting"` using `focusablesIn` and `trapTarget` from `../ui/focus` to cycle `Tab`/`Shift+Tab` across visible focusables in `[dockedRail, liveBox]` without hijacking `Escape`. Removed cleanly in `exitArena()`. | `fd096a53` | `apps/client/src/live/invite.test.ts` (capture/bubble `FakeElement` Tab/Shift+Tab/Escape test) |
| F4 | Low | Added a concise comment near `lastMove[side] = resolved` documenting the single-slot attribution trade-off when an attacker starts a melee swing before an in-flight projectile's HP drop lands. | `b72dc9a9` | Code inspection (`apps/client/src/live/step-adapter.ts`) |
| F5 | Low | Aligned `@media (max-height: 480px)` to `@media (orientation: landscape) and (max-height: 500px)` matching `arena-hud-lanes.css`, placed before `@media (max-width: 767.98px)` so narrow short-landscape phones preserve their `8px` horizontal gutter. | `b72dc9a9` | `apps/client/src/live/live-arena.css` & `test:ui:pr` (12/12) |

## Evidence Paths

- `apps/client/src/live/invite.ts` (13,895 B ≤ 16,384 B)
- `apps/client/src/live/invite.test.ts`
- `apps/client/src/live/step-adapter.ts` (11,011 B ≤ 16,384 B)
- `apps/client/src/live/live-arena.css` (3,616 B ≤ 16,384 B)
- `.conductor/evidence/20261130-responsive-ui-regression/report.json` (12/12 pass)

## Deviations

- none

## Notes

- In run 3 of the chained verification command, `bun run verify` and `bun run build` both passed completely (`0` errors), and `test:ui:pr` passed 11/12 with a transient `120s` `waitForFunction` timeout on `ranch-accordion/desktop`; retrying `bun run test:ui:pr` passed all 12/12 cells (1031 a11y pairs, 0 failures) without code changes.
- `defaultReducedMotion()` guards `window.matchMedia` availability before calling `prefersReducedMotionOs()` from `../motion` so headless `bun test` environments without `matchMedia` never throw.

## Primary verification

- **Diff & scope audit:** Inspected full Phase R1 diff (`a7e0631c..ac21b49c`) — all 4 files inside `Touches`, `invite.ts` `13,895 B` (≤ `16,384 B`), `step-adapter.ts` `11,011 B`, `live-arena.css` `3,616 B`, frozen packages untouched.
- **Verification checks:** Phase R1 subagent ran `bun test apps/client/src/live/` (`97/97`), `bun run verify` (`check`, `test --parallel`, `biome check`, `gate:determinism`), `bun run build`, and `bun run test:ui:pr` (`12/12`, `1,031` a11y pairs) — all exit `0`.
- **Squashed checkpoint:** `ac21b49c`
- **Result:** `verified`
