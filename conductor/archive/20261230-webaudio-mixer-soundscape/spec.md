# Replace mismatched SFX and music with a Web Audio API mixer, cohesive elemental sound families, ambient beds, and milestone stingers — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Replace the `HTMLAudioElement.cloneNode(true)` playback layer, 100 ms `setInterval` fade polling, and tonally clashing CC0 audio clips with a pure Web Audio API `AudioContext` mixer and unified procedural synthesis palette covering all 6 elemental SFX families, combat/whiff/crowd cues, emotional milestone stingers, and cohesive `ranch`/`arena`/`cup` music beds (with calm reduced-motion variants).

## Problem / Motivation

The Sandfall-bar critique ([docs/reviews/2026-12-30-antigravity-neon-sandfall-critique.md](../../../docs/reviews/2026-12-30-antigravity-neon-sandfall-critique.md), **P0-1**) noted that even after `RM-39` wired the dead cues and hidden-tab pause:
- `apps/client/src/audio/playCue.ts` clones an `HTMLAudioElement` on every hit (fragile and jittery on iOS Safari, zero pitch/gain micro-variation across rapid impacts).
- `apps/client/src/audio/musicBeds.ts` relies on a permanent 100 ms `setInterval` staircase fade instead of sample-accurate Web Audio gain ramps.
- Every elemental projectile (Water, Plant, Earth, Wind, Electric, Fire) triggers the same sci-fi laser sound (`laserLarge_000.ogg`), `evolution`/`graduation` sound like UI switch clicks (`switch30`/`switch38`), and music beds clash across medieval lute, 8-bit chiptune, and synth battle genres.

## Goals & Success Metrics

- **Goal:** Give Apex League one cohesive, responsive, zero-dependency, offline Web Audio soundscape worthy of a flagship indie studio.
- **Metric:** Zero `HTMLAudioElement.cloneNode` or `setInterval` fade timers in `apps/client/src/audio/`; all 6 elements, whiff/hit/KO, crowd ambience, milestone stingers, and 3 scene music beds synthesize cleanly through the Web Audio mixer with sample-accurate ramps, tab-visibility suspend/resume, and full silent fallback in headless/no-audio environments.

## Scope

### In Scope

- Pure Web Audio API `AudioContext` mixer under `apps/client/src/audio/` with master/music/sfx/ducking gain buses, sample-accurate `linearRampToValueAtTime` / `setTargetAtTime` ramps, gesture-gated `unlock()` + `resume()`, hidden-tab `suspend()`/`resume()`, and deterministic/seeded or bounded micro-variation across pitch and gain.
- Pure Web Audio synthesis recipes for:
  - 6 cohesive **elemental SFX families** (`fire`, `water`, `plant`, `electric`, `earth`, `wind`) plus calm reduced-motion variants.
  - Combat & ambience cues: `melee-hit` pool, `hit-plate`, whiff whoosh, `ko-0`, `ko-bell`, crowd gasp/cheer ambience, `verdict-0` / `verdict-1`.
  - Ranch care cues (`care-feed`, `care-pet`, `care-play`, `care-rest`, `care-treat`, `dawn-chime`) and UI cues (`ui-navigate`, `ui-confirm`, calm variants).
  - Bespoke **milestone stingers**: `evolution`, `graduation`, `cup-transition`, hatch/promotion motifs (and calm variants).
- Cohesive procedural **musical & ambient beds** for `ranch`, `arena`, and `cup` (warm acoustic-folk-meets-sports-anthem tonal palette sharing a unified harmonic motif, with calm reduced-motion variants, seamless looping, smooth crossfades, and ducking support).
- Remove or retire the mismatched `.ogg` files under `apps/client/public/audio/` once replaced by pure synthesis, and update `apps/client/public/audio/CREDITS.md` to accurately reflect the procedural Web Audio synthesis engine.
- Preserve existing public APIs/exports consumed by `apps/client/src/app/{audio,arena,runtime,hud-screen,screens}.ts` and `main.ts` so zero caller edits outside `apps/client/src/audio/**` are required.

### Out of Scope

