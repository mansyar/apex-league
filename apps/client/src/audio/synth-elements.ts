/**
 * Pure Web Audio API synthesis primitives and the six cohesive elemental SFX
 * families (`fire`, `water`, `plant`, `electric`, `earth`, `wind`) plus calm
 * reduced-motion variants. Deterministic noise only; every source enforces
 * finite `start`/`stop` times and disconnects its voice nodes in `onended`.
 */

import type {
  AudioBufferSourceNodeLike,
  AudioContextLike,
  AudioNodeLike,
  AudioParamLike,
  BiquadFilterTypeLike,
  OscillatorNodeLike,
  OscillatorTypeLike,
  WebAudioMixer,
} from "./mixer"
import type { CueVariation } from "./variation"

export const AUDIO_ELEMENTS = [
  "fire",
  "water",
  "plant",
  "electric",
  "earth",
  "wind",
] as const

export type AudioElement = (typeof AUDIO_ELEMENTS)[number]

export function isAudioElement(value: unknown): value is AudioElement {
  return (
    typeof value === "string" &&
    (AUDIO_ELEMENTS as readonly string[]).includes(value)
  )
}

export interface SynthVoiceInfo {
  readonly durationSec: number
  readonly voiceCount: number
  readonly peakGain: number
  readonly maxCutoffHz: number
}

export interface ElementSfxOptions {
  readonly calm?: boolean
}

export const NEUTRAL_VARIATION: CueVariation = {
  detuneCents: 0,
  rate: 1,
  gainScale: 1,
}

const CALM_GAIN = 0.62
const CALM_CUT = 0.68
const MIN_DUR = 0.015
const MIN_EXP = 0.0001
const MIN_HZ = 20

export function emptyVoiceInfo(): SynthVoiceInfo {
  return { durationSec: 0, voiceCount: 0, peakGain: 0, maxCutoffHz: 0 }
}

export function mergeVoiceInfo(
  a: SynthVoiceInfo,
  b: SynthVoiceInfo,
): SynthVoiceInfo {
  return {
    durationSec: Math.max(a.durationSec, b.durationSec),
    voiceCount: a.voiceCount + b.voiceCount,
    peakGain: Math.max(a.peakGain, b.peakGain),
    maxCutoffHz: Math.max(a.maxCutoffHz, b.maxCutoffHz),
  }
}

export function safeUnit(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
}

export function safeFreq(hz: number, fallback = 440): number {
  return Number.isFinite(hz) ? Math.max(MIN_HZ, hz) : fallback
}

const safeTime = (v: number): number =>
  Number.isFinite(v) ? Math.max(0, v) : 0
const safeDur = (v: number): number =>
  Number.isFinite(v) ? Math.max(MIN_DUR, v) : MIN_DUR

/** Disconnect every node owned by one voice when its source finishes. */
export function bindVoiceCleanup(
  source: OscillatorNodeLike | AudioBufferSourceNodeLike,
  nodes: readonly AudioNodeLike[],
): void {
  source.onended = () => {
    for (const node of nodes) {
      try {
        node.disconnect()
      } catch {
        // Ignore disconnect errors on closed or already torn-down graphs.
      }
    }
  }
}

function scheduleEnvelope(
  param: AudioParamLike,
  start: number,
  attackSec: number,
  dur: number,
  peak: number,
): number {
  const end = start + dur
  const atk = Math.min(
    Math.max(0.002, Number.isFinite(attackSec) ? attackSec : 0.005),
    dur * 0.65,
  )
  const decayStart = start + atk
  const sustainEnd = Math.max(decayStart + 0.002, end - 0.004)
  param.value = 0
  param.setValueAtTime(0, start)
  param.linearRampToValueAtTime(peak, decayStart)
  if (sustainEnd > decayStart) {
    param.exponentialRampToValueAtTime(
      Math.max(MIN_EXP, peak * 0.012),
      sustainEnd,
    )
  }
  param.linearRampToValueAtTime(0, end)
  return end
}

