# Phase 2 Verification — Visual Evidence, UI Regression Verification, and Scope Proof

- **Track:** `20261225-ui-empty-badges-meta` (`RM-21`)
- **Phase:** 2 — Visual evidence, UI regression verification, and scope proof
- **Date:** 2026-12-25
- **Branch:** `feat/20261225-ui-empty-badges-meta`
- **Base commit:** `a147bb4f200b6546194de5ab521a0bb1c969bd4d`
- **Head commit:** `9801f11d` (before evidence commit)
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| visual / regression (smoke) | `bun run test:ui:smoke` | 0 | `starter-ranch/desktop` (12.0s), `spar-arena/phone-portrait` (34.3s), `ranch-accordion/phone-portrait` (65.8s); `a11y 3 cells, 162 pairs`; `RESULT pass 3/3` |
| visual / regression (mature) | `bun run test:ui:mature` | 0 | `mature-ranch/phone-portrait` (120.9s), `mature-ranch/desktop` (163.2s), `mature-ranch/phone-landscape` (109.7s); `a11y 3 cells, 187 pairs`; `RESULT pass 3/3` |
| visual / regression (PR) | `bun run test:ui:pr` | 0 | 12/12 cells pass across `starter-ranch`, `ranch-accordion`, `modal-focus`, and `spar-arena` at `1440×900`, `393×852`, `852×393`; `a11y 12 cells, 1038 pairs`; `RESULT pass 12/12` |
| visual capture | `bun .conductor/evidence/20261225-ui-empty-badges-meta/capture.ts` (against temp `VITE_API_ORIGIN=http://127.0.0.1:19999` build via `bun run --filter @apex/client build -- --outDir ...`, removed after capture) | 0 | 15 screenshots captured across 3 viewports × 5 surfaces; `0` console errors, `0` app warnings (`4` SwiftShader WebGL `ReadPixels` driver warnings on desktop only), `0` horizontal overflows, `74/74` contrast samples pass WCAG AA |
| static + unit + lint + determinism + build | `bun run verify && bun run build` | 0 | `bun check`: 0 errors in 2,129 files across 6 projects (661.55ms); `bun test --parallel`: 6,003 pass, 2 skip, 0 fail across 561 files (83.51s); `biome check`: 1,353 files checked, 0 errors, 25 pre-existing warnings; `gate:determinism`: all creature GLBs + 5 props seed 42 byte-identical; `vite build`: built in 449ms |

## Commits

- `9801f11d` — `fix(ui-regression): match migrated kit-badge stage pill in ranch probe` (P2.T1)

## UI Regression Selector Alignment & Tier Results

- **Audit of `scripts/`** for migrated selectors (`kit-tab`, `is-stage`, `board-ghost-badge`, `graduation-perk`, `nursery-trait`, `cup-you-tag`, `hall-entry`, `board-empty`, `stable-empty`, `nursery-preview-empty`, `score-phase`, `phase-tab`) returned exactly one code reference: `scripts/ui-regression/ranch-probe.ts:257`. (`scripts/ui-regression/README.md:218` only mentions `.kit-tab` in prose.)
- **Update (`9801f11d`):** replaced `one(".kit-tab.is-stage")` with `one(".pet-folio .creature-chips > .kit-badge:not(.creature-form)")` to precisely target the migrated stage badge in `apps/client/src/hud/plates-creature.ts:111-116` and `apps/client/src/hud/update.ts:188` without matching `.creature-form` or modal badges. File size: **9,484 bytes** (cap: 16,384 bytes).
- **Tier coverage & results:**
  - `smoke` (`3/3` pass, `162` a11y pairs): `starter-ranch/desktop`, `ranch-accordion/phone-portrait`, `spar-arena/phone-portrait`.
  - `mature` (`3/3` pass, `187` a11y pairs): `mature-ranch` across `desktop`, `phone-portrait`, and `phone-landscape` — directly exercises the updated `ranch-probe.ts` stage selector, Stable empty/populated transitions, Lineage plate, and Hall of Fame.
  - `pr` (`12/12` pass, `1,038` a11y pairs): `starter-ranch`, `ranch-accordion`, `modal-focus`, and `spar-arena` across all 3 viewports.

## Visual Evidence

All screenshots were captured in-process via Playwright against the built client (`scripts/ui-regression/fixtures/mature-ranch-v27.json` seeded cleanly per viewport context: day 56, `juvenile`, `phase: "cup"`, `stable: 0`, `hall: 0`, `bosses: 2`). Leaderboards & Ghost rivals surfaces used a temporary `VITE_API_ORIGIN=http://127.0.0.1:19999` Vite build (deleted immediately after capture) with `page.route` mocking empty and populated API payloads — zero app code modified.