- New npm audio dependencies (pure browser Web Audio API only).
- Editing `apps/client/src/app/**`, `apps/client/src/hud/**`, `apps/client/src/battleHud*.ts`, or CSS files (disjoint from `RM-42` and `RM-45`).
- Changing save schema (`save.settings.muted`, `musicVolume`, `sfxVolume` remain unchanged).
- Re-wiring caller cue triggers already landed in `RM-39`.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Implement a Web Audio API mixer owning an injectable `AudioContext` (lazy-created on first gesture unlock) with separate `music`, `sfx`, `ambience`, and `duck` gain nodes, sample-accurate gain ramps, and zero `HTMLAudioElement.cloneNode` usage. | must |
| FR-2 | Music bed transitions (`ranch`, `arena`, `cup`, `null`) crossfade smoothly using Web Audio `AudioParam` gain automation with zero `setInterval` staircase polling. | must |
| FR-3 | Calling `setPaused(true)` / `setPaused(false)` (hidden-tab lifecycle) cleanly suspends/resumes the mixer's `AudioContext` and stops scheduling new bed voices while paused; `setMuted` and `setVolumes` ramp gains smoothly without clicks/pops. | must |
| FR-4 | Repeated impacts/cues apply bounded pitch and gain micro-variation (deterministic round-robin or seeded PRNG helper) so rapid hits never sound robotic or identical. | must |
| FR-5 | Synthesize distinct, cohesive elemental SFX for all 6 elements (`fire`, `water`, `plant`, `electric`, `earth`, `wind`), whiff whooshes, melee/plate impacts, KO bell, and calm reduced-motion variants, plus bespoke harmonic stingers for `evolution`, `graduation`, `cup-transition`, `dawn-chime`, and `verdict`. | must |
| FR-6 | Synthesize cohesive procedural music/ambient beds for `ranch` (warm pastoral folk), `arena` (driving broadcast pulse + subtle crowd shimmer), and `cup` (elevated brass/anthem motif), sharing one consistent harmonic palette and offering calm reduced-motion mixes. | must |
| FR-7 | Retain full backwards compatibility with `AudioPlayer`, `MusicBeds`, `createMusicBeds`, `createCuePlayer`, `cueForStep`, `cueForPresentationEvent`, `careCueForEvent`, and `duck` signatures; gracefully fall back to silent no-op when `AudioContext` is absent or throws. | must |
| FR-8 | Remove obsolete clashing `.ogg` binaries from `apps/client/public/audio/` (reducing bundle weight to zero audio binary bloat) and update `apps/client/public/audio/CREDITS.md` to document the synthesized Web Audio palette. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Zero new npm dependencies; 100% offline, zero-network playback. |
| NFR-2 | Every source module under `apps/client/src/audio/` stays within the `16 KB` raw-byte size cap. |
| NFR-3 | All synth voices enforce finite envelopes and explicit node cleanup (`onended` disconnect / stop time) so prolonged fights or ranch sessions never leak audio nodes or clip above unity gain (master limiter/compressor safety). |
| NFR-4 | Injectable fake `AudioContext` lets Bun unit tests verify mixer routing, gain ramps, ducking, pause/resume, voice scheduling, and silent fallback deterministically with zero browser audio hardware. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | No file in `apps/client/src/audio/` calls `cloneNode` or uses `setInterval` for music fades. | FR-1, FR-2 |
| AC-2 | Unit tests with a fake `AudioContext` verify bus creation (`music`, `sfx`, `duck`, master limiter), `linearRampToValueAtTime`/`setTargetAtTime` crossfades, mute/volume clamping, and ducking envelopes. | FR-1, FR-2, FR-3 |
| AC-3 | Unit tests verify `setPaused(true)` suspends the `AudioContext` and stops scheduling new phrases, and `setPaused(false)` resumes cleanly. | FR-3 |
| AC-4 | Unit tests verify rapid cue triggers apply bounded pitch/gain variation across round-robin steps. | FR-4 |
| AC-5 | Every `AnyCueId` (plus elemental variants for all 6 elements, whiff, and milestone stingers) maps to a tested procedural synth recipe with finite stop time and calm-variant attenuation/softening. | FR-5 |
| AC-6 | All 3 scenes (`ranch`, `arena`, `cup`) plus calm variants schedule cohesive note/bed graphs via the mixer and share motif metadata without runtime errors. | FR-6 |
| AC-7 | Existing `apps/client/src/audio/*.test.ts` and full `apps/client` typecheck/build pass with zero caller changes outside `apps/client/src/audio/**`; missing/throwing `AudioContext` degrades silently. | FR-7, NFR-4 |
| AC-8 | Obsolete `.ogg` files are removed and `CREDITS.md` reflects procedural Web Audio synthesis; all audio modules pass the `16 KB` size guard. | FR-8, NFR-2 |

## Edge Cases

- **iOS Safari autoplay unlock:** `AudioContext` may start in `"suspended"` state and refuse playback until a real `pointerdown`/`keydown` gesture calls `unlock()` → `ctx.resume()`. Any pre-unlock play request is dropped silently without throwing or queuing bursts.
- **No `AudioContext` (Bun/Node/SSR/restricted browser):** Factory returns a silent no-op handle cleanly.
- **Rapid scene flaps (`ranch` → `arena` → `ranch`):** Canceling scheduled values (`cancelScheduledValues`) before setting new ramps prevents abrupt jumps or overlapping beds.
- **Voice explosion during fast-forward (`2x`/`4x`):** Gate or cap concurrent SFX voices (e.g., max simultaneous hits/voices) and route through a master `DynamicsCompressorNode` so audio never distorts or leaks nodes.
- **Zero volume / muted:** Skip scheduling synth voices when muted or `sfx <= 0` so zero unnecessary nodes are created.

## Dependencies

- **Tracks:** none (`RM-39` / `20261230-wire-dead-audio-cues` is already merged on `main` at `b85c64cb`)
- **External:** none (native browser Web Audio API)

## Open Questions & Assumptions

- **Assumption:** User selected **Pure Web Audio synthesis** for all elemental SFX, stingers, and cohesive beds (zero binary bloat, fully unified palette) via decision modal.
- **Assumption:** Keep existing `AnyCueId` identifiers working seamlessly so `app/*.ts` and `main.ts` callers need zero edits; elemental dispatch reads existing `element` context where available inside `cueForStep` / `audio/` helpers (defaulting cleanly when omitted).

## References

- [Sandfall-Bar Craft & Product Critique — P0-1](../../../docs/reviews/2026-12-30-antigravity-neon-sandfall-critique.md)
- Roadmap item: `RM-44`
