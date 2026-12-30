# Enforce 11px+ typography, 44px mobile touch targets, and declutter ranch Compass Ribbon and button-state copy — Implementation Plan

> **Branch:** `refactor/20261230-ranch-type-touch-declutter`
> **Base:** `main` @ `fb36d69719ec32467495fe6072e266be986bcfa9`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Enforce 11px+ Font Floor, 44px Mobile Targets, and Safe Popover Heights

- **Goal:** Eliminate all sub-11px font-size rules across the 17 non-arena stylesheets, raise mobile ranch interactive controls to `>= 44×44px`, and fix cramped mobile popover heights while staying within the 16 KB module cap.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, NFR-1, NFR-2, AC-1, AC-2, AC-3
- **Touches:** `apps/client/src/ranch.css`, `apps/client/src/ranch-responsive.css`, `apps/client/src/ranch-topbar.css`, `apps/client/src/ranch-overlays.css`, `apps/client/src/base.css`, `apps/client/src/spar-setup.css`, `apps/client/src/spar.css`, `apps/client/src/nursery.css`, `apps/client/src/graduation-ceremony.css`, `apps/client/src/graduation-details.css`, `apps/client/src/graduation-handbook.css`, `apps/client/src/graduation-responsive.css`, `apps/client/src/graduation-sheet.css`, `apps/client/src/cup-bracket.css`, `apps/client/src/cup-coaching.css`, `apps/client/src/cup-results.css`, `apps/client/src/mock.css`, `apps/client/src/typography-floor.test.ts`
- **Verification:** `bun run test:fast`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 298c4b6a
- **Evidence:** conductor/tracks/20261230-ranch-type-touch-declutter/verification/phase-1.md

- [x] **P1.T1: Raise sub-11px font sizes in ranch and base stylesheets** — covers: FR-1
  - [x] **P1.T1.1: Update `ranch.css`, `ranch-responsive.css`, `ranch-topbar.css`, `ranch-overlays.css`, and `base.css` to `>= 11px` with balanced letter-spacing/padding so labels do not clip or wrap awkwardly**
  - [x] **P1.T1.2: Raise `.rename-button`, `.folio-close`, and mobile ranch interactive controls to `>= 44×44px` and update mobile `.pet-folio` / `.picker` `max-height` away from `calc(100dvh - 540px)` to safe viewport space**
- [x] **P1.T2: Raise sub-11px font sizes in secondary screen stylesheets** — covers: FR-1
  - [x] **P1.T2.1: Update `spar-setup.css`, `spar.css`, `nursery.css`, `mock.css`, `cup-bracket.css`, `cup-coaching.css`, `cup-results.css`, and `graduation-*.css` to `>= 11px`**
- [x] **P1.T3: Add static CSS typography floor & mobile target guard test** — covers: AC-1, AC-2, AC-3
  - [x] **P1.T3.1: Add `apps/client/src/typography-floor.test.ts` checking zero `font-size < 11px` rules across all 17 stylesheets and asserting mobile `>= 44px` rules and absence of `calc(100dvh - 540px)`**

## Phase 2: Declutter Compass Ribbon Copy, Whisper Rejection Reasons, and Condense Advance Summary

- **Goal:** Simplify care/train buttons to icon + label + compact cost pill, route blocked-action reasons to the shared whisper toast on tap (preserving a11y attributes and frozen order), and style `.advance-summary` as a concise scannable status plate.
- **Depends on:** Phase 1
- **Covers:** FR-4, FR-5, FR-6, FR-7, NFR-1, NFR-3, AC-4, AC-5, AC-6, AC-7, AC-8
- **Touches:** `apps/client/src/hud/dock.ts`, `apps/client/src/hud/update.ts`, `apps/client/src/hud/shell.ts`, `apps/client/src/hud/whisper.ts`, `apps/client/src/hud/copy-care.ts`, `apps/client/src/app/hud-screen.ts`, `apps/client/src/ranch.css`, `apps/client/src/ranch-responsive.css`, `apps/client/src/hud/*.test.ts`
- **Verification:** `bun run test:fast && bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 170814fc
- **Evidence:** conductor/tracks/20261230-ranch-type-touch-declutter/verification/phase-2.md

- [x] **P2.T1: Declutter care and train button markup and styles** — covers: FR-4, FR-7
  - [x] **P2.T1.1: Replace wrapped `.kit-button-state` rejection sentences with compact `1 AP` cost pills (omitted on free re-point) and clean single-line layout across desktop, phone portrait, and short landscape**
  - [x] **P2.T1.2: Remove the short-landscape `display: none` hide rule that dropped touch rejection cues while preserving frozen DOM order and gold `Advance Day` CTA exclusivity**
- [x] **P2.T2: Route blocked care/train taps to whisper toast with full a11y preservation** — covers: FR-5, NFR-3
  - [x] **P2.T2.1: Use `aria-disabled="true"` (with guarded click handler so blocked actions never call the sim) so tapping a blocked care or train button fires `whisper.say(reason)` with the exact `REJECTION_COPY` string and keeps `dataset.reason` + accessible label**
  - [x] **P2.T2.2: Condense `.advance-summary` in `apps/client/src/app/hud-screen.ts` and style it as a compact `role="status"` plate with concise segments instead of an unstyled 120-character sentence**
- [x] **P2.T3: Update and add HUD contract tests** — covers: AC-4, AC-5, AC-6, AC-7, AC-8
  - [x] **P2.T3.1: Update `apps/client/src/hud/shell.test.ts` and related HUD tests to assert the new decluttered button layout, whisper-on-blocked-tap guard, concise `.advance-summary`, and preserved frozen order/a11y**
  - [x] **P2.T3.2: Confirm all touched client TS/CSS files stay under the 16 KB raw-byte cap and run `bun run test:fast && bun run verify && bun run build`**

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3, and F5 (restore required CI UI regression harness compatibility, suppress hover/active bleed on `aria-disabled` buttons, set safe portrait popover `max-height`, and tighten multi-line font-floor scanning).
- **Depends on:** Phase 2
- **Covers:** F1, F2, F3, F5
- **Touches:** `scripts/ui-regression/actions.ts`, `scripts/ui-regression/action-daily.ts`, `scripts/ui-regression/probe.ts`, `apps/client/src/ui/kit-controls.css`, `apps/client/src/ranch.css`, `apps/client/src/typography-floor.test.ts`
- **Verification:** `bun run test:fast && bun run check && bun run lint && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 2f919ab9
- **Evidence:** conductor/tracks/20261230-ranch-type-touch-declutter/verification/phase-R1.md

- [x] **R1.T1: Resolve F1 — update existing UI regression care-button selectors for removed `.kit-button-state` and `aria-disabled`** — covers: F1
- [x] **R1.T2: Resolve F2 — exclude `.is-disabled` and `[aria-disabled="true"]` from `.kit-button:hover` / `:active` in `ui/kit-controls.css`** — covers: F2
- [x] **R1.T3: Resolve F3 — raise portrait popover `max-height` clearance with `var(--kit-safe-bottom)` and update `typography-floor.test.ts` bound** — covers: F3
- [x] **R1.T4: Resolve F5 — scan full comment-stripped CSS in `typography-floor.test.ts` and flag `var(--kit-step--2)`** — covers: F5
