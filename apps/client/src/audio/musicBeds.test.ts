import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { DUCK_FACTOR, DUCK_MS, DuckEnvelope } from "./duck"
import {
  type AudioBufferLike,
  type AudioBufferSourceNodeLike,
  type AudioContextLike,
  type AudioContextStateLike,
  type AudioNodeLike,
  type AudioParamLike,
  type BiquadFilterNodeLike,
  type BiquadFilterTypeLike,
  type DynamicsCompressorNodeLike,
  type GainNodeLike,
  MUSIC_BASE_GAIN,
  type OscillatorNodeLike,
  type OscillatorTypeLike,
  WebAudioMixer,
} from "./mixer"
import { createMusicBeds, MusicBeds } from "./musicBeds"
import type { SchedulerTimers } from "./synth-beds"

interface ParamEvent {
  readonly method: string
  readonly args: readonly number[]
}

class FakeAudioParam implements AudioParamLike {
  value: number
  readonly events: ParamEvent[] = []
  constructor(initial = 0) {
    this.value = initial
  }
  setValueAtTime(v: number, t: number): void {
    this.value = v
    this.events.push({ method: "setValueAtTime", args: [v, t] })
  }
  linearRampToValueAtTime(v: number, t: number): void {
    this.value = v
    this.events.push({ method: "linearRampToValueAtTime", args: [v, t] })
  }
  exponentialRampToValueAtTime(v: number, t: number): void {
    this.value = v
    this.events.push({ method: "exponentialRampToValueAtTime", args: [v, t] })
  }
  setTargetAtTime(v: number, t: number, tc: number): void {
    this.value = v
    this.events.push({ method: "setTargetAtTime", args: [v, t, tc] })
  }
  cancelScheduledValues(t: number): void {
    this.events.push({ method: "cancelScheduledValues", args: [t] })
  }
}

class FakeNode implements AudioNodeLike {
  readonly connections: AudioNodeLike[] = []
  disconnected = false
  connect(dest: AudioNodeLike): void {
    this.connections.push(dest)
  }
  disconnect(): void {
    this.disconnected = true
  }
}

class FakeGain extends FakeNode implements GainNodeLike {
  readonly gain = new FakeAudioParam(1)
}

class FakeCompressor extends FakeNode implements DynamicsCompressorNodeLike {
  readonly threshold = new FakeAudioParam(-24)
  readonly knee = new FakeAudioParam(30)
  readonly ratio = new FakeAudioParam(12)
  readonly attack = new FakeAudioParam(0.003)
  readonly release = new FakeAudioParam(0.25)
}

class FakeOsc extends FakeNode implements OscillatorNodeLike {
  type: OscillatorTypeLike = "sine"
  readonly frequency = new FakeAudioParam(440)
  readonly detune = new FakeAudioParam(0)
  onended: (() => void) | null = null
  startedAt: number | null = null
  stoppedAt: number | null = null
  start(when = 0): void {
    this.startedAt = when
  }
  stop(when = 0): void {
    this.stoppedAt = when
  }
}

class FakeFilter extends FakeNode implements BiquadFilterNodeLike {
  type: BiquadFilterTypeLike = "lowpass"
  readonly frequency = new FakeAudioParam(350)
  readonly Q = new FakeAudioParam(1)
  readonly gain = new FakeAudioParam(0)
}

class FakeBuffer implements AudioBufferLike {
  readonly length: number
  readonly sampleRate: number
  readonly duration: number
  readonly numberOfChannels: number
  private readonly channels: Float32Array[]
  constructor(ch: number, len: number, sr: number) {
    this.numberOfChannels = ch
    this.length = len
    this.sampleRate = sr
    this.duration = len / sr
    this.channels = Array.from({ length: ch }, () => new Float32Array(len))
  }
  getChannelData(c: number): Float32Array {
    const ch = this.channels[c]
    if (!ch) throw new Error(`missing channel ${c}`)
    return ch
  }
}

class FakeBufferSource extends FakeNode implements AudioBufferSourceNodeLike {
  buffer: AudioBufferLike | null = null
  loop = false
  readonly playbackRate = new FakeAudioParam(1)
  readonly detune = new FakeAudioParam(0)
  onended: (() => void) | null = null
  startedAt: number | null = null
  stoppedAt: number | null = null
  start(when = 0): void {
    this.startedAt = when
  }
  stop(when = 0): void {
    this.stoppedAt = when
  }
}

