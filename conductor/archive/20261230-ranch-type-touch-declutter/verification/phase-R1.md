# Phase R1 Verification Report: Review Fixes

- **Track:** `20261230-ranch-type-touch-declutter` — Enforce 11px+ typography, 44px mobile touch targets, and declutter ranch Compass Ribbon and button-state copy
- **Phase:** `R1` — Review Fixes (`F1`, `F2`, `F3`, `F5`)
- **Date:** `2026-12-30`
- **Branch:** `t3/implement-20261230-ranch-type-touch`
- **Base commit:** `3e135f5e065ef7d1faaaa37b57605978ae5a25aa`
- **Head commit:** `9245b7571593f65e9ca0f64c4ca9bcaebfa41f0b`
- **Result:** `verified`

## Commands

| Command | Exit Code | Summary |
| --- | ---: | --- |
| `bun run test:fast && bun run check && bun run lint && bun run build` | 0 | `bun test`: `5896 pass, 2 skip, 0 fail` (`920989 expect() calls`, 407 files, `33.76s`); `bun check`: `No type errors in 2,253 files across 6 projects [1.89s]`; `biome check`: `Checked 1445 files in 3s`, `0` errors (`24` pre-existing warnings); `@apex/client build`: `523 modules transformed`, built in `2.45s` |
| `bunx biome format --write apps/client/src/ranch.css apps/client/src/typography-floor.test.ts apps/client/src/ui/kit-controls.css` | 0 | Formatted the 3 modified files after initial `bun run lint` flagged formatting only |
| `pwsh -c "$env:UI_SCENARIO='starter-ranch'; bun run test:ui:pr"` | cancelled (after 4 passing cells) | Playwright Chromium IS installed locally. Note: outer `pwsh` double-quote expansion cleared `$env:UI_SCENARIO`, so the runner executed `--tier pr` instead of only `starter-ranch`. All 3 `starter-ranch` cells passed (`phone-portrait` `47.1s`, `desktop` `47.1s`, `phone-landscape` `30.8s`), plus `ranch-accordion/desktop` (`199.1s`), before the task was cancelled to avoid spending extra time on the remaining 8 unrequested cells. |

## Findings Resolved

| Finding | Task | Commit | Resolution |
| --- | --- | --- | --- |
| F1 | R1.T1 | `e5970f23` | Updated `scripts/ui-regression/actions.ts`, `scripts/ui-regression/action-daily.ts`, and `scripts/ui-regression/probe.ts` to stop querying removed `.kit-button-state`, treat `disabled \|\| aria-disabled === "true"` as disabled, derive `ready` from `!disabled`, and read `state` from `data-reason ?? aria-label ?? ""`. Kept existing exports/types and confirmed `action-daily.ts`'s `.ribbon-train` check already guards both `aria-disabled` and `isDisabled()`. |
| F2 | R1.T2 | `d82d92d1`, `9245b757` | Updated `.kit-button:hover` and `.kit-button:active` in `apps/client/src/ui/kit-controls.css` to `:not(:disabled):not(.is-disabled):not([aria-disabled="true"])` so blocked care/train buttons do not receive live hover/active styling. Added a static guard assertion in `apps/client/src/typography-floor.test.ts`. |
| F3 | R1.T3 | `817dd092`, `9245b757` | Raised mobile `@media (max-width: 767.98px)` popover `max-height` in `apps/client/src/ranch.css` for `.pet-folio`, `.picker`, and `.train-picker` to `calc(100dvh - 380px - var(--kit-safe-top) - var(--kit-safe-bottom))` (Biome-wrapped). Updated `apps/client/src/typography-floor.test.ts` bound to `<= 400` and asserted inclusion of both `--kit-safe-top` and `--kit-safe-bottom` plus `overflow-y: auto`. |
| F5 | R1.T4 | `9245b757` | Updated `findFontViolations` in `apps/client/src/typography-floor.test.ts` to scan the full comment-stripped CSS string with newline-counted line numbers so multi-line `font-size` declarations cannot bypass the check, and mapped `--kit-step--2` (`10px` floor in `ui/tokens.css`) as a violation. Added negative-control tests covering multi-line `font-size`, multi-line `clamp(...)`, and `var(--kit-step--2)` (with `var(--kit-step--1)` accepted). |

