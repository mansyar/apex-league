# Phase 3 Verification — UI regression guards, visual verification & docs sync

- **Track:** `20261229-live-pvp-presentation-parity`
- **Phase:** `3`
- **Date:** `2026-12-29`
- **Branch:** `feat/20261229-live-pvp-presentation-parity`
- **Base commit:** `e7b35fb6e23bcbeffad795743745870f7aaf521a`
- **Head commit:** `b6433d649401b9aec730a14d6899a58ef8714f3a` (commits: `05debf7b`, `b6433d64`)
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit | `bun test scripts/ui-regression/arena-evidence.test.ts scripts/ui-regression/module-size.test.ts` | 0 | 22 pass, 0 fail, 125 `expect()` calls across 2 files (70 ms) |
| static | `bunx biome check scripts/ui-regression/spar-probe.ts scripts/ui-regression/arena-evidence.test.ts` | 0 | Checked 2 files in 12 ms, no fixes applied |
| unit | `bun test apps/client/src/live/ apps/client/src/css-size.test.ts` | 0 | All Live and CSS size-cap tests passed after `live-arena.css` pill padding fix |
| visual | `bun .conductor/evidence/20261229-live-pvp-presentation-parity/capture.ts` | 0 | 3 viewports captured against `apps/client/dist` CSS; 0 overlaps, 0 font violations (<11 px), 0 overflow, 0 console errors, 0 failed requests |
| static | `bun run check` (via `bun run verify`) | 0 | 0 type errors in 2,231 files across 6 projects (695.25 ms) |
| unit | `bun test --parallel --timeout 120000` (via `bun run verify`) | 0 | 6,231 pass, 2 skip, 0 fail, 1,007,789 `expect()` calls across 612 files (115.62 s) |
| static | `biome check` (via `bun run verify`) | 0 | Checked 1,432 files in 1,048 ms, 0 errors, 25 pre-existing warnings |
| determinism | `bun run gate:determinism` (via `bun run verify`) | 0 | All creature GLBs and 5 prop regeneration digests byte-identical |
| static | `bun run build` | 0 | Vite production build passed (415 ms) |
| visual | `bun run test:ui:pr` | 0 | `RESULT pass 12/12`, 1,029 a11y pairs, 0 failures |

> Full verification gate executed: `bun run verify && bun run build && bun run test:ui:pr` (exit `0`, wall time `7m35s`).

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-5 | CSS/layout assertions confirm `.live-modal[data-status="fighting"]` sits in the bottom controls lane (not top-right over `.hud-rail`) with ≥44 px `Back to ranch` target and ≥11 px type across `1280×800`, `393×852`, and `852×393`. | Screenshots + Playwright `getBoundingClientRect()` and computed `fontSize` tables below (after `b6433d64` pill padding fix) | verified |
| AC-7 | `spar-probe.ts` collision/touch lists and `arena-evidence.test.ts` cover the Live fighting bar; `bun run verify && bun run build && bun run test:ui:pr` pass; proposed `conductor/tech-stack.md` update provided for primary doc-sync; no module exceeds 16 KB; `git diff --stat main..HEAD` leaves `packages/sim`, `packages/voxel`, and `apps/server` untouched. | `scripts/ui-regression/spar-probe.ts`, `scripts/ui-regression/arena-evidence.test.ts`, full gate exit `0`, proposed replacement text below | verified |

## Visual Evidence & Layout Measurements

Rendered via Playwright Chromium against an in-process HTTP server serving the production `apps/client/dist` stylesheets and bundled fonts (`Gloock 400`, `Karla 500 800`), mounting the exact class hierarchy from `createBattleHud` (`"Live spar"` context), docked `.hud-rail`, and `createLivePanel` (`data-status="fighting"`) inside `#app.app-in-arena`.

### Screenshot Paths (gitignored under `.conductor/evidence/`)

- Desktop (`1280×800`): `.conductor/evidence/20261229-live-pvp-presentation-parity/phase-3-live-desktop-1280x800.png`
- Phone portrait (`393×852`): `.conductor/evidence/20261229-live-pvp-presentation-parity/phase-3-live-phone-portrait-393x852.png`
- Phone landscape (`852×393`): `.conductor/evidence/20261229-live-pvp-presentation-parity/phase-3-live-phone-landscape-852x393.png`
- Raw measurements JSON: `.conductor/evidence/20261229-live-pvp-presentation-parity/phase-3-measurements.json`

