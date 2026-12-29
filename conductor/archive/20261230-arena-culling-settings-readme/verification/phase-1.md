# Phase 1 Verification — Arena Culling, Settings Chrome Polish & README Sync

- **Track:** `20261230-arena-culling-settings-readme`
- **Phase:** 1 — Arena Culling, Settings Chrome Polish & README Sync
- **Date:** 2026-12-30
- **Branch:** `chore/20261230-arena-culling-settings-readme`
- **Base commit:** `9fe237213c55a6383fa66d6bceef89af58e9cc91`
- **Head commit (before evidence commit):** `b85c5ea4`
- **Result:** `verified`

## Task Commits

| Task | Description | Commit |
| --- | --- | --- |
| P1.T1 | Skip hidden arena updates in ranch mode and re-anchor pulse clock on show | `35d5c774` |
| P1.T2 | Polish Settings modal chrome, alignment, and ≥11 px typography floor | `6a4d8eed` |
| P1.T3 | Sync stale Phase 2 and Phase 4 roadmap rows in `README.md` | `b85c5ea4` |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (targeted) | `bun test apps/client/src/scene/frame.test.ts apps/client/src/arena/arena-build.test.ts apps/client/src/css-size.test.ts scripts/doc-truth.test.ts` | 0 | 43 pass, 0 fail across 4 files (167.00 ms) |
| unit (arena sweep) | `bun test apps/client/src/scene/frame.test.ts apps/client/src/arena/` | 0 | 112 pass, 0 fail across 14 files (490.00 ms) |
| static + unit + lint + determinism | `bun run verify` | 0 | `bun run check` OK; `bun test --parallel --timeout 120000` 6254 pass, 0 fail (6256 ran across 613 files, 116.37 s); `biome check` 1435 files clean; `gate:determinism` byte-identical across all creature GLBs and 5 props |
| static (build) | `bun run build` | 0 | `@apex/client build: ✓ built in 432ms` |
| visual | Playwright Chromium (`playwright@1.64.1` via repo `node_modules`) against in-process `startBuildServer("apps/client/dist")` | 0 | 3 viewports captured, 0 console errors, 0 overflow, all audited selectors ≥ 11 px, desktop right-alignment exact (906 px) |
| boundary check | `git diff --stat 9fe237213c55a6383fa66d6bceef89af58e9cc91..HEAD -- packages/sim packages/voxel apps/server` | 0 | Empty diff (0 files changed) |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `frame.test.ts` proves `arenaSink.update()` is skipped when `arenaSink.group.visible === false` and called when visible (and stubs omitting `group` stay visible); `arena-build.test.ts` proves `arena.update()` skips crowd/haze/glow work at `blend === 0` and re-anchors `lastTime` cleanly on show. | `35d5c774`: `apps/client/src/scene/frame.test.ts`, `apps/client/src/arena/arena-build.test.ts` (red step verified before implementation; 112/112 pass across `frame.test.ts` + `arena/`) | pass |
| AC-2 | `base.css` raises `.setting-copy span`, `.settings-box .kit-chip.settings-seg`, and `.settings-save-meta` to ≥ 11 px, right-aligns `.settings-slider-row` on desktop, normalizes card padding/radius (`16px`) across `.settings-panel`, `.settings-save`, and `.settings-newgame`, stays ≤ 16,384 raw bytes, and renders cleanly at desktop (`1280×720`) and phone widths (`393×852`, `852×393`) with 0 console errors and 0 horizontal overflow. | `6a4d8eed`: `apps/client/src/base.css` (14,307 B); `css-size.test.ts` pass; visual audit table and screenshots below | pass |
| AC-3 | `README.md` marks Phase 2 as `Done`, reflects PR #137 and PR #138 in Phase 4, and `scripts/doc-truth.test.ts` passes. | `b85c5ea4`: `README.md`; `scripts/doc-truth.test.ts` pass (23/23 inside targeted run) | pass |
| AC-4 | `bun run verify && bun run build` exits `0` with empty diff on `packages/sim`, `packages/voxel`, and `apps/server`. | Verification command exit 0; boundary diff empty | pass |

## Module Size Check

| File | Raw Bytes | Cap | Status |
| --- | --- | --- | --- |
| `apps/client/src/arena.ts` | 8,618 B | 16,384 B | pass |
| `apps/client/src/scene/types.ts` | 7,839 B | 16,384 B | pass |
| `apps/client/src/scene/frame.ts` | 8,336 B | 16,384 B | pass |
| `apps/client/src/base.css` | 14,307 B | 16,384 B | pass |

## Visual Evidence & Assertions

Screenshots captured from `apps/client/dist` via an in-process `startBuildServer` and repo-local `playwright@1.64.1` Chromium (no lingering server or scratch script in the repo):

