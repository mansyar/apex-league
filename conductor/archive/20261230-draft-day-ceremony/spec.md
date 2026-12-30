# Redesign Draft Day starter screen as an in-world 3D clearing ceremony — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Transform the first-run Draft Day starter screen from a 92%-opaque brown card wall into an in-world 3D golden-hour clearing ceremony. The live sunlit ranch and the currently focused starter voxel creature take center stage, a compact bottom-docked Espresso ribbon lets players preview starters without accidental instant commits, and confirming plays a warm arrival greeting.

## Problem / Motivation

The 2026-12-30 Sandfall-bar critique rated First-Frame Hook & FTUE **D+**: `.starter-overlay:not(.graduation-overlay)` covers the viewport with a 92%-opaque gradient hiding the live 3D ranch, renders zero creatures (only SVG element crests), stacks each species name twice (`starter.ts:44-49`), ships `8.5–10px` labels, and binds card `click` directly to `onChoose(species.id)` so touchscreen players draft blind on a single tap with no preview or arrival ceremony.

## Goals & Success Metrics

- **Goal:** First-time visitors immediately see the golden-hour 3D ranch and live voxel starter creature on frame 1, inspect each candidate deliberately, and enter Day 1 through a joyful arrival beat.
- **Metric:** Playwright screenshots at `1280×720`, `393×852`, and `852×393` show an unobstructed central 3D ranch viewport with the focused starter visible, zero duplicate stacked names, `≥11px` type, `≥44px` tap targets, select-vs-commit behavior verified, and `starter-ranch` UI regression green.

## Scope

### In Scope

- Transparent/open viewport starter overlay (`.starter-overlay:not(.graduation-overlay)`) with a lightweight top title and bottom-docked Espresso selection ribbon keeping the center 3D clearing clear across desktop and mobile.
- Live swapping of the single focused starter voxel creature on the ranch clearing (using the existing `sceneSync`/workerized voxel stage) as the player hovers, focuses, or clicks a starter card.
- Fixing the duplicate stacked species name (`starter.ts:44-49`) and raising starter typography to `≥11px` and touch targets to `≥44px`.
- Separating **select/preview** (card `click`, `pointerenter`, `focus`, arrow keys) from **commit** (`Begin with <Species>` CTA button).
- Playing a joyful arrival/greeting animation (`startPlayCeremony` or equivalent existing ranch ceremony) and optional dawn chime via a callback supplied by `main.ts` upon confirm (respecting reduced motion and mute).
- Keeping `graduation-overlay` styles untouched (scoped strictly via `:not(.graduation-overlay)`).

### Out of Scope

- Staging all three starters simultaneously on the ranch (explicitly deferred per owner decision; single focused live swap keeps `camera/rig.ts` untouched).
- Editing `apps/client/src/camera/rig.ts` (owned by parallel track `RM-41`).
- Editing `apps/client/src/audio/**` or `apps/client/src/app/runtime.ts` (owned by parallel track `RM-39`).
- Cached 2D portraits in Stable, Nursery, or Hall of Fame (`RM-52`).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Replace the 92%-opaque full-screen starter backdrop with a transparent clearing view: subtle top scrim for the Draft Day title/heading and a compact bottom-docked Espresso selection ribbon keeping the live 3D ranch and center creature clearly visible at `1280×720`, `393×852`, and `852×393`. | must |
| FR-2 | Expose an `onPreview(speciesId)` callback on `StarterHandlers` that swaps the single focused starter voxel creature live on the ranch clearing using the existing `sceneSync`/ranch creature stage (with deterministic preview seed so hovering back and forth hits the worker cache cleanly). | must |
| FR-3 | Fix the duplicate stacked species name in `starterCard`, enforce `≥11px` font size and `≥44px` interactive height/tap area across starter controls, and change card `click` to select & preview only (with `aria-pressed` / selected styling). Only the explicit `Begin with <Species>` CTA commits `onChoose(speciesId)`. | must |
| FR-4 | On `onChoose(speciesId)` confirm, clear the preview override cleanly, trigger a ranch arrival ceremony (e.g., `scene.startPlayCeremony()` when motion is full), and play the existing `dawn` care chime through `main.ts`'s audio handle when unmuted. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Keep all touched modules within the repo's 16 KB client/CSS module-size cap. |
| NFR-2 | Keep `apps/client/src/camera/rig.ts`, `dense-*.ts`, `staging.ts`, `apps/client/src/audio/**`, and `apps/client/src/app/runtime.ts` untouched so parallel tracks `RM-39` and `RM-41` stay conflict-free. |
| NFR-3 | Preserve keyboard accessibility (initial focus on selected card/CTA, Tab between cards and CTA, Enter/Space on card selects, Enter/Space on CTA confirms, reduced motion skips arrival hop). |
| NFR-4 | Keep `scripts/ui-regression` `starter-ranch` passing (updating selectors only if strictly necessary for select-vs-commit semantics). |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `.starter-overlay:not(.graduation-overlay)` leaves the central 3D ranch canvas unobstructed (verified visually via Playwright screenshots at `1280×720`, `393×852`, and `852×393`), while `.graduation-overlay` remains unchanged. | FR-1 |
| AC-2 | Selecting/hovering/focusing each available starter calls `onPreview(speciesId)` and renders that species' voxel creature live on the ranch clearing (verified by unit test + Playwright screenshot comparison). | FR-2 |
| AC-3 | Card DOM renders element label + species name cleanly without duplication, all starter text is `≥11px`, interactive controls are `≥44px` tall on mobile, clicking a card selects it without calling `onChoose`, and clicking `Begin with <Species>` calls `onChoose(selectedId)`. | FR-3 |
| AC-4 | Confirming a starter removes the overlay, commits the partner, triggers the arrival animation under full motion (skipped under reduced motion), and fires the existing `dawn` cue when unmuted. | FR-4 |

## Edge Cases

- Rapid hover/tap switching between starters must not leave stale voxel builds displayed (reuse existing workerized request coalescing / generation guard).
- Cloud save adoption occurring while Draft Day is open (`cloud?.sync.adoptWith`) must dismiss the overlay and clear any starter preview cleanly so the adopted creature renders.
- `moveLabMode` suppresses Draft Day and must never mount a starter preview.
- Locked/unavailable starter entries remain disabled and never trigger `onPreview` or `onChoose`.
- WebGL unavailable / failure-plate fallback still keeps the starter cards and CTA usable and legible.

## Dependencies

- **Tracks:** none
- **External:** none

## Open Questions & Assumptions

- **Decision (ratified 2026-12-30):** Single focused live starter swap on the ranch clearing (not all 3 simultaneously) so `camera/rig.ts` stays untouched.
- **Assumption:** Previewing uses a stable per-species baby visual seed (e.g., matching `createCreature` baby stage default) so switching cards hits the voxel LRU cache instantly after first render.

## References

- `docs/reviews/2026-12-30-antigravity-neon-sandfall-critique.md` (P0-2)
- `conductor/roadmap.md` (`RM-40`)
