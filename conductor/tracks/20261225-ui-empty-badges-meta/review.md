# Review: Empty States, Badge Consistency & Technical Metadata Polish

- **Track:** `20261225-ui-empty-badges-meta`
- **Type:** `feature`
- **Branch:** `feat/20261225-ui-empty-badges-meta`
- **Range:** `95c609739a70364337295a73fb191f6dede8b84c..ab9e9223` (code tree checkpoint `b5160e6c`)
- **Date:** `2026-12-25T10:33:00Z`
- **Verdict:** `PASS WITH FINDINGS`

## Summary

Read-only review of both phase diffs (`7ba09197` and `b5160e6c`; volume strategy: **large**, 43 files, +648/-196 excluding `conductor/`), full affected source/CSS files, specs/guidelines, and rendered screenshots. Core primitives (`kit-badge`, `kit-empty`), metadata humanization (`humanizeId`, `moveDisplayName`, `speciesDisplayName`, `ghostPreviewLine`), zero static `kit-tab` compliance outside `mock/`, and the `ranch-probe.ts` selector update are clean and well-scoped. Zero Critical or High findings; 3 Medium and 1 Low objective in-scope findings are scheduled in Phase R1 under `review.strict: true`.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` (via `bun run verify`) | pass | Reused from `verification/integrated.md` (`b5160e6c`): `0` errors in `2,129` files across `6` projects |
| unit + module caps | `bun test --parallel --timeout 120000` (via `bun run verify`) | pass | Reused from `verification/integrated.md` (`b5160e6c`): `6003 pass`, `2 skip`, `0 fail` (`561` files) |
| lint + format | `biome check` (via `bun run verify`) | pass | Reused from `verification/integrated.md` (`b5160e6c`): `1353` files, `0` errors, `25` pre-existing warnings |
| determinism | `bun run gate:determinism` (via `bun run verify`) | pass | Reused from `verification/integrated.md` (`b5160e6c`): all GLBs + `5` props seed `42` byte-identical |
| build | `bun run build` | pass | Reused from `verification/integrated.md` (`b5160e6c`): built in `417ms` |
| visual | `bun run test:ui:smoke`, `mature`, `pr` + Playwright capture | pass | Reused from `verification/integrated.md` (`b5160e6c`): `smoke 3/3`, `mature 3/3`, `pr 12/12`, `15` screenshots, `74/74` AA contrast, `0` app errors/warnings |
| coverage | `none` | n/a | Not configured in `workflow.md` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `apps/client/src/ui/kit.ts`, `ui/kit.css`, `ui/kit.test.ts` | covered |
| FR-2 | P1.T2 | `board/panel.test.ts`, `board/ghost-section.test.ts`, `stable.test.ts`, visual captures (see F1, F3) | partial |
| FR-3 | P1.T2 | `ui/kit.test.ts` guard + TS audit (see F2) | partial |
| FR-4 | P1.T3 | `ui/labels.test.ts`, `board/copy.test.ts`, `graduation.test.ts` | covered |
| FR-5 | P1.T2, P1.T3 | `ui/kit.test.ts`, `graduation/copy-contract.test.ts`, `hud/plates.test.ts` | covered |
| FR-6 | P2.T1, P2.T2, P2.T3 | `verification/integrated.md` (`smoke`, `mature`, `pr`, `15` screenshots; Nursery not captured) | partial |
| NFR-1 | P1, P2 | `verification/phase-2.md` scope proof (`SAVE_VERSION=27`, `SIM_VERSION=4`) | covered |
| NFR-2 | P1, P2 | `module-size.test.ts`, `css-size.test.ts`, zero new raw hexes | covered |
| NFR-3 | P2.T2 | `verification/phase-2.md` (`15/15` `scrollWidth == clientWidth`, `74/74` AA contrast) | covered |
| NFR-4 | P2.T1 | `scripts/ui-regression/ranch-probe.ts:257` + `smoke`/`mature`/`pr` pass | covered |
| NFR-5 | P1, P2 | `verification/phase-1.md`, `phase-2.md`, `integrated.md` | covered |
| AC-1 | P1.T1 | `apps/client/src/ui/kit.test.ts` | covered |
| AC-2 | P1.T2 | `board/panel.test.ts`, `board/ghost-section.test.ts`, `stable.test.ts` (missing Hall + Nursery tests; F1 border) | partial |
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

- **F1 — Hall of Fame empty state loses dashed `kit-empty` border to `.hall-entry`**
  - **File:** `apps/client/src/graduation-ceremony.css:224`
  - **What:** `.hall-entry` (`border: 1px solid var(--espresso-line-soft);` at line 174, specificity 0,1,0) loads after `ui/kit.css` and overrides `.kit-empty`'s dashed border because `border-style: dashed;` was removed from `.hall-entry.is-empty`. Confirmed visually in `hall-desktop.png`.
  - **Why:** Breaks visual consistency of `.kit-empty` across migrated empty states and regresses the prior dashed empty-row border on Champions and Scalps.
  - **Fix:** Restore `border-style: dashed;` and add `border-radius: var(--radius-sm);` inside `.hall-entry.is-empty` at `apps/client/src/graduation-ceremony.css:224-229`.
  - **Requirement:** FR-2, AC-2
  - **Test gap:** Add a CSS assertion verifying `.hall-entry.is-empty` keeps `border-style: dashed`.

- **F2 — `.nursery-trait` border-color/background/color overrides lose CSS specificity to `.kit-badge.is-outline`**
  - **File:** `apps/client/src/nursery.css:178`
  - **What:** Nursery trait/affinity pills emit `.kit-badge.is-outline.nursery-trait`, so `.kit-badge.is-outline` (0,2,0) overrides `.nursery-trait` (0,1,0) `border-color`, `background`, and `color`.
  - **Why:** The muted wash/line-soft/mist trait styling edited in Phase 1 is dead CSS; pills render with transparent gold-outline styling instead.
  - **Fix:** Raise the selector to `.kit-badge.is-outline.nursery-trait` (0,3,0) at `apps/client/src/nursery.css:178` so the muted trait styling applies (affinity pill's inline `style.color` continues to win cleanly).
  - **Requirement:** FR-3
  - **Test gap:** Add a CSS assertion verifying `.kit-badge.is-outline.nursery-trait` specificity/rules (and note Nursery was not in Phase 2's screenshot set).

- **F3 — Missing unit tests for Hall (Champions + Scalps) and Nursery `.kit-empty` transitions**
  - **File:** `apps/client/src/graduation/hall.ts:112`
  - **What:** AC-2 explicitly requires unit tests verifying empty and populated transitions for Hall (Champions + Scalps) and Nursery placeholder alongside Boards, Ghosts, and Stable.
  - **Why:** Leaves 3 of the 6 migrated empty states without direct behavioral unit tests.
  - **Fix:** Add unit tests exercising `renderHall()` (0 vs >=1 champions, 0 vs >=1 scalps, plus gold `.kit-badge.hall-entry-side` on scalped rows) and `buildPreviewContent()` (`null` preview vs populated preview) to assert `.kit-empty` rendering and replacement.
  - **Requirement:** AC-2
  - **Test gap:** Direct unit tests for `renderHall()` and `buildPreviewContent()` transitions.

### Low

- **F4 — Top-bar `phase-tab` selector still keys on `:not(.is-outline)` instead of `.is-gold`**
  - **File:** `apps/client/src/ranch-topbar.css:231`
  - **What:** `hud/plates-score.ts:140` sets `phase-tab kit-badge is-gold score-phase` on Cup day, while `ranch-topbar.css:231` still selects `.day-sub .phase-tab:not(.is-outline)`.
  - **Why:** Leaves implicit coupling to the old `kit-tab` tone convention without documenting why `--espresso-gold` is used instead of `--espresso-gold-bright`.
  - **Fix:** Update selector to `.day-sub .phase-tab.is-gold` with a brief comment keeping `var(--espresso-gold)` for top-bar sky legibility.
  - **Requirement:** none
  - **Test gap:** none

## Overrides

- none

## Plan compliance

Both phases (Phase 1 @ `7ba09197`, Phase 2 @ `b5160e6c`) have `Result: verified`, `Checkpoint`, and committed `Evidence`. Every `[x]` task is implemented. Accepted 2-line deviation in `apps/client/src/creature-detail.ts` is documented in `verification/phase-1.md` and `integrated.md`. `scripts/ui-regression/ranch-probe.ts:257` uses an exact selector. Strict mode (`review.strict: true`) requires fixing F1–F4 in Phase R1 before opening the PR.

## Out of scope

- `apps/client/src/save-transfer.ts:70` (`getSpecies(creature.speciesId)?.displayName ?? creature.speciesId`) — outside Phase 1 `Touches`.
- `apps/client/src/starter.ts:21` (`getMove(id)?.displayName ?? id`) — outside Phase 1 `Touches`.
- Pre-existing `RETIRE_PAST` / `RETIRE_VERB` wording in `apps/client/src/graduation/copy.ts` — unchanged by this diff.
- Pre-existing visual notes logged in `verification/phase-2.md` (footer button trailing space, `COLLECTION` tab wrap at 393px, top-bar chips over bright sunset sky backdrop).

## Debt

- none (all 4 in-scope findings F1–F4 scheduled for Phase R1 under strict review policy).

## Doc sync

`pending` — will be updated after Phase R1 delta review.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 3 | 1 | 0 |
