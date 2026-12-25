# Phase R1 Verification — Review Fixes

- **Track:** `20261225-ui-empty-badges-meta` (`RM-21`)
- **Phase:** `R1` — Review Fixes
- **Date:** `2026-12-25`
- **Branch:** `feat/20261225-ui-empty-badges-meta`
- **Base commit:** `35e80abec7cf7e2e483ed3803f74d81a8c0b44f8`
- **Head commit:** `d0fb522c` (before evidence commit)
- **Result:** `verified`

## Findings Resolved

| Finding | File:Line | Change | Test Covering It |
| --- | --- | --- | --- |
| F1 | `apps/client/src/graduation-ceremony.css:224` | Restored `border-style: dashed;` and added `border-radius: var(--radius-sm);` inside `.hall-entry.is-empty` so Hall of Fame empty states keep the dashed `.kit-empty` frame over `.hall-entry`'s solid border. | `apps/client/src/ui/kit.test.ts` (`surface overrides keep .kit-empty dashed frame and .kit-badge specificity`) |
| F2 | `apps/client/src/nursery.css:178` | Raised `.nursery-trait` selector to `.kit-badge.is-outline.nursery-trait` (specificity 0,3,0) so muted `border-color`, `background`, and `color` overrides win over `.kit-badge.is-outline` (0,2,0). No other CSS file references `.nursery-trait`. | `apps/client/src/ui/kit.test.ts` (`surface overrides keep .kit-empty dashed frame and .kit-badge specificity`) |
| F3 | `apps/client/src/graduation/empty-states.test.ts:1` | Added lightweight DOM unit tests covering `renderHall()` empty (0 champions, 0 scalps) and populated (>=1 champion, >=1 scalp, gold `.kit-badge.is-gold.hall-entry-side` `"Scalped"`) transitions plus `buildPreviewContent()` `null` vs populated preview (including `.kit-badge.is-outline.nursery-trait`), plus CSS assertions in `apps/client/src/ui/kit.test.ts` pinning F1 and F2. | `apps/client/src/graduation/empty-states.test.ts`, `apps/client/src/ui/kit.test.ts` |
| F4 | `apps/client/src/ranch-topbar.css:231` | Replaced `.day-sub .phase-tab:not(.is-outline)` with `.day-sub .phase-tab.is-gold` and added a brief comment noting `var(--espresso-gold)` is retained over `var(--espresso-gold-bright)` for top-bar sky legibility. | n/a (selector cleanup; covered by `bun run verify && bun run build`) |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static + unit + lint + determinism + build | `bun run verify && bun run build` | 0 | `bun check`: `No type errors in 2,130 files across 6 projects [617.77ms]`; `bun test --parallel --timeout 120000`: `6008 pass`, `2 skip`, `0 fail` (`Ran 6010 tests across 562 files. [82.17s]`); `biome check`: `Checked 1354 files in 863ms. No fixes applied. Found 25 warnings.` (0 errors, 25 pre-existing warnings); `bun run gate:determinism`: all creature GLBs + `5 props seed 42 regeneration digests match (tuft tris 100, bush tris 462, broadleafTree tris 1264, rock tris 52, foodPile tris 232)`; `bun run build`: `@apex/client build: ✓ built in 385ms` |

## Commits

- `d0fb522c` — `fix(ui): resolve Phase R1 review findings for empty states, badges, and top-bar phase selector` (R1.T1–R1.T4)

## Notes & Deviations

- First run of `bun run verify && bun run build` failed only on Biome formatting in the newly created `apps/client/src/graduation/empty-states.test.ts`; formatted with `bunx biome check --write apps/client/src/graduation/empty-states.test.ts`, then re-ran `bun run verify && bun run build` cleanly (exit 0).
- Zero opportunistic changes; `plan.md`, `spec.md`, `metadata.json`, `tracks.md`, `conductor/index.md`, `review.md`, `save-transfer.ts`, and `starter.ts` were left untouched.
- Note from Round 1 review: Nursery was not included in Phase 2's screenshot set; this phase adds CSS specificity and behavioral unit tests for Nursery preview/traits without altering Phase 2's evidence directory.

## Primary verification

- **Squashed checkpoint:** `826392d7` (`826392d7f32e8b539e085b26233b9af590627497`)
- **Command:** `bun run verify && bun run build`
- **Exit code:** `0` (duration `1m31s`)
- **Results:**
  - `bun check --no-script`: `0` type errors in `2,130` files across `6` projects (`629.35ms`)
  - `bun test --parallel --timeout 120000`: `6008 pass`, `2 skip`, `0 fail` (`Ran 6010 tests across 562 files. [79.31s]`)
  - `biome check`: `Checked 1354 files in 858ms. No fixes applied.`
  - `bun run gate:determinism`: `5 props seed 42 regeneration digests match` (all creature GLBs byte-identical)
  - `vite build`: `built in 459ms`
