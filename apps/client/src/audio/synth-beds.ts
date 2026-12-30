/**
 * Cohesive procedural Web Audio music and ambient beds for `ranch`, `arena`,
 * and `cup` (plus calm reduced-motion mixes). All three share the D-major motif
 * from `synth-stingers.ts` and schedule finite, self-cleaning voices via
 * one-shot lookahead timeouts (zero polling).
 */

import type { BedScene } from "./beds"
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
import {
  emptyVoiceInfo,
  mergeVoiceInfo,
  type SynthVoiceInfo,
  safeFreq,
  safeUnit,
} from "./synth-elements"
import {
  MOTIF_KEY,
  MOTIF_ROOT_HZ,
  MOTIF_SEMITONES,
  semitoneToHz,
} from "./synth-stingers"

export const LOOKAHEAD_SEC = 0.25
export const SCHEDULER_STEP_MS = 120

export interface BedMetadata {
  readonly scene: BedScene
  readonly key: string
  readonly rootHz: number
  readonly bpm: number
  readonly bars: number
  readonly barSec: number
  readonly motifSemitones: readonly number[]
  readonly hasAmbience: boolean
}

const meta = (scene: BedScene, bpm: number): BedMetadata => ({
  scene,
  key: MOTIF_KEY,
  rootHz: MOTIF_ROOT_HZ,
  bpm,
  bars: 4,
  barSec: 240 / bpm,
  motifSemitones: MOTIF_SEMITONES,
  hasAmbience: true,
})

export const BED_METADATA: Record<BedScene, BedMetadata> = {
  ranch: meta("ranch", 86),
  arena: meta("arena", 124),
  cup: meta("cup", 132),
}

export interface SchedulerTimers {
  setTimeout(fn: () => void, ms: number): unknown
  clearTimeout(id: unknown): void
}

const defaultTimers: SchedulerTimers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (id) =>
    globalThis.clearTimeout(id as ReturnType<typeof setTimeout>),
}

type SchedSource = OscillatorNodeLike | AudioBufferSourceNodeLike

export interface BedBarOptions {
  readonly calm?: boolean
  readonly onNode?: (node: SchedSource) => void
  readonly onEnded?: (node: SchedSource) => void
}

export interface BedBarReceipt extends SynthVoiceInfo {
  readonly scene: BedScene
  readonly barIndex: number
  readonly hasAmbience: boolean
}

const CALM_GAIN = 0.62
const CALM_CUT = 0.64
const MIN_EXP = 0.0001
const MIN_DUR = 0.03

const pick = <T>(xs: readonly T[], i: number, fb: T): T =>
  xs[((i % xs.length) + xs.length) % xs.length] ?? fb

const DEF_CHORD: readonly number[] = [-12, -5, -1, 4]
const DEF_LEAD: readonly number[] = [0, 4, 7, 12]
const RANCH_CHORDS: readonly (readonly number[])[] = [
  [-12, -5, -1, 4], // Dmaj7
  [-7, 0, 4, 7], // G
  [-5, -1, 2, 7], // A
  [-12, -5, 0, 4], // D
]
const ARENA_ROOTS = [-12, -15, -7, -5] as const // D, Bm, G, A
const CUP_CHORDS: readonly (readonly number[])[] = [
  [-7, -3, 0, 4], // G (IV)
  [-5, -1, 2, 7], // A (V)
  [-3, 0, 4, 9], // Bm (vi)
  [-12, -5, 0, 4], // D (I)
]
const CUP_LEAD: readonly (readonly number[])[] = [
  [0, 4, 7, 12],
  [2, 7, 9, 14],
  [4, 7, 11, 14],
  [12, 11, 7, 12],
]

function shapeGain(
  p: AudioParamLike,
  t0: number,
  atk: number,
  dur: number,
  peak: number,
): number {
  const end = t0 + dur
  const a = Math.min(Math.max(0.004, atk), dur * 0.45)
  const rel = Math.max(t0 + a + 0.005, end - 0.01)
  p.value = 0
  p.setValueAtTime(0, t0)
  p.linearRampToValueAtTime(peak, t0 + a)
  if (rel > t0 + a)
    p.exponentialRampToValueAtTime(Math.max(MIN_EXP, peak * 0.14), rel)
  p.linearRampToValueAtTime(0, end)
  return end
}

function wireCleanup(
  src: SchedSource,
  nodes: readonly AudioNodeLike[],
  onNode?: (n: SchedSource) => void,
  onEnded?: (n: SchedSource) => void,
): void {
  onNode?.(src)
  src.onended = () => {
    onEnded?.(src)
    for (const node of nodes) {
      try {
        node.disconnect()
      } catch {
        // Ignore teardown errors on already disconnected nodes.
      }
    }
  }
}

