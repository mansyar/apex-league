/**
 * Bespoke harmonic milestone stingers and the shared Apex League D-major motif
 * metadata (reused by Phase 3 `synth-beds.ts` so SFX, stingers, and music beds
 * share one cohesive tonal center). Zero UI switch clicks.
 */

import type { AudioContextLike, AudioNodeLike, WebAudioMixer } from "./mixer"
import {
  emptyVoiceInfo,
  mergeVoiceInfo,
  playTone,
  type SynthVoiceInfo,
  safeUnit,
} from "./synth-elements"

/** Shared harmonic key for Apex League stingers and procedural music beds. */
export const MOTIF_KEY = "D-major"

/** Root frequency of the shared motif (`D4`). */
export const MOTIF_ROOT_HZ = 293.66

/** Hopeful major-9th motif intervals (D, F#, A, C#, E). */
export const MOTIF_SEMITONES = [0, 4, 7, 11, 14] as const

/** Shift a root frequency by an equal-temperament semitone offset. */
export function semitoneToHz(rootHz: number, semitones: number): number {
  return rootHz * 2 ** (semitones / 12)
}

/** Convert a MIDI note number to frequency in Hz (`A4 = 69 = 440 Hz`). */
export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

/** Precomputed Dmaj9 chord frequencies derived from the shared motif root. */
export const MOTIF_CHORD_HZ: readonly number[] = MOTIF_SEMITONES.map((semi) =>
  semitoneToHz(MOTIF_ROOT_HZ, semi),
)

/** Every milestone/punctuation cue handled by {@link playStinger}. */
export const STINGER_IDS = [
  "evolution",
  "evolution-calm",
  "graduation",
  "graduation-calm",
  "cup-transition",
  "cup-transition-calm",
  "dawn-chime",
  "verdict-0",
  "verdict-1",
  "ko-bell",
] as const

/** Union of milestone stinger identifiers. */
export type StingerId = (typeof STINGER_IDS)[number]

/** Type guard matching any {@link StingerId}. */
export function isStingerId(value: unknown): value is StingerId {
  return (
    typeof value === "string" &&
    (STINGER_IDS as readonly string[]).includes(value)
  )
}

/** Optional playback overrides for stinger recipes. */
export interface StingerOptions {
  /** Use softened calm dynamics and lower filter cutoff. */
  readonly calm?: boolean
}

const CALM_GAIN_SCALE = 0.62
const CALM_CUTOFF_SCALE = 0.68

function note(
  ctx: AudioContextLike,
  dest: AudioNodeLike,
  semitone: number,
  offsetSec: number,
  durationSec: number,
  peakGain: number,
  cut: number,
  type: "sine" | "triangle" = "triangle",
  attackSec = 0.015,
): SynthVoiceInfo {
  const hz = semitoneToHz(MOTIF_ROOT_HZ, semitone)
  return playTone(ctx, dest, {
    type,
    freqStart: hz,
    filterType: "lowpass",
    filterFreqStart: Math.max(320, hz * 3.4) * cut,
    filterFreqEnd: Math.max(240, hz * 1.8) * cut,
    filterQ: 0.7,
    attackSec,
    durationSec,
    peakGain,
    offsetSec,
  })
}

function playEvolution(
  ctx: AudioContextLike,
  dest: AudioNodeLike,
  g: number,
  cut: number,
  calm: boolean,
): SynthVoiceInfo {
  const atk = calm ? 0.025 : 0.014
  let info = emptyVoiceInfo()
  // Warm root bass anchor + ascending Dmaj9 arpeggio resolving into shimmer.
  info = mergeVoiceInfo(
    info,
    note(ctx, dest, -12, 0, 0.95, 0.22 * g, cut, "sine", 0.04),
  )
  const arp = [0, 4, 7, 11] as const
  for (let i = 0; i < arp.length; i += 1) {
    info = mergeVoiceInfo(
      info,
      note(
        ctx,
        dest,
        arp[i] ?? 0,
        i * 0.09,
        0.42,
        0.24 * g,
        cut,
        "triangle",
        atk,
      ),
    )
  }
  info = mergeVoiceInfo(
    info,
    note(ctx, dest, 14, 0.36, 0.72, 0.26 * g, cut, "sine", 0.022),
  )
  info = mergeVoiceInfo(
    info,
    note(ctx, dest, 19, 0.42, 0.68, 0.14 * g, cut, "sine", 0.03),
  )
  return info
}

