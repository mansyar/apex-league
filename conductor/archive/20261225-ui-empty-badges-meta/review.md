# Review: Empty States, Badge Consistency & Technical Metadata Polish

- **Track:** `20261225-ui-empty-badges-meta`
- **Type:** `feature`
- **Branch:** `feat/20261225-ui-empty-badges-meta`
- **Range:** `95c609739a70364337295a73fb191f6dede8b84c..f37dd2ea` (code tree checkpoint `826392d7`)
- **Date:** `2026-12-25T10:40:30Z`
- **Verdict:** `PASS`

## Summary

Round 1 review (diffs `7ba09197` and `b5160e6c`; volume strategy: **large**, 43 files, +648/-196 excluding `conductor/`) found 0 Critical, 0 High, 3 Medium, and 1 Low objective in-scope findings (F1–F4). Phase R1 (`826392d7`) resolved all four findings cleanly and added 5 behavioral/CSS tests (`6008 pass / 2 skip / 0 fail`). Round 2 delta re-review confirmed F1–F4 are completely resolved with zero newly introduced defects; final verdict is **`PASS`**.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` (via `bun run verify`) | pass | `verification/phase-R1.md` (`826392d7`): `0` errors in `2,130` files across `6` projects |
| unit + module caps | `bun test --parallel --timeout 120000` (via `bun run verify`) | pass | `verification/phase-R1.md` (`826392d7`): `6008 pass`, `2 skip`, `0 fail` (`562` files) |
| lint + format | `biome check` (via `bun run verify`) | pass | `verification/phase-R1.md` (`826392d7`): `1354` files, `0` errors, `25` pre-existing warnings |
| determinism | `bun run gate:determinism` (via `bun run verify`) | pass | `verification/phase-R1.md` (`826392d7`): all GLBs + `5` props seed `42` byte-identical |
| build | `bun run build` | pass | `verification/phase-R1.md` (`826392d7`): built in `459ms` |
| visual | `bun run test:ui:smoke`, `mature`, `pr` + Playwright capture | pass | `verification/phase-2.md` (`b5160e6c`): `smoke 3/3`, `mature 3/3`, `pr 12/12`, `15` screenshots, `74/74` AA contrast, `0` app errors/warnings |
| coverage | `none` | n/a | Not configured in `workflow.md` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `apps/client/src/ui/kit.ts`, `ui/kit.css`, `ui/kit.test.ts` | covered |
| FR-2 | P1.T2, R1.T1, R1.T3 | `board/panel.test.ts`, `board/ghost-section.test.ts`, `stable.test.ts`, `graduation/empty-states.test.ts`, `ui/kit.test.ts` (F1 resolved) | covered |
| FR-3 | P1.T2, R1.T2, R1.T3 | `ui/kit.test.ts` guard + specificity assertion (F2 resolved) | covered |
| FR-4 | P1.T3 | `ui/labels.test.ts`, `board/copy.test.ts`, `graduation.test.ts` | covered |
| FR-5 | P1.T2, P1.T3 | `ui/kit.test.ts`, `graduation/copy-contract.test.ts`, `hud/plates.test.ts` | covered |
| FR-6 | P2.T1, P2.T2, P2.T3 | `verification/integrated.md` (`smoke`, `mature`, `pr`, `15` screenshots across `1440×900`, `393×852`, `852×393`) | covered |
| NFR-1 | P1, P2 | `verification/phase-2.md` scope proof (`SAVE_VERSION=27`, `SIM_VERSION=4`) | covered |
| NFR-2 | P1, P2 | `module-size.test.ts`, `css-size.test.ts`, zero new raw hexes | covered |
| NFR-3 | P2.T2 | `verification/phase-2.md` (`15/15` `scrollWidth == clientWidth`, `74/74` AA contrast) | covered |
| NFR-4 | P2.T1 | `scripts/ui-regression/ranch-probe.ts:257` + `smoke`/`mature`/`pr` pass | covered |
| NFR-5 | P1, P2, R1 | `verification/phase-1.md`, `phase-2.md`, `phase-R1.md`, `integrated.md` | covered |
| AC-1 | P1.T1 | `apps/client/src/ui/kit.test.ts` | covered |
| AC-2 | P1.T2, R1.T1, R1.T3 | `board/panel.test.ts`, `board/ghost-section.test.ts`, `stable.test.ts`, `graduation/empty-states.test.ts`, `ui/kit.test.ts` | covered |
| AC-3 | P1.T2 | `apps/client/src/ui/kit.test.ts` guard + manual TS audit | covered |
| AC-4 | P1.T3 | `apps/client/src/ui/labels.test.ts`, `apps/client/src/board/copy.test.ts` | covered |
| AC-5 | P1.T2, P1.T3 | `ui/kit.test.ts`, `aria-label` checks, contrast audit | covered |
| AC-6 | P2.T1, P2.T2, P2.T3 | `verification/integrated.md` + `phase-2.md` | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- **F1 — Hall of Fame empty state loses dashed `kit-empty` border to `.hall-entry`** *(resolved in Phase R1 @ `826392d7`)*
  - **File:** `apps/client/src/graduation-ceremony.css:224`
  - **What:** `.hall-entry` (`border: 1px solid var(--espresso-line-soft);` at line 174, specificity 0,1,0) loads after `ui/kit.css` and overrides `.kit-empty`'s dashed border because `border-style: dashed;` was removed from `.hall-entry.is-empty`. Confirmed visually in `hall-desktop.png`.
  - **Fix applied:** Restored `border-style: dashed;` and added `border-radius: var(--radius-sm);` inside `.hall-entry.is-empty`. Verified by CSS guard in `apps/client/src/ui/kit.test.ts`.
  - **Requirement:** FR-2, AC-2

- **F2 — `.nursery-trait` border-color/background/color overrides lose CSS specificity to `.kit-badge.is-outline`** *(resolved in Phase R1 @ `826392d7`)*
  - **File:** `apps/client/src/nursery.css:178`
  - **What:** Nursery trait/affinity pills emit `.kit-badge.is-outline.nursery-trait`, so `.kit-badge.is-outline` (0,2,0) overrode `.nursery-trait` (0,1,0) `border-color`, `background`, and `color`.
  - **Fix applied:** Raised selector to `.kit-badge.is-outline.nursery-trait` (0,3,0) so the muted trait styling applies while preserving affinity pill inline `style.color`. Verified by CSS guard in `apps/client/src/ui/kit.test.ts`.
  - **Requirement:** FR-3

- **F3 — Missing unit tests for Hall (Champions + Scalps) and Nursery `.kit-empty` transitions** *(resolved in Phase R1 @ `826392d7`)*
  - **File:** `apps/client/src/graduation/hall.ts:112`
  - **What:** AC-2 explicitly requires unit tests verifying empty and populated transitions for Hall (Champions + Scalps) and Nursery placeholder.
  - **Fix applied:** Added `apps/client/src/graduation/empty-states.test.ts` covering `renderHall()` empty/populated (Champions + Scalps + gold `.kit-badge.is-gold.hall-entry-side` `"Scalped"`) and `buildPreviewContent()` `null` vs populated (including `.kit-badge.is-outline.nursery-trait`), plus CSS assertions in `apps/client/src/ui/kit.test.ts`.
  - **Requirement:** AC-2

### Low

- **F4 — Top-bar `phase-tab` selector still keys on `:not(.is-outline)` instead of `.is-gold`** *(resolved in Phase R1 @ `826392d7`)*
  - **File:** `apps/client/src/ranch-topbar.css:231`
  - **What:** `hud/plates-score.ts:140` sets `phase-tab kit-badge is-gold score-phase` on Cup day, while `ranch-topbar.css:231` still selected `.day-sub .phase-tab:not(.is-outline)`.
  - **Fix applied:** Updated selector to `.day-sub .phase-tab.is-gold` with a brief comment explaining `var(--espresso-gold)` is retained for top-bar sky legibility.
  - **Requirement:** none

## Overrides

- none

## Plan compliance

All phases (Phase 1 @ `7ba09197`, Phase 2 @ `b5160e6c`, Phase R1 @ `826392d7`) have `Result: verified`, `Checkpoint`, and committed `Evidence`. Every `[x]` task is implemented. Accepted 2-line deviation in `apps/client/src/creature-detail.ts` is documented in `verification/phase-1.md` and `integrated.md`. `scripts/ui-regression/ranch-probe.ts:257` uses an exact selector. All 4 Round 1 findings (`F1`–`F4`) are resolved and confirmed in Round 2 delta re-review.

## Out of scope

- `apps/client/src/save-transfer.ts:70` (`getSpecies(creature.speciesId)?.displayName ?? creature.speciesId`) — outside Phase 1 `Touches`.
- `apps/client/src/starter.ts:21` (`getMove(id)?.displayName ?? id`) — outside Phase 1 `Touches`.
- Pre-existing `RETIRE_PAST` / `RETIRE_VERB` wording in `apps/client/src/graduation/copy.ts` — unchanged by this diff.
- Pre-existing visual notes logged in `verification/phase-2.md` (footer button trailing space, `COLLECTION` tab wrap at 393px, top-bar chips over bright sunset sky backdrop).

## Debt

- none (all 4 in-scope findings F1–F4 resolved in Phase R1).

## Doc sync

`none` — CSS specificity, test coverage, and selector cleanup only; no product, tech-stack, save-schema, or guideline contracts changed.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 3 | 1 | 0 |
| 2 | PASS | 0 | 0 | 0 | 0 | 4 |