interface BarEnv {
  readonly ctx: AudioContextLike
  readonly mixer: WebAudioMixer
  readonly music: AudioNodeLike
  readonly amb: AudioNodeLike | null
  readonly bar: number
  readonly t0: number
  readonly barSec: number
  readonly g: number
  readonly c: number
  readonly calm: boolean
  readonly onNode?: (n: SchedSource) => void
  readonly onEnded?: (n: SchedSource) => void
}

function tone(
  e: BarEnv,
  dest: AudioNodeLike,
  type: OscillatorTypeLike,
  freq: number,
  start: number,
  dur: number,
  atk: number,
  peak: number,
  cutoff: number,
  freqEnd?: number,
): SynthVoiceInfo {
  const pk = safeUnit(peak)
  if (pk <= 0) return emptyVoiceInfo()
  const t = Math.max(0, start)
  const d = Math.max(MIN_DUR, dur)
  const osc = e.ctx.createOscillator()
  const flt = e.ctx.createBiquadFilter()
  const env = e.ctx.createGain()
  const f0 = safeFreq(freq, MOTIF_ROOT_HZ)
  const cut = safeFreq(cutoff, 1400)
  osc.type = type
  osc.frequency.value = f0
  osc.frequency.setValueAtTime(f0, t)
  if (freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(safeFreq(freqEnd, f0), t + d)
  }
  flt.type = "lowpass"
  flt.frequency.value = cut
  flt.frequency.setValueAtTime(cut, t)
  flt.Q.value = 0.8
  osc.connect(flt)
  flt.connect(env)
  env.connect(dest)
  const end = shapeGain(env.gain, t, atk, d, pk)
  wireCleanup(osc, [osc, flt, env], e.onNode, e.onEnded)
  osc.start(t)
  osc.stop(end)
  return { durationSec: d, voiceCount: 1, peakGain: pk, maxCutoffHz: cut }
}

function noise(
  e: BarEnv,
  dest: AudioNodeLike,
  start: number,
  dur: number,
  atk: number,
  peak: number,
  fStart: number,
  fEnd: number,
  q: number,
): SynthVoiceInfo {
  const pk = safeUnit(peak)
  if (pk <= 0) return emptyVoiceInfo()
  const d = Math.max(MIN_DUR, dur)
  const buf = e.mixer.getNoiseBuffer(Math.min(2, Math.max(0.1, d)))
  if (!buf) return emptyVoiceInfo()
  const t = Math.max(0, start)
  const src = e.ctx.createBufferSource()
  const flt = e.ctx.createBiquadFilter()
  const env = e.ctx.createGain()
  const f0 = safeFreq(fStart, 700)
  const f1 = safeFreq(fEnd, f0)
  src.buffer = buf
  src.loop = d > buf.duration
  flt.type = "bandpass" as BiquadFilterTypeLike
  flt.frequency.value = f0
  flt.frequency.setValueAtTime(f0, t)
  if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(f1, t + d)
  flt.Q.value = Math.max(0.2, q)
  src.connect(flt)
  flt.connect(env)
  env.connect(dest)
  const end = shapeGain(env.gain, t, atk, d, pk)
  wireCleanup(src, [src, flt, env], e.onNode, e.onEnded)
  src.start(t)
  src.stop(end)
  return {
    durationSec: d,
    voiceCount: 1,
    peakGain: pk,
    maxCutoffHz: Math.max(f0, f1),
  }
}

const hz = (semi: number): number => semitoneToHz(MOTIF_ROOT_HZ, semi)

function kick(
  e: BarEnv,
  t: number,
  f0: number,
  f1: number,
  pk: number,
  cut: number,
): SynthVoiceInfo {
  return tone(e, e.music, "sine", f0, t, 0.14, 0.004, pk * e.g, cut * e.c, f1)
}

function ranchBar(e: BarEnv): { info: SynthVoiceInfo; hasAmbience: boolean } {
  const beat = e.barSec / 4
  const chord = pick(RANCH_CHORDS, e.bar, DEF_CHORD)
  let info = emptyVoiceInfo()
  for (const s of chord) {
    info = mergeVoiceInfo(
      info,
      tone(
        e,
        e.music,
        s < -4 ? "sine" : "triangle",
        hz(s),
        e.t0,
        e.barSec,
        e.calm ? 0.35 : 0.22,
        (s < -4 ? 0.14 : 0.08) * e.g,
        920 * e.c,
      ),
    )
  }
  const steps = e.calm ? 4 : 8
  const stepDur = e.barSec / steps
  for (let i = 0; i < steps; i += 1) {
    const s = (chord[i % chord.length] ?? 0) + (i % 4 === 3 && !e.calm ? 12 : 0)
    info = mergeVoiceInfo(
      info,
      tone(
        e,
        e.music,
        "triangle",
        hz(s),
        e.t0 + i * stepDur,
        Math.min(stepDur * 1.45, beat * 1.4),
        e.calm ? 0.024 : 0.01,
        (i % 2 === 0 ? 0.17 : 0.11) * e.g,
        1650 * e.c,
      ),
    )
  }
  if (!e.amb) return { info, hasAmbience: false }
  info = mergeVoiceInfo(
    info,
    noise(
      e,
      e.amb,
      e.t0,
      e.barSec,
      0.45,
      (e.calm ? 0.07 : 0.11) * e.g,
      420 * e.c,
      (e.calm ? 560 : 880) * e.c,
      1.8,
    ),
  )
  if (!e.calm) {
    info = mergeVoiceInfo(
      info,
      tone(
        e,
        e.amb,
        "sine",
        hz(19),
        e.t0 + beat,
        beat * 2.2,
        0.25,
        0.035,
        2100,
      ),
    )
  }
  return { info, hasAmbience: true }
}