function playGraduation(
  ctx: AudioContextLike,
  dest: AudioNodeLike,
  g: number,
  cut: number,
  calm: boolean,
): SynthVoiceInfo {
  const atk = calm ? 0.032 : 0.02
  const chords: readonly {
    readonly offset: number
    readonly dur: number
    readonly semis: readonly number[]
  }[] = [
    { offset: 0, dur: 0.38, semis: [-7, -3, 0] }, // IV (G)
    { offset: 0.32, dur: 0.38, semis: [-5, -1, 2] }, // V (A)
    { offset: 0.64, dur: 0.86, semis: [-12, 0, 4, 7, 12] }, // I (D)
  ]
  let info = emptyVoiceInfo()
  for (const chord of chords) {
    for (const semi of chord.semis) {
      info = mergeVoiceInfo(
        info,
        note(
          ctx,
          dest,
          semi,
          chord.offset,
          chord.dur,
          (semi < 0 ? 0.14 : 0.18) * g,
          cut,
          semi < 0 ? "sine" : "triangle",
          atk,
        ),
      )
    }
  }
  return info
}

function playCupTransition(
  ctx: AudioContextLike,
  dest: AudioNodeLike,
  g: number,
  cut: number,
  calm: boolean,
): SynthVoiceInfo {
  const atk = calm ? 0.022 : 0.01
  let info = emptyVoiceInfo()
  // Crisp stadium fanfare: root -> fifth -> octave rise + warm D-major punch.
  info = mergeVoiceInfo(
    info,
    note(ctx, dest, 0, 0, 0.18, 0.24 * g, cut, "triangle", atk),
  )
  info = mergeVoiceInfo(
    info,
    note(ctx, dest, 7, 0.1, 0.18, 0.26 * g, cut, "triangle", atk),
  )
  info = mergeVoiceInfo(
    info,
    note(ctx, dest, 12, 0.2, 0.45, 0.28 * g, cut, "triangle", atk),
  )
  for (const semi of [0, 4, 7] as const) {
    info = mergeVoiceInfo(
      info,
      note(ctx, dest, semi, 0.22, 0.48, 0.18 * g, cut, "sine", 0.018),
    )
  }
  return info
}

function playDawnChime(
  ctx: AudioContextLike,
  dest: AudioNodeLike,
  g: number,
  cut: number,
): SynthVoiceInfo {
  // Pastoral morning bell motif: A4 -> D5 -> F#5 with gentle bell overtones.
  const bells = [
    { semi: 7, offset: 0, dur: 0.72 },
    { semi: 12, offset: 0.18, dur: 0.78 },
    { semi: 16, offset: 0.36, dur: 0.92 },
  ] as const
  let info = emptyVoiceInfo()
  for (const bell of bells) {
    info = mergeVoiceInfo(
      info,
      note(
        ctx,
        dest,
        bell.semi,
        bell.offset,
        bell.dur,
        0.22 * g,
        cut,
        "sine",
        0.008,
      ),
    )
    info = mergeVoiceInfo(
      info,
      note(
        ctx,
        dest,
        bell.semi + 12,
        bell.offset,
        bell.dur * 0.6,
        0.08 * g,
        cut,
        "sine",
        0.006,
      ),
    )
  }
  return info
}

function playVerdictWin(
  ctx: AudioContextLike,
  dest: AudioNodeLike,
  g: number,
  cut: number,
): SynthVoiceInfo {
  // Triumphant 4-note Apex motif cadence + warm final fifth.
  const notes = [0, 4, 7, 12] as const
  let info = emptyVoiceInfo()
  for (let i = 0; i < notes.length; i += 1) {
    const isFinal = i === notes.length - 1
    info = mergeVoiceInfo(
      info,
      note(
        ctx,
        dest,
        notes[i] ?? 0,
        i * 0.11,
        isFinal ? 0.68 : 0.24,
        (isFinal ? 0.28 : 0.22) * g,
        cut,
        "triangle",
        0.012,
      ),
    )
  }
  info = mergeVoiceInfo(
    info,
    note(ctx, dest, 7, 0.33, 0.62, 0.16 * g, cut, "sine", 0.018),
  )
  info = mergeVoiceInfo(
    info,
    note(ctx, dest, -12, 0.33, 0.66, 0.18 * g, cut, "sine", 0.02),
  )
  return info
}

