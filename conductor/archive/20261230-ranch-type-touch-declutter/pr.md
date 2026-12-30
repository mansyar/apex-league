## Summary

Raises every non-arena client stylesheet declaration (across all 17 in-scope stylesheets) to a strict `11px` minimum typographic floor, enforces `44×44px` minimum touch targets and safe viewport-derived popover heights on mobile viewports, and declutters the ranch Compass Ribbon by replacing verbose inline `.kit-button-state` paragraphs with compact `1 AP` pills, `aria-disabled="true"` whisper-on-tap rejection cues, and a styled concise `.advance-summary` status plate.

## Track

- **ID:** `20261230-ranch-type-touch-declutter`
- **Type:** `refactor`
- **Spec:** [`conductor/archive/20261230-ranch-type-touch-declutter/spec.md`](conductor/archive/20261230-ranch-type-touch-declutter/spec.md)
- **Plan:** [`conductor/archive/20261230-ranch-type-touch-declutter/plan.md`](conductor/archive/20261230-ranch-type-touch-declutter/plan.md)
- **Review:** [`conductor/archive/20261230-ranch-type-touch-declutter/review.md`](conductor/archive/20261230-ranch-type-touch-declutter/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Font Floor, Touch Targets & Safe Popover Heights | Eliminate sub-11px rules across 17 stylesheets, enforce 44×44px mobile controls, replace `calc(100dvh - 540px)` | verified | `298c4b6a` | Added `apps/client/src/typography-floor.test.ts` |
| 2: Compass Ribbon Declutter & Whisper Feedback | Compact `1 AP` pills, `aria-disabled` whisper-on-tap, styled `.advance-summary` chips | verified | `170814fc` | Accepted deviation: updated `apps/client/src/app/hud-screen.test.ts` |
| R1: Review Fixes | Fix **F1** (`scripts/ui-regression/` compatibility), **F2** (`kit-controls.css` hover/active bleed), **F3** (mobile popover clearance), **F5** (multi-line CSS + `--kit-step--2` guard) | verified | `2f919ab9` | Plus visual polish `7f1f1437` and **F8** tablet clearance `96c9f91c` |

## Requirements

- [x] `FR-1` — Zero `font-size < 11px` across all 17 in-scope non-arena stylesheets (`apps/client/src/typography-floor.test.ts`)
- [x] `FR-2` — Mobile ranch controls (`>= 44×44px`) on phone portrait and short landscape (`apps/client/src/typography-floor.test.ts`)
- [x] `FR-3` — Mobile `.pet-folio`/`.picker`/`.train-picker` use `calc(100dvh - 380px - var(--kit-safe-top) - var(--kit-safe-bottom))` with `overflow-y: auto`
- [x] `FR-4` — Care/train buttons show icon + label + compact `1 AP` pill without wrapping rejection sentences
- [x] `FR-5` — Blocked care/train buttons use `aria-disabled="true"` with `guardBlockedTap` -> `whisper.say(reason)` and preserved `dataset.reason` + WCAG 2.5.3 `aria-label`
- [x] `FR-6` — `.advance-summary` keeps `role="status"` as styled `.advance-summary-chip` segments with `data-summary` deduplication
- [x] `FR-7` — Frozen Compass Ribbon DOM order and sole gold `Advance Day` primary CTA (`apps/client/src/hud/shell.test.ts`)
- [x] `NFR-1` — All edited TS/CSS modules under the `16,384 B` raw-byte cap (`module-size.test.ts`, `css-size.test.ts`)
- [x] `NFR-2` — Zero horizontal overflow / bottom clipping across desktop, tablet, phone portrait, and short landscape
- [x] `NFR-3` — Focus rescue, accordion exclusivity, WCAG 2.5.3 label-in-name, and reduced motion preserved
- [x] `AC-1`–`AC-8` — Verified across unit, static, determinism, build, and Playwright Chromium suites

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` (`bun check --no-script`) | pass | 0 errors across 2,253 files / 6 projects (`integrated.md`) |
| unit (full + fuzz) | `bun test --parallel --timeout 120000` | pass | `6336 pass, 2 skip, 0 fail` at `170814fc`; `5896 pass, 2 skip, 0 fail` (`test:fast`) at `2f919ab9`; targeted 35/35 pass at `96c9f91c` |
| lint + format | `biome check` | pass | 1,445 files checked, 0 errors (24 pre-existing warnings) |
| determinism | `bun run gate:determinism` | pass | Byte-identical across all creature GLBs and 5 props |
| build | `bun run build` | pass | 523 modules built (`@apex/client`) |
| visual / UI regression | `UI_SCENARIO=starter-ranch bun run test:ui:pr` | pass | 3/3 viewports pass (`desktop`, `phone-portrait`, `phone-landscape`), 99 a11y pairs checked at `3b824ed4` |

## Media

Captured at commit `3b824ed4` (code head `96c9f91c`):

![Ranch desktop Compass Ribbon and unclipped advance summary plate](https://github.com/user-attachments/assets/712afef6-c93e-4d12-a152-b6cb3c7a2dd9)
![Ranch phone portrait 393x852 Compass Ribbon and 44px touch targets](https://github.com/user-attachments/assets/4bc26aed-6408-4a5e-b0b9-0cff0d835924)
![Ranch short landscape 852x393 Compass Ribbon and status plate](https://github.com/user-attachments/assets/ad5f062b-547d-432d-a5fe-c7ada34e7f36)

## Review

- **Verdict:** `PASS WITH FINDINGS`
- **Rounds:** 2
- **Fixed:** 5 findings (**F1**, **F2**, **F3**, **F5**, **F8**)
- **Accepted/deferred:** 3 Low notes (**F4**, **F6**, **F7** — see `review.md`)

## Deviations and risks

- Updated `apps/client/src/app/hud-screen.test.ts` alongside `apps/client/src/app/hud-screen.ts` (outside Phase 2 `hud/*.test.ts` glob) to match the concise `.advance-summary` segment contract.
- Updated `scripts/ui-regression/{actions,action-daily,probe}.ts` in Phase R1 (**F1**) so the existing required CI browser matrix stays green after removing `.kit-button-state` and switching to `aria-disabled="true"`. Matrix expansion remains scoped to `RM-50`.

## Follow-ups

- Remaining sub-11px rules outside the 17 spec-listed stylesheets (`ui/kit*.css`, `ui/tokens.css`, `cloud/cloud.css`, `board/board.css`).
- `RM-50`: expand UI regression matrix assertions (including blocked-tap whisper and open-popover clearance checks).
- Optional Low notes in `review.md` (`F4`, `F6`, `F7`).

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

Pure client CSS/HUD/UI-harness refactor; no save-schema migration, backend change, or feature flag.