| Viewport | Surface | Path | `scrollWidth` / `clientWidth` | Console Errors / App Warnings | Visual & DOM Notes |
| --- | --- | --- | --- | --- | --- |
| `1440×900` | Ranch HUD (folio open) | `.conductor/evidence/20261225-ui-empty-badges-meta/ranch-desktop.png` | `1440 / 1440` | `0 / 0` (4 SwiftShader driver warnings) | `stage=Juvenile`, `form=Steady · ATK +0`, `phase=Cup day` (`phase-tab kit-badge is-gold score-phase`); clean alignment & readable folio |
| `1440×900` | Stable (empty) | `.conductor/evidence/20261225-ui-empty-badges-meta/stable-empty-desktop.png` | `1440 / 1440` | `0 / 0` (4 SwiftShader driver warnings) | `WAITING PETS` (`kit-badge.is-accent`) + `STABLE OPEN / No pets in the stable yet. / Every extra partner waits here until you bring it forward.` (`kit-empty`); crisp dashed frame, zero clipping |
| `1440×900` | Hall of Fame | `.conductor/evidence/20261225-ui-empty-badges-meta/hall-desktop.png` | `1440 / 1440` | `0 / 0` (4 SwiftShader driver warnings) | Champions `kit-empty` (`HALL OF FAME / No retired champions yet.`) + 2 populated Scalps wearing gold `SCALPED` (`kit-badge.is-gold`) pills |
| `1440×900` | Boards & Ghosts (empty) | `.conductor/evidence/20261225-ui-empty-badges-meta/boards-empty-desktop.png` | `1440 / 1440` | `0 / 0` (4 SwiftShader driver warnings) | Interactive category tabs stay on `kit-tab`; both `OPEN BOARD` and `QUIET BRACKET` render `kit-empty` cleanly |
| `1440×900` | Boards & Ghosts (populated) | `.conductor/evidence/20261225-ui-empty-badges-meta/boards-populated-desktop.png` | `1440 / 1440` | `0 / 0` (4 SwiftShader driver warnings) | `GHOST` (`kit-badge.is-outline`); row 0 renders `Ember Drake · Day 56 · Round 3 · Moves: Strike, Spark, Flare Dart, Solar Surge` (unknown future `solar_surge` humanized cleanly, zero underscores); row 1 renders calm version-neutral copy `Recorded on another version — kept for the board, not for bouts.` |
| `393×852` | Ranch HUD (folio open) | `.conductor/evidence/20261225-ui-empty-badges-meta/ranch-portrait.png` | `393 / 393` | `0 / 0` | `JUVENILE · STEADY · ATK +0` fits cleanly on one line; zero overflow |
| `393×852` | Stable (empty) | `.conductor/evidence/20261225-ui-empty-badges-meta/stable-empty-portrait.png` | `393 / 393` | `0 / 0` | Clean stacked Espresso sheet header with `WAITING PETS` badge and readable dashed `kit-empty` block |
| `393×852` | Hall of Fame | `.conductor/evidence/20261225-ui-empty-badges-meta/hall-portrait.png` | `393 / 393` | `0 / 0` | Champions `kit-empty` wraps cleanly; `SCALPED` gold badges tuck neatly under wrapped boss labels |
| `393×852` | Boards & Ghosts (empty) | `.conductor/evidence/20261225-ui-empty-badges-meta/boards-empty-portrait.png` | `393 / 393` | `0 / 0` | Both `OPEN BOARD` and `QUIET BRACKET` `kit-empty` cards wrap comfortably with clear margins |
| `393×852` | Boards & Ghosts (populated) | `.conductor/evidence/20261225-ui-empty-badges-meta/boards-populated-portrait.png` | `393 / 393` | `0 / 0` | Humanized moves line wraps across 2 lines beside `FIGHT GHOST` with zero clipping or overflow |
| `852×393` | Ranch HUD (folio open) | `.conductor/evidence/20261225-ui-empty-badges-meta/ranch-landscape.png` | `852 / 852` | `0 / 0` | Folio scrollable vertically; `JUVENILE · STEADY · ATK +0` legible, no horizontal scroll |
| `852×393` | Stable (empty) | `.conductor/evidence/20261225-ui-empty-badges-meta/stable-empty-landscape.png` | `852 / 852` | `0 / 0` | Fits completely in 393px height with generous breathing room |
| `852×393` | Hall of Fame | `.conductor/evidence/20261225-ui-empty-badges-meta/hall-landscape.png` | `852 / 852` | `0 / 0` | Champions `kit-empty` visible; `Scalps` scrolls cleanly inside the sheet under pinned footer |
| `852×393` | Boards & Ghosts (empty) | `.conductor/evidence/20261225-ui-empty-badges-meta/boards-empty-landscape.png` | `852 / 852` | `0 / 0` | Sheet body scrolls cleanly within pinned header/footer; zero horizontal overflow |
| `852×393` | Boards & Ghosts (populated) | `.conductor/evidence/20261225-ui-empty-badges-meta/boards-populated-landscape.png` | `852 / 852` | `0 / 0` | Header and footer stay pinned while rows and Ghost rivals scroll inside `.board-body` |

