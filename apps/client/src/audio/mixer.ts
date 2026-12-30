/**
 * Pure Web Audio API mixer core: lazy injectable `AudioContext`, `music`,
 * `ambience`, `sfx`, and `duck` buses into a master compressor limiter,
 * sample-accurate ramps, tab-pause suspend/resume, cached noise, silent fallback.
 */
import { DUCK_FACTOR, DUCK_MS } from "./duck"
import { clampGain } from "./player"
import { createSeededRng } from "./variation"

export { clampGain, DUCK_FACTOR, DUCK_MS }

export const DEFAULT_FADE_SEC = 1.2
export const DUCK_RAMP_SEC = 0.08
export const CONTROL_RAMP_SEC = 0.025
export const MUSIC_BASE_GAIN = 0.35
export const AMBIENCE_BASE_GAIN = 0.18
export const SFX_BASE_GAIN = 0.6

const DEFAULT_NOISE_SEED = 0x20261230

export type OscillatorTypeLike = "sine" | "square" | "sawtooth" | "triangle"
export type BiquadFilterTypeLike =
  | "lowpass"
  | "highpass"
  | "bandpass"
  | "lowshelf"
  | "highshelf"
  | "peaking"
  | "notch"
  | "allpass"
export type AudioContextStateLike =
  | "suspended"
  | "running"
  | "closed"
  | "interrupted"

export interface AudioParamLike {
  value: number
  setValueAtTime(v: number, t: number): void
  linearRampToValueAtTime(v: number, t: number): void
  exponentialRampToValueAtTime(v: number, t: number): void
  setTargetAtTime(v: number, t: number, tc: number): void
  cancelScheduledValues(t: number): void
}

export interface AudioNodeLike {
  connect(dest: AudioNodeLike): void
  disconnect(): void
}

export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike
}

export interface DynamicsCompressorNodeLike extends AudioNodeLike {
  readonly threshold: AudioParamLike
  readonly knee: AudioParamLike
  readonly ratio: AudioParamLike
  readonly attack: AudioParamLike
  readonly release: AudioParamLike
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorTypeLike
  readonly frequency: AudioParamLike
  readonly detune: AudioParamLike
  onended: (() => void) | null
  start(when?: number): void
  stop(when?: number): void
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterTypeLike
  readonly frequency: AudioParamLike
  readonly Q: AudioParamLike
  readonly gain: AudioParamLike
}

export interface AudioBufferLike {
  readonly length: number
  readonly sampleRate: number
  readonly duration: number
  readonly numberOfChannels: number
  getChannelData(channel: number): Float32Array
}

export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null
  loop: boolean
  readonly playbackRate: AudioParamLike
  readonly detune: AudioParamLike
  onended: (() => void) | null
  start(when?: number, offset?: number, duration?: number): void
  stop(when?: number): void
}

export interface AudioContextLike {
  readonly state: AudioContextStateLike
  readonly currentTime: number
  readonly sampleRate: number
  readonly destination: AudioNodeLike
  createGain(): GainNodeLike
  createDynamicsCompressor(): DynamicsCompressorNodeLike
  createOscillator(): OscillatorNodeLike
  createBiquadFilter(): BiquadFilterNodeLike
  createBuffer(channels: number, length: number, sr: number): AudioBufferLike
  createBufferSource(): AudioBufferSourceNodeLike
  resume(): Promise<void>
  suspend(): Promise<void>
  close(): Promise<void>
}

export type AudioContextFactory = () => AudioContextLike | null

export interface WebAudioMixerOptions {
  readonly createContext?: AudioContextFactory
  readonly seed?: number
}

function finiteTime(value: number, fallback: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : fallback
}

/** Cancel prior automation, anchor at current value, ramp linearly. */
export function rampParam(
  param: AudioParamLike,
  target: number,
  durationSec: number,
  nowSec: number,
): void {
  const start = finiteTime(nowSec, 0)
  const dur = finiteTime(durationSec, 0)
  const anchor = Number.isFinite(param.value) ? param.value : 0
  param.cancelScheduledValues(start)
  param.setValueAtTime(anchor, start)
  param.linearRampToValueAtTime(
    Number.isFinite(target) ? target : 0,
    start + dur,
  )
}

