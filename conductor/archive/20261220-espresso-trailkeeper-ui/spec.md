# Implement the Espresso Trailkeeper UI overhaul across all screens - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Replace the legacy broadcast-kit presentation layer with the approved
**Espresso Trailkeeper** visual system across every player-facing screen. The
work adopts the approved all-screens mockup's palette, bundled typography, top
bar, bottom Compass Ribbon, overlay layouts and interaction hierarchy while
preserving all existing gameplay, save data, offline behaviour, and production
capabilities.

## Problem / Motivation

The current client wears the 2026-10 broadcast-kit visual language: warm
near-black chamfered plates, slanted tabs, hex crests and skewed meters spread
across several surface-specific stylesheets. After a full visual exploration,
the owner selected the Espresso variant of the Trailkeeper / Compass Ribbon
direction (warm brown surfaces, parchment ivory text, lantern-gold accents,
Gloock headings and Karla body copy) as the coherent next look for the game.
Without a tracked migration, the mockup would drift from production, surfaces
would be restyled piecemeal, and the UI regression harness and docs would go
stale.

## Goals & Success Metrics

- **Goal:** Every player-facing screen renders in the Espresso Trailkeeper
  system with the mockup's layout hierarchy and zero loss of real capability.
- **Metric:** All 32 mockup screens/states have production equivalents verified
  at desktop 1280x800, phone 393x852, and landscape 852x393 with no horizontal
  page scroll, no interactive occlusion, a clean browser console, and a green
  `bun run verify && bun run build && bun run test:ui:pr`.
- **Goal:** One visual system remains after migration.
- **Metric:** Superseded broadcast-kit CSS/selectors are removed, and only the
  Espresso token source drives surface colours/typography.

## Scope

### In Scope

- Espresso palette tokens, locally bundled Gloock + Karla woff2 fonts, and
  shared UI primitives (panel, button, chip, tab, field, modal, slider, icon
  button, focus ring, scrollbar).
- Ranch shell: top identity bar, day/AP sun-path meter, slim Book/Stable/Gear
  rail, bottom Compass Ribbon, partner folio popover, training picker, care
  actions, advance day, rename, graduate entry, hints, whispers and toasts.
- Overlays and screens: Starter draft, Stable, Partner details (Stats, Moves,
  Growth, Training), Coach's Handbook (Chart, Ladder, Moves, Raising, Paths),
  Gift, Hall of Fame, Retire confirm, Legacy, Nursery, Settings, Trainer cloud
  (synced, error, pending queue), Leaderboards and ghost section, Live spar
  invite, Spar setup, Cup bracket, coaching room, forfeit confirmation, Battle
  HUD, battle results, Recovery offer/confirm, Import confirm, Reset confirm,
  boot plate, failure plate.
- Responsive behaviour across the product's desktop, tablet and phone tiers,
  including phone portrait and landscape.
- Accessibility and reduced-motion behaviour for restyled surfaces.
- Updated UI regression probes, actions, fixtures and visual evidence.
- Documentation sync for the visual system and fonts.

### Out of Scope

- Sim rules, balance, save schema/version changes, imports of save data, server
  or API changes, and Live PvP transport/protocol changes.
- Three.js ranch/arena rendering, creature models, lighting, shaders, and the
  GLSL living-ranch atmosphere.
- New runtime dependencies or remote font/CDN requests.
- Mockup-only tooling: Screens atlas navigator, palette switcher, "Preview
  error state" toggle, fake live room codes, and preferred-palette preview.