function arenaBar(e: BarEnv): { info: SynthVoiceInfo; hasAmbience: boolean } {
  const beat = e.barSec / 4
  const root = pick(ARENA_ROOTS, e.bar, -12)
  let info = emptyVoiceInfo()
  const steps = e.calm ? 4 : 8
  const stepDur = e.barSec / steps
  for (let i = 0; i < steps; i += 1) {
    const s = root + (i % 4 === 2 ? 7 : 0)
    info = mergeVoiceInfo(
      info,
      tone(
        e,
        e.music,
        e.calm ? "triangle" : "sawtooth",
        hz(s),
        e.t0 + i * stepDur,
        stepDur * 0.78,
        e.calm ? 0.016 : 0.008,
        (i % 2 === 0 ? 0.19 : 0.12) * e.g,
        760 * e.c,
      ),
    )
  }
  for (let b = 0; b < 4; b += 1) {
    const bt = e.t0 + b * beat
    info = mergeVoiceInfo(info, kick(e, bt, 118, 46, e.calm ? 0.12 : 0.22, 380))
    if (!e.calm || b % 2 === 1) {
      info = mergeVoiceInfo(
        info,
        noise(
          e,
          e.music,
          bt + beat * 0.5,
          0.075,
          0.004,
          (e.calm ? 0.05 : 0.1) * e.g,
          2200 * e.c,
          1400 * e.c,
          1.6,
        ),
      )
    }
  }
  if (e.bar % 2 === 1) {
    const hook = [MOTIF_SEMITONES[0], MOTIF_SEMITONES[2], MOTIF_SEMITONES[1]]
    for (let i = 0; i < hook.length; i += 1) {
      info = mergeVoiceInfo(
        info,
        tone(
          e,
          e.music,
          "triangle",
          hz(hook[i] ?? 0),
          e.t0 + (i + 1) * beat * 0.85,
          beat * 0.65,
          0.015,
          0.12 * e.g,
          1450 * e.c,
        ),
      )
    }
  }
  if (!e.amb) return { info, hasAmbience: false }
  info = mergeVoiceInfo(
    info,
    noise(
      e,
      e.amb,
      e.t0,
      e.barSec,
      0.18,
      (e.calm ? 0.07 : 0.14) * e.g,
      680 * e.c,
      940 * e.c,
      1.3,
    ),
  )
  return { info, hasAmbience: true }
}

function cupBar(e: BarEnv): { info: SynthVoiceInfo; hasAmbience: boolean } {
  const beat = e.barSec / 4
  const chord = pick(CUP_CHORDS, e.bar, DEF_CHORD)
  const lead = pick(CUP_LEAD, e.bar, DEF_LEAD)
  let info = emptyVoiceInfo()
  for (const s of chord) {
    info = mergeVoiceInfo(
      info,
      tone(
        e,
        e.music,
        e.calm ? "triangle" : "sawtooth",
        hz(s),
        e.t0,
        e.barSec,
        e.calm ? 0.22 : 0.11,
        (s < -3 ? 0.13 : 0.095) * e.g,
        1180 * e.c,
      ),
    )
  }
  for (let i = 0; i < lead.length; i += 1) {
    info = mergeVoiceInfo(
      info,
      tone(
        e,
        e.music,
        "triangle",
        hz(lead[i] ?? 0),
        e.t0 + i * beat,
        beat * 0.88,
        e.calm ? 0.03 : 0.015,
        0.18 * e.g,
        1850 * e.c,
      ),
    )
  }
  for (let b = 0; b < 4; b += 1) {
    info = mergeVoiceInfo(
      info,
      kick(e, e.t0 + b * beat, 124, 50, e.calm ? 0.1 : 0.2, 420),
    )
  }
  if (!e.amb) return { info, hasAmbience: false }
  info = mergeVoiceInfo(
    info,
    noise(
      e,
      e.amb,
      e.t0,
      e.barSec,
      0.22,
      (e.calm ? 0.09 : 0.16) * e.g,
      780 * e.c,
      1120 * e.c,
      1.1,
    ),
  )
  return { info, hasAmbience: true }
}

