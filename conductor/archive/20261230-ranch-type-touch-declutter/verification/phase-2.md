# Phase 2 Verification — Declutter Compass Ribbon Copy, Whisper Rejection Reasons, and Condense Advance Summary

- **Track:** `20261230-ranch-type-touch-declutter`
- **Phase:** 2 — Declutter Compass Ribbon Copy, Whisper Rejection Reasons, and Condense Advance Summary
- **Date:** 2026-12-30
- **Branch:** `t3/implement-20261230-ranch-type-touch`
- **Base commit:** `035b21d2281bd9785e65afdb9e0625629946e0eb`
- **Head commit (implementation/tests):** `e3a10d42` (`937c0a43`, `bd6484a9`, `e3a10d42`)
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (fast) | `bun run test:fast` | 0 | 5,894 pass, 2 skip, 0 fail (920,980 expect() calls) across 407 files in 20.90s |
| static + unit + determinism | `bun run verify` | 0 | `bun check --no-script` passed; full suite 6,336 pass, 2 skip, 0 fail (1,009,384 expect() calls) across 619 files in 220.65s; Biome checked 1,445 files (0 errors, 24 pre-existing warnings); determinism gate byte-identical across all creature GLBs and 5 props |
| static (build) | `bun run build` | 0 | `@apex/client` built 523 modules in 2.88s (`dist/assets/index-CEqWZngn.js`, `dist/assets/index-BY7QMBhf.css`) |

Full chained command executed: `bun run test:fast && bun run verify && bun run build` (exit `0`).

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-4 | Care and train button markup and styles show icon + label + compact cost pill without wrapping rejection sentences into `64px` columns. | `apps/client/src/hud/dock.ts` removes `.kit-button-state` from care and train buttons and places compact `.kit-button-cost` (`1 AP`, hidden on free re-point / capped); `apps/client/src/ranch.css` styles the compact single-line pill; `apps/client/src/hud/dock.test.ts` and `apps/client/src/hud/shell.test.ts` assert zero `.kit-button-state` elements/rules in ribbon markup and styles. | passed |
| AC-5 | Unit tests verify that activating a blocked care or train control does not dispatch the sim action and triggers the whisper toast with the exact `REJECTION_COPY` reason while preserving `dataset.reason` and accessible attributes across all viewport tiers. | `apps/client/src/hud/update.ts` (`paintCareControl`, `paintTrainControl`) uses `aria-disabled="true"` with `disabled = false`, preserving `dataset.reason` and WCAG 2.5.3 `aria-label` containing the exact `REJECTION_COPY` string. `apps/client/src/hud/shell.ts` guards care and train activations via `guardBlockedTap` -> `whisper.say(message)`. `apps/client/src/ranch-responsive.css` removes the short-landscape `.kit-button-state { display: none; }` rule. Verified in `apps/client/src/hud/dock.test.ts` and `apps/client/src/hud/shell.test.ts`. | passed |
| AC-6 | `.advance-summary` keeps `role="status"`, is styled as a concise surface/plate, and caps verbose prose into compact scannable segments. | `apps/client/src/app/hud-screen.ts` adds `advanceSummarySegments`, condenses `advanceSummaryLine` while reusing `TRAINING_UNASSIGNED`, and renders `.advance-summary-chip` spans with `data-tone`, `aria-label`, and `data-summary` dedup. `apps/client/src/ranch.css` and `apps/client/src/ranch-responsive.css` style it as a compact translucent pill plate. Verified in `apps/client/src/app/hud-screen.test.ts` and `apps/client/src/hud/shell.test.ts`. | passed |
| AC-7 | `apps/client/src/hud/shell.test.ts` passes with the frozen Compass Ribbon order and `Advance Day` as the sole gold primary CTA. | Frozen append order (`partnerSegment`, `ribbonRule`, `dockRow`, `dockTrain`, `dockGraduate`, `advance`, `picker`, `dockHeadMeta`) and sole gold gradient CTA on `.compass-ribbon .advance-btn` verified in `apps/client/src/hud/shell.test.ts`. | passed |
| AC-8 | `bun run test:fast`, `bun run verify`, and `bun run build` all pass with zero size-cap violations. | All three passed with exit `0`; `module-size.test.ts` and `css-size.test.ts` passed. Touched raw byte sizes (16,384 B cap): `dock.ts` 9,400 B, `update.ts` 11,647 B, `shell.ts` 11,949 B, `whisper.ts` 1,460 B, `copy-care.ts` 12,753 B, `hud-screen.ts` 14,433 B, `ranch.css` 14,110 B, `ranch-responsive.css` 8,981 B. | passed |