### Desktop — `1280×800`

| Selector | left | top | right | bottom | width | height |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `.live-modal[data-status="fighting"] .live-box` | 1043.5 | 744 | 1264 | 790 | 220.5 | 46 |
| `.live-modal[data-status="fighting"] .live-match-controls .live-ghost` | 1044.5 | 745 | 1175.9 | 789 | 131.4 | 44 |
| `.live-modal[data-status="fighting"] .live-status` | 1185.9 | 759 | 1249 | 775 | 63.1 | 15.9 |
| `.hud-rail` | 0 | 0 | 44 | 44 | 44 | 44 |
| `.hud-rail > .settings-chip` | 0 | 0 | 44 | 44 | 44 | 44 |
| `.battle-plate-left` (owned) | 50 | 53.5 | 593.8 | 116.5 | 543.8 | 63 |
| `.battle-plate-right` (rival) | 686.2 | 53.5 | 1230 | 116.5 | 543.8 | 63 |
| `.battle-hud-vs` | 612 | 44 | 668 | 100 | 56 | 56 |
| `.battle-hud-lower` | 346 | 691 | 934 | 736 | 588 | 45 |

- `arenaLayoutViolations`: `[]`
- `fontViolations` (< 11 px): `[]` (`live-status` 11 px, `live-ghost` 11 px, `battle-hud-context` 11 px, `battle-hud-name` 20 px, `battle-hp-num`/`max` 11 px, `battle-hud-range-label` 11 px, `battle-hud-lower-tab`/`line` 11 px)
- `overflow`: `false`; `consoleErrors`: `0`; `failedRequests`: `0`

### Phone Portrait — `393×852`

| Selector | left | top | right | bottom | width | height |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `.live-modal[data-status="fighting"] .live-box` | 164.5 | 796 | 385 | 842 | 220.5 | 46 |
| `.live-modal[data-status="fighting"] .live-match-controls .live-ghost` | 165.5 | 797 | 296.9 | 841 | 131.4 | 44 |
| `.live-modal[data-status="fighting"] .live-status` | 306.9 | 811 | 370 | 827 | 63.1 | 15.9 |
| `.hud-rail` | 0 | 0 | 44 | 44 | 44 | 44 |
| `.hud-rail > .settings-chip` | 0 | 0 | 44 | 44 | 44 | 44 |
| `.battle-plate-left` (owned) | 12 | 112 | 170.5 | 172.1 | 158.5 | 60.1 |
| `.battle-plate-right` (rival) | 222.5 | 112 | 381 | 172.1 | 158.5 | 60.1 |
| `.battle-hud-vs` | 176.5 | 122 | 216.5 | 162 | 40 | 40 |
| `.battle-hud-lower` | 2.5 | 749 | 390.5 | 788 | 388 | 39 |

- `arenaLayoutViolations`: `[]`
- `fontViolations` (< 11 px): `[]` (`battle-hud-name` 14 px, all other HUD/Live labels 11 px)
- `overflow`: `false`; `consoleErrors`: `0`; `failedRequests`: `0`

### Phone Landscape — `852×393`

| Selector | left | top | right | bottom | width | height |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `.live-modal[data-status="fighting"] .live-box` | 615.5 | 337 | 836 | 383 | 220.5 | 46 |
| `.live-modal[data-status="fighting"] .live-match-controls .live-ghost` | 616.5 | 338 | 747.9 | 382 | 131.4 | 44 |
| `.live-modal[data-status="fighting"] .live-status` | 757.9 | 352.8 | 821 | 367.1 | 63.1 | 14.3 |
| `.hud-rail` | 0 | 0 | 44 | 44 | 44 | 44 |
| `.hud-rail > .settings-chip` | 0 | 0 | 44 | 44 | 44 | 44 |
| `.battle-plate-left` (owned) | 14 | 61.5 | 379.8 | 124.5 | 365.8 | 63 |
| `.battle-plate-right` (rival) | 472.2 | 61.5 | 838 | 124.5 | 365.8 | 63 |
| `.battle-hud-vs` | 398 | 52 | 454 | 108 | 56 | 56 |
| `.battle-hud-lower` | 132 | 284 | 720 | 329 | 588 | 45 |

- `arenaLayoutViolations`: `[]`
- `fontViolations` (< 11 px): `[]` (`battle-hud-name` 20 px, all other HUD/Live labels 11 px)
- `overflow`: `false`; `consoleErrors`: `0`; `failedRequests`: `0`

