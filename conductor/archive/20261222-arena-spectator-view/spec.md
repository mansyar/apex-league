# Feature: Add a fixed wide Spectator arena camera and make it the default for new players

> **Stability:** Functional requirement (FR), non-functional requirement (NFR), and acceptance criterion (AC) IDs are stable. Removed requirements stay in the document as `Withdrawn` rather than being renumbered.

## Overview

Add a third arena camera mode, **Spectator**, alongside the existing **Cinematic** and **Broadcast** modes. Spectator holds a fixed wide view of the full arena court with both fighters always visible, with no panning, zooming, cuts, tracking moves, or punch shake. It becomes the default arena camera for fresh saves; existing saves keep their chosen camera and can select Spectator from Settings. The arena camera control is available in Settings from both the ranch and arena, and Move Lab also offers Spectator in its camera selector.

## Problem / Motivation

The current arena default is Cinematic, driven by a shot director that cuts between angles, tracks fighters, orbits on knockouts, and reacts to big hits. The alternate Broadcast mode still pans and zooms to track the action. Players who want to watch the whole fight calmly and read both creatures' positions find the camera distracting or confusing, and the existing camera row is only visible in arena Settings, making it hard to discover a calmer option before or during a battle.

Spectator gives the player a stable, readable full-court broadcast view while keeping the arena's crowd, lighting, hit feedback, and elemental effects alive. Making it the fresh-save default removes the confusing first-battle experience without taking Cinematic or Broadcast away from players who prefer them.

## Goals & Success Metrics

- A fresh save enters its first arena battle with the fixed wide Spectator view already active.
- During a Spectator battle the camera never pans, zooms, cuts, tracks fighters, or shakes from hits; the full playable court and both fighters remain visible on desktop and 393px-wide mobile viewports.
- Existing saves with Cinematic or Broadcast keep that choice after migrating, and players can switch between all three camera modes from Settings anywhere, with the change applying immediately and persisting.
- Cinematic and Broadcast keep their existing behaviors and tests; Move Lab offers Spectator too.
- Verification includes desktop and phone visual evidence and updated save-schema/product documentation.

## Scope

### In Scope

- New `spectator` arena camera style using a fixed wide arena shot (`establishingFraming`/arena framing adapted for viewport aspect), holding the full court in frame for the entire battle.
- Camera rig behavior for Spectator: active on arena entry, mid-battle style switch, rematches, resizes, and exit back to ranch; ignores director intents and hit shake; preserves ranch camera restore.
- Three-value arena camera setting (`spectator | cinematic | broadcast`) with fresh-save default `spectator`, save-schema migration/validation preserving existing choices, and setter support.
- Settings UI camera control visible from both ranch and arena, clearly labeled as the arena camera, cycling/selecting all three modes with accessible current-state labeling and immediate persistence.
- Move Lab camera selector includes Spectator.
- Tests for framing/rig behavior, settings control, save validation/migration/defaults, Move Lab, and affected fixtures.
- Deterministic desktop/phone visual evidence and documentation sync (`docs/save-schema.md`, `conductor/tech-stack.md`, `conductor/product-guidelines.md` as needed).

### Out of Scope

