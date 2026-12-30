# Enforce 11px+ typography, 44px mobile touch targets, and declutter ranch Compass Ribbon and button-state copy — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Raise every non-arena client stylesheet declaration to a crisp `11px` minimum typographic floor, enforce `44×44px` minimum touch targets and usable popover heights on mobile viewports, and declutter the ranch Compass Ribbon by replacing verbose inline `.kit-button-state` paragraphs and the raw `.advance-summary` text dump with compact pills, a styled concise status plate, and shared whisper-toast feedback for blocked actions.

## Problem / Motivation

The Sandfall-bar critique ([docs/reviews/2026-12-30-antigravity-neon-sandfall-critique.md](../../../docs/reviews/2026-12-30-antigravity-neon-sandfall-critique.md), **P1-1**) identified:
- **138 sub-11px font-size declarations** across 17 non-arena stylesheets (`ranch.css`, `ranch-responsive.css`, `ranch-topbar.css`, `ranch-overlays.css`, `base.css`, `spar-setup.css`, `spar.css`, `nursery.css`, `graduation-*.css`, `cup-bracket.css`, `cup-coaching.css`, `cup-results.css`, `mock.css`), shrinking mobile labels down to `7px`.
- Sub-44px mobile touch controls (`.rename-button` and `.folio-close` at `36×36px`) and overly cramped mobile popover caps (`max-height: calc(100dvh - 540px)` collapsing to `127px` on `667px`-tall phones).
- Visual clutter on the Compass Ribbon: `.care-btn .kit-button-state` wraps long machine-style strings (`"Unavailable · 1 AP · Not unwell — save the medicine."`) into `max-width: 64px`, short-landscape hides `.kit-button-state` with `display: none` (removing rejection reasons on touch), and `.advance-summary` dumps an unstyled ~120-character concatenated line beneath the ribbon.

## Goals & Success Metrics

- **Goal:** Print-quality, uncluttered Trailkeeper typography and comfortable touch ergonomics across desktop, tablet, phone portrait, and short landscape.
- **Metric:** `0` declarations with `font-size < 11px` in non-arena stylesheets; mobile ranch interactive buttons measure `>= 44×44px`; Compass Ribbon care/train controls display icon + label + compact cost pill without wrapping rejection sentences; blocked-action reasons remain accessible via tap whisper toast, `dataset.reason` tooltip, and `aria-label`/`aria-describedby`.

## Scope

### In Scope

- Enforce `font-size >= 11px` across all 17 non-arena stylesheets with sub-11px rules (`ranch.css`, `ranch-responsive.css`, `ranch-topbar.css`, `ranch-overlays.css`, `base.css`, `spar-setup.css`, `spar.css`, `nursery.css`, `graduation-ceremony.css`, `graduation-details.css`, `graduation-handbook.css`, `graduation-responsive.css`, `graduation-sheet.css`, `cup-bracket.css`, `cup-coaching.css`, `cup-results.css`, `mock.css`).
- Raise mobile ranch interactive hit areas (`.rename-button`, `.folio-close`, rail chips, care/train/advance controls) to `>= 44×44px`.
- Update mobile `.pet-folio` and `.picker` / `.train-picker` `max-height` from `calc(100dvh - 540px)` to safe viewport space (e.g. `calc(100dvh - 280px)` tuned so headers/ribbon never collide).
- Declutter Compass Ribbon care and train buttons to icon + short label + compact `1 AP` pill (omitted when free re-point); move verbose blocked-reason copy out of the inline button body and surface blocked reasons via the shared whisper toast on tap (while keeping `dataset.reason`, accessible names, and `aria-disabled` semantics so touch users can tap to hear why an action is blocked without native `disabled` swallowing clicks, or via a wrapper/handler preserving testability).
- Condense `.advance-summary` into a clean, styled, concise status plate (`role="status"`) rather than an unstyled 120-character sentence dump.
- Update affected unit tests in `apps/client/src/hud/` (including `shell.test.ts` where declarations intentionally change) and add a static CSS floor check test covering the in-scope stylesheets.

### Out of Scope

