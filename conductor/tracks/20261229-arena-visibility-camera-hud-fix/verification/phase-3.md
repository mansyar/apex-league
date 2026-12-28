# Phase 3 verification — Reduced motion, clock integrity, announcer HUD & critique doc

- **Track:** `20261229-arena-visibility-camera-hud-fix`
- **Phase:** `3` (P3.T1–P3.T6 · FR-5, FR-6, FR-8 · AC-5, AC-6)
- **Date:** 2026-12-29
- **Branch:** `fix/20261229-arena-visibility-camera-hud-fix`
- **Base:** `33d380a0`
- **Head:** `b1acf03d` (implementation head at verification; this evidence file is committed in the following commit)
- **Result:** **Verified**

## Tasks

| Task | Status | Commit | Summary |
| --- | --- | --- | --- |
| P3.T1 | done | `424bc9b8` | Pass `pref: () => motionPref` into `createDenseStage`; `staging.test.ts` proves `reduced-flash.ts` fires on reduced-motion dense replay and not on full motion |
| P3.T2 | done | `424bc9b8` | `staging.setPaused` cancels/re-anchors `driveRaf` + `actionRaf` (including hidden-tab resume without pose snap) |
| P3.T3 | done | `7e026236` | `MAX_DENSE_DT_MS = 100` clamp in `dense-runner`; `bindActiveHitStop`/`isHitStopActive` sink in `fx/loop.ts` gates `scene/frame.ts` shared shader clock during `hitStop` |
| P3.T4 | done | `d86ff228` | Deterministic `shouldAnnounceLine` filters 120 ms movement filler for `CALLOUT_HOLD_STEPS = 60` (1.2 s) after non-filler callouts; `.battle-hud-line` wraps without ellipsis |
| P3.T5 | done | `d86ff228` | `streamGapMm`/`rangeFromGapMm` drive VS rangefinder bidirectionally (`gapMm <= 1200` → `close`, else `hold`) via the `battle-session.ts` `onFrame` seam |
| P3.T6 | done | `b1acf03d` | `docs/reviews/2026-12-29-antigravity-neon-arena-critique.md` commits condensed Neon critique, C+ scorecard, 3 P0 / 4 P1 / 3 P2 findings, 4-phase plan and evidence paths |

## Acceptance criteria

| Criterion | Result | Evidence |
| --- | --- | --- |
| AC-5 no HUD text below 11 px; mobile announcer wraps cleanly with no mid-sentence ellipsis; 120 ms `holds.`/`closes the gap.` lines must not clobber active hit/break callouts for 1.2 s; rangefinder updates bidirectionally from live stream distance | **Pass** | `battleHud.test.ts` (filler hold + DOM line preservation, bidirectional `streamGapMm`/`rangeFromGapMm` + `updateRange` not clobbered by `update`, CSS `white-space: normal`, no `text-overflow: ellipsis`, all `font-size >= 11px` in `battle-hud.css` and `arena-hud-lanes.css`); `.conductor/evidence/phase-3/after/probe-report.json` 12/12 cells 0 collisions, 0 targets <44 px, 0 text <11 px, 0 console errors, 0 failed requests, `.battle-hud-line` `textOverflow: clip`, `ellipsis: false`; `.conductor/evidence/phase-3/after/*.png` |
| AC-6 `reduced-flash.ts` executes during reduced-motion dense replay; `staging.setPaused(true)` freezes fighter driver and action loops; `hitStop` holds shared arena/creature shader clocks without jump; `dense-runner` `dt` clamped | **Pass** | `staging.test.ts` (3 tests: reduced replay emits reduced-flash sphere meshes, full motion does not, `setPaused(true)` freezes both rAFs and resume re-anchors across a 100 s hidden-tab jump); `scene/frame.test.ts` (hit-stop holds `CREATURE_FX_TIME_UNIFORM` with no jump on release); `dense-playback.test.ts` (5 s stall advances `MAX_DENSE_DT_MS / fight.stepMs = 5` steps); `.conductor/evidence/phase-3/arena-evidence/arena-evidence.json` 4 cells `webgl: true`, 0 console errors, 0 failed requests |
| AC-7 / NFR-1–NFR-3 gates, 16 KB caps, schema/determinism invariants | **Pass** | `bun run verify && bun run build` green; `bun test apps/client/src/module-size.test.ts apps/client/src/css-size.test.ts` 11 pass / 0 fail; `git diff --stat 33d380a0 b1acf03d -- packages/sim packages/voxel` empty; `SAVE_VERSION = 27`, `LIVE_PROTOCOL_VERSION = 2` unchanged; determinism gate OK for all 32 species stages + 5 props |

## Verification commands (all synchronous foreground, exit code 0)

