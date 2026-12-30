# Replace mismatched SFX and music with a Web Audio API mixer, cohesive elemental sound families, ambient beds, and milestone stingers — Implementation Plan

> **Branch:** `feat/20261230-webaudio-mixer-soundscape`
> **Base:** `main` @ `fb36d69719ec32467495fe6072e266be986bcfa9`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Web Audio API Mixer Core & Lifecycle

- **Goal:** Build a testable, zero-dependency Web Audio API `AudioContext` mixer with bus routing, limiter, sample-accurate gain ramps, ducking, tab-visibility suspend/resume, and silent fallback.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-7, NFR-1, NFR-2, NFR-3, NFR-4, AC-1, AC-2, AC-3, AC-4
- **Touches:** `apps/client/src/audio/mixer.ts`, `apps/client/src/audio/mixer.test.ts`, `apps/client/src/audio/player.ts`, `apps/client/src/audio/duck.ts`, `apps/client/src/audio/variation.ts`, `apps/client/src/audio/*.test.ts`
- **Verification:** `bun run test:fast`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 1b6f43ff
- **Evidence:** conductor/tracks/20261230-webaudio-mixer-soundscape/verification/phase-1.md

- [x] **P1.T1: Build `mixer.ts` AudioContext graph and bus automation** — covers: FR-1, FR-2, FR-3
  - [x] **P1.T1.1: Create injectable `AudioContext` factory with `music`, `sfx`, `ambience`, `duck` gain nodes feeding a master `DynamicsCompressorNode` → destination and silent no-op fallback**
  - [x] **P1.T1.2: Implement sample-accurate gain ramp helpers (`cancelScheduledValues` + `linearRampToValueAtTime`), gesture-gated `unlock()`/`resume()`, and hidden-tab `setPaused()` → `suspend()`/`resume()`**
- [x] **P1.T2: Add round-robin / bounded pitch-and-gain micro-variation helper** — covers: FR-4
  - [x] **P1.T2.1: Add `variation.ts` providing deterministic bounded detune/gain offsets and voice-cap gating for rapid hit streams**
- [x] **P1.T3: Add fake-`AudioContext` unit tests for mixer lifecycle and ducking** — covers: AC-1, AC-2, AC-3, AC-4
  - [x] **P1.T3.1: Verify routing, crossfades, ducking envelopes, mute/volume clamping, pause/resume, variation bounds, and silent fallback without hardware**

## Phase 2: Cohesive Elemental SFX Families & Milestone Stingers

- **Goal:** Replace `HTMLAudioElement.cloneNode` SFX playback with pure synthesized recipes covering all 6 elements, combat/whiff/crowd cues, care/UI cues, milestone stingers, and calm reduced-motion variants.
- **Depends on:** Phase 1
- **Covers:** FR-5, FR-7, NFR-2, NFR-3, AC-5
- **Touches:** `apps/client/src/audio/synth-sfx.ts`, `apps/client/src/audio/synth-elements.ts`, `apps/client/src/audio/synth-stingers.ts`, `apps/client/src/audio/playCue.ts`, `apps/client/src/audio/cues.ts`, `apps/client/src/audio/cueUrls.ts`, `apps/client/src/audio/careCues.ts`, `apps/client/src/audio/synth-sfx.test.ts`, `apps/client/src/audio/*.test.ts`
- **Verification:** `bun run test:fast`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** d16cc0f3
- **Evidence:** conductor/tracks/20261230-webaudio-mixer-soundscape/verification/phase-2.md

- [x] **P2.T1: Author cohesive Web Audio synthesis recipes for 6 elements and combat cues** — covers: FR-5
  - [x] **P2.T1.1: Create `synth-elements.ts` for distinct Fire, Water, Plant, Electric, Earth, and Wind attack/impact textures (plus calm variants)**
  - [x] **P2.T1.2: Create `synth-sfx.ts` for melee/plate impacts, whiff whooshes, KO bell, crowd gasp/cheer shimmer, care cues, and UI navigate/confirm clicks with finite stop times and node cleanup**
- [x] **P2.T2: Author bespoke harmonic milestone stingers** — covers: FR-5
  - [x] **P2.T2.1: Create `synth-stingers.ts` for `evolution`, `graduation`, `cup-transition`, `dawn-chime`, and `verdict-0`/`verdict-1` (with calm variants) sharing the game's core motif**