- Desktop (`1280×720`): `.conductor/evidence/20261230-arena-culling-settings-readme/phase-1-settings-desktop.png`
- Phone portrait (`393×852`): `.conductor/evidence/20261230-arena-culling-settings-readme/phase-1-settings-phone-portrait.png`
- Phone landscape (`852×393`): `.conductor/evidence/20261230-arena-culling-settings-readme/phase-1-settings-phone-landscape.png`

| Viewport | Console Errors | Overflow (`doc` / `box` / `body`) | Font Sizes (`.setting-copy span` / `.settings-seg` / `.settings-save-meta`) | `.settings-slider-row` `justify-content` | Right Edge Alignment (`.settings-seg` / `.settings-slider-row` / `.settings-volume-value`) | Card Radius & Horizontal Padding (`.settings-panel` / `.settings-save` / `.settings-newgame`) |
| --- | --- | --- | --- | --- | --- | --- |
| `1280×720` | 0 | false / false / false | 11 px / 11 px / 11 px | `flex-end` | 906 / 906 / 906 px | `16px` / `16px` / `16px`; padding `2px 16px` / `14px 16px` / `14px 16px` |
| `393×852` | 0 | false / false / false | 11 px / 11 px / 11 px | `flex-end` | 152.77 (wrapped row) / 351 / 351 px | `16px` / `16px` / `16px`; padding `2px 12px` / `12px` / `12px` |
| `852×393` | 0 | false / false / false | 11 px / 11 px / 11 px | `flex-end` | 692 / 692 / 692 px | `16px` / `16px` / `16px`; padding `2px 16px` / `14px 16px` / `14px 16px` |

Visual inspection confirmed:
- Desktop (`1280×720`): clean right-edge alignment between preference chips and volume slider rows, legible 11 px hint copy/chips/schema metadata, matching `16px` radii and `16px` horizontal padding across cards.
- Phone portrait (`393×852`): zero horizontal overflow, clean wrapping for `Motion` and `Arena camera` rows, full-width sliders, consistent `12px` horizontal padding across cards.
- Phone landscape (`852×393`): zero horizontal overflow, crisp right-aligned controls, scrollable modal body.

## Deviations

- `apps/client/src/arena/arena-timing.test.ts`: outside `Touches`, minimal update required by the P1.T1.1 audit — added `handle.setBlend(1)` to the four tests that expect visible `update()` behavior, and updated the hidden-update assertion (`handle.setBlend(0); handle.update(3.5)`) to expect `uArenaTime.value === 2.25` instead of `3.5`.
- `apps/client/src/arena/arena-hardening.test.ts`: outside `Touches`, minimal update required by the P1.T1.1 audit — added `handle.setBlend(1)` to `hidden-tab resume dt=0 holds pulse/time and the next frame steps only its delta`.

## Notes

- Zero per-frame allocations added in `apps/client/src/scene/frame.ts` or `apps/client/src/arena.ts`.
- Pre-existing visual observation (out of scope, untouched): the modal footer `DONE` button text sits slightly left of center inside its pill on desktop.
- In `apps/client/src/scene/frame.ts`, `grade.current.update(...)` now also receives `0` pulse energy when the arena sink is hidden, avoiding unnecessary `pulseEnergy()` reads on hidden frames.
- `bun install --frozen-lockfile` was run in this fresh worktree prior to executing tests.

## Primary verification

- **Checkpoint:** `6229da96`
- **Command:** `bun test apps/client/src/scene/frame.test.ts apps/client/src/arena/arena-build.test.ts apps/client/src/css-size.test.ts scripts/doc-truth.test.ts && bun run verify && bun run build`
- **Exit code:** `0`
- **Result:** `pass`
- **Summary:**
  - Targeted tests: 43 pass, 0 fail across 4 files (158.00 ms).
  - Full parallel test suite: 6254 pass, 0 fail (6256 ran across 613 files, 162.61 s).
  - Biome lint/format: 1435 files checked, no fixes applied.
  - Determinism gate: byte-identical across all creature GLBs and 5 props seed 42.
  - Production build: `@apex/client build: ✓ built in 514ms`.
  - Visual screenshots inspected directly (`phase-1-settings-desktop.png`, `phase-1-settings-phone-portrait.png`, `phase-1-settings-phone-landscape.png`): crisp alignment, ≥ 11 px legibility, matching card radii/padding, zero overflow.
  - Outside-`Touches` deviations accepted: `apps/client/src/arena/arena-timing.test.ts` and `apps/client/src/arena/arena-hardening.test.ts` (minimal `handle.setBlend(1)` updates required by the culling contract).
  - Frozen boundaries (`packages/sim`, `packages/voxel`, `apps/server`): empty diff.