## Proposed `conductor/tech-stack.md` Doc-Sync Wording

Per task ownership, `conductor/tech-stack.md` was **not** edited directly. Replace the existing `Cloud/Live client:` bullet with:

```markdown
- **Cloud/Live client:** `cloud/` handles identity, save sync, leaderboards,
  ghosts, pending import, and status; `live/` holds the opt-in Live PvP v2
  protocol/transport/panel/presentation layer behind `VITE_API_ORIGIN` plus
  `VITE_ENABLE_LIVE_PVP` (decoding `start` casting frames, buffering pre-start
  snapshots, mapping `no_save`/`invalid_save`/`duplicate_code` to coach copy
  with retry unlock, and achieving Spar/Cup presentation parity via pure
  `step-adapter.ts` `FightStream`-diff synthesis, a dedicated
  `.live-arena-overlay` mounting `BattleHud` (`"Live spar"` context,
  bidirectional `streamGapMm` rangefinder, verdict stamp), docked/restored
  `.hud-rail` controls, elemental `staging.applyStep` FX + optional
  `audio.playStepCue`, and a compact bottom-lane fighting bar guarded by
  `scripts/ui-regression/spar-probe.ts`).
```

## Deviations

- **`apps/client/src/live/live-arena.css` (`b6433d64`, 1 line):** Visual inspection of the initial Playwright captures caught reversed horizontal padding on `.live-modal[data-status="fighting"] .live-box` (`padding: 0 0 0 14px` vs actual DOM order where `Back to ranch` renders on the left and `• Fight live.` renders on the right, clipping `Fight live.` against the pill's rounded right border with 15 px wasted gap on the left). Changed to `padding: 0 14px 0 0;` and recaptured all 3 viewports; `Back to ranch` now sits flush inside the left pill curve and `Fight live.` has 14 px right padding.

## Notes

- **Raw byte sizes (16,384 B cap):**
  - `scripts/ui-regression/spar-probe.ts`: `11,258 B`
  - `apps/client/src/live/live-arena.css`: `3,444 B`
  - `apps/client/src/live/live.css`: `11,149 B` (unchanged in Phase 3)
- **Frozen boundaries:** `git diff --stat main..HEAD -- packages/sim packages/voxel apps/server` returned empty output. `SAVE_VERSION = 27` and `LIVE_PROTOCOL_VERSION = 2` are untouched.
- **Note on DOM plate class names:** `createBattleHud` renders `.battle-plate-left` (owned) and `.battle-plate-right` (rival) rather than `.battle-plate-owned`/`.battle-plate-rival`; both real selectors were measured and verified disjoint across all 3 viewports.
- **Pre-existing observation (out of scope):** On `393×852` phone portrait, `.battle-hud-lower` renders at `left: 2.5, right: 390.5` (388 px wide instead of 369 px because of shared padding/box-sizing in `battle-hud.css`/`arena-hud-lanes.css`), with zero overlap against the fighting bar (`top: 796`) and zero horizontal scroll overflow.
- **Note on capture script:** `.conductor/evidence/20261229-live-pvp-presentation-parity/capture.ts` is gitignored alongside the screenshots, keeping the repository working tree clean.
- **Doc sync handoff:** Primary agent to apply the proposed `Cloud/Live client:` replacement text to `conductor/tech-stack.md`.

## Primary verification

- **Full phase gate:** `bun run verify && bun run build && bun run test:ui:pr` — exit `0` (`bun check` 0 errors across 2,231 files, full parallel test suite, Biome 0 errors / 25 pre-existing warnings, voxel determinism gate OK, Vite build 419 ms / 455 ms, UI regression PR tier `12/12` pass, `1,031` a11y pairs).
- **Deviation accepted:** `apps/client/src/live/live-arena.css` 1-line fix (`padding: 0 14px 0 0;`) correcting reversed pill padding discovered during Playwright visual verification across all three viewports.
- **Visual inspection:** Primary agent directly inspected all 3 captured screenshots (`1280×800`, `393×852`, `852×393`) — zero overlaps, clean left-aligned `BACK TO RANCH` and right-padded `Fight live.` pill, readable plates and `APEX FEED`.
- **Frozen boundaries:** `git diff --stat main..HEAD -- packages/sim packages/voxel apps/server` is empty.
- **Squashed checkpoint:** `20ce9763`
- **Result:** `verified`
