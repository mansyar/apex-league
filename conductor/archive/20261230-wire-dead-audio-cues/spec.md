# Wire dead audio cues and pause music beds on hidden tabs — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Wire the existing dead presentation audio cues (`evolution`, `graduation`, `cup-transition`, `ui-navigate`, `ui-confirm` and their `-calm` variants), activate the unused `cup.ogg` music bed during active cup flows, connect remaining distinct combat/verdict cues where appropriate, and pause/resume `MusicBeds` when the browser tab is hidden or shown.

## Problem / Motivation

The 2026-12-30 Sandfall-bar critique found that 16 of 32 bundled audio files are dead code: `cueForPresentationEvent` has zero production callers, `evolution`/`graduation`/`cup-transition`/UI actions play no presentation cue, `beds.setScene("cup")` is never called (leaving the bundled 586 KB `cup.ogg` unused), `ko-bell` and `verdict-1` are never returned by `cueForStep`, and `apps/client/src/app/runtime.ts` never suspends `audio.beds` on `visibilitychange`, so music keeps playing in background tabs.

## Goals & Success Metrics

- **Goal:** Every bundled milestone/cup/UI presentation cue fires at its intended game moment, respecting `muted`, `reducedMotion`, and `instant` dump gates, and background tabs never leak music.
- **Metric:** Zero dead `PresentationCueId` handlers in `apps/client/src/`, `beds.setScene("cup")` called in active cup flow, `MusicBeds` paused on hidden tab and resumed on visible tab, and regression unit tests passing.

## Scope

### In Scope

- Exposing a presentation-cue dispatch bridge in `apps/client/src/app/audio.ts` backed by `cueForPresentationEvent`.
- Wiring `evolution`, `graduation`, `cup-transition`, `ui-navigate`, and `ui-confirm` cues at their real app hooks (without spamming on passive re-renders).
- Wiring `beds.setScene("cup")` during active cup bracket/transition screens (switching to `"arena"` in live bouts and back to `"ranch"` on exit).
- Wiring `ko-bell` / `verdict-1` where semantically distinct (e.g., victory vs defeat or KO punctuation) without breaking existing cue-table contracts, and explicitly documenting any still-deferred `.ogg` assets left for `RM-44`.
- Adding explicit tab-visibility pause/resume support on `MusicBeds` and wiring it into `apps/client/src/app/runtime.ts`.

### Out of Scope

- Replacing the CC0 `.ogg` assets or building the Web Audio API mixer overhaul (tracked in `RM-44`).
- Ambient meadow/crowd soundscapes (tracked in `RM-44`).
- Draft Day starter screen redesign (`RM-40`) or battle hit-stop/camera changes (`RM-41`).

## Bug Details

- **Reproduction steps:**
  1. Evolve a creature, open the Cup screen, confirm graduation, or navigate modal/CTA actions with audio unmuted: presentation cues never play and `cup.ogg` never plays.
  2. Switch browser tab to hidden while music is playing: the music bed continues playing.