## File Size Check (16,384 B Cap)

| File | Bytes | Cap |
| --- | ---: | ---: |
| `scripts/ui-regression/actions.ts` | 6,014 | 16,384 |
| `scripts/ui-regression/action-daily.ts` | 8,481 | 16,384 |
| `scripts/ui-regression/probe.ts` | 5,532 | 16,384 |
| `apps/client/src/ui/kit-controls.css` | 6,920 | 16,384 |
| `apps/client/src/ranch.css` | 14,220 | 16,384 |
| `apps/client/src/typography-floor.test.ts` | 10,745 | 16,384 |

## Evidence Paths

- `conductor/tracks/20261230-ranch-type-touch-declutter/verification/phase-R1.md`
- `.conductor/evidence/20261130-responsive-ui-regression/starter-ranch__desktop.png`
- `.conductor/evidence/20261130-responsive-ui-regression/starter-ranch__phone-portrait.png`
- `.conductor/evidence/20261130-responsive-ui-regression/starter-ranch__phone-landscape.png`
- `.conductor/evidence/20261130-responsive-ui-regression/ranch-accordion__desktop.png`

## Deviations

- None against scope or contracts. F4, F6, and F7 were intentionally left untouched.
- Note on Playwright invocation: because `pwsh -c "$env:UI_SCENARIO='starter-ranch'; bun run test:ui:pr"` expanded `$env:UI_SCENARIO` inside double quotes before the inner shell ran, the harness ran `--tier pr`. All three `starter-ranch` viewport cells (`desktop`, `phone-portrait`, `phone-landscape`) and `ranch-accordion/desktop` passed before the remaining 8 unrequested cells were cancelled.

## Notes

- Initial verification run (`bun run test:fast && bun run check && bun run lint && bun run build`) passed `test:fast` and `check`, and failed only on Biome formatting in `apps/client/src/ranch.css`, `apps/client/src/ui/kit-controls.css`, and `apps/client/src/typography-floor.test.ts`. Running `bunx biome format --write` on those 3 files fixed formatting, after which the full required command chain exited `0`.
- `verification/phase-R1.md` is left uncommitted for the primary state commit as instructed.
- `starter-ranch` passing across `desktop`, `phone-portrait`, and `phone-landscape` confirms F1 end-to-end in Playwright Chromium (care buttons were discovered, probed as `ready`, clicked, and spent AP without waiting for `.kit-button-state`).
- For the delta re-review or PR gate, the full CI `UI regression (browser matrix)` (or local `bun run test:ui:pr`) remains recommended to capture open-popover `.pet-folio`/`.train-picker` screenshots for F3 visual confirmation and cover the remaining PR scenarios.

## Primary verification

- **Guard check:** clean working tree, all 6 changed files strictly inside `Touches`, zero state/secret violations, all reported commits accounted for (`e5970f23`, `d82d92d1`, `817dd092`, `9245b757`).
- **Command:** `bun run test:fast && bun run check && bun run lint && bun run build` — exit `0` (`5896 pass, 2 skip, 0 fail`; 0 type errors across 2,253 files; Biome 1,445 files checked, 0 errors; build 523 modules in 567ms).
- **Squashed checkpoint:** `2f919ab9`.
- **Visual inspection follow-up:** Inspecting `.conductor/evidence/20261130-responsive-ui-regression/starter-ranch__*.png` caught ~8px bottom-edge clipping on the desktop `.advance-summary` pill (`bottom: 24px` on `.compass-wrap`) and tight spacing between `"No program assigned"` and `1 AP` on phone portrait. Fixed in a follow-up 2-line CSS commit (`bottom: 40px` in `ranch.css`, `12.5px` phone `.ribbon-train .kit-button-name` in `ranch-responsive.css`), verified with `typography-floor.test.ts`, `css-size.test.ts`, `shell.test.ts` (35 pass, 0 fail), `bun run lint` (0 errors), and `bun run build` (exit 0).
