# Phase 4 verification — Regression guards & integrated verification

- **Track:** `20261229-arena-visibility-camera-hud-fix`
- **Phase:** `4` (P4.T1–P4.T4 · FR-7 · AC-7, AC-8 · NFR-1–NFR-4)
- **Date:** 2026-12-29
- **Branch:** `fix/20261229-arena-visibility-camera-hud-fix`
- **Base:** `fb52a665`
- **Head:** `99694cb0` (implementation head at verification; this evidence file is committed in the following commit)
- **Result:** **Verified**

## Tasks

| Task | Status | Commit | Summary |
| --- | --- | --- | --- |
| P4.T1 | done | `99694cb0` | `spar-probe.ts` exports `ARENA_OVERLAY_SELECTORS` (all AC-4 names + `.battle-hud-vs`), all 28 unordered `ARENA_COLLISION_PAIRS`, `boxesOverlap`, `arenaLayoutViolations`, and `arenaLayoutProbePage`; `run-cell-spar.ts` asserts the live DOM in the PR UI matrix with the battle log closed and open |
| P4.T2 | done | `99694cb0` | `ARENA_TOUCH_SELECTORS` (12 Spar, Cup, hud-rail and live controls) and `ARENA_TOUCH_MIN_PX = 44` fail the PR UI matrix on any control narrower or shorter than 44 px; applied on both mobile orientations and all desktop cells |
| P4.T3 | done | `99694cb0` | `apps/client/src/fx/fx-data.test.ts` golden guard ties `SHOT_ORIGIN_Y`, `SHOT_TARGET_Y`, `PROJECTILE_RADIUS`, and `FLASH_SHELL_MAX_RADIUS` to `MM_TO_WORLD = 0.0008` and attacker `bodyHeight` (origin ratio `0.5` inside `[0.35, 0.85]`, flash radius `0.42 <= 0.45`) |
| P4.T4 | done | `99694cb0` | `arena-evidence.test.ts` unit-guards every AC-4 selector, collision pair, 44 px touch target, adjacent-edge tolerance and negative controls; full gate, visual layer, module-size caps, version invariants and determinism verified and recorded here |

## Acceptance criteria

| Criterion | Result | Evidence |
| --- | --- | --- |
| AC-1 Transparent `.spar-overlay` and `.cup-overlay.cup-battling` scrim; bloom threshold `0.88`, strength `0.26` | **Pass** | `.conductor/evidence/phase-4/after/probe-report.json` overlay styles `rgba(0, 0, 0, 0)` / `backdrop-filter: none` on all 12 cells; Phase 1 `base.css` / bloom settings unchanged; `.conductor/evidence/phase-4/after/*.png` |
| AC-2 Projectiles `[0.35x, 0.85x]` attacker `bodyHeight`, peak burst radius `<= 0.45`, zero `>30%` white-out, telegraph wedges inside painted court | **Pass** | `apps/client/src/fx/fx-data.test.ts` golden proportionality guard (`SHOT_ORIGIN_Y = 0.36`, ratio `0.5`; `PROJECTILE_RADIUS = 0.08`; `FLASH_SHELL_MAX_RADIUS = 0.42`); `tellCourtOuter` clipping unchanged; 12-cell live probe max white-out `0.0020` (far below `0.30`), 4-cell arena-evidence frames |
| AC-3 Camera framing / crowd silhouette / fighter anti-clipping | **Pass** | Phase 2 verified at `36990aaa`; `bun run test:ui:pr` 12/12 and `arena-evidence.ts` 4/4 `webgl: true`, 0 console errors, 0 failed requests; no regressions from Phases 1–4 |
| AC-4 Zero bounding-box collisions among `.battle-hud-lower`, `.spar-chips`, `.cup-battle-chips`, `.cup-boss-intro`, `.hud-rail`, `.battle-plate-*`, `.battle-hud-vs` at 1280×800 (log open & closed), 393×852, 852×393 for Spar and Cup; every interactive arena control `>= 44 px` on both mobile orientations | **Pass** | `scripts/ui-regression/spar-probe.ts` + `run-cell-spar.ts` live assertions in `bun run test:ui:pr` (12/12); `.conductor/evidence/phase-4/after/probe-report.json` 12/12 cells (desktop, 393×852, 852×393, Spar/Spar-logopen/Cup + 3 reduced motion): 0 collisions, 0 targets `<44 px`, 0 text `<11 px`, 0 console errors, 0 failed requests; 12 PNGs |
| AC-5 HUD text `>= 11 px`; mobile announcer wraps without mid-sentence ellipsis; 120 ms filler holds 1.2 s; rangefinder bidirectional | **Pass** | Phase 3 `battleHud.test.ts` / `battle-session.ts` unchanged and green in full `bun run verify`; 12-cell Phase 4 live probe 0 small text and `textOverflow: clip` |
| AC-6 `reduced-flash.ts` in reduced-motion dense replay; `staging.setPaused`; hit-stop shared shader clock; `MAX_DENSE_DT_MS = 100` | **Pass** | Phase 3 `staging.test.ts`, `scene/frame.test.ts`, `dense-playback.test.ts` green in full `bun run verify`; Phase 4 3 reduced-motion cells 0 collisions / 0 errors / 0 white-out |
| AC-7 `bun run test:ui:pr` fails on any arena overlay overlap or `<44 px` mobile touch target; FX-proportionality unit guard passes | **Pass** | `run-cell-spar.ts` pushes `arenaLayoutViolations(await arenaLayoutProbePage(page))` into `scenarioFound` twice (log closed and open) so the PR tier fails on any intersection or undersized control; `arena-evidence.test.ts` negative-control tests prove every one of the 28 collision pairs and 12 touch selectors is flagged; `apps/client/src/fx/fx-data.test.ts` proportionality guard passes; `bun run test:ui:pr` `RESULT pass 12/12` |
| AC-8 Critique doc committed; `bun run verify && bun run build` green; all caps green; `SAVE_VERSION = 27`, `LIVE_PROTOCOL_VERSION = 2` | **Pass** | `git ls-files docs/reviews/2026-12-29-antigravity-neon-arena-critique.md` tracked (`99` lines added since base); full gate + build exit 0; NFR-1 scan 543 TS/CSS modules 0 over 16 KB; `packages/sim/src/save/schema.ts` and `live/types.ts` unchanged (`27` / `2` pinned by `discovery.test.ts` and `types.test.ts`); determinism gate green |