class FakeAudioContext implements AudioContextLike {
  state: AudioContextStateLike = "suspended"
  currentTime = 0
  readonly sampleRate = 44100
  readonly destination = new FakeNode()
  readonly oscs: FakeOsc[] = []
  readonly noises: FakeBufferSource[] = []
  readonly gains: FakeGain[] = []
  resumeCalls = 0
  suspendCalls = 0
  createGain(): GainNodeLike {
    const g = new FakeGain()
    this.gains.push(g)
    return g
  }
  createDynamicsCompressor(): DynamicsCompressorNodeLike {
    return new FakeCompressor()
  }
  createOscillator(): OscillatorNodeLike {
    const o = new FakeOsc()
    this.oscs.push(o)
    return o
  }
  createBiquadFilter(): BiquadFilterNodeLike {
    return new FakeFilter()
  }
  createBuffer(ch: number, len: number, sr: number): AudioBufferLike {
    return new FakeBuffer(ch, len, sr)
  }
  createBufferSource(): AudioBufferSourceNodeLike {
    const n = new FakeBufferSource()
    this.noises.push(n)
    return n
  }
  resume(): Promise<void> {
    this.resumeCalls += 1
    this.state = "running"
    return Promise.resolve()
  }
  suspend(): Promise<void> {
    this.suspendCalls += 1
    this.state = "suspended"
    return Promise.resolve()
  }
  close(): Promise<void> {
    this.state = "closed"
    return Promise.resolve()
  }
}

interface FakeTimerEntry {
  readonly id: number
  readonly ms: number
  readonly fn: () => void
}

function makeFakeTimers(): {
  timers: SchedulerTimers
  pendingCount: () => number
  clearedCount: () => number
  pendingDelays: () => number[]
  flushAll: () => void
  flushByMinDelay: (minMs: number) => void
} {
  let nextId = 1
  let cleared = 0
  const pending = new Map<number, FakeTimerEntry>()
  const timers: SchedulerTimers = {
    setTimeout: (fn, ms) => {
      const id = nextId++
      pending.set(id, { id, ms, fn })
      return id
    },
    clearTimeout: (id) => {
      if (pending.delete(id as number)) cleared += 1
    },
  }
  return {
    timers,
    pendingCount: () => pending.size,
    clearedCount: () => cleared,
    pendingDelays: () => [...pending.values()].map((e) => e.ms),
    flushAll: () => {
      const batch = [...pending.values()]
      pending.clear()
      for (const entry of batch) entry.fn()
    },
    flushByMinDelay: (minMs: number) => {
      const batch = [...pending.values()].filter((e) => e.ms >= minMs)
      for (const entry of batch) pending.delete(entry.id)
      for (const entry of batch) entry.fn()
    },
  }
}