/** Cancel prior automation and approach `target` exponentially. */
export function approachParam(
  param: AudioParamLike,
  target: number,
  timeConstantSec: number,
  nowSec: number,
): void {
  const start = finiteTime(nowSec, 0)
  const tc = Number.isFinite(timeConstantSec)
    ? Math.max(0.001, timeConstantSec)
    : 0.001
  param.cancelScheduledValues(start)
  param.setTargetAtTime(Number.isFinite(target) ? target : 0, start, tc)
}

function safeCall(fn: () => Promise<void>): void {
  try {
    void fn().catch(() => {})
  } catch {
    // Silent fallback: audio lifecycle errors never escape.
  }
}

function wrapBrowserContext(raw: AudioContext): AudioContextLike {
  const nodes = new WeakMap<AudioNodeLike, AudioNode>()
  const buffers = new WeakMap<AudioBufferLike, AudioBuffer>()
  const reg = <T extends AudioNodeLike>(w: T, n: AudioNode): T => {
    nodes.set(w, n)
    return w
  }
  const base = (n: AudioNode): AudioNodeLike => ({
    connect(d) {
      const t = nodes.get(d)
      if (t) n.connect(t)
    },
    disconnect: () => n.disconnect(),
  })
  const ended = (n: AudioScheduledSourceNode) => {
    let fn: (() => void) | null = null
    return {
      get: () => fn,
      set: (next: (() => void) | null) => {
        fn = next
        n.onended = next ? () => next() : null
      },
    }
  }
  const destination = reg(base(raw.destination), raw.destination)
  return {
    get state() {
      return raw.state
    },
    get currentTime() {
      return raw.currentTime
    },
    get sampleRate() {
      return raw.sampleRate
    },
    destination,
    createGain() {
      const n = raw.createGain()
      return reg({ ...base(n), gain: n.gain }, n)
    },
    createDynamicsCompressor() {
      const n = raw.createDynamicsCompressor()
      const { threshold, knee, ratio, attack, release } = n
      return reg({ ...base(n), threshold, knee, ratio, attack, release }, n)
    },
    createOscillator() {
      const n = raw.createOscillator()
      const cb = ended(n)
      const w: OscillatorNodeLike = {
        ...base(n),
        get type(): OscillatorTypeLike {
          return n.type === "custom" ? "sine" : n.type
        },
        set type(v: OscillatorTypeLike) {
          n.type = v
        },
        frequency: n.frequency,
        detune: n.detune,
        get onended() {
          return cb.get()
        },
        set onended(fn: (() => void) | null) {
          cb.set(fn)
        },
        start: (t) => n.start(t),
        stop: (t) => n.stop(t),
      }
      return reg(w, n)
    },
    createBiquadFilter() {
      const n = raw.createBiquadFilter()
      return reg(
        {
          ...base(n),
          get type(): BiquadFilterTypeLike {
            return n.type
          },
          set type(v: BiquadFilterTypeLike) {
            n.type = v
          },
          frequency: n.frequency,
          Q: n.Q,
          gain: n.gain,
        },
        n,
      )
    },
    createBuffer(ch, len, sr) {
      const b = raw.createBuffer(ch, len, sr)
      const { length, sampleRate, duration, numberOfChannels } = b
      const w: AudioBufferLike = {
        length,
        sampleRate,
        duration,
        numberOfChannels,
        getChannelData: (c) => b.getChannelData(c),
      }
      buffers.set(w, b)
      return w
    },
    createBufferSource() {
      const n = raw.createBufferSource()
      const cb = ended(n)
      let cur: AudioBufferLike | null = null
      const w: AudioBufferSourceNodeLike = {
        ...base(n),
        get buffer() {
          return cur
        },
        set buffer(v: AudioBufferLike | null) {
          cur = v
          n.buffer = v ? (buffers.get(v) ?? null) : null
        },
        get loop() {
          return n.loop
        },
        set loop(v: boolean) {
          n.loop = v
        },
        playbackRate: n.playbackRate,
        detune: n.detune,
        get onended() {
          return cb.get()
        },
        set onended(fn: (() => void) | null) {
          cb.set(fn)
        },
        start: (t, o, d) => n.start(t, o, d),
        stop: (t) => n.stop(t),
      }
      return reg(w, n)
    },
    resume: () => raw.resume(),
    suspend: () => raw.suspend(),
    close: () => raw.close(),
  }
}

interface AudioGlobalHost {
  readonly AudioContext?: new () => AudioContext
  readonly webkitAudioContext?: new () => AudioContext
}

