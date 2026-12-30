/**
 * Cohesive procedural Web Audio SFX router covering every `AnyCueId`, whiff
 * whooshes, crowd gasp/cheer ambience swells, elemental dispatch, deterministic
 * micro-variation, and priority-aware voice gating.
 */

import type { AnyCueId } from "./cueUrls"
import type { WebAudioMixer } from "./mixer"
import {
  type AudioElement,
  emptyVoiceInfo,
  mergeVoiceInfo,
  NEUTRAL_VARIATION,
  playElementSfx,
  playNoise,
  playTone,
  type SynthVoiceInfo,
  safeUnit,
} from "./synth-elements"
import { isStingerId, playStinger } from "./synth-stingers"
import { type CueVariation, MicroVariator, VoiceGate } from "./variation"

/** Priority cues that always bypass `VoiceGate` burst caps. */
export const PRIORITY_CUES: ReadonlySet<AnyCueId> = new Set<AnyCueId>([
  "ko",
  "ko-bell",
  "verdict-0",
  "verdict-1",
  "dawn-chime",
  "cup-transition",
  "cup-transition-calm",
  "evolution",
  "evolution-calm",
  "graduation",
  "graduation-calm",
])

/** Result returned by {@link CueSynthEngine} methods. */
export interface SynthPlayResult {
  readonly cue: string
  readonly durationSec: number
  readonly voiceCount: number
  readonly skipped: boolean
}

/** Optional flags for whiff and crowd ambience helpers. */
export interface AmbienceSfxOptions {
  readonly calm?: boolean
}

const CALM_GAIN = 0.62
const CALM_CUT = 0.68

/** Filtered air sweep for missed melee swings or fast dashes. */
export function playWhiffWhoosh(
  mixer: WebAudioMixer,
  gain = 1,
  options: AmbienceSfxOptions = {},
): SynthVoiceInfo {
  const ctx = mixer.getContext()
  const dest = mixer.getSfxBus()
  if (!mixer.canSchedule() || !ctx || !dest) return emptyVoiceInfo()
  const calm = options.calm === true
  const g = safeUnit(gain) * (calm ? CALM_GAIN : 1)
  if (g <= 0) return emptyVoiceInfo()
  const cut = calm ? CALM_CUT : 1
  return playNoise(ctx, dest, mixer, {
    filterType: "bandpass",
    freqStart: 420 * cut,
    freqPeak: 1480 * cut,
    freqEnd: 310 * cut,
    q: 2.2,
    attackSec: calm ? 0.032 : 0.018,
    durationSec: calm ? 0.16 : 0.19,
    peakGain: 0.28 * g,
  })
}

/** Stadium crowd swell routed to `ambienceBus` for KOs and big moments. */
export function playCrowdAmbience(
  mixer: WebAudioMixer,
  kind: "gasp" | "cheer",
  gain = 1,
  options: AmbienceSfxOptions = {},
): SynthVoiceInfo {
  const ctx = mixer.getContext()
  const dest = mixer.getAmbienceBus()
  if (!mixer.canSchedule() || !ctx || !dest) return emptyVoiceInfo()
  const calm = options.calm === true
  const g = safeUnit(gain) * (calm ? CALM_GAIN : 1)
  if (g <= 0) return emptyVoiceInfo()
  const cut = calm ? CALM_CUT : 1
  if (kind === "gasp") {
    return playNoise(ctx, dest, mixer, {
      filterType: "bandpass",
      freqStart: 520 * cut,
      freqPeak: 1450 * cut,
      freqEnd: 460 * cut,
      q: 1.6,
      attackSec: 0.035,
      durationSec: 0.44,
      peakGain: 0.34 * g,
    })
  }
  const body = playNoise(ctx, dest, mixer, {
    filterType: "bandpass",
    freqStart: 780 * cut,
    freqPeak: 1850 * cut,
    freqEnd: 920 * cut,
    q: 1.1,
    attackSec: 0.08,
    durationSec: 0.9,
    peakGain: 0.28 * g,
  })
  const shimmer = playNoise(ctx, dest, mixer, {
    filterType: "bandpass",
    freqStart: 1600 * cut,
    freqPeak: 2800 * cut,
    freqEnd: 1700 * cut,
    q: 1.8,
    attackSec: 0.12,
    durationSec: 0.82,
    peakGain: 0.14 * g,
    offsetSec: 0.04,
  })
  return mergeVoiceInfo(body, shimmer)
}