## Verification commands (all synchronous foreground, exit code 0)

| Command | Result |
| --- | --- |
| `bun run check` | 0 type errors in 2,227 files across 6 projects |
| `bunx biome check scripts/ui-regression/spar-probe.ts scripts/ui-regression/run-cell-spar.ts scripts/ui-regression/arena-evidence.test.ts apps/client/src/fx/fx-data.test.ts` | 4 files clean after `biome check --write` import/format fixes |
| `bun test scripts/ui-regression/arena-evidence.test.ts scripts/ui-regression/module-size.test.ts scripts/ui-regression/spar.test.ts apps/client/src/fx/fx-data.test.ts` | 49 pass / 0 fail (217 assertions) |
| `bun run verify && bun run build && bun run test:ui:pr && bun scripts/ui-regression/arena-evidence.ts --out .conductor/evidence/phase-4/arena-evidence` | `verify`: 6,208 pass, 2 skip, 0 fail across 610 files (109.73 s, fuzz included), Biome 0 errors (25 pre-existing warnings), determinism gate OK; `build`: Vite 521 modules, CSS 181.78 kB, JS 1,257.40 kB; `test:ui:pr`: `RESULT pass 12/12`, 1,038 a11y pairs; `arena-evidence.ts`: 4 cells `webgl: true`, `consoleErrors: 0`, `failedRequests: 0` |
| `bun .conductor/evidence/phase-4/probe-arena.ts` | 12/12 cells: 0 collisions, 0 targets `<44 px`, 0 text `<11 px`, 0 console errors, 0 failed requests; max white-out `0.0020` |
| `bun -e` NFR-1 byte scan of `apps/client/src`, `packages/sim/src`, `scripts/ui-regression` | 543 non-test TS/TSX/MTS/CSS modules, 0 over 16,384 B; largest `scripts/ui-regression/fx-evidence.ts` 16,379 B (5 B headroom) |

## Module sizes (raw bytes, cap 16,384 B)

| Module | Bytes | Headroom |
| --- | ---: | ---: |
| `scripts/ui-regression/fx-evidence.ts` (largest in scope) | 16,379 | 5 |
| `scripts/ui-regression/creature-fx-evidence.ts` | 15,535 | 849 |
| `apps/client/src/camera/rig.ts` | 15,276 | 1,108 |
| `apps/client/src/scene-logic/framing.ts` | 14,941 | 1,443 |
| `apps/client/src/base.css` | 14,206 | 2,178 |
| `apps/client/src/live/live.css` | 12,814 | 3,570 |
| `apps/client/src/main.ts` | 12,496 | 3,888 |
| `apps/client/src/battle-hud.css` | 11,557 | 4,827 |
| `scripts/ui-regression/arena-evidence.test.ts` (exempt, guard) | 9,004 | — |
| `scripts/ui-regression/spar-probe.ts` | 8,894 | 7,490 |
| `apps/client/src/tell-wedge.ts` | 7,826 | 8,558 |
| `apps/client/src/battle-session.ts` | 6,693 | 9,691 |
| `scripts/ui-regression/run-cell-spar.ts` | 3,830 | 12,554 |
| `apps/client/src/fx/fx-data.test.ts` (exempt, guard) | 3,414 | — |
| `apps/client/src/fx/fx-data.ts` | 3,571 | 12,813 |
| `scripts/ui-regression/module-size.test.ts` (exempt, guard) | 5,992 | — |