- Restyling dev-only surfaces (gallery, Move Lab).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Espresso tokens (`#18110c` surface, `#0c0806` deep, `#2b1f15` soft, `#f5ecdf` ivory, `#cdc0ae` mist, `#a59786` muted, `#ecc488` gold, `#ffdfa6` gold-bright, `#a9b58e` moss, `#e88a64` ember) drive every surface; Gloock headings and Karla body copy are bundled locally with `font-display: swap` and fallbacks; shared primitives are used across surfaces; the mockup's inset hairline frame and edge vignette are absent. | must |
| FR-2 | Ranch HUD renders the Trailkeeper top bar (identity left, day/AP sun-path center, slim Book/Stable/Gear rail right) and the bottom unified Compass Ribbon (partner plate, care actions, tonight's training, Advance Day); partner folio, training picker, care, rename, graduate, advance day, hints, whispers and toasts remain functional. | must |
| FR-3 | Stable, Partner details (Stats/Moves/Growth/Training), Handbook (Chart/Ladder/Moves/Raising/Paths), Gift, Hall of Fame, Retire confirm, Legacy and Nursery render in Espresso layouts and preserve their existing data, actions, tabs and copy contracts. | must |
| FR-4 | Starter draft, Cup bracket, coaching room, forfeit confirmation, battle results, Battle HUD, Spar setup and Live spar invite render in Espresso layouts and preserve playback, pause/speed, kit, doctrine, notes, room and forfeit behaviours. | must |
| FR-5 | Settings, Trainer cloud (synced/error/queue), Leaderboards with ghosts, Recovery offer/confirm, Import confirm, Reset confirm, boot plate and failure plate render in Espresso and preserve offline gating, error recovery, pending-queue, blocking and confirm behaviour. | must |
| FR-6 | Where the mockup and production differ, real capabilities, state feedback and truthful game facts win and are adapted into the Espresso hierarchy; mockup-only demo controls never ship. | must |
| FR-7 | Every surface works at desktop 1280x800, phone 393x852 and landscape 852x393 with no horizontal page scroll, no panel occluding an interactive element or the scene action area, readable type, keyboard and Escape/focus behaviour, ARIA labels, reduced-motion support, and a clean console. | must |
| FR-8 | After migration, superseded broadcast-kit CSS and dead selectors are removed so one Espresso system remains; element hues and glyphs stay single-sourced from `apps/client/src/ui/element.ts`. | must |
| FR-9 | The UI regression harness probes, actions, fixtures and visual evidence are updated to the Espresso DOM, and `bun run test:ui:pr` (plus smoke/mature as configured) passes. | must |
| FR-10 | `conductor/product-guidelines.md`, `conductor/tech-stack.md`, `README.md` and `scripts/ui-regression/README.md` describe the Espresso visual system, bundled fonts and updated harness seams. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No change to `packages/sim`, save schema v26, cloud/server contracts, or three.js scene/atmosphere code; offline-only builds keep existing gating. |
| NFR-2 | No new runtime dependency; fonts are local woff2 assets with no network fetch; fallback stacks render if fonts fail. |
| NFR-3 | Every typed non-test module stays at or under the 12 KB client cap; new modules split along clear seams; CSS stays organised per surface behind token sources. |
| NFR-4 | Accessibility: visible `:focus-visible`, keyboard reachability and Escape return, labelled controls, no colour-only meaning, reduced-motion respected, and contrast gates met on Espresso surfaces. |
| NFR-5 | Build and runtime stay clean: `bun run build` succeeds, no new console errors, no horizontal page scroll, stable DOM focus/scroll behaviour at all required viewports. |
| NFR-6 | Tokens, fonts, spacing and element colours each have one source of truth; no per-surface duplicate hex definitions for theme colours. |
| NFR-7 | Mockup-only controls and preview tooling are not present in production builds; dev-only gallery/movelab remain outside the player-facing restyle. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Computed styles on shipped surfaces resolve to the Espresso tokens and bundled font families; no inset hairline frame/vignette exists; boot/failure plates and shared primitives render in Espresso. | FR-1 |
| AC-2 | At 1280x800 and 393x852, the ranch shows the top bar, sun-path day/AP meter, rail and Compass Ribbon; folio, picker, care, training selection, rename, graduate, hints, whispers, toasts and advance day work with keyboard/focus preserved. | FR-2 |
| AC-3 | Stable, Partner details tabs, Handbook tabs, Gift, Hall of Fame, Retire confirm, Legacy and Nursery render in Espresso and their flows/tests pass, including empty/disabled states. | FR-3 |
| AC-4 | Starter, Cup bracket/coaching/forfeit/results, Battle HUD, Spar setup and Live invite render in Espresso; pause/speed, kit/doctrine/notes, start/forfeit and real room flows work. | FR-4 |
| AC-5 | Settings, Cloud synced/error/queue, Leaderboards/ghosts, Recovery offer/confirm, Import confirm, Reset confirm and boot/failure plates render in Espresso and preserve offline, error, blocking and confirm behaviour. | FR-5 |
| AC-6 | Production capability parity is confirmed across all screens; truthful copy facts remain; mockup-only tooling is absent from production builds. | FR-6 |
| AC-7 | Required viewports (1280x800, 393x852, 852x393) show no horizontal scroll, no interactive occlusion, readable text, and a clean console for every screen family. | FR-7 |
| AC-8 | Automated a11y/contrast checks pass and recorded keyboard/focus/Escape/reduced-motion checks cover every modal, tab set, picker and the ranch HUD. | FR-7 |
| AC-9 | Legacy broadcast-kit styles are removed or audited as migrated, no dead selectors remain, and element hue/glyph tests confirm `ui/element.ts` remains the single source. | FR-8 |
| AC-10 | Updated UI regression scenarios and probes pass (`bun run test:ui:pr`, smoke/mature as applicable), with fresh desktop and phone screenshot evidence for every screen family. | FR-9 |
| AC-11 | Docs describe Espresso tokens/fonts, the new shell/surface structure, and the updated UI regression seams. | FR-10 |
| AC-12 | `bun run verify && bun run build` passes with confirmation that `packages/sim`, save schema, server, and scene/atmosphere files are unchanged. | NFR-1 |

## Edge Cases

- Offline/no-`VITE_API_ORIGIN` builds: no cloud/boards/live capability appears or
  behaves as before; no new UI depends on network availability.
- Corrupt save: recovery dialog opens before the starter screen and clear/reset
  remains gated; starter never overwrites corrupt bytes.
- Mid-cup refresh / active cup session: save import remains blocked, cup resume
  and forfeit confirmation still work.
- Cloud error state with pending local changes: queue count and retry messaging
  remain visible and truthful; cloud sync error does not overwrite local save.
- Long creature/ranch names, long trait/nursery copy, empty Stable/Hall/Nursery,
  locked moves, zero AP, max bond/condition edge rendering.
- Phone portrait and short landscape: ribbon, rail, popovers and modals must
  not clip controls, cover the 3D action area, or strand focus.
- Reduced-motion OS/in-game setting: no entrance animation lock or invisible
  content; font fallback loading failure keeps layout usable.
- Multiple rapid toggles (pause/speed, tabs, pickers, modals): focus returns to
  the invoking control and no stale panel remains open.

## Dependencies

- **Tracks:** none
- **External:** none; Gloock and Karla woff2 files are available in the
  repository under `docs/mockups/ranch-ui/assets/fonts/`.

## Open Questions & Assumptions

- **Assumption:** Mockup-only controls (Screens atlas, palette switcher,
  preview-error toggle, fake live codes) are reference tooling and are excluded
  from production; real production flows replace their illustrative behaviour.
- **Assumption:** Where the mockup simplifies copy/controls, production
  capabilities and truthful game facts win and are adapted into the Espresso
  hierarchy rather than removed.
- **Assumption:** Landscape phone (852x393) follows the same Espresso adaptation
  and mobile bar as portrait because the mockup only documents desktop and
  portrait.
- **Assumption:** 3D ranch/arena rendering and atmosphere remain untouched; the
  UI overlays adapt to the existing scene.
- **Assumption:** Boot and failure plates are player-facing and restyled; dev
  gallery/Move Lab are out of scope.
- **Assumption:** Existing save version v26 stays unchanged; UI-only changes do
  not bump the save schema.
- **Assumption:** Font files from the mockup assets (Gloock, Karla) are cleared
  for bundling in the client (SIL Open Font License families).

## References

- `docs/mockups/ranch-ui/concept-06-trailkeeper-all-screens.html` (approved
  Espresso reference, all screens and states)
- `docs/mockups/ranch-ui/THEMES.md` (Espresso tokens and comparison sheets)
- `docs/mockups/ranch-ui/screenshots/themes/espresso-*.png`
- `conductor/product-guidelines.md` (visual language, mobile bar, voice)
- `conductor/tech-stack.md` (client UI, responsive tiers, module caps)
- `conductor/workflow.md` (verification layers and evidence format)
- `scripts/ui-regression/README.md` (UI regression scenarios and seams)
