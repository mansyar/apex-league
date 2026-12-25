# Empty States, Badge Consistency & Technical Metadata Polish — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

This track (`RM-21`) unifies sparse empty states, read-only status badges, and
player-facing technical metadata across the Apex League client under the
**Espresso Trailkeeper** UI system. It introduces reusable `kit-badge` and
`kit-empty` primitives in `apps/client/src/ui/kit.ts` + `ui/kit.css` (using
`tokens.css` variables only), reserves `kit-tab` strictly for interactive tab
controls, and audits/humanizes raw internal IDs and technical strings (starting
with `ghostPreviewLine`'s snake_case move IDs) via single-sourced `@apex/sim`
display names. Scope is strictly client UI/copy — zero audio, sim, server,
save-schema, or dependency changes (`SAVE_VERSION` stays 27, `SIM_VERSION`
stays 4).

## Problem / Motivation

After the Espresso Trailkeeper overhaul, three small polish inconsistencies
remain across player-facing overlays:

1. **Sparse empty states:** Boards, Ghosts, Hall of Fame (Champions & Scalps),
   Nursery preview placeholder, and Stable each render inconsistent bare `<p>` /
   `<li>` text lines with no shared empty-state component or hierarchy.
2. **Badge consistency:** Multiple static read-only labels reuse interactive
   `kit-tab` styling (`board-ghost-badge`, `graduation-perk`, `nursery-trait`,
   `is-stage`, `score-phase` if read-only) alongside ad-hoc tags
   (`cup-you-tag`, `hall-entry-side`), blurring interactive vs. read-only
   affordances.
3. **Technical-metadata presentation:** `apps/client/src/board/copy.ts` prints
   raw internal snake_case move IDs (`kit: basic, spark, flare_dart`) and
   lowercase machine-style separators directly to players; other surfaces may
   contain similar raw IDs or technical copy.

## Goals & Success Metrics

- **Goal:** every audited empty state uses `kit-empty`, every static read-only
  badge uses `kit-badge` (never `kit-tab`), and every audited player-facing
  technical string uses humanized display copy in the Trailkeeper/broadcast
  voice.
- **Metric:** zero static read-only badges using `kit-tab` in
  `apps/client/src/` (excluding dev-only `mock/`); zero raw snake_case move or
  species IDs rendered on audited player-facing screens; `bun run verify &&
  bun run build` and UI regression checks green; clean `1440×900`, `393×852`,
  and `852×393` screenshots with 0 console errors/warnings and
  `scrollWidth == clientWidth`.

## Scope

### In Scope

- Add reusable `badge()` (`kit-badge` with restrained semantic tones:
  `neutral`, `outline`, `accent`, `gold`) and `emptyState()` (`kit-empty` with
  concise message + optional eyebrow/warm next-step hint) to
  `apps/client/src/ui/kit.ts` + `ui/kit.css`, themed exclusively via
  `tokens.css` variables.
- Migrate all static read-only badges away from `kit-tab` and ad-hoc tag
  classes across Boards/Ghosts (`board-ghost-badge`), Graduation/Egg
  (`graduation-perk`), Nursery (`nursery-trait`, affinity pill), Hall
  (`hall-entry-side` `"Scalped"`), Cup (`cup-you-tag`), and HUD (`is-stage`,
  and `score-phase` only if read-only — keep genuinely interactive tabs on
  `kit-tab`).
- Migrate sparse empty states to `kit-empty` across Boards, Ghosts, Hall
  (Champions & Scalps), Nursery placeholder, Stable, and any additional sparse
  empty list discovered during the Phase 1 audit.
- Audit and humanize player-facing technical metadata across Boards, Ghosts
  (`ghostPreviewLine` via `getMove(id)?.displayName` + clean capitalization /
  separators), Stable, Hall, Nursery, and Cloud — keeping `GHOST_VERSION_COPY`
  and offline/stale lines calm, non-jargon, and ≤2 sentences, with graceful
  title-cased fallback for unknown future move IDs.
- Preserve accessibility contracts: color is never the sole carrier of meaning,
  `aria-label`s stay accurate, static badges never gain interactive focus/hover
  affordances, and reduced-motion behavior stays intact.
- Visual evidence at `1440×900`, `393×852`, and `852×393` covering migrated
  empty states, badges, and humanized ghost metadata with clean console and no
  horizontal scroll.

### Out of Scope

- Audio assets (including the missing battle-whiff SFX noted in
  `audio/cues.ts`).
- `packages/sim`, `packages/voxel`, `apps/server`, or `artifacts/` changes.
- Save-schema or `SIM_VERSION` changes (`SAVE_VERSION` stays 27,
  `SIM_VERSION` stays 4).
- New dependencies or raw hex colors outside `apps/client/src/ui/tokens.css`.
- Redesigning overall screen layouts or Espresso Trailkeeper tokens.
- Dev-only `apps/client/src/mock/` reference page.
- `RM-2` hardware device-lab verification or `RM-36` experimental shaders.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Add reusable `badge()` (`kit-badge`) and `emptyState()` (`kit-empty`) primitives in `apps/client/src/ui/kit.ts` and `apps/client/src/ui/kit.css`, themed solely via `tokens.css` variables with no raw hex literals and no interactive tab/button affordances on static badges. | must |
| FR-2 | Migrate all audited sparse empty states (Boards, Ghosts, Hall Champions & Scalps, Nursery preview placeholder, Stable, and any additional audited empty list) to `kit-empty` with warm, concise coach-voice copy and next-step guidance. | must |
| FR-3 | Migrate all static read-only badges away from `kit-tab` and ad-hoc tag classes to `kit-badge` across Ghosts, Egg/Graduation, Nursery, Hall, Cup, and HUD, leaving genuinely interactive tabs on `kit-tab` and action buttons on `kit-chip`. | must |
| FR-4 | Audit and humanize player-facing technical metadata across Boards, Ghosts (`ghostPreviewLine` via `getMove(id)?.displayName`), Stable, Hall, Nursery, and Cloud — normalizing capitalization/separators, removing raw internal snake_case IDs, and falling back gracefully without throwing for unknown future move IDs. | must |
| FR-5 | Keep all new/edited copy concise (≤2 sentences), original IP, warm coach / sports-broadcast voice, and preserve accessibility contracts (`aria-label`s, color-not-only-carrier, keyboard focus only on interactive elements, reduced motion). | must |
| FR-6 | Capture visual evidence at `1440×900`, `393×852`, and `852×393` showing migrated empty states, badges, and humanized metadata with zero console errors/warnings and `scrollWidth == clientWidth`; pass `bun run verify && bun run build` and UI regression smoke/relevant PR tiers. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Zero changes to `packages/sim`, `packages/voxel`, `apps/server`, `artifacts/`, `SAVE_VERSION` (27), `SIM_VERSION` (4), or dependency manifests. |
| NFR-2 | Module-size caps hold (`apps/client/src` TS & CSS ≤ 16 KB raw bytes; `scripts/ui-regression` TS ≤ 16 KB); zero raw hex colors added outside `apps/client/src/ui/tokens.css`. |
| NFR-3 | UX Principle 8 passes at `393×852` and `852×393` (no horizontal scroll, no occluded controls, readable text, clean console) and rendered WCAG AA contrast passes. |
| NFR-4 | No behavioral regressions in interactive tabs, focus management, or existing UI regression checks (update harness selectors/assertions only where migrated markup/copy intentionally changed). |
| NFR-5 | Phase evidence records the full audit inventory (every migrated surface and humanized metadata string), exact commands, test counts, and screenshot paths. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `ui/kit.ts` exports `badge` and `emptyState`; `ui/kit.css` defines `.kit-badge` variants and `.kit-empty` using `tokens.css` variables only; unit tests pin structure, roles/labels, and zero interactive affordances on `.kit-badge`. | FR-1 |
| AC-2 | Boards, Ghosts, Hall (Champions + Scalps), Nursery placeholder, and Stable render `.kit-empty` when empty (and hide/replace cleanly when populated); unit tests verify empty and populated transitions. | FR-2 |
| AC-3 | Zero static read-only badges use `kit-tab` across `apps/client/src/` (excluding dev-only `mock/`); interactive tabs (`detail-tab`, `handbook-tab`, and clickable `phase-tab` if interactive) remain on `kit-tab`. | FR-3 |
| AC-4 | `ghostPreviewLine` renders humanized move display names via `getMove()` with clean capitalization/separators; unknown future move IDs fall back gracefully without throwing; audit confirms no raw snake_case IDs leak on audited player-facing screens; unit tests pin formatting. | FR-4 |
| AC-5 | Copy and accessibility check confirms concise voice, non-color-only badges, intact `aria-label`s, and intact focus handling. | FR-5 |
| AC-6 | `bun run verify && bun run build`, `bun run test:ui:smoke`, and relevant PR UI regression tier exit 0; `1440×900`, `393×852`, and `852×393` screenshots exist with clean console, contrast, and `scrollWidth == clientWidth`; scope proof shows client/UI-regression/docs/evidence paths only. | FR-6, NFR-1, NFR-2, NFR-3, NFR-4, NFR-5 |

## Edge Cases

- **Unknown future move IDs:** cross-version ghost bundles may reference move IDs absent from the current catalog; fall back to a readable title-cased label without throwing or leaking raw underscores.
- **Partial ghost rows:** missing `day`, missing `round`, or empty `kit` omit cleanly without dangling separators.
- **Long labels at 393px:** long move lists, trait badges, or empty-state hints wrap cleanly without horizontal overflow.
- **Interactive vs. static ambiguity:** inspect `score-phase` (`hud/plates-score.ts`) and `is-stage` (`hud/update.ts`) before migrating — only migrate static read-only elements to `kit-badge`.
- **Sheet footer `:empty` rules:** keep existing CSS `:empty` collapsing on sheet footers intact.
- **Dev-only mock:** leave `apps/client/src/mock/` untouched.

## Dependencies

- **Tracks:** none (builds on merged `main`).
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** owner approved shared `kit-badge` / `kit-empty` primitives, full technical-metadata humanization, and strictly UI/copy scope during the spec interview.
- **Assumption:** interactive `detail-tab` and `handbook-tab` stay on `kit-tab`; any extra sparse empty state or raw ID discovered during Phase 1's audit is handled inside scope and logged in `verification/phase-1.md`.

## References

- `conductor/roadmap.md` (`RM-21`)
- `conductor/product-guidelines.md` (Espresso Trailkeeper UI, voice, UX Principle 8, accessibility)
- `apps/client/src/ui/kit.ts`, `apps/client/src/ui/kit.css`, `apps/client/src/ui/tokens.css`
- `apps/client/src/board/copy.ts`, `apps/client/src/board/ghost-section.ts`, `apps/client/src/board/panel.ts`
- `apps/client/src/graduation/hall.ts`, `apps/client/src/graduation/egg.ts`, `apps/client/src/graduation/nursery-parts.ts`
- `apps/client/src/stable-copy.ts`, `apps/client/src/hud/update.ts`, `apps/client/src/hud/plates-score.ts`, `apps/client/src/cup/board.ts`