- Changing Cinematic shot grammar, Broadcast tracking math, or reduced-motion camera behavior for non-Spectator modes.
- New free-orbit/manual camera controls, camera collision, or spectator-specific HUD/DOM layout beyond the Settings camera control.
- Changes to combat/HUD layout, audio, input, ranch visuals, creature/sim balance, arena environment, or post-processing.
- Changing existing saves' camera choice automatically or removing Cinematic/Broadcast.
- New dependencies, textures, or external assets.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Add `spectator` to the arena camera style union and make `buildArena`/camera rig support a fixed wide shot that frames the entire playable court and both fighters with no pan, zoom, cut, tracking, or hit-shake camera motion. | must |
| FR-2 | Spectator must apply when entering the arena, when selected mid-battle, across rematches/resizes, and under reduced motion; leaving the arena must restore the ranch camera, and no spectator-only state may leak into other modes. | must |
| FR-3 | Extend the persisted arena camera setting to `spectator | cinematic | broadcast`: fresh saves default to `spectator`; valid existing saves keep `cinematic`/`broadcast` through migration; setter, validator, and save round-trip accept all three; invalid values remain rejected. | must |
| FR-4 | Show the arena camera control in Settings on both ranch and arena, labeled as the arena camera, displaying the current mode, allowing deterministic cycling/selection through all three modes, applying immediately, and persisting the chosen mode. | must |
| FR-5 | Preserve existing Cinematic and Broadcast behavior and settings flows, and add Spectator to the Move Lab camera selector. | must |
| FR-6 | Update affected documentation and produce deterministic desktop and mobile visual evidence for Spectator battle framing and the Settings camera control, with summarized outcomes in track verification docs. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Readability and framing: at desktop and phone portrait/landscape aspects, the fixed Spectator shot must keep the playable court and both fighters inside the viewport without clipping or HUD occlusion beyond existing UI; hit/arena feedback stays legible without camera motion. |
| NFR-2 | No new runtime dependencies, assets, textures, or backend changes; camera updates remain lightweight and avoid per-frame allocations or extra render passes. |
| NFR-3 | Accessibility and reduced motion: the Settings control must be keyboard/touch operable with an accessible name and current value, and must not rely on color alone; Spectator adds no camera shake or flash, and reduced motion behavior remains respected. |
| NFR-4 | Determinism and testability: framing/mode decisions remain pure or injectable, camera behavior is unit-testable, and no timing or randomness makes tests flaky. |
| NFR-5 | Resource/lifecycle safety: switching modes, exiting arena, resizing, or disposing/rebuilding the scene must leave no stale camera state, listeners, or leaked objects. |
| NFR-6 | Module-size and compatibility: non-test client/sim/UI-harness modules and CSS stay within the existing 16 KB raw-byte cap; save migrations remain non-destructive and preserve unrelated save data. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | In a Spectator arena battle, camera position/rotation/FOV stay stable across the full fight, including big hits and KO moments; no director tracking or shake moves the camera; both fighters and the playable court remain framed on desktop and 393px phone. | FR-1, NFR-1 |
| AC-2 | Switching to Spectator during a battle immediately holds the fixed wide shot; resizing and reduced-motion state keep Spectator fixed; leaving the arena restores the saved ranch orbit. | FR-2, NFR-3, NFR-5 |
| AC-3 | A fresh save serializes/deserializes with `arenaCamera: "spectator"`; migrated v26 saves retaining `cinematic` or `broadcast` remain valid; all three values round-trip and unknown values are rejected. | FR-3, NFR-6 |
| AC-4 | The Settings camera control is visible and operable from ranch and arena, shows the current mode, cycles through Spectator, Cinematic, and Broadcast without overflow at 393px, updates the live arena camera, and persists across reload. | FR-4, NFR-3 |
| AC-5 | Cinematic and Broadcast tests still pass unchanged in intent; Move Lab exposes and applies Spectator without errors. | FR-5 |
| AC-6 | Save-schema/product/tech docs are updated, visual evidence is captured for desktop and phone, and verification summaries link the evidence paths. | FR-6 |

## Edge Cases

- Selecting Spectator mid-battle while a Cinematic glide/director intent is active must cancel motion and show the fixed wide shot immediately.
- Toggling from Broadcast or Spectator into Cinematic/Broadcast must use the existing established-action behavior without leaving the camera between modes.
- Rapidly cycling the camera control must apply each resulting mode consistently and persist only the final selection.
- Resizing while in Spectator (desktop to narrow/portrait or phone rotation) must recompute wide framing for the new aspect without drift or clipping the playable court.
- Reduced-motion mode must keep Spectator fixed wide; non-Spectator reduced-motion behavior remains as before.
- Entering arena after a ranch camera orbit/zoom must save and restore the ranch view unchanged on exit.
- Existing saves at v26 with `cinematic` or `broadcast` must migrate without changing choice; fresh states at current save version default to `spectator`; older pre-v26 migrations continue to resolve to valid values.
- Settings opened from ranch must show the arena camera control and persist the choice before any battle starts; closing/reopening Settings reflects the current value.
- Missing/corrupt camera values in saves remain rejected/fallback per existing save-loading contract, without crashing Settings.

## Dependencies

### Tracks

- None (builds on existing camera, save, Settings, and Move Lab code).

### External

- None.

## Open Questions & Assumptions

All design questions were answered during the interview:

- Spectator uses the fixed wide arena shot (full court, both fighters visible, no pan/zoom/cuts/shake).
- Add Spectator alongside Cinematic and Broadcast; fresh saves default to Spectator; existing saves keep their choice and can select Spectator.
- The arena camera control is always visible in Settings from ranch and arena, and Move Lab also includes Spectator.
- The save schema will bump its version for the new enum value with a non-destructive migration that preserves existing choices.
- Visual evidence lives under the gitignored `.conductor/evidence/20261222-arena-spectator-view/` directory and is summarized in track verification docs.

No open questions remain.

## References

- `apps/client/src/camera/{types,rig,presets,input,shake}.ts`
- `apps/client/src/scene-logic/framing.ts`
- `apps/client/src/app/{arena,scene-sync}.ts`, `apps/client/src/scene.ts`, `apps/client/src/scene/types.ts`
- `apps/client/src/hud/settings.ts`, `apps/client/src/settings-modal.ts`, `apps/client/src/settings-modal-parts.ts`, `apps/client/src/base.css`
- `apps/client/src/movelab/{panel,lab}.ts`
- `packages/sim/src/state.ts`, `packages/sim/src/save/{schema.ts,migrate.ts,migrations/index.ts,validators/session.ts}`
- `docs/save-schema.md`, `conductor/tech-stack.md`, `conductor/product-guidelines.md`
- `scripts/ui-regression/` (visual evidence harness)