/** Create a wrapped browser `AudioContext`, or `null` when unavailable. */
export function createDefaultAudioContext(): AudioContextLike | null {
  try {
    const host = globalThis as AudioGlobalHost
    const Ctor = host.AudioContext ?? host.webkitAudioContext
    return typeof Ctor === "function" ? wrapBrowserContext(new Ctor()) : null
  } catch {
    return null
  }
}

/**
 * Web Audio mixer graph: `musicBus` & `ambienceBus` -> `duckBus` -> `limiter`
 * -> `destination`; `sfxBus` -> `limiter` -> `destination`.
 */
export class WebAudioMixer {
  private readonly factory: AudioContextFactory
  private readonly seed: number
  private ctx: AudioContextLike | null = null
  private musicBus: GainNodeLike | null = null
  private ambienceBus: GainNodeLike | null = null
  private sfxBus: GainNodeLike | null = null
  private duckBus: GainNodeLike | null = null
  private limiter: DynamicsCompressorNodeLike | null = null
  private readonly noiseCache = new Map<number, AudioBufferLike>()
  private unlocked = false
  private paused = false
  private muted = false
  private available = true
  private disposed = false
  private musicVolume = 1
  private ambienceVolume = 1
  private sfxVolume = 1
  private ducked = false

  constructor(options: WebAudioMixerOptions = {}) {
    this.factory = options.createContext ?? createDefaultAudioContext
    this.seed =
      options.seed !== undefined && Number.isFinite(options.seed)
        ? Math.floor(options.seed)
        : DEFAULT_NOISE_SEED
  }

  unlock(): void {
    if (this.disposed) return
    this.unlocked = true
    this.initGraph()
    if (this.ctx?.state === "suspended" && !this.paused) this.ctl("resume")
  }

  setPaused(paused: boolean): void {
    if (paused === this.paused) return
    this.paused = paused
    if (!this.ctx) return
    if (paused) this.ctl("suspend")
    else if (this.unlocked && this.ctx.state === "suspended") this.ctl("resume")
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    this.rampBus(this.musicBus, MUSIC_BASE_GAIN, this.musicVolume, true)
    this.rampBus(
      this.ambienceBus,
      AMBIENCE_BASE_GAIN,
      this.ambienceVolume,
      true,
    )
    this.rampBus(this.sfxBus, SFX_BASE_GAIN, this.sfxVolume, true)
  }

  setMusicVolume(v: number): void {
    this.musicVolume = clampGain(v)
    this.rampBus(this.musicBus, MUSIC_BASE_GAIN, this.musicVolume)
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = clampGain(v)
    this.rampBus(this.sfxBus, SFX_BASE_GAIN, this.sfxVolume)
  }

  setAmbienceVolume(v: number): void {
    this.ambienceVolume = clampGain(v)
    this.rampBus(this.ambienceBus, AMBIENCE_BASE_GAIN, this.ambienceVolume)
  }

  setDuck(ducked: boolean, rampSec = DUCK_RAMP_SEC): void {
    this.ducked = ducked
    if (!this.ctx || !this.duckBus) return
    rampParam(
      this.duckBus.gain,
      ducked ? DUCK_FACTOR : 1,
      rampSec,
      this.ctx.currentTime,
    )
  }

  scheduleDuck(
    atSec: number,
    durationSec: number,
    factor = DUCK_FACTOR,
    rampSec = DUCK_RAMP_SEC,
  ): void {
    if (!this.ctx || !this.duckBus) return
    const start = finiteTime(atSec, this.ctx.currentTime)
    const hold = finiteTime(durationSec, 0)
    const ramp = finiteTime(rampSec, DUCK_RAMP_SEC)
    const level = clampGain(factor)
    const param = this.duckBus.gain
    const anchor = Number.isFinite(param.value) ? param.value : 1
    const releaseAt = Math.max(start + ramp, start + hold)
    param.cancelScheduledValues(start)
    param.setValueAtTime(anchor, start)
    param.linearRampToValueAtTime(level, start + ramp)
    param.setValueAtTime(level, releaseAt)
    param.linearRampToValueAtTime(1, releaseAt + ramp)
  }

  crossfadeMusic(
    incoming: GainNodeLike | null,
    outgoing: GainNodeLike | null,
    durationSec = DEFAULT_FADE_SEC,
  ): void {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    if (outgoing) rampParam(outgoing.gain, 0, durationSec, now)
    if (incoming) rampParam(incoming.gain, 1, durationSec, now)
  }

