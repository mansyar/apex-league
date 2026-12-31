# Audio Credits & Synthesis Architecture

Apex League uses **100% procedural Web Audio API synthesis** — zero bundled
binary audio files (`.ogg`/`.mp3`/`.wav`), zero third-party sample packs, zero
runtime network requests, and zero external audio dependencies.

Every sound effect, milestone stinger, and music bed is generated in real time
through `apps/client/src/audio/mixer.ts` (`WebAudioMixer`) using one shared
`AudioContext`, separate `music`, `ambience`, `sfx`, and `duck` gain buses, and
a master `DynamicsCompressorNode` limiter.

## Shared Harmonic Palette

- **Key:** `D-major` (`MOTIF_ROOT_HZ = 293.66` Hz, `D4`)
- **Apex Motif:** `D - F# - A - C# - E` (`[0, 4, 7, 11, 14]` semitones)
- **Reduced Motion:** Calm variants soften filter cutoffs, lower peak gain, and
  simplify upper shimmer and percussive density.

## Synthesized Cues (`CUE_IDS`)

All 26 `AnyCueId` entries are synthesized in-process by `synth-elements.ts`,
`synth-sfx.ts`, and `synth-stingers.ts`:

| Cue ID | Synthesis Module | Recipe Summary |
| --- | --- | --- |
| `melee-hit` | `synth-sfx.ts` | Layered body thump + filtered noise snap with micro-variation |
| `melee-hit-calm` | `synth-sfx.ts` | Softened lowpass melee impact |
| `hit-plate` | `synth-sfx.ts` | Metallic plate strike partials + crisp transient |
| `hit-plate-calm` | `synth-sfx.ts` | Attenuated warm plate tap |
| `fire` | `synth-elements.ts` | Roaring bandpass noise + crackling ember pop |
| `fire-calm` | `synth-elements.ts` | Softened flame swoosh |
| `ko` | `synth-sfx.ts` | Heavy sub drop + filtered impact burst |
| `ko-bell` | `synth-stingers.ts` | Resonant D5 inharmonic stadium ring bell |
| `verdict-0` | `synth-stingers.ts` | Triumphant 4-note D-major Apex motif cadence |
| `verdict-1` | `synth-stingers.ts` | Dignified descending D-major resolution |
| `care-feed` | `synth-sfx.ts` | Gentle crunchy/munching filtered bursts |
| `care-rest` | `synth-sfx.ts` | Soft airy exhale pad |
| `care-treat` | `synth-sfx.ts` | Sparkling ascending chime pair |
| `care-play` | `synth-sfx.ts` | Bouncy plucked triad hop |
| `care-pet` | `synth-sfx.ts` | Warm harmonic purr/pluck |
| `dawn-chime` | `synth-stingers.ts` | Pastoral A4 → D5 → F#5 morning bell motif |
| `ui-navigate` | `synth-sfx.ts` | Light wooden/sine focus tick |
| `ui-navigate-calm` | `synth-sfx.ts` | Muted low-energy focus tick |
| `ui-confirm` | `synth-sfx.ts` | Crisp two-tone D-major confirmation tap |
| `ui-confirm-calm` | `synth-sfx.ts` | Softened confirmation tap |
| `cup-transition` | `synth-stingers.ts` | Stadium fanfare rise (D → A → D5) |
| `cup-transition-calm` | `synth-stingers.ts` | Softened stadium fanfare |
| `evolution` | `synth-stingers.ts` | Warm bass anchor + ascending Dmaj9 shimmer |
| `evolution-calm` | `synth-stingers.ts` | Softened Dmaj9 evolution bloom |
| `graduation` | `synth-stingers.ts` | IV → V → I D-major chord resolution |
| `graduation-calm` | `synth-stingers.ts` | Softened graduation chord cadence |

Additional elemental SFX families (`water`, `plant`, `electric`, `earth`,
`wind`) live in `apps/client/src/audio/synth-elements.ts`; whiff whooshes and
crowd gasp/cheer ambience live in `apps/client/src/audio/synth-sfx.ts`.

## Procedural Music & Ambient Beds (`BED_SCENES`)

All three scene beds are scheduled with one-shot lookahead timeouts in
`apps/client/src/audio/synth-beds.ts` and crossfaded via `AudioParam` gain
ramps in `apps/client/src/audio/musicBeds.ts`:

| Scene ID | Tempo | Key | Synthesis Recipe |
| --- | --- | --- | --- |
| `ranch` | 86 BPM | `D-major` | Warm pastoral Dmaj7 → G → A → D pad, plucked folk arpeggio, and filtered breeze shimmer |
| `arena` | 124 BPM | `D-major` | Driving D → Bm → G → A bass ostinato, kick/brush pulse, subtle Apex motif hook, and distant crowd shimmer |
| `cup` | 132 BPM | `D-major` | Elevated G → A → Bm → D brass-softened pad, heroic Apex motif lead, steady pulse, and warm crowd glow |

All legacy CC0 `.ogg` assets (`sfx/*.ogg`, `jingles/*.ogg`, `music/*.ogg`)
have been retired and removed.