export interface ToneSpec {
  readonly type: OscillatorTypeLike
  readonly freqStart: number
  readonly freqEnd?: number
  readonly freqSteps?: readonly number[]
  readonly detuneCents?: number
  readonly filterType?: BiquadFilterTypeLike
  readonly filterFreqStart?: number
  readonly filterFreqEnd?: number
  readonly filterQ?: number
  readonly attackSec: number
  readonly durationSec: number
  readonly peakGain: number
  readonly offsetSec?: number
}

export function playTone(
  ctx: AudioContextLike,
  dest: AudioNodeLike,
  spec: ToneSpec,
): SynthVoiceInfo {
  const peak = safeUnit(spec.peakGain)
  if (peak <= 0) return emptyVoiceInfo()
  const offset = safeTime(spec.offsetSec ?? 0)
  const start = safeTime(ctx.currentTime) + offset
  const dur = safeDur(spec.durationSec)
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  const nodes: AudioNodeLike[] = [osc]
  osc.type = spec.type
  osc.detune.value = Number.isFinite(spec.detuneCents)
    ? (spec.detuneCents ?? 0)
    : 0
  const fStart = safeFreq(spec.freqStart)
  osc.frequency.value = fStart
  osc.frequency.setValueAtTime(fStart, start)
  let maxHz = fStart
  if (spec.freqSteps && spec.freqSteps.length > 0) {
    const stepDur = dur / spec.freqSteps.length
    for (let i = 0; i < spec.freqSteps.length; i += 1) {
      const hz = safeFreq(spec.freqSteps[i] ?? fStart, fStart)
      if (hz > maxHz) maxHz = hz
      osc.frequency.setValueAtTime(hz, start + i * stepDur)
    }
  } else if (spec.freqEnd !== undefined) {
    const fEnd = safeFreq(spec.freqEnd, fStart)
    if (fEnd > maxHz) maxHz = fEnd
    osc.frequency.exponentialRampToValueAtTime(fEnd, start + dur)
  }
  let out: AudioNodeLike = osc
  if (spec.filterType && spec.filterFreqStart !== undefined) {
    const f = ctx.createBiquadFilter()
    f.type = spec.filterType
    const cStart = safeFreq(spec.filterFreqStart, 1000)
    const cEnd = safeFreq(spec.filterFreqEnd ?? cStart, cStart)
    f.frequency.value = cStart
    f.frequency.setValueAtTime(cStart, start)
    if (cEnd !== cStart) {
      f.frequency.exponentialRampToValueAtTime(cEnd, start + dur)
    }
    f.Q.value =
      spec.filterQ !== undefined && Number.isFinite(spec.filterQ)
        ? Math.max(0.1, spec.filterQ)
        : 1
    osc.connect(f)
    nodes.push(f)
    out = f
    maxHz = Math.max(cStart, cEnd)
  }
  out.connect(env)
  env.connect(dest)
  nodes.push(env)
  const end = scheduleEnvelope(env.gain, start, spec.attackSec, dur, peak)
  bindVoiceCleanup(osc, nodes)
  osc.start(start)
  osc.stop(end)
  return {
    durationSec: offset + dur,
    voiceCount: 1,
    peakGain: peak,
    maxCutoffHz: maxHz,
  }
}

export interface NoiseSpec {
  readonly filterType: BiquadFilterTypeLike
  readonly freqStart: number
  readonly freqPeak?: number
  readonly freqEnd?: number
  readonly q: number
  readonly attackSec: number
  readonly durationSec: number
  readonly peakGain: number
  readonly offsetSec?: number
  readonly detuneCents?: number
}