function playMeleeHit(
  mixer: WebAudioMixer,
  gain: number,
  variation: CueVariation,
  calm: boolean,
): SynthVoiceInfo {
  const ctx = mixer.getContext()
  const dest = mixer.getSfxBus()
  if (!ctx || !dest) return emptyVoiceInfo()
  const g = safeUnit(gain) * variation.gainScale * (calm ? CALM_GAIN : 1)
  const cut = calm ? CALM_CUT : 1
  const thump = playTone(ctx, dest, {
    type: "triangle",
    freqStart: 165 * variation.rate,
    freqEnd: 58 * variation.rate,
    attackSec: calm ? 0.009 : 0.003,
    durationSec: calm ? 0.14 : 0.16,
    peakGain: 0.48 * g,
    detuneCents: variation.detuneCents,
  })
  const snap = playNoise(ctx, dest, mixer, {
    filterType: "bandpass",
    freqStart: 1120 * cut,
    freqEnd: 420 * cut,
    q: 1.2,
    attackSec: calm ? 0.008 : 0.002,
    durationSec: 0.095,
    peakGain: 0.34 * g,
    detuneCents: variation.detuneCents,
  })
  return mergeVoiceInfo(thump, snap)
}

function playHitPlate(
  mixer: WebAudioMixer,
  gain: number,
  variation: CueVariation,
  calm: boolean,
): SynthVoiceInfo {
  const ctx = mixer.getContext()
  const dest = mixer.getSfxBus()
  if (!ctx || !dest) return emptyVoiceInfo()
  const g = safeUnit(gain) * variation.gainScale * (calm ? CALM_GAIN : 1)
  const cut = calm ? CALM_CUT : 1
  const knock = playTone(ctx, dest, {
    type: "triangle",
    freqStart: 420 * variation.rate,
    freqEnd: 190 * variation.rate,
    filterType: "lowpass",
    filterFreqStart: 1650 * cut,
    filterFreqEnd: 620 * cut,
    filterQ: 1.4,
    attackSec: calm ? 0.008 : 0.002,
    durationSec: 0.12,
    peakGain: 0.36 * g,
    detuneCents: variation.detuneCents,
  })
  const ping = playTone(ctx, dest, {
    type: "sine",
    freqStart: 860 * variation.rate,
    freqEnd: 510 * variation.rate,
    attackSec: 0.003,
    durationSec: 0.09,
    peakGain: 0.18 * g,
  })
  const tap = playNoise(ctx, dest, mixer, {
    filterType: "bandpass",
    freqStart: 2150 * cut,
    freqEnd: 980 * cut,
    q: 2.0,
    attackSec: 0.002,
    durationSec: 0.06,
    peakGain: 0.24 * g,
  })
  return mergeVoiceInfo(mergeVoiceInfo(knock, ping), tap)
}

function playKoImpact(mixer: WebAudioMixer, gain: number): SynthVoiceInfo {
  const ctx = mixer.getContext()
  const dest = mixer.getSfxBus()
  if (!ctx || !dest) return emptyVoiceInfo()
  const g = safeUnit(gain)
  const sub = playTone(ctx, dest, {
    type: "sine",
    freqStart: 132,
    freqEnd: 36,
    attackSec: 0.004,
    durationSec: 0.42,
    peakGain: 0.56 * g,
  })
  const thud = playNoise(ctx, dest, mixer, {
    filterType: "lowpass",
    freqStart: 520,
    freqEnd: 110,
    q: 0.9,
    attackSec: 0.006,
    durationSec: 0.34,
    peakGain: 0.42 * g,
  })
  const gasp = playCrowdAmbience(mixer, "gasp", 0.55 * g)
  return mergeVoiceInfo(mergeVoiceInfo(sub, thud), gasp)
}