describe("MusicBeds Web Audio lifecycle", () => {
  const realNow = Date.now
  let clock = 1000

  beforeEach(() => {
    clock = 1000
    Date.now = () => clock
  })

  afterEach(() => {
    Date.now = realNow
  })

  function setup(): {
    ctx: FakeAudioContext
    mixer: WebAudioMixer
    fakeTimers: ReturnType<typeof makeFakeTimers>
    beds: MusicBeds
  } {
    const ctx = new FakeAudioContext()
    const mixer = new WebAudioMixer({ createContext: () => ctx })
    const fakeTimers = makeFakeTimers()
    const beds = createMusicBeds({ mixer, timers: fakeTimers.timers })
    return { ctx, mixer, fakeTimers, beds }
  }

  test("pause clears pending timers, suspends context, and unpause restores playback", () => {
    const { ctx, mixer, fakeTimers, beds } = setup()
    beds.setVolume(0.8)
    beds.setScene("ranch")
    beds.resume()
    expect(ctx.state).toBe("running")
    expect(ctx.oscs.length).toBeGreaterThan(0)
    expect(fakeTimers.pendingCount()).toBeGreaterThan(0)
    expect((mixer.getMusicBus() as FakeGain).gain.value).toBeCloseTo(
      MUSIC_BASE_GAIN * 0.8,
    )

    beds.setPaused(true)
    expect(ctx.suspendCalls).toBe(1)
    expect(fakeTimers.pendingCount()).toBe(0)

    // Repeat pause is idempotent.
    beds.setPaused(true)
    expect(ctx.suspendCalls).toBe(1)

    const oscBefore = ctx.oscs.length
    beds.setPaused(false)
    expect(ctx.state).toBe("running")
    expect(ctx.oscs.length).toBeGreaterThan(oscBefore)
    expect(fakeTimers.pendingCount()).toBeGreaterThan(0)
    beds.dispose()
    expect(fakeTimers.pendingCount()).toBe(0)
  })

  test("does not schedule or play when unlock never ran", () => {
    const { ctx, mixer, fakeTimers, beds } = setup()
    beds.setScene("ranch")
    expect(mixer.getContext()).toBeNull()
    expect(ctx.oscs.length).toBe(0)

    beds.setPaused(true)
    beds.setPaused(false)
    expect(mixer.getContext()).toBeNull()
    expect(fakeTimers.pendingCount()).toBe(0)
  })

  test("hidden boot defers scene playback until both unpaused and unlocked", () => {
    const { ctx, mixer, fakeTimers, beds } = setup()
    beds.setPaused(true)
    beds.setScene("ranch")
    expect(mixer.getContext()).toBeNull()

    beds.setPaused(false)
    expect(mixer.getContext()).toBeNull()

    beds.setPaused(true)
    beds.resume()
    expect(mixer.getContext()).toBeNull()

    beds.setPaused(false)
    expect(mixer.getContext()).toBe(ctx)
    expect(ctx.oscs.length).toBeGreaterThan(0)
    expect(fakeTimers.pendingCount()).toBeGreaterThan(0)
    beds.dispose()
  })

  test("mute overrides resume across pause transitions", () => {
    const { ctx, mixer, fakeTimers, beds } = setup()
    beds.setScene("ranch")
    beds.resume()
    expect(ctx.oscs.length).toBeGreaterThan(0)

    beds.setPaused(true)
    beds.setMuted(true)
    beds.setPaused(false)
    expect(fakeTimers.pendingCount()).toBe(0)
    expect((mixer.getMusicBus() as FakeGain).gain.value).toBe(0)

    beds.setPaused(true)
    beds.setMuted(false)
    expect(fakeTimers.pendingCount()).toBe(0)
    const oscBefore = ctx.oscs.length
    beds.setPaused(false)
    expect(ctx.oscs.length).toBeGreaterThan(oscBefore)
    expect((mixer.getMusicBus() as FakeGain).gain.value).toBeCloseTo(
      MUSIC_BASE_GAIN,
    )
    beds.dispose()
  })

  test("zero volume prevents resume on unpause; non-zero restores cleanly", () => {
    const { ctx, mixer, fakeTimers, beds } = setup()
    beds.setScene("ranch")
    beds.resume()
    const oscAfterStart = ctx.oscs.length

    beds.setPaused(true)
    beds.setVolume(0)
    beds.setPaused(false)
    expect(ctx.oscs.length).toBe(oscAfterStart)
    expect(fakeTimers.pendingCount()).toBe(0)

    beds.setPaused(true)
    beds.setVolume(0.5)
    expect(ctx.oscs.length).toBe(oscAfterStart)
    beds.setPaused(false)
    expect(ctx.oscs.length).toBeGreaterThan(oscAfterStart)
    expect((mixer.getMusicBus() as FakeGain).gain.value).toBeCloseTo(
      MUSIC_BASE_GAIN * 0.5,
    )
    beds.dispose()
  })

  test("mid-crossfade pause tears down both beds and defers scene change until unpause", () => {
    const { ctx, fakeTimers, beds } = setup()
    beds.setScene("ranch")
    beds.resume()
    beds.setScene("arena")
    expect(fakeTimers.pendingCount()).toBeGreaterThanOrEqual(2)

    beds.setPaused(true)
    expect(fakeTimers.pendingCount()).toBe(0)
    const oscWhilePaused = ctx.oscs.length

    beds.setScene("cup")
    expect(ctx.oscs.length).toBe(oscWhilePaused)

    beds.setPaused(false)
    expect(ctx.oscs.length).toBeGreaterThan(oscWhilePaused)
    beds.dispose()
  })

  test("restores exact ducked or unducked duckBus gain across pause transitions", () => {
    const { mixer, fakeTimers, beds } = setup()
    const env = new DuckEnvelope()
    beds.setDuck(env)
    beds.setVolume(0.8)
    beds.setScene("ranch")
    beds.resume()
    const duckBus = mixer.getDuckBus() as FakeGain
    expect(duckBus.gain.value).toBe(1)

    env.duck(clock)
    beds.syncDuck()
    expect(duckBus.gain.value).toBe(DUCK_FACTOR)

    beds.setPaused(true)
    expect(fakeTimers.pendingCount()).toBe(0)
    beds.setPaused(false)
    expect(duckBus.gain.value).toBe(DUCK_FACTOR)

    beds.setPaused(true)
    clock += DUCK_MS + 100
    beds.setPaused(false)
    expect(duckBus.gain.value).toBe(1)
    beds.dispose()
  })

  test("supports rapid crossfades, reduced motion toggle, and null/throwing AudioContext fallback", () => {
    const { mixer, fakeTimers, beds } = setup()
    beds.setScene("ranch")
    beds.resume()
    beds.setReducedMotion(true)
    beds.setScene("arena")
    beds.setScene("cup")
    beds.setScene(null)
    fakeTimers.flushAll()
    expect(mixer.getMusicBus()).not.toBeNull()
    beds.dispose()

    const nullMixer = new WebAudioMixer({ createContext: () => null })
    const silentBeds = new MusicBeds({ mixer: nullMixer })
    expect(() => {
      silentBeds.setScene("ranch")
      silentBeds.resume()
      silentBeds.setVolume(0.5)
      silentBeds.setMuted(true)
      silentBeds.setMuted(false)
      silentBeds.setPaused(true)
      silentBeds.setPaused(false)
      silentBeds.dispose()
    }).not.toThrow()

    const throwingMixer = new WebAudioMixer({
      createContext: () => {
        throw new Error("blocked")
      },
    })
    const throwBeds = new MusicBeds({ mixer: throwingMixer })
    expect(() => {
      throwBeds.setScene("arena")
      throwBeds.resume()
      throwBeds.dispose()
    }).not.toThrow()
  })

  test("setVolume(0) followed by setVolume(0.5) mid-fade cancels teardown and ramps slot gains back to 1", () => {
    const { ctx, mixer, fakeTimers, beds } = setup()
    beds.setScene("ranch")
    beds.resume()
    const musicBus = mixer.getMusicBus() as FakeGain
    const ambBus = mixer.getAmbienceBus() as FakeGain
    const slotMusicGain = ctx.gains.find((g) =>
      g.connections.includes(musicBus),
    )
    const slotAmbGain = ctx.gains.find((g) => g.connections.includes(ambBus))
    if (!slotMusicGain || !slotAmbGain) {
      throw new Error("expected slot musicGain and ambGain nodes")
    }
    const clearedBefore = fakeTimers.clearedCount()

    beds.setVolume(0)
    expect(fakeTimers.pendingDelays().some((ms) => ms >= 1000)).toBe(true)
    expect(slotMusicGain.gain.events.at(-1)?.args[0]).toBe(0)
    expect(slotAmbGain.gain.events.at(-1)?.args[0]).toBe(0)

    beds.setVolume(0.5)
    expect(fakeTimers.clearedCount()).toBe(clearedBefore + 1)
    expect(fakeTimers.pendingDelays().some((ms) => ms >= 1000)).toBe(false)
    expect(slotMusicGain.gain.events.at(-1)).toEqual({
      method: "linearRampToValueAtTime",
      args: [1, slotMusicGain.gain.events.at(-1)?.args[1] ?? 0],
    })
    expect(slotAmbGain.gain.events.at(-1)).toEqual({
      method: "linearRampToValueAtTime",
      args: [1, slotAmbGain.gain.events.at(-1)?.args[1] ?? 0],
    })

    // Flushing any long timers must not tear down the active slot.
    fakeTimers.flushByMinDelay(1000)
    expect(slotMusicGain.disconnected).toBe(false)
    expect(slotAmbGain.disconnected).toBe(false)
    expect(fakeTimers.pendingCount()).toBeGreaterThan(0)
    expect(musicBus.gain.value).toBeCloseTo(MUSIC_BASE_GAIN * 0.5)
    beds.dispose()
  })

  test("setVolume(0) followed by resume() while volume is 0 keeps teardown scheduled until volume rises", () => {
    const { ctx, fakeTimers, beds } = setup()
    beds.setScene("ranch")
    beds.resume()
    beds.setVolume(0)
    expect(fakeTimers.pendingDelays().some((ms) => ms >= 1000)).toBe(true)

    // Still volume === 0, so resume() must not cancel fade-out or restart the slot.
    beds.resume()
    expect(fakeTimers.pendingDelays().some((ms) => ms >= 1000)).toBe(true)

    // Raising volume back up mid-fade cancels teardown and keeps the bed playing.
    beds.setVolume(0.6)
    expect(fakeTimers.pendingDelays().some((ms) => ms >= 1000)).toBe(false)
    const oscBeforeFlush = ctx.oscs.length
    ctx.currentTime += 5
    fakeTimers.flushAll()
    expect(ctx.oscs.length).toBeGreaterThan(oscBeforeFlush)
    beds.dispose()
  })
})