- `apps/client/src/starter.css`, `apps/client/src/battle-hud.css`, and `apps/client/src/arena-hud-lanes.css` (already at `0` sub-11px hits; battle HUD owned by `RM-45`).
- `apps/client/src/audio/**` and `apps/client/public/audio/**` (owned by `RM-44`).
- `scripts/ui-regression/**` browser matrix expansion (tracked in `RM-50`, which depends on `RM-42`).
- Any simulation balance or care/training rule changes in `packages/sim/**`.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Every `font-size` rule across the 17 in-scope non-arena stylesheets resolves to `>= 11px` (`>= 0.6875rem` when expressed in rem). | must |
| FR-2 | Mobile ranch interactive controls (`.rename-button`, `.folio-close`, `.hud-rail > .kit-chip`, care/train/advance buttons) have minimum `44×44px` hit dimensions on phone and short-landscape tiers. | must |
| FR-3 | Mobile `.pet-folio` and `.picker`/`.train-picker` popovers size their `max-height` from actual safe viewport space (replacing `calc(100dvh - 540px)`) with `overflow-y: auto` and without clipping the top bar or Compass Ribbon. | must |
| FR-4 | Compass Ribbon care and train buttons display clean icon + concise label + compact cost pill (`1 AP`, or `"Free"` / hidden badge on free re-point) without wrapping multi-word rejection sentences inline. | must |
| FR-5 | Tapping/activating a blocked care or train control surfaces its sim-derived rejection reason (`REJECTION_COPY[...]`) in the shared whisper toast, keeps `dataset.reason` and accessible description/label (`aria-label`/`aria-describedby`), and never executes the blocked sim mutation. Works identically on desktop, phone portrait, and short landscape (no `display: none` loss of rejection copy). | must |
| FR-6 | `.advance-summary` keeps `role="status"` and presents concise, styled status chips/segments (no unstyled 120-character concatenated string dump) with clear visual hierarchy beneath or beside the Compass Ribbon. | must |
| FR-7 | Preserve frozen Compass Ribbon DOM order (`partnerSegment`, `ribbonRule`, `dockRow`, `dockTrain`, `dockGraduate`, `advance`, `picker`, `dockHeadMeta`) and keep `Advance Day` as the sole gold primary CTA. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Every edited client TS and CSS module remains within the repository's `16 KB` raw-byte size cap. |
| NFR-2 | Zero horizontal overflow (`scrollWidth <= innerWidth`) and no overlapping top-bar/ribbon/popover chrome across `1280×720`, `768×1024`, `393×852`, and `852×393` viewports. |
| NFR-3 | Existing keyboard focus rescue, accordion mutual exclusivity, WCAG 2.5.3 label-in-name, and `prefers-reduced-motion` semantics remain intact. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | A unit test scanning all 17 in-scope CSS files asserts zero `font-size` declarations below `11px` (or `0.6875rem`). | FR-1 |
| AC-2 | CSS rules for `.rename-button`, `.folio-close`, `.hud-rail > .kit-chip`, and mobile ribbon controls guarantee `min-width >= 44px` and `min-height >= 44px` at phone/short-landscape breakpoints. | FR-2 |
| AC-3 | Mobile `.pet-folio` and `.picker`/`.train-picker` rules no longer use `calc(100dvh - 540px)` and remain scrollable within available safe height. | FR-3 |
| AC-4 | Care and train button markup and styles show icon + label + compact cost pill without wrapping rejection sentences into `64px` columns. | FR-4 |
| AC-5 | Unit tests verify that activating a blocked care or train control does not dispatch the sim action and triggers the whisper toast with the exact `REJECTION_COPY` reason while preserving `dataset.reason` and accessible attributes across all viewport tiers. | FR-5 |
| AC-6 | `.advance-summary` keeps `role="status"`, is styled as a concise surface/plate, and caps verbose prose into compact scannable segments. | FR-6 |
| AC-7 | `apps/client/src/hud/shell.test.ts` passes with the frozen Compass Ribbon order and `Advance Day` as the sole gold primary CTA. | FR-7 |
| AC-8 | `bun run test:fast`, `bun run verify`, and `bun run build` all pass with zero size-cap violations. | NFR-1, NFR-2, NFR-3 |

## Edge Cases

- **Tapping a blocked button:** Using `aria-disabled="true"` (instead of native `disabled`) lets touch and mouse users tap a blocked care/train control to hear the rejection reason in the whisper toast, while guarding the click handler so blocked actions never fire sim mutations; verify keyboard Enter/Space behavior and focus styling match expectations.
- **Short landscape (`852×393`):** Raising labels to `11px` and touch targets to `44px` increases element width/height; verify labels tighten gracefully (`gap`, `padding`, single-line ellipsis where appropriate) instead of overflowing horizontally or colliding with popovers.
- **16 KB CSS cap:** Raising properties or adding surface styling in `ranch.css` / `ranch-responsive.css` must not push any stylesheet past `16,384` bytes; extract a small rule block only if needed.
- **Pre-starter & cup phases:** Hidden ribbon controls (`display: none`) and `.advance-summary` remain clean when `state.creature` is null or during cup phases.

## Dependencies

- **Tracks:** none
- **External:** none

## Open Questions & Assumptions

- **Assumption:** User selected whisper toast on tap + `aria-label`/tooltip (`dataset.reason`) with a compact `1 AP` pill on the button for blocked care/train reasons (approved via decision modal).
- **Assumption:** `scripts/ui-regression/` automated font/touch assertions stay out of scope here and land in `RM-50`, which explicitly depends on `RM-42`.
- **Assumption:** `starter.css`, `battle-hud.css`, and `arena-hud-lanes.css` are untouched because they already pass the `11px` floor after `RM-40`.

## References

- [Sandfall-Bar Craft & Product Critique — P1-1](../../../docs/reviews/2026-12-30-antigravity-neon-sandfall-critique.md)
- Roadmap item: `RM-42`