## Evidence Paths

- `conductor/tracks/20261230-ranch-type-touch-declutter/verification/phase-2.md`
- `apps/client/src/hud/dock.test.ts`
- `apps/client/src/hud/shell.test.ts`
- `apps/client/src/hud/copy.test.ts`
- `apps/client/src/app/hud-screen.test.ts`
- `apps/client/src/typography-floor.test.ts` (Phase 1 guard re-verified inside `bun run test:fast` and `bun run verify`)

## Deviations

- `apps/client/src/app/hud-screen.test.ts`: Updated alongside `apps/client/src/app/hud-screen.ts` (outside `apps/client/src/hud/*.test.ts`) to match the intentional concise `.advance-summary` segment contract and test `.advance-summary-chip` rendering plus `data-summary` deduplication.

## Notes

- **Single-source-of-truth seam preserved:** First `bun run test:fast` run flagged two assertions in `apps/client/src/hud/copy.test.ts` (`training copy seam (FR-5, AC-9)`). Restored `TRAINING_UNASSIGNED` reuse in `apps/client/src/app/hud-screen.ts` instead of introducing `"No training"`, and updated the two `copy.test.ts` seam assertions for the new `trainButtonAriaLabel(train.label, train.reason)` call and Biome's multiline `setAttribute(\n    "aria-label",` formatting.
- **Follow-up outside Phase 2 scope (`RM-50`):** `scripts/ui-regression/action-daily.ts`, `scripts/ui-regression/actions.ts`, and `scripts/ui-regression/probe.ts` still query `.kit-button-state` on `.compass-ribbon .care-btn` and were intentionally left untouched because `scripts/ui-regression/**` is explicitly out of scope per `spec.md` (`RM-50` depends on `RM-42`).
- **Pre-existing non-blocking Biome warnings:** 24 warnings across unrelated files (unchanged by Phase 2); 0 errors.
- **No simulation changes:** `packages/sim/**` was untouched.
- **Typography floor intact:** All `font-size` declarations in `ranch.css` and `ranch-responsive.css` remain `>= 11px` (`typography-floor.test.ts` green).
- **Visual layer:** Not run in this phase subagent per brief; primary acceptance runs Playwright visual verification if desired.

## Primary verification

- **Guard check:** clean working tree, zero state/secret violations, all reported commits accounted for (`937c0a43`, `bd6484a9`, `e3a10d42`, `245cc80b`).
- **Accepted deviation:** `apps/client/src/app/hud-screen.test.ts` updated alongside `apps/client/src/app/hud-screen.ts` (outside `apps/client/src/hud/*.test.ts`) to assert the concise `.advance-summary` segment contract and `data-summary` deduplication.
- **Command:** `bun run verify && bun run build` — exit `0`.
  - `bun check --no-script`: 0 type errors in 2,253 files across 6 projects (1,410ms).
  - `bun test --parallel --timeout 120000`: `6336 pass, 2 skip, 0 fail` (`1009384 expect() calls`) across 619 files in 230.29s.
  - `biome check`: checked 1,445 files in 1,706ms — 0 errors, no fixes applied.
  - `bun run gate:determinism`: byte-identical across all creature GLBs and 5 props.
  - `bun run build`: `@apex/client` built 523 modules in 612ms (`dist/assets/index-CEqWZngn.js`, `dist/assets/index-BY7QMBhf.css`).
- **Diff spot-check:** Confirmed `advanceSummarySegments` reuses `TRAINING_UNASSIGNED`, `paintCareControl` and `paintTrainControl` set `aria-disabled="true"` with `disabled = false` and WCAG 2.5.3 `aria-label` carrying the exact `REJECTION_COPY` string, and `guardBlockedTap` routes blocked taps to `whisper.say(...)`.
- **Result:** accepted and squashed to checkpoint `170814fc`.