  getContext() {
    return this.ctx
  }
  getNow() {
    return this.ctx ? this.ctx.currentTime : 0
  }
  getMusicBus() {
    return this.musicBus
  }
  getSfxBus() {
    return this.sfxBus
  }
  getAmbienceBus() {
    return this.ambienceBus
  }
  getDuckBus() {
    return this.duckBus
  }
  getLimiter() {
    return this.limiter
  }
  isUnlocked() {
    return this.unlocked
  }
  isPaused() {
    return this.paused
  }
  isMuted() {
    return this.muted
  }
  isAvailable() {
    return this.available
  }
  canSchedule() {
    return this.unlocked && !this.paused && !this.muted && this.ctx !== null
  }

  getNoiseBuffer(durationSec = 1): AudioBufferLike | null {
    if (!this.ctx) return null
    const safeDur = Number.isFinite(durationSec)
      ? Math.max(0.01, Math.min(10, durationSec))
      : 1
    const sampleRate = this.ctx.sampleRate > 0 ? this.ctx.sampleRate : 44100
    const length = Math.max(1, Math.round(safeDur * sampleRate))
    const cached = this.noiseCache.get(length)
    if (cached) return cached
    const buffer = this.ctx.createBuffer(1, length, sampleRate)
    const data = buffer.getChannelData(0)
    const rng = createSeededRng(this.seed)
    for (let i = 0; i < data.length; i += 1) data[i] = rng() * 2 - 1
    this.noiseCache.set(length, buffer)
    return buffer
  }

  dispose(): void {
    const nodes = [
      this.musicBus,
      this.ambienceBus,
      this.sfxBus,
      this.duckBus,
      this.limiter,
    ]
    for (const node of nodes) {
      try {
        node?.disconnect()
      } catch {
        // Ignore disconnect errors on closed/unsupported graphs.
      }
    }
    this.noiseCache.clear()
    const ctx = this.ctx
    this.ctx = null
    this.musicBus = null
    this.ambienceBus = null
    this.sfxBus = null
    this.duckBus = null
    this.limiter = null
    this.disposed = true
    this.available = false
    if (ctx) safeCall(() => ctx.close())
  }

  private ctl(method: "resume" | "suspend"): void {
    const c = this.ctx
    if (c) safeCall(() => c[method]())
  }

  private rampBus(
    bus: GainNodeLike | null,
    base: number,
    vol: number,
    force = false,
  ): void {
    if (!this.ctx || !bus || (this.muted && !force)) return
    const target = this.muted ? 0 : base * vol
    rampParam(bus.gain, target, CONTROL_RAMP_SEC, this.ctx.currentTime)
  }

  private initGraph(): void {
    if (this.ctx || !this.available) return
    let ctx: AudioContextLike | null = null
    try {
      ctx = this.factory()
    } catch {
      this.available = false
      return
    }
    if (!ctx) {
      this.available = false
      return
    }
    const music = ctx.createGain()
    const ambience = ctx.createGain()
    const sfx = ctx.createGain()
    const duck = ctx.createGain()
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -6
    limiter.knee.value = 6
    limiter.ratio.value = 12
    limiter.attack.value = 0.003
    limiter.release.value = 0.15
    music.connect(duck)
    ambience.connect(duck)
    duck.connect(limiter)
    sfx.connect(limiter)
    limiter.connect(ctx.destination)
    const now = ctx.currentTime
    const init = (bus: GainNodeLike, value: number): void => {
      bus.gain.value = value
      bus.gain.setValueAtTime(value, now)
    }
    init(music, this.muted ? 0 : MUSIC_BASE_GAIN * this.musicVolume)
    init(ambience, this.muted ? 0 : AMBIENCE_BASE_GAIN * this.ambienceVolume)
    init(sfx, this.muted ? 0 : SFX_BASE_GAIN * this.sfxVolume)
    init(duck, this.ducked ? DUCK_FACTOR : 1)
    this.ctx = ctx
    this.musicBus = music
    this.ambienceBus = ambience
    this.sfxBus = sfx
    this.duckBus = duck
    this.limiter = limiter
  }
}

export function createDefaultMixer(seed?: number): WebAudioMixer {
  return new WebAudioMixer({ createContext: createDefaultAudioContext, seed })
}