function playCareCue(
  mixer: WebAudioMixer,
  cue: "care-feed" | "care-rest" | "care-treat" | "care-play" | "care-pet",
  gain: number,
): SynthVoiceInfo {
  const ctx = mixer.getContext()
  const dest = mixer.getSfxBus()
  if (!ctx || !dest) return emptyVoiceInfo()
  const g = safeUnit(gain)
  switch (cue) {
    case "care-feed": {
      const crunchA = playNoise(ctx, dest, mixer, {
        filterType: "bandpass",
        freqStart: 1200,
        freqEnd: 720,
        q: 1.8,
        attackSec: 0.004,
        durationSec: 0.065,
        peakGain: 0.24 * g,
      })
      const crunchB = playNoise(ctx, dest, mixer, {
        filterType: "bandpass",
        freqStart: 1380,
        freqEnd: 780,
        q: 1.8,
        attackSec: 0.004,
        durationSec: 0.06,
        peakGain: 0.2 * g,
        offsetSec: 0.09,
      })
      const nibble = playTone(ctx, dest, {
        type: "triangle",
        freqStart: 294,
        freqEnd: 220,
        attackSec: 0.006,
        durationSec: 0.11,
        peakGain: 0.2 * g,
      })
      return mergeVoiceInfo(mergeVoiceInfo(crunchA, crunchB), nibble)
    }
    case "care-rest": {
      const exhale = playNoise(ctx, dest, mixer, {
        filterType: "bandpass",
        freqStart: 680,
        freqEnd: 280,
        q: 1.4,
        attackSec: 0.06,
        durationSec: 0.42,
        peakGain: 0.2 * g,
      })
      const sigh = playTone(ctx, dest, {
        type: "sine",
        freqStart: 294,
        freqEnd: 220,
        attackSec: 0.05,
        durationSec: 0.36,
        peakGain: 0.16 * g,
      })
      return mergeVoiceInfo(exhale, sigh)
    }
    case "care-treat": {
      const a = playTone(ctx, dest, {
        type: "sine",
        freqStart: 587.33,
        attackSec: 0.008,
        durationSec: 0.24,
        peakGain: 0.22 * g,
      })
      const b = playTone(ctx, dest, {
        type: "sine",
        freqStart: 739.99,
        attackSec: 0.008,
        durationSec: 0.26,
        peakGain: 0.2 * g,
        offsetSec: 0.07,
      })
      const c = playTone(ctx, dest, {
        type: "triangle",
        freqStart: 880,
        attackSec: 0.01,
        durationSec: 0.34,
        peakGain: 0.22 * g,
        offsetSec: 0.14,
      })
      return mergeVoiceInfo(mergeVoiceInfo(a, b), c)
    }
    case "care-play": {
      const bounceA = playTone(ctx, dest, {
        type: "triangle",
        freqStart: 293.66,
        freqEnd: 329.63,
        attackSec: 0.006,
        durationSec: 0.14,
        peakGain: 0.26 * g,
      })
      const bounceB = playTone(ctx, dest, {
        type: "triangle",
        freqStart: 440,
        freqEnd: 523.25,
        attackSec: 0.006,
        durationSec: 0.18,
        peakGain: 0.24 * g,
        offsetSec: 0.1,
      })
      return mergeVoiceInfo(bounceA, bounceB)
    }
    case "care-pet": {
      const chirp = playTone(ctx, dest, {
        type: "sine",
        freqStart: 440,
        freqEnd: 740,
        attackSec: 0.014,
        durationSec: 0.22,
        peakGain: 0.24 * g,
      })
      const purr = playTone(ctx, dest, {
        type: "triangle",
        freqStart: 587.33,
        freqEnd: 880,
        attackSec: 0.016,
        durationSec: 0.16,
        peakGain: 0.14 * g,
        offsetSec: 0.11,
      })
      return mergeVoiceInfo(chirp, purr)
    }
  }
}

function playUiCue(
  mixer: WebAudioMixer,
  kind: "navigate" | "confirm",
  gain: number,
  calm: boolean,
): SynthVoiceInfo {
  const ctx = mixer.getContext()
  const dest = mixer.getSfxBus()
  if (!ctx || !dest) return emptyVoiceInfo()
  const g = safeUnit(gain) * (calm ? CALM_GAIN : 1)
  const cut = calm ? CALM_CUT : 1
  if (kind === "navigate") {
    return playTone(ctx, dest, {
      type: "sine",
      freqStart: 520,
      freqEnd: 430,
      filterType: "lowpass",
      filterFreqStart: 1500 * cut,
      filterFreqEnd: 720 * cut,
      filterQ: 0.8,
      attackSec: calm ? 0.006 : 0.002,
      durationSec: 0.055,
      peakGain: 0.18 * g,
    })
  }
  const tickA = playTone(ctx, dest, {
    type: "sine",
    freqStart: 587.33,
    filterType: "lowpass",
    filterFreqStart: 1800 * cut,
    filterFreqEnd: 920 * cut,
    filterQ: 0.8,
    attackSec: calm ? 0.006 : 0.002,
    durationSec: 0.075,
    peakGain: 0.2 * g,
  })
  const tickB = playTone(ctx, dest, {
    type: "triangle",
    freqStart: 880,
    filterType: "lowpass",
    filterFreqStart: 2200 * cut,
    filterFreqEnd: 1100 * cut,
    filterQ: 0.8,
    attackSec: calm ? 0.006 : 0.003,
    durationSec: 0.095,
    peakGain: 0.18 * g,
    offsetSec: 0.045,
  })
  return mergeVoiceInfo(tickA, tickB)
}