| Command | Result |
| --- | --- |
| `bun test apps/client/src/staging.test.ts apps/client/src/scene/frame.test.ts apps/client/src/dense-playback.test.ts && bun run check && bun run lint` | 33 pass / 0 fail (127 expect calls); `bun run check` 2,227 files clean; 0 Biome errors (25 pre-existing warnings) |
| `bun run verify && bun run build` | tsc 2,227 files clean; 6,202 pass, 2 skip, 0 fail (1,007,509 expect calls across 610 files, fuzz included); Biome 0 errors; `gate:determinism` OK for 32 species stages + 5 props; Vite 521 modules (`dist/index.html` 2.54 kB, CSS 181.78 kB, JS 1,257.40 kB) |
| `bun run test:ui` | 15/15 cells pass, 1,227 a11y pairs; report `.conductor/evidence/20261130-responsive-ui-regression/report.json` |
| `bun scripts/ui-regression/arena-evidence.ts --out .conductor/evidence/phase-3/arena-evidence` | desktop, phone, desktop-reduced, phone-reduced: `webgl: true`, `consoleErrors: 0`, `failedRequests: 0` |
| `bun .conductor/evidence/phase-3/probe-after.ts` | 12/12 cells: 0 collisions, 0 small targets, 0 small text, 0 console errors, 0 failed requests; max white-out 0.0083 |
| `bun test apps/client/src/module-size.test.ts apps/client/src/css-size.test.ts` | 11 pass / 0 fail; every non-test TS/CSS module ≤16 KB raw bytes |

## Evidence paths

- `.conductor/evidence/phase-3/probe-after.ts` and `.conductor/evidence/phase-3/after/` — 12 screenshots + `probe-report.json` (desktop, 393×852, 852×393, reduced motion; Spar + Cup + log-open; HUD bounding boxes, touch targets, font floors, announcer wrap state, white-out).
- `.conductor/evidence/phase-3/arena-evidence/` — mandatory `arena-evidence.json` + 4 cell frames (`webgl: true`, 0 console errors, 0 failed requests).
- `.conductor/evidence/20261130-responsive-ui-regression/report.json` — `bun run test:ui` 15/15 result.
- Baseline critique screenshots + `probe-report.json`: `C:\Users\Ansyar\AppData\Local\Temp\opencode\arena-critique\`.

## Primary verification

Independent primary-agent re-run at `f2f62ede`:

`bun test apps/client/src/staging.test.ts apps/client/src/scene/frame.test.ts apps/client/src/dense-playback.test.ts && bun run check && bun run lint && bun run verify && bun run build && bun run test:ui` — exit 0; 33 pass / 0 fail (127 expect calls); tsc clean (2,227 files); Biome 0 errors (25 pre-existing warnings); `bun run verify` full gate + determinism green; Vite build 521 modules; `bun run test:ui` 15/15 cells pass (1,227 a11y pairs).

## Deviations

- `apps/client/src/battle-session.ts` (outside Phase 3 `Touches`): 4-line `onFrame` wrapper calling `io.hud.updateRange(streamGapMm(stream, step))` before `io.onFrame?.(stream, step)`, the smallest seam that delivers live stream distance to the HUD without editing `spar.ts`/`cup.ts`.
- `apps/client/src/fx/loop.ts` (outside Phase 3 `Touches`): added `bindActiveHitStop` / `isHitStopActive` module-level sink so `scene/frame.ts` reads hit-stop state without importing the staging graph or adding a hook to `scene.ts`.
- `apps/client/src/staging.test.ts` (new, outside `Touches`): required by the exact Phase 3 verification command and by P3.T1/P3.T2 proof.
- `apps/client/src/battleHud.test.ts`, `apps/client/src/dense-playback.test.ts`, `apps/client/src/scene/frame.test.ts` (tests outside `Touches`): extended to assert the new AC-5/AC-6 contracts.

## Notes

- Filler filtering is deterministic by `PlaybackStep.tick` (`STEP_MS = 20`, 1.2 s = 60 steps), not wall clock; any non-filler callout resets the hold window, so impact/break lines always survive 120 ms movement chatter.
- Hidden-tab resume re-anchors with `driver.syncClock(now)` for `driveRaf` and `actionStart = now - actionElapsed` for `actionRaf`, and `scene/frame.ts` advances `lastT` while gating `dt` to 0 during hit-stop so releasing hit-stop never snaps shader clocks.
- `.battle-hud-line` uses unlimited wrapping (`white-space: normal; overflow-wrap: break-word`) rather than `-webkit-line-clamp: 2` so multi-line lines never gain a mid-sentence ellipsis; sampled cells showed 1-line lines with 0 ellipses and same 0 collision/touch-target envelope as Phase 1.
- Hard constraints preserved: `SAVE_VERSION = 27`, `LIVE_PROTOCOL_VERSION = 2`, zero `@apex/sim` math/RNG or `@apex/voxel` geometry output changes, determinism gate green.