function playVerdictLoss(
  ctx: AudioContextLike,
  dest: AudioNodeLike,
  g: number,
  cut: number,
): SynthVoiceInfo {
  // Dignified gentle descending cadence settling warmly on root + low fifth.
  const notes = [7, 4, 2, 0] as const
  let info = emptyVoiceInfo()
  for (let i = 0; i < notes.length; i += 1) {
    const isFinal = i === notes.length - 1
    info = mergeVoiceInfo(
      info,
      note(
        ctx,
        dest,
        notes[i] ?? 0,
        i * 0.14,
        isFinal ? 0.72 : 0.28,
        (isFinal ? 0.22 : 0.18) * g,
        cut * 0.85,
        isFinal ? "sine" : "triangle",
        0.022,
      ),
    )
  }
  info = mergeVoiceInfo(
    info,
    note(ctx, dest, -12, 0.42, 0.74, 0.16 * g, cut * 0.8, "sine", 0.03),
  )
  return info
}

function playKoBell(
  ctx: AudioContextLike,
  dest: AudioNodeLike,
  g: number,
  cut: number,
): SynthVoiceInfo {
  // Resonant metallic stadium ring bell built from inharmonic partials above D5.
  const baseHz = semitoneToHz(MOTIF_ROOT_HZ, 12)
  const partials = [
    { ratio: 1, gain: 0.3, dur: 1.05 },
    { ratio: 2.0, gain: 0.18, dur: 0.82 },
    { ratio: 2.756, gain: 0.15, dur: 0.66 },
    { ratio: 4.07, gain: 0.1, dur: 0.48 },
    { ratio: 5.404, gain: 0.06, dur: 0.34 },
  ] as const
  let info = emptyVoiceInfo()
  for (const part of partials) {
    const hz = baseHz * part.ratio
    info = mergeVoiceInfo(
      info,
      playTone(ctx, dest, {
        type: "sine",
        freqStart: hz,
        filterType: "lowpass",
        filterFreqStart: Math.min(8000, hz * 1.4) * cut,
        filterFreqEnd: Math.max(600, hz * 0.9) * cut,
        filterQ: 0.7,
        attackSec: 0.003,
        durationSec: part.dur,
        peakGain: part.gain * g,
      }),
    )
  }
  return info
}

/** Synthesize a milestone or verdict stinger onto the mixer's `sfxBus`. */
export function playStinger(
  mixer: WebAudioMixer,
  id: StingerId,
  gain = 1,
  options: StingerOptions = {},
): SynthVoiceInfo {
  const ctx = mixer.getContext()
  const dest = mixer.getSfxBus()
  if (!mixer.canSchedule() || !ctx || !dest) return emptyVoiceInfo()
  const calm = options.calm === true || id.endsWith("-calm")
  const g = safeUnit(gain) * (calm ? CALM_GAIN_SCALE : 1)
  if (g <= 0) return emptyVoiceInfo()
  const cut = calm ? CALM_CUTOFF_SCALE : 1

  switch (id) {
    case "evolution":
    case "evolution-calm":
      return playEvolution(ctx, dest, g, cut, calm)
    case "graduation":
    case "graduation-calm":
      return playGraduation(ctx, dest, g, cut, calm)
    case "cup-transition":
    case "cup-transition-calm":
      return playCupTransition(ctx, dest, g, cut, calm)
    case "dawn-chime":
      return playDawnChime(ctx, dest, g, cut)
    case "verdict-0":
      return playVerdictWin(ctx, dest, g, cut)
    case "verdict-1":
      return playVerdictLoss(ctx, dest, g, cut)
    case "ko-bell":
      return playKoBell(ctx, dest, g, cut)
  }
}