function skip(cue: string): SynthPlayResult {
  return { cue, durationSec: 0, voiceCount: 0, skipped: true }
}

function ok(cue: string, info: SynthVoiceInfo): SynthPlayResult {
  return {
    cue,
    durationSec: info.durationSec,
    voiceCount: info.voiceCount,
    skipped: info.voiceCount === 0,
  }
}

/**
 * Stateful SFX engine owning deterministic {@link MicroVariator} and
 * {@link VoiceGate} instances over one {@link WebAudioMixer}.
 */
export class CueSynthEngine {
  private readonly mixer: WebAudioMixer
  private readonly variator: MicroVariator
  private readonly gate: VoiceGate

  constructor(
    mixer: WebAudioMixer,
    variator = new MicroVariator(),
    gate = new VoiceGate(),
  ) {
    this.mixer = mixer
    this.variator = variator
    this.gate = gate
  }

  /** Synthesize any cue from `CUE_IDS`, skipping gated or silent calls. */
  playCue(cue: AnyCueId, gain = 1): SynthPlayResult {
    const g = safeUnit(gain)
    if (!this.mixer.canSchedule() || g <= 0) return skip(cue)
    if (isStingerId(cue)) {
      return ok(cue, playStinger(this.mixer, cue, g))
    }
    const now = this.mixer.getNow()
    const priority = PRIORITY_CUES.has(cue)
    if (!priority && !this.gate.tryAcquire(cue, now, 0.25)) return skip(cue)

    let info: SynthVoiceInfo
    switch (cue) {
      case "melee-hit":
        info = playMeleeHit(this.mixer, g, this.variator.next(), false)
        break
      case "melee-hit-calm":
        info = playMeleeHit(this.mixer, g, this.variator.next(), true)
        break
      case "hit-plate":
        info = playHitPlate(this.mixer, g, this.variator.next(), false)
        break
      case "hit-plate-calm":
        info = playHitPlate(this.mixer, g, this.variator.next(), true)
        break
      case "fire":
        info = playElementSfx(this.mixer, "fire", g, this.variator.next())
        break
      case "fire-calm":
        info = playElementSfx(this.mixer, "fire", g, this.variator.next(), {
          calm: true,
        })
        break
      case "ko":
        info = playKoImpact(this.mixer, g)
        break
      case "care-feed":
      case "care-rest":
      case "care-treat":
      case "care-play":
      case "care-pet":
        info = playCareCue(this.mixer, cue, g)
        break
      case "ui-navigate":
        info = playUiCue(this.mixer, "navigate", g, false)
        break
      case "ui-navigate-calm":
        info = playUiCue(this.mixer, "navigate", g, true)
        break
      case "ui-confirm":
        info = playUiCue(this.mixer, "confirm", g, false)
        break
      case "ui-confirm-calm":
        info = playUiCue(this.mixer, "confirm", g, true)
        break
    }
    return ok(cue, info)
  }

  /** Synthesize an elemental attack/impact cue with micro-variation. */
  playElement(element: AudioElement, gain = 1, calm = false): SynthPlayResult {
    const label = calm ? `${element}-calm` : element
    const g = safeUnit(gain)
    if (!this.mixer.canSchedule() || g <= 0) return skip(label)
    if (!this.gate.tryAcquire(label, this.mixer.getNow(), 0.25)) {
      return skip(label)
    }
    return ok(
      label,
      playElementSfx(this.mixer, element, g, this.variator.next(), { calm }),
    )
  }

  /** Synthesize a whiff air-sweep cue. */
  playWhiff(gain = 1, calm = false): SynthPlayResult {
    const label = calm ? "whiff-calm" : "whiff"
    const g = safeUnit(gain)
    if (!this.mixer.canSchedule() || g <= 0) return skip(label)
    if (!this.gate.tryAcquire(label, this.mixer.getNow(), 0.2)) {
      return skip(label)
    }
    return ok(label, playWhiffWhoosh(this.mixer, g, { calm }))
  }

  /** Synthesize a crowd gasp or cheer swell onto `ambienceBus`. */
  playCrowd(kind: "gasp" | "cheer", gain = 1, calm = false): SynthPlayResult {
    const label = `crowd-${kind}`
    const g = safeUnit(gain)
    if (!this.mixer.canSchedule() || g <= 0) return skip(label)
    return ok(label, playCrowdAmbience(this.mixer, kind, g, { calm }))
  }

  /** Reset micro-variation cursor and active voice tracking. */
  reset(): void {
    this.variator.reset()
    this.gate.reset()
  }
}

export { NEUTRAL_VARIATION }