**Console note:** All `20` total warning events reported across the 5 desktop captures are the same single desktop WebGL context emitting 4 SwiftShader driver messages (`GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels`). Portrait and landscape recorded `0` errors and `0` warnings. App errors across all 15 captures: **0**. App warnings across all 15 captures: **0**.

**Pre-existing minor visual notes (out of Phase 2 scope, logged for awareness):**
- In `ranch-desktop.png`, `ranch-portrait.png`, and `ranch-landscape.png`, the top-center `CUP DAY` pill and top-right `SPAR` / `ENTER CUP` chips sit over the bright sunset sky backdrop (the DOM contrast probe below evaluates against the `#18110c` Espresso base fallback, while live sky pixels behind translucent chips vary by time of day).
- In `boards-empty-portrait.png` and `boards-populated-desktop.png`, the focused `BACK TO THE RANCH` footer button shows slightly extra trailing space on its right inside its border.
- On `393×852` Boards, the `COLLECTION` interactive tab wraps to a second centered row inside the tab pill bar (fully clickable and clean).

## Contrast Audit

Measured in-page via `scripts/ui-regression/contrast.ts` (`AA_BODY = 4.5:1`). All **74/74** unique visible element samples across all 3 viewports passed.

| Element / Selector | Sample Text | Foreground | Effective Background | Ratio | WCAG AA (>= 4.5:1) |
| --- | --- | --- | --- | --- | --- |
| `.phase-tab.kit-badge.is-gold.score-phase` | `Cup day` | `rgb(236, 196, 136)` | `rgb(24, 17, 12)` | `11.40:1` | pass |
| `.kit-badge` | `Juvenile` | `rgb(169, 181, 142)` | `rgb(24, 17, 12)` | `8.62:1` | pass |
| `.kit-badge.is-outline.creature-form` | `Steady · ATK +0` | `rgb(169, 181, 142)` | `rgb(24, 17, 12)` | `8.62:1` | pass |
| `.kit-badge.is-accent` | `Waiting pets` | `rgb(12, 8, 6)` | `rgb(236, 196, 136)` | `12.17:1` | pass |
| `.kit-badge.is-gold.hall-entry-side` | `Scalped` | `rgb(255, 223, 166)` | `rgb(24, 17, 12)` | `14.55:1` | pass |
| `.kit-badge.is-outline.board-ghost-badge` | `Ghost` | `rgb(236, 196, 136)` | `rgb(24, 17, 12)` | `11.40:1` | pass |
| `.kit-empty-eyebrow` | `Stable open` / `Hall of Fame` / `Open board` / `Quiet bracket` | `rgb(236, 196, 136)` | `rgb(24, 17, 12)` | `11.40:1` | pass |
| `.kit-empty-message` | `No pets in the stable yet.` / `No retired champions yet.` / `Nobody is on this board yet.` / `No ghost rivals on the board yet.` | `rgb(205, 192, 174)` | `rgb(24, 17, 12)` | `10.45:1` | pass |
| `.kit-empty-hint` | Warm next-step hints | `rgb(165, 151, 134)` | `rgb(24, 17, 12)` | `6.56:1` | pass |

## Final Invariants & Scope Proof

- **`SAVE_VERSION`:** `27` (`packages/sim/src/save/schema.ts:5`) — unchanged.
- **`SIM_VERSION`:** `4` (`packages/sim/src/cup/ghost.ts:46`) — unchanged.
- **Raw hex check:** `git diff 95c609739a70364337295a73fb191f6dede8b84c..HEAD -- 'apps/client/src/**' ':!apps/client/src/ui/tokens.css'` filtered for added `#[0-9a-fA-F]{3,8}` literals returned **0 matches**.
- **Module-size caps:** all `module-size.test.ts` and `css-size.test.ts` checks pass inside `bun run verify`; `scripts/ui-regression/ranch-probe.ts` is `9,484` bytes (`<= 16,384`).
- **Changed files vs `main` (`95c609739a70364337295a73fb191f6dede8b84c`):**
  - Implementation (`7ba09197`): strictly `apps/client/src/**` (42 files) + `conductor/tracks/20261225-ui-empty-badges-meta/verification/phase-1.md`.
  - Phase 2 (`9801f11d` + evidence commit): strictly `scripts/ui-regression/ranch-probe.ts` + `conductor/tracks/20261225-ui-empty-badges-meta/verification/phase-2.md`.
  - Track scaffolding commits (`17cd1ba6`, `8db626ec`, `576d2554`, `a147bb4f`): `conductor/roadmap.md`, `conductor/tracks.md`, and `conductor/tracks/20261225-ui-empty-badges-meta/{index,metadata,plan,spec}`.
  - Zero changes in `packages/sim`, `packages/voxel`, `apps/server`, `artifacts/`, or dependency manifests/lockfiles.