- [x] **P2.T3: Swap `playCue.ts` to the Web Audio mixer keeping all public signatures intact** — covers: FR-5, FR-7, AC-5
  - [x] **P2.T3.1: Route `createCuePlayer` through `mixer.ts` + synth modules with zero `HTMLAudioElement` or `cloneNode` calls, and ensure every `AnyCueId` maps to a tested synth recipe**

## Phase 3: Procedural Musical Beds, Asset Cleanup & Credits Truth

- **Goal:** Replace clashing `.ogg` music beds and `setInterval` staircase fades with cohesive procedural Web Audio beds (`ranch`, `arena`, `cup` + calm variants), retire obsolete `.ogg` files, and update `CREDITS.md`.
- **Depends on:** Phase 2
- **Covers:** FR-2, FR-6, FR-7, FR-8, NFR-1, NFR-2, NFR-3, AC-6, AC-7, AC-8
- **Touches:** `apps/client/src/audio/synth-beds.ts`, `apps/client/src/audio/musicBeds.ts`, `apps/client/src/audio/beds.ts`, `apps/client/src/audio/synth-beds.test.ts`, `apps/client/src/audio/*.test.ts`, `apps/client/public/audio/**`
- **Verification:** `bun run test:fast && bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** a7a1466d
- **Evidence:** conductor/tracks/20261230-webaudio-mixer-soundscape/verification/phase-3.md

- [x] **P3.T1: Build cohesive procedural musical/ambient beds** — covers: FR-6
  - [x] **P3.T1.1: Implement `synth-beds.ts` with unified acoustic-folk-meets-sports-anthem motif beds for `ranch`, `arena`, and `cup` (plus calm reduced-motion mixes) using AudioContext lookahead scheduling**
- [x] **P3.T2: Migrate `musicBeds.ts` away from `setInterval` staircase fades** — covers: FR-2, FR-6, FR-7
  - [x] **P3.T2.1: Drive scene crossfades, ducking, mute, volume, and hidden-tab pause purely through `mixer.ts` while keeping `MusicBeds` / `createMusicBeds` public contracts identical**
- [x] **P3.T3: Retire obsolete `.ogg` assets, update `CREDITS.md`, and verify** — covers: FR-8, AC-6, AC-7, AC-8
  - [x] **P3.T3.1: Remove obsolete clashing `.ogg` files under `apps/client/public/audio/`, update `CREDITS.md` for procedural Web Audio synthesis, confirm all audio modules stay under 16 KB, and run `bun run test:fast && bun run verify && bun run build`**

## Phase R1: Review Fixes

- **Goal:** Resolve Round 1 review findings F1, F2, F3, F4, and F7.
- **Depends on:** Phase 3
- **Covers:** F1, F2, F3, F4, F7
- **Touches:** `apps/client/src/audio/synth-beds.ts`, `apps/client/src/audio/synth-beds.test.ts`, `apps/client/src/audio/musicBeds.ts`, `apps/client/src/audio/musicBeds.test.ts`, `apps/client/src/audio/mixer.ts`, `apps/client/src/audio/mixer.test.ts`, `apps/client/src/audio/cueUrls.ts`, `apps/client/src/audio/cueUrls.test.ts`, `apps/client/src/audio/cues.ts`, `apps/client/src/audio/careCues.ts`, `apps/client/src/audio/player.ts`
- **Verification:** `bun run check && bun run test:fast && bun run lint && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** cc913afa
- **Evidence:** conductor/tracks/20261230-webaudio-mixer-soundscape/verification/phase-R1.md

- [x] **R1.T1: Resolve F1 (`BedScheduler.active` node cleanup on `onended`)** — covers: F1
- [x] **R1.T2: Resolve F2 (cancel pending fade-out timer when `setVolume` > 0 or `resume()` runs mid-fade)** — covers: F2
- [x] **R1.T3: Resolve F3 (`WebAudioMixer` resume from `"interrupted"` state within 16 KB cap)** — covers: F3
- [x] **R1.T4: Resolve F4 & F7 (remove dead `cueUrl` `.ogg` map, add `.ogg` literal audit, refresh stale JSDoc)** — covers: F4, F7
