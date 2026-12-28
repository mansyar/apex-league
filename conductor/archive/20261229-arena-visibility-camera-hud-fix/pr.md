## Summary

Fixes the Antigravity Neon arena visibility critique across four areas: removes the 62% dark battle scrim and retunes bloom, scales all combat FX from rendered body size (`MM_TO_WORLD = 0.0008`), tightens Spectator/Cinematic/Broadcast camera framing with anti-clipping and merged crowd geometry, and eliminates mobile battle HUD collisions while restoring readable type, ≥44 px touch targets, clock integrity under pause/hit-stop, and a clean announcer voice. Adds live UI-regression guards for Spar and Cup overlay collisions, touch targets, and FX proportionality, plus the committed Neon critique and resolution plan.

`SAVE_VERSION` (27), `LIVE_PROTOCOL_VERSION` (2), all `@apex/sim` math/RNG and `@apex/voxel` geometry, and the determinism gate are unchanged.

## Track

- **ID:** `20261229-arena-visibility-camera-hud-fix`
- **Type:** `bug`
- **Spec:** [`conductor/archive/20261229-arena-visibility-camera-hud-fix/spec.md`](conductor/archive/20261229-arena-visibility-camera-hud-fix/spec.md)
- **Plan:** [`conductor/archive/20261229-arena-visibility-camera-hud-fix/plan.md`](conductor/archive/20261229-arena-visibility-camera-hud-fix/plan.md)
- **Review:** [`conductor/archive/20261229-arena-visibility-camera-hud-fix/review.md`](conductor/archive/20261229-arena-visibility-camera-hud-fix/review.md)
- **Integrated evidence:** [`conductor/archive/20261229-arena-visibility-camera-hud-fix/verification/integrated.md`](conductor/archive/20261229-arena-visibility-camera-hud-fix/verification/integrated.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Visual rescue | Remove scrim, retune bloom, FX scale, HUD layout | verified | `e4d99752` | Transparent overlays, bloom `0.88`/`0.26`, `FLASH_SHELL_MAX_RADIUS = 0.42`, `tellCourtOuter` clipping; split phone HUD rules into `arena-hud-lanes.css` for the 16 KB cap |
| 2: Camera readability & anti-clipping | Tight Spectator, smooth Broadcast/Cinematic, body-radius separation, frame-1 camera, merged crowd | verified | `36990aaa` | Spectator ≥75 px desktop / ≥55 px phone; single draw-call head+torso crowd; spawned fighters stay inside court bounds |
| 3: Clock integrity, announcer voice, critique doc | Reduced-motion flash, pause/hit-stop shader clocks, filler filter, bidirectional rangefinder, Neon critique | verified | `6d972b71` | Announcer filler suppressed for 1.2 s after impacts; mobile 2-line wrap; `docs/reviews/2026-12-29-antigravity-neon-arena-critique.md` |
| 4: Regression guards & integrated verification | Live collision/touch-target probes + FX proportionality guard + full gate | verified | `5a0a85d2` | `bun run test:ui:pr` 12/12, live Cup + Spar layout probes, FX-proportionality unit guard |
| R1: Strict review fixes | Close F1–F4 + plan/doc sync | verified | `1487b2bf` | Live `bodyRadius` separation, interpolated-pose camera crop guard, live Cup PR-tier probes, `toNonIndexed()` geometry disposal |

## Requirements

- [x] `FR-1` — Transparent battle overlays, no dark scrim, retuned bloom (`cup-frame.css`, `spar.css`, `battle-hud.css`, `cup-battle.css`, `base.css`, `live/live.css`, `scene-setup.ts`, `arena/paint.ts`)
- [x] `FR-2` — Body-relative FX scale (`MM_TO_WORLD = 0.0008`), court-clipped tell wedges, ≤30% white-out (`fx/fx-data.ts`, `fx/bursts.ts`, `fx/projectiles.ts`, `fx/charge.ts`, `move-fx/looks.ts`, `tell-scale.ts`, `tell-wedge.ts`)
- [x] `FR-3` — Zero mobile HUD collisions, ≥44 px touch targets, ≥11 px HUD type, 2-line announcer wrap (`arena-hud-lanes.css`, `battleHud.ts`, `battleHudParts.ts`, `battle-hud.css`)
- [x] `FR-4` — Spectator ≥75 px desktop / ≥55 px phone with upper stands visible, smooth Broadcast/Cinematic, ≥`(rA+rB)*1.05` clinch separation, frame-1 arena camera, single-draw-call crowd (`camera/presets.ts`, `camera/rig.ts`, `scene-logic/framing.ts`, `swap.ts`, `fighter-driver.ts`, `dense-playback.ts`, `arena/params.ts`, `arena/bowl.ts`, `arena/shell.ts`, `arena/crowd.ts`, `arena/haze.ts`)
- [x] `FR-5` — Announcer movement-filler suppression after impacts and bidirectional VS rangefinder (`battleHud.ts`, `battleHudParts.ts`, `battle-session.ts`)
- [x] `FR-6` — Reduced-motion flash gating, pause loop cancellation, `dt` clamp, hit-stop shader-clock hold (`staging.ts`, `dense-runner.ts`, `scene/frame.ts`, `fx/loop.ts`)
- [x] `FR-7` — Live Spar + Cup collision/≥44 px guards and FX proportionality unit guard (`scripts/ui-regression/{spar-probe.ts,run-cell-spar.ts,run-cell-mature.ts,run-cell-accordion.ts,arena-evidence.test.ts}`, `apps/client/src/fx/fx-data.test.ts`)
- [x] `FR-8` — Committed Neon critique and phased resolution plan (`docs/reviews/2026-12-29-antigravity-neon-arena-critique.md`)
- [x] `NFR-1` — All 543 non-test TS/CSS modules ≤16 KB raw bytes (largest `fx-evidence.ts` 16,379 B; `rig.ts` 15,276 B)
- [x] `NFR-2` — `SAVE_VERSION = 27`, `LIVE_PROTOCOL_VERSION = 2`
- [x] `NFR-3` — Zero `@apex/sim` math/RNG or `@apex/voxel` geometry changes; determinism gate green
- [x] `NFR-4` — WebGL true, 0 console errors, 0 failed requests across desktop, phone, and reduced-motion evidence cells
- [x] `AC-1` through `AC-8` — all covered; see `review.md` requirements table

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| full gate | `bun run verify` | pass | 6,212 pass / 2 skip / 0 fail (611 files), tsc 2,228 files clean, Biome 0 errors / 25 pre-existing warnings, determinism gate OK |
| build | `bun run build` | pass | Vite 521 modules |
| UI regression (PR tier) | `bun run test:ui:pr` | pass | 12/12 cells, 1,029 a11y pairs; live Spar + Cup collision and ≥44 px touch-target probes |
| arena evidence | `bun scripts/ui-regression/arena-evidence.ts --out <dir>` | pass | 4/4 cells `webgl: true`, 0 console errors, 0 failed requests |
| 12-cell probe | `.conductor/evidence/phase-4/after/probe-report.json` | pass | 0 collisions, 0 <44 px targets, 0 <11 px text, max white-out 0.0020 |
| caps & invariants | `git diff --stat d7e93d96 HEAD -- packages/sim packages/voxel` | pass | empty diff; module-size/css-size 16/16 pass |

## Media

12-cell after-probe captures (`.conductor/evidence/phase-4/after/`):

![Desktop Spar broadcast](C:\Users\Ansyar\.t3\worktrees\battle-pets\t3-afefa281-bf979d77bdf5a8cc\.conductor\evidence\phase-4\after\desktop-spar.png)

![Desktop Cup with battle log open](C:\Users\Ansyar\.t3\worktrees\battle-pets\t3-afefa281-bf979d77bdf5a8cc\.conductor\evidence\phase-4\after\desktop-spar-logopen.png)

![Phone portrait Spar](C:\Users\Ansyar\.t3\worktrees\battle-pets\t3-afefa281-bf979d77bdf5a8cc\.conductor\evidence\phase-4\after\phone-portrait-spar.png)

![Phone landscape Cup](C:\Users\Ansyar\.t3\worktrees\battle-pets\t3-afefa281-bf979d77bdf5a8cc\.conductor\evidence\phase-4\after\phone-landscape-cup.png)

Baselines for comparison live in `C:\Users\Ansyar\AppData\Local\Temp\opencode\arena-critique\`.

## Review

- **Verdict:** `PASS` (strict)
- **Rounds:** 2
- **Fixed:** F1 (High) live `bodyRadius` separation, F2 (Medium) interpolated-pose camera crop guard, F3 (Medium) live Cup PR-tier layout assertions, F4 (Low) `toNonIndexed()` geometry disposal, F5 (Low) plan/doc sync
- **Accepted/deferred:** 0

## CI rework (post-archive)

- Failed CI run `52355706217` surfaced three `ranch-accordion` regressions: `.cup-head-actions` intercepting the inert `.cup-button`, `.cup-cta-go` click-ack timeout on phone-portrait, and 2.93:1 contrast on `.battle-hud-line.kit-surface`. Fixed in `e29ee9fd`: hide `.cup-button` while the cup overlay is open, remove CTA hover/active transforms, make click-success acknowledge the intended UI effect only, drop the animated `opacity: 0.35` keyframe start, and give `.battle-hud-line` an opaque 15.96:1 chip.
- Failed CI run `52365312425` (slow software-WebGL runner) showed the desktop fast-speed toggle was never engaged and the phone-portrait bracket→coach click was misclassified on Playwright's post-click recheck. Fixed in `scripts/ui-regression/action-cup.ts`: wait for the speed pill to lay out, converge on `aria-pressed="true"` against a 20 s deadline without parity-flipping double taps, and distinguish the `"coach"` effect (bracket→coach) from `"coach-done"` (coach→battle). No assertion was weakened; all 148 a11y pairs and live Cup layout probes still run.
- Re-verified locally: `bun run verify && bun run build` (6,212 pass / 2 skip / 0 fail, determinism OK, 521 modules) and `UI_SCENARIO=ranch-accordion bun run test:ui:pr` (3/3 cells pass, 148 a11y pairs).

## Deviations and risks

- `apps/client/src/tell-wedge.ts` (Phase 1) consumes `tellCourtOuter` so court-clipped telegraph radii reach the rendered `RingGeometry`, required by AC-2.
- `apps/client/src/arena/haze.ts` (Phase 2) retunes fog/haze radii to the tightened bowl; `apps/client/src/fx/loop.ts` and `apps/client/src/battle-session.ts` (Phase 3) provide minimal wiring sinks for hit-stop clock hold and the live rangefinder without touching scene/cup/spar barrels.
- F3 fix wires live Cup probes into the PR-tier `ranch-accordion` scenario (real Cup battle from the mature fixture) rather than expanding the 12-cell `TIERS.pr` roster, which is pinned by `run.test.ts`, `harness.test.ts`, and `scripts/deploy/workflow.test.ts`.

## Follow-ups

- Live PvP HUD/FX/audio parity, 12 bespoke `MOVE_FX` rows, pre-fight establish sweep, and RM-36 outlines/SSAO/DOF/reflections remain out of scope per spec.

## Rollback

```bash
git revert --no-edit -m 1 <merge-commit>
```

No save migration, schema change, or feature flag was introduced; `SAVE_VERSION` remains 27 and `LIVE_PROTOCOL_VERSION` remains 2.