/** Schedule one complete bar of a cohesive procedural scene bed. */
export function scheduleBedBar(
  mixer: WebAudioMixer,
  scene: BedScene,
  barIndex: number,
  startTimeSec: number,
  musicDest: AudioNodeLike,
  ambienceDest: AudioNodeLike | null,
  options: BedBarOptions = {},
): BedBarReceipt {
  const ctx = mixer.getContext()
  if (!mixer.canSchedule() || !ctx) {
    return { ...emptyVoiceInfo(), scene, barIndex, hasAmbience: false }
  }
  const calm = options.calm === true
  const barSec = BED_METADATA[scene].barSec
  const env: BarEnv = {
    ctx,
    mixer,
    music: musicDest,
    amb: ambienceDest,
    bar: barIndex,
    t0: Number.isFinite(startTimeSec)
      ? Math.max(0, startTimeSec)
      : ctx.currentTime,
    barSec,
    g: calm ? CALM_GAIN : 1,
    c: calm ? CALM_CUT : 1,
    calm,
    onNode: options.onNode,
    onEnded: options.onEnded,
  }
  const res =
    scene === "ranch"
      ? ranchBar(env)
      : scene === "arena"
        ? arenaBar(env)
        : cupBar(env)
  return {
    scene,
    barIndex,
    durationSec: barSec,
    voiceCount: res.info.voiceCount,
    peakGain: res.info.peakGain,
    maxCutoffHz: res.info.maxCutoffHz,
    hasAmbience: res.hasAmbience,
  }
}

export interface BedSchedulerOptions {
  readonly calm?: boolean
  readonly timers?: SchedulerTimers
  readonly onTick?: () => void
}

/** One-shot lookahead scheduler for one looping procedural scene bed. */
export class BedScheduler {
  private readonly mixer: WebAudioMixer
  private readonly scene: BedScene
  private readonly musicDest: AudioNodeLike
  private readonly ambienceDest: AudioNodeLike | null
  private readonly timers: SchedulerTimers
  private readonly onTick?: () => void
  private readonly active = new Set<SchedSource>()
  private calm: boolean
  private running = false
  private timer: unknown = null
  private barIndex = 0
  private nextBarTime = 0
  private scheduledBars = 0

  constructor(
    mixer: WebAudioMixer,
    scene: BedScene,
    musicDest: AudioNodeLike,
    ambienceDest: AudioNodeLike | null,
    options: BedSchedulerOptions = {},
  ) {
    this.mixer = mixer
    this.scene = scene
    this.musicDest = musicDest
    this.ambienceDest = ambienceDest
    this.calm = options.calm === true
    this.timers = options.timers ?? defaultTimers
    this.onTick = options.onTick
  }

  start(): void {
    if (this.running || !this.mixer.canSchedule()) return
    this.running = true
    this.nextBarTime = this.mixer.getNow() + 0.02
    this.tick()
  }

  setCalm(calm: boolean): void {
    this.calm = calm
  }

  stop(): void {
    this.running = false
    if (this.timer !== null) {
      this.timers.clearTimeout(this.timer)
      this.timer = null
    }
    for (const src of this.active) {
      src.onended = null
      try {
        src.stop()
      } catch {
        // Ignore stop errors for unstarted or completed nodes.
      }
      try {
        src.disconnect()
      } catch {
        // Ignore disconnect errors on closed graphs.
      }
    }
    this.active.clear()
  }

  isRunning(): boolean {
    return this.running
  }
  getScheduledBars(): number {
    return this.scheduledBars
  }
  getBarIndex(): number {
    return this.barIndex
  }
  hasPendingTimer(): boolean {
    return this.timer !== null
  }
  getActiveCount(): number {
    return this.active.size
  }

  private tick(): void {
    this.timer = null
    if (!this.running) return
    this.onTick?.()
    if (!this.mixer.canSchedule()) {
      this.stop()
      return
    }
    const now = this.mixer.getNow()
    const meta = BED_METADATA[this.scene]
    if (this.nextBarTime < now) this.nextBarTime = now + 0.01
    while (this.nextBarTime <= now + LOOKAHEAD_SEC) {
      scheduleBedBar(
        this.mixer,
        this.scene,
        this.barIndex,
        this.nextBarTime,
        this.musicDest,
        this.ambienceDest,
        {
          calm: this.calm,
          onNode: (node) => this.active.add(node),
          onEnded: (node) => this.active.delete(node),
        },
      )
      this.nextBarTime += meta.barSec
      this.barIndex = (this.barIndex + 1) % meta.bars
      this.scheduledBars += 1
    }
    this.timer = this.timers.setTimeout(() => this.tick(), SCHEDULER_STEP_MS)
  }
}