- **Expected behavior:** Milestone/cup/UI cues play via `cueForPresentationEvent` (honoring mute, calm variants, and instant dumps); cup bracket flow uses the `"cup"` bed; hiding the tab pauses music beds and showing it resumes them (unless muted).
- **Actual behavior:** `cueForPresentationEvent` has zero callers, `beds.setScene("cup")` is never called, and `createRuntime` pauses only `scene`, `staging`, `spar`, and `cup` — not `audio.beds`.
- **Root-cause hypothesis:** Phase 2 wiring of `20261117-polish-showcase` presentation cues was left incomplete, `cup` scene selection was omitted during cup flow integration, and `runtime.ts` was never passed the audio bed handle.
- **Regression test:** Pure unit tests proving presentation cues dispatch through `cueForPresentationEvent` (including calm/muted/instant gates), `cup` bed activates on cup open and restores on exit, and `runtime.apply({ kind: "visibility", status: "hidden" })` pauses `MusicBeds` and `"visible"` resumes it.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Expose `playPresentationCue(event, instant?)` on `AudioWiring` in `apps/client/src/app/audio.ts` routed through `cueForPresentationEvent`, honoring `muted`, `reducedMotion`, and `instant` gates, and ensure every `PresentationCueId` resolves cleanly in `cueUrls.ts` / `playCue.ts` / `player.ts`. | must |
| FR-2 | Wire `evolution` on stage evolution in `apps/client/src/app/hud-screen.ts`, `graduation` on graduation confirm/complete flow, `cup-transition` on cup open/round advance, and restrained `ui-navigate` / `ui-confirm` on key modal/CTA interactions without double-firing or firing on render. | must |
| FR-3 | Activate `beds.setScene("cup")` while the Cup overlay/bracket flow is open (switching to `"arena"` during live cup bouts and returning to `"cup"` or `"ranch"` cleanly on bout/cup exit), and wire `verdict-1` / `ko-bell` where distinct without silent errors. | must |
| FR-4 | Add `setPaused(paused: boolean)` (or equivalent pause/resume gate) to `MusicBeds` and call it from `apps/client/src/app/runtime.ts` whenever `renderLoop` transitions between running and paused (including tab opened in background). | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Keep all touched modules within the repo's 16 KB client module-size cap. |
| NFR-2 | Do not touch `apps/client/src/starter.ts`, `starter.css`, `main.ts` starter block, `dense-*.ts`, `staging.ts`, or `camera/rig.ts` so parallel tracks `RM-40` and `RM-41` remain conflict-free. |
| NFR-3 | Do not break existing autoplay unlock semantics, mute toggling, or reduced-motion calm/instant rules. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `cueForPresentationEvent` is called in production via `AudioWiring.playPresentationCue`, and unit tests verify muted → `null`, `instant: true` → `null`, and `reducedMotion: true` → `-calm` variants. | FR-1 |
| AC-2 | Unit tests verify `evolution`, `graduation`, `cup-transition`, `ui-navigate`, and `ui-confirm` invoke `playPresentationCue` at their intended handlers without firing during passive updates. | FR-2 |
| AC-3 | Cup flow invokes `beds.setScene("cup")`, switches to `"arena"` during bouts, and restores `"ranch"` on cup exit; `ko-bell` / `verdict-1` mapping is covered by unit tests (and any deferred unused `.ogg` files are noted in `docs`/credits or phase verification for `RM-44`). | FR-3 |
| AC-4 | `MusicBeds` stops/pauses playback when `setPaused(true)` is called and resumes only when unpaused, unlocked, and unmuted; `runtime.ts` forwards `renderLoop` pause changes to `audio.beds` (verified by unit tests). | FR-4 |

## Edge Cases

- Browser tab starts hidden at boot (`document.hidden === true`) — music bed must stay parked until visible AND unlocked.
- Cup bout exits back to an open Cup bracket screen vs exiting straight to Ranch — music bed must match the visible surface, never stuck on `"arena"` or `"cup"`.
- Reduced-motion instant dumps suppress all presentation cues so stacked sounds never burst.
- Missing optional `beds` dependency in existing `createRuntime` test stubs degrades safely without breaking stubs.

## Dependencies

- **Tracks:** none
- **External:** none

## Open Questions & Assumptions

- **Assumption:** Wiring `verdict-1` for defeat/rival-win vs `verdict-0` for player-win (or keeping `verdict-0` fallback when outcome is omitted) preserves backward compatibility with existing `cueForStep` tests.
- **Assumption:** `main.ts` already passes `audio.beds` or `createRuntime` can accept an optional `audioBeds?: Pick<MusicBeds, "setPaused">` dependency wired from `apps/client/src/app/` without editing `main.ts` starter logic (verify call site in Phase 1/2).

## References

- `docs/reviews/2026-12-30-antigravity-neon-sandfall-critique.md` (P0-1)
- `conductor/roadmap.md` (`RM-39`, follow-up `RM-44`)