Test files (`*.test.ts`) are exempt from the cap; all non-test modules in `apps/client/src/`, `packages/sim/src/`, and `scripts/ui-regression/` pass `scripts/ui-regression/module-size.test.ts` and `apps/client/src/module-size.test.ts` / `css-size.test.ts` in the full gate.

## Determinism evidence

- `bun run gate:determinism` (`packages/voxel/scripts/determinism-gate.ts`) green: all 32 species × 3 stages regenerated byte-identical at seed 42 plus 5 props (tuft 100, bush 462, broadleafTree 1264, rock 52, foodPile 232 tris); example digests: draconic baby 233,156 B / 3,544 tris, champion 250,284 B / 3,756 tris; phoenix juvenile 137,860 B / 1,972 tris.
- `git diff --stat d7e93d96 99694cb0 -- packages/sim packages/voxel` empty — zero `@apex/sim` math/RNG or `@apex/voxel` geometry changes across the whole track; `SAVE_VERSION = 27` and `LIVE_PROTOCOL_VERSION = 2` unchanged.

## Evidence paths

- `.conductor/evidence/phase-4/arena-evidence/` — `arena-evidence.json` + 8 idle/impact PNGs (desktop, phone, desktop-reduced, phone-reduced), all 4 cells `webgl: true`, 0 console errors, 0 failed requests.
- `.conductor/evidence/phase-4/probe-arena.ts` and `.conductor/evidence/phase-4/after/` — `probe-report.json` + 12 PNGs covering desktop 1280×800, 393×852, 852×393, Spar/Spar-logopen/Cup and 3 reduced-motion cells, with live DOM bounding boxes, touch targets, font floors, overlay styles, white-out ratios, console errors and failed requests.
- `.conductor/evidence/20261130-responsive-ui-regression/report.json` — `bun run test:ui:pr` 12/12 pass, 1,038 a11y pairs.
- `.conductor/evidence/phase-1/after/probe-report.json`, `.conductor/evidence/phase-3/after/probe-report.json`, `.conductor/evidence/phase-3/arena-evidence/arena-evidence.json` — earlier phase visual evidence retained.
- `docs/reviews/2026-12-29-antigravity-neon-arena-critique.md` — committed baseline critique.

## Primary verification

Independent primary-agent re-run at `d2a7faad`:

`bun run verify && bun run build && bun run test:ui:pr && bun scripts/ui-regression/arena-evidence.ts --out .conductor/evidence/phase-4/arena-evidence-primary` — exit 0; `bun run verify` tsc clean (2,227 files), Biome 0 errors (25 pre-existing warnings), determinism gate OK (32 species stages + 5 props); Vite build 521 modules; `bun run test:ui:pr` `RESULT pass 12/12`, 1,038 a11y pairs; `arena-evidence.ts` 4/4 cells `webgl: true`, `consoleErrors: 0`, `failedRequests: 0`.

## Deviations

- None inside this phase: all four code/test changes stay within Phase 4 `Touches` (`spar-probe.ts`, `run-cell-spar.ts`, `arena-evidence.test.ts`, `fx-data.test.ts`). The probe script and screenshots live under gitignored `.conductor/evidence/phase-4/`, and `conductor/archive/` was left to the primary as instructed.

## Notes

- The live PR-tier collision/touch-target guard is wired into `runSparScenario` (the only battle scenario in the `pr` tier) with the log both closed and open; Cup battle overlays are guarded in `.conductor/evidence/phase-4/probe-arena.ts` and by the pure `arenaLayoutViolations` unit tests covering all 8 selectors, 28 pairs and 12 touch targets.
- `arenaLayoutViolations` uses strict interior overlap (adjacent edges and zero-area/missing boxes pass) and checks `width >= 44 && height >= 44` on visible interactive controls only, so hidden modal/lane controls do not create false failures.
- FX proportionality is pinned against `MM_TO_WORLD = 0.0008` and `bodyProfileOf("fire_drake")` rather than literal world constants, so a future scale change that breaks body-relative proportions fails the unit gate immediately.
- Hard constraints preserved: `SAVE_VERSION = 27`, `LIVE_PROTOCOL_VERSION = 2`, zero `@apex/sim` math/RNG or `@apex/voxel` geometry changes, determinism gate green, every non-test TS/CSS module `<= 16 KB` raw bytes.