export function playNoise(
  ctx: AudioContextLike,
  dest: AudioNodeLike,
  mixer: WebAudioMixer,
  spec: NoiseSpec,
): SynthVoiceInfo {
  const peak = safeUnit(spec.peakGain)
  if (peak <= 0) return emptyVoiceInfo()
  const dur = safeDur(spec.durationSec)
  const buf = mixer.getNoiseBuffer(Math.max(0.05, Math.min(2, dur)))
  if (!buf) return emptyVoiceInfo()
  const offset = safeTime(spec.offsetSec ?? 0)
  const start = safeTime(ctx.currentTime) + offset
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const env = ctx.createGain()
  src.buffer = buf
  src.loop = dur > buf.duration
  src.detune.value = Number.isFinite(spec.detuneCents)
    ? (spec.detuneCents ?? 0)
    : 0
  filter.type = spec.filterType
  const fStart = safeFreq(spec.freqStart, 800)
  const fEnd = safeFreq(spec.freqEnd ?? fStart, fStart)
  const fPeak =
    spec.freqPeak !== undefined ? safeFreq(spec.freqPeak, fStart) : fStart
  filter.frequency.value = fStart
  filter.frequency.setValueAtTime(fStart, start)
  if (spec.freqPeak !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(fPeak, start + dur * 0.42)
    filter.frequency.exponentialRampToValueAtTime(fEnd, start + dur)
  } else if (fEnd !== fStart) {
    filter.frequency.exponentialRampToValueAtTime(fEnd, start + dur)
  }
  filter.Q.value = Number.isFinite(spec.q) ? Math.max(0.1, spec.q) : 1
  src.connect(filter)
  filter.connect(env)
  env.connect(dest)
  const end = scheduleEnvelope(env.gain, start, spec.attackSec, dur, peak)
  bindVoiceCleanup(src, [src, filter, env])
  src.start(start)
  src.stop(end)
  return {
    durationSec: offset + dur,
    voiceCount: 1,
    peakGain: peak,
    maxCutoffHz: Math.max(fStart, fPeak, fEnd),
  }
}

function mergeAll(parts: readonly SynthVoiceInfo[]): SynthVoiceInfo {
  let acc = emptyVoiceInfo()
  for (const part of parts) acc = mergeVoiceInfo(acc, part)
  return acc
}