- **Untracked / evidence hygiene:** `.conductor/evidence/20261225-ui-empty-badges-meta/` is gitignored; temporary `dist-api/` build folder was removed after screenshot capture.

## Acceptance Criteria & NFR Confirmation

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-6 | `bun run verify && bun run build`, `bun run test:ui:smoke`, and relevant PR UI regression tier exit 0; `1440×900`, `393×852`, and `852×393` screenshots exist with clean console, contrast, and `scrollWidth == clientWidth`; scope proof shows client/UI-regression/docs/evidence paths only. | `smoke` 3/3, `mature` 3/3, `pr` 12/12, `verify && build` exit 0, 15 screenshots + `report.json` under `.conductor/evidence/20261225-ui-empty-badges-meta/`, 74/74 contrast pass, 0 app errors/warnings, exact `scrollWidth == clientWidth` on all 15 captures. | pass |
| NFR-1 | Zero changes to `packages/sim`, `packages/voxel`, `apps/server`, `artifacts/`, `SAVE_VERSION` (27), `SIM_VERSION` (4), or dependency manifests. | Scope proof above; versions confirmed in source. | pass |
| NFR-2 | Module-size caps hold; zero raw hex colors added outside `apps/client/src/ui/tokens.css`. | `bun run verify` passes all size suites; `ranch-probe.ts` = 9,484 B; 0 new hexes outside `tokens.css`. | pass |
| NFR-3 | UX Principle 8 passes at `393×852` and `852×393` and rendered WCAG AA contrast passes. | `smoke`/`mature`/`pr` mobile cells pass (`1,387` total a11y pairs across tiers) + 10/10 mobile captures with exact `scrollWidth == clientWidth`, 0 console errors/warnings, 74/74 contrast samples pass. | pass |
| NFR-4 | No behavioral regressions in interactive tabs, focus management, or existing UI regression checks. | Only `ranch-probe.ts:257` updated to match migrated `kit-badge`; `modal-focus`, `ranch-accordion`, `starter-ranch`, `spar-arena`, and `mature-ranch` all pass. | pass |
| NFR-5 | Phase evidence records full audit inventory, exact commands, test counts, and screenshot paths. | `verification/phase-1.md` + `verification/phase-2.md` complete. | pass |

## Deviations

None in Phase 2. (Phase 1's accepted 2-line deviation in `apps/client/src/creature-detail.ts` remains recorded in `verification/phase-1.md`.)

## Notes

- All 15 visual evidence PNGs and `report.json` remain locally under `.conductor/evidence/20261225-ui-empty-badges-meta/` (gitignored).
- During the initial capture run, closing the Stable modal on portrait left the More drawer open over `.lineage-hall`; updating the capture script to close More cleanly before opening Lineage resolved it (no app bug).

## Primary verification

- **Squashed checkpoint:** `b5160e6c` (`b5160e6cf59f032ace8c988ad89a865a233c0ac5`)
- **Command:** `bun run verify && bun run build && bun run test:ui:smoke`
- **Exit code:** `0` (duration `2m45s`)
- **Results:**
  - `bun check --no-script`: `0` type errors in `2,129` files across `6` projects (`556.61ms`)
  - `bun test --parallel --timeout 120000`: `6003 pass`, `2 skip`, `0 fail` (`Ran 6005 tests across 561 files. [82.22s]`)
  - `biome check`: `Checked 1353 files in 897ms. No fixes applied.`
  - `bun run gate:determinism`: `5 props seed 42 regeneration digests match` (all creature GLBs byte-identical)
  - `vite build`: `built in 417ms`
  - `bun run test:ui:smoke`: `RESULT pass 3/3` (`a11y 3 cells, 162 pairs`: `starter-ranch/desktop` 11.9s, `spar-arena/phone-portrait` 30.3s, `ranch-accordion/phone-portrait` 68.8s)
- **Visual spot-check:** inspected `boards-populated-desktop.png`, `stable-empty-portrait.png`, and `hall-desktop.png` directly — Espresso Trailkeeper styling, `kit-badge` vs interactive `kit-tab` separation, `kit-empty` hierarchy, humanized ghost metadata (`Strike, Spark, Flare Dart, Solar Surge`), and `SCALPED` badges all render cleanly with zero clipping or overflow.