/** Synthesize one of the six elemental SFX families onto `sfxBus`. */
export function playElementSfx(
  mixer: WebAudioMixer,
  element: AudioElement,
  gain = 1,
  variation: CueVariation = NEUTRAL_VARIATION,
  options: ElementSfxOptions = {},
): SynthVoiceInfo {
  const ctx = mixer.getContext()
  const dest = mixer.getSfxBus()
  if (!mixer.canSchedule() || !ctx || !dest) return emptyVoiceInfo()
  const calm = options.calm === true
  const g = safeUnit(gain) * variation.gainScale * (calm ? CALM_GAIN : 1)
  if (g <= 0) return emptyVoiceInfo()
  const c = calm ? CALM_CUT : 1
  const r = variation.rate
  const d = variation.detuneCents
  const a = calm ? 0.014 : 0
  const tone = (s: ToneSpec) => playTone(ctx, dest, s)
  const noise = (s: NoiseSpec) => playNoise(ctx, dest, mixer, s)

  switch (element) {
    case "fire":
      return mergeAll([
        noise({
          filterType: "bandpass",
          freqStart: 380 * c,
          freqPeak: 1020 * c,
          freqEnd: 260 * c,
          q: calm ? 1 : 1.3,
          attackSec: 0.018 + a,
          durationSec: calm ? 0.24 : 0.28,
          peakGain: 0.44 * g,
          detuneCents: d,
        }),
        tone({
          type: calm ? "triangle" : "sawtooth",
          freqStart: 148 * r,
          freqEnd: 88 * r,
          filterType: "lowpass",
          filterFreqStart: 620 * c,
          filterFreqEnd: 220 * c,
          filterQ: 0.9,
          attackSec: 0.02 + a,
          durationSec: 0.24,
          peakGain: 0.24 * g,
          detuneCents: d,
        }),
        noise({
          filterType: "bandpass",
          freqStart: 2400 * c,
          freqEnd: 1350 * c,
          q: 2.2,
          attackSec: 0.004,
          durationSec: 0.075,
          peakGain: 0.22 * g,
          offsetSec: 0.055,
          detuneCents: d,
        }),
      ])
    case "water":
      return mergeAll([
        noise({
          filterType: "bandpass",
          freqStart: 500 * c,
          freqPeak: 1650 * c,
          freqEnd: 720 * c,
          q: 2.8,
          attackSec: 0.01 + a,
          durationSec: 0.24,
          peakGain: 0.36 * g,
          detuneCents: d,
        }),
        tone({
          type: "sine",
          freqStart: 340 * r,
          freqEnd: 650 * r,
          attackSec: 0.006,
          durationSec: 0.085,
          peakGain: 0.24 * g,
          offsetSec: 0.02,
        }),
        tone({
          type: "sine",
          freqStart: 470 * r,
          freqEnd: 880 * r,
          attackSec: 0.006,
          durationSec: 0.07,
          peakGain: 0.18 * g,
          offsetSec: 0.078,
        }),
      ])
    case "plant":
      return mergeAll([
        tone({
          type: "triangle",
          freqStart: 294 * r,
          freqEnd: 262 * r,
          filterType: "lowpass",
          filterFreqStart: 1200 * c,
          filterFreqEnd: 460 * c,
          filterQ: 1.1,
          attackSec: 0.004 + a * 0.5,
          durationSec: 0.16,
          peakGain: 0.34 * g,
          detuneCents: d,
        }),
        tone({
          type: "sine",
          freqStart: 588 * r,
          freqEnd: 524 * r,
          attackSec: 0.004,
          durationSec: 0.11,
          peakGain: 0.16 * g,
          detuneCents: d,
        }),
        noise({
          filterType: "bandpass",
          freqStart: 880 * c,
          freqEnd: 1420 * c,
          q: 1.4,
          attackSec: 0.015 + a,
          durationSec: 0.19,
          peakGain: 0.2 * g,
          offsetSec: 0.01,
        }),
      ])
    case "electric":
      return mergeAll([
        noise({
          filterType: "highpass",
          freqStart: 3200 * c,
          freqEnd: 1800 * c,
          q: 1.2,
          attackSec: 0.002,
          durationSec: 0.065,
          peakGain: 0.34 * g,
          detuneCents: d,
        }),
        tone({
          type: calm ? "triangle" : "square",
          freqStart: 1320 * r,
          freqSteps: [1320 * r, 690 * r, 1760 * r, 540 * r, 1120 * r],
          filterType: "bandpass",
          filterFreqStart: 1950 * c,
          filterFreqEnd: 920 * c,
          filterQ: 1.8,
          attackSec: 0.003 + a * 0.4,
          durationSec: 0.13,
          peakGain: 0.24 * g,
          detuneCents: d,
        }),
      ])
    case "earth":
      return mergeAll([
        tone({
          type: "sine",
          freqStart: 112 * r,
          freqEnd: 42 * r,
          attackSec: 0.005 + a * 0.5,
          durationSec: 0.28,
          peakGain: 0.48 * g,
        }),
        noise({
          filterType: "lowpass",
          freqStart: 460 * c,
          freqEnd: 135 * c,
          q: 0.9,
          attackSec: 0.012 + a,
          durationSec: 0.26,
          peakGain: 0.36 * g,
          detuneCents: d,
        }),
        tone({
          type: "triangle",
          freqStart: 196 * r,
          freqEnd: 92 * r,
          filterType: "lowpass",
          filterFreqStart: 540 * c,
          filterFreqEnd: 180 * c,
          filterQ: 1,
          attackSec: 0.003,
          durationSec: 0.11,
          peakGain: 0.26 * g,
        }),
      ])
    case "wind":
      return mergeAll([
        noise({
          filterType: "bandpass",
          freqStart: 620 * c,
          freqPeak: 1950 * c,
          freqEnd: 760 * c,
          q: 4.5,
          attackSec: 0.03 + a,
          durationSec: 0.3,
          peakGain: 0.38 * g,
          detuneCents: d,
        }),
        tone({
          type: "sine",
          freqStart: 760 * r,
          freqEnd: 1060 * r,
          attackSec: 0.045 + a,
          durationSec: 0.24,
          peakGain: 0.16 * g,
          offsetSec: 0.03,
        }),
      ])
  }
}
