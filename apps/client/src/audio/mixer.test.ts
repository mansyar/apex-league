import { describe, expect, test } from "bun:test"
import { DUCK_FACTOR, DUCK_MS } from "./duck"
import {
  AMBIENCE_BASE_GAIN,
  type AudioBufferLike,
  type AudioBufferSourceNodeLike,
  type AudioContextLike,
  type AudioContextStateLike,
  type AudioNodeLike,
  type AudioParamLike,
  approachParam,
  type BiquadFilterNodeLike,
  type BiquadFilterTypeLike,
  CONTROL_RAMP_SEC,
  createDefaultMixer,
  DEFAULT_FADE_SEC,
  DUCK_RAMP_SEC,
  type DynamicsCompressorNodeLike,
  type GainNodeLike,
  MUSIC_BASE_GAIN,
  type OscillatorNodeLike,
  type OscillatorTypeLike,
  rampParam,
  SFX_BASE_GAIN,
  WebAudioMixer,
} from "./mixer"
import { createSeededRng, MicroVariator, VoiceGate } from "./variation"

interface ParamEvent {
  readonly method:
    | "setValueAtTime"
    | "linearRampToValueAtTime"
    | "exponentialRampToValueAtTime"
    | "setTargetAtTime"
    | "cancelScheduledValues"
  readonly args: readonly number[]
}

class FakeAudioParam implements AudioParamLike {
  value: number
  readonly events: ParamEvent[] = []

  constructor(initial = 0) {
    this.value = initial
  }

  setValueAtTime(value: number, startTime: number): void {
    this.events.push({ method: "setValueAtTime", args: [value, startTime] })
  }

  linearRampToValueAtTime(value: number, endTime: number): void {
    this.events.push({
      method: "linearRampToValueAtTime",
      args: [value, endTime],
    })
  }

  exponentialRampToValueAtTime(value: number, endTime: number): void {
    this.events.push({
      method: "exponentialRampToValueAtTime",
      args: [value, endTime],
    })
  }

  setTargetAtTime(
    target: number,
    startTime: number,
    timeConstant: number,
  ): void {
    this.events.push({
      method: "setTargetAtTime",
      args: [target, startTime, timeConstant],
    })
  }

  cancelScheduledValues(cancelTime: number): void {
    this.events.push({ method: "cancelScheduledValues", args: [cancelTime] })
  }
}

class FakeAudioNode implements AudioNodeLike {
  readonly connections: AudioNodeLike[] = []
  disconnected = false

  connect(destination: AudioNodeLike): void {
    this.connections.push(destination)
  }

  disconnect(): void {
    this.disconnected = true
  }
}

class FakeGainNode extends FakeAudioNode implements GainNodeLike {
  readonly gain = new FakeAudioParam(1)
}

class FakeCompressorNode
  extends FakeAudioNode
  implements DynamicsCompressorNodeLike
{
  readonly threshold = new FakeAudioParam(-24)
  readonly knee = new FakeAudioParam(30)
  readonly ratio = new FakeAudioParam(12)
  readonly attack = new FakeAudioParam(0.003)
  readonly release = new FakeAudioParam(0.25)
}

class FakeOscillatorNode extends FakeAudioNode implements OscillatorNodeLike {
  type: OscillatorTypeLike = "sine"
  readonly frequency = new FakeAudioParam(440)
  readonly detune = new FakeAudioParam(0)
  onended: (() => void) | null = null

  start(): void {}
  stop(): void {}
}

class FakeBiquadFilterNode
  extends FakeAudioNode
  implements BiquadFilterNodeLike
{
  type: BiquadFilterTypeLike = "lowpass"
  readonly frequency = new FakeAudioParam(350)
  readonly Q = new FakeAudioParam(1)
  readonly gain = new FakeAudioParam(0)
}

class FakeAudioBuffer implements AudioBufferLike {
  readonly length: number
  readonly sampleRate: number
  readonly duration: number
  readonly numberOfChannels: number
  private readonly channels: Float32Array[]

  constructor(numberOfChannels: number, length: number, sampleRate: number) {
    this.numberOfChannels = numberOfChannels
    this.length = length
    this.sampleRate = sampleRate
    this.duration = length / sampleRate
    this.channels = Array.from(
      { length: numberOfChannels },
      () => new Float32Array(length),
    )
  }

  getChannelData(channel: number): Float32Array {
    const data = this.channels[channel]
    if (!data) throw new Error(`missing channel ${channel}`)
    return data
  }
}

class FakeBufferSourceNode
  extends FakeAudioNode
  implements AudioBufferSourceNodeLike
{
  buffer: AudioBufferLike | null = null
  loop = false
  readonly playbackRate = new FakeAudioParam(1)
  readonly detune = new FakeAudioParam(0)
  onended: (() => void) | null = null

  start(): void {}
  stop(): void {}
}

class FakeAudioContext implements AudioContextLike {
  state: AudioContextStateLike = "suspended"
  currentTime = 0
  readonly sampleRate = 44100
  readonly destination = new FakeAudioNode()
  resumeCalls = 0
  suspendCalls = 0
  closeCalls = 0
  bufferCreates = 0

  createGain(): GainNodeLike {
    return new FakeGainNode()
  }

  createDynamicsCompressor(): DynamicsCompressorNodeLike {
    return new FakeCompressorNode()
  }

  createOscillator(): OscillatorNodeLike {
    return new FakeOscillatorNode()
  }

  createBiquadFilter(): BiquadFilterNodeLike {
    return new FakeBiquadFilterNode()
  }

  createBuffer(
    numberOfChannels: number,
    length: number,
    sampleRate: number,
  ): AudioBufferLike {
    this.bufferCreates += 1
    return new FakeAudioBuffer(numberOfChannels, length, sampleRate)
  }

  createBufferSource(): AudioBufferSourceNodeLike {
    return new FakeBufferSourceNode()
  }

  resume(): Promise<void> {
    this.resumeCalls += 1
    if (this.state !== "closed") this.state = "running"
    return Promise.resolve()
  }

  suspend(): Promise<void> {
    this.suspendCalls += 1
    if (this.state !== "closed") this.state = "suspended"
    return Promise.resolve()
  }

  close(): Promise<void> {
    this.closeCalls += 1
    this.state = "closed"
    return Promise.resolve()
  }
}

function asFakeGain(node: GainNodeLike | null): FakeGainNode {
  if (!(node instanceof FakeGainNode)) {
    throw new Error("expected FakeGainNode")
  }
  return node
}

function asFakeNode(node: AudioNodeLike | null): FakeAudioNode {
  if (!(node instanceof FakeAudioNode)) {
    throw new Error("expected FakeAudioNode")
  }
  return node
}

describe("param ramp helpers", () => {
  test("rampParam cancels, anchors at current value, and ramps linearly", () => {
    const param = new FakeAudioParam(0.4)
    rampParam(param, 0.9, 0.5, 2.0)

    expect(param.events).toEqual([
      { method: "cancelScheduledValues", args: [2.0] },
      { method: "setValueAtTime", args: [0.4, 2.0] },
      { method: "linearRampToValueAtTime", args: [0.9, 2.5] },
    ])
  })

  test("rampParam sanitizes non-finite target and negative duration", () => {
    const param = new FakeAudioParam(0.5)
    rampParam(param, Number.NaN, -3, -1)

    expect(param.events).toEqual([
      { method: "cancelScheduledValues", args: [0] },
      { method: "setValueAtTime", args: [0.5, 0] },
      { method: "linearRampToValueAtTime", args: [0, 0] },
    ])
  })

  test("approachParam cancels and calls setTargetAtTime with safe time constant", () => {
    const param = new FakeAudioParam(1)
    approachParam(param, 0.25, 0, 1.5)

    expect(param.events).toEqual([
      { method: "cancelScheduledValues", args: [1.5] },
      { method: "setTargetAtTime", args: [0.25, 1.5, 0.001] },
    ])
  })
})

describe("WebAudioMixer routing and lifecycle", () => {
  test("lazy-creates context only on first unlock and wires bus graph", () => {
    let factoryCalls = 0
    const fake = new FakeAudioContext()
    const mixer = new WebAudioMixer({
      createContext: () => {
        factoryCalls += 1
        return fake
      },
    })

    expect(factoryCalls).toBe(0)
    expect(mixer.getContext()).toBeNull()
    expect(mixer.isUnlocked()).toBe(false)
    expect(mixer.canSchedule()).toBe(false)
    expect(mixer.getNow()).toBe(0)

    mixer.unlock()
    expect(factoryCalls).toBe(1)
    expect(mixer.isUnlocked()).toBe(true)
    expect(mixer.canSchedule()).toBe(true)
    expect(fake.resumeCalls).toBe(1)
    expect(fake.state).toBe("running")

    const music = asFakeNode(mixer.getMusicBus())
    const ambience = asFakeNode(mixer.getAmbienceBus())
    const sfx = asFakeNode(mixer.getSfxBus())
    const duck = asFakeNode(mixer.getDuckBus())
    const limiter = asFakeNode(mixer.getLimiter())

    expect(music.connections).toEqual([duck])
    expect(ambience.connections).toEqual([duck])
    expect(duck.connections).toEqual([limiter])
    expect(sfx.connections).toEqual([limiter])
    expect(limiter.connections).toEqual([fake.destination])

    expect(mixer.getLimiter()?.threshold.value).toBe(-6)
    expect(mixer.getLimiter()?.knee.value).toBe(6)
    expect(mixer.getLimiter()?.ratio.value).toBe(12)
    expect(mixer.getLimiter()?.attack.value).toBe(0.003)
    expect(mixer.getLimiter()?.release.value).toBe(0.15)

    expect(mixer.getMusicBus()?.gain.value).toBe(MUSIC_BASE_GAIN)
    expect(mixer.getAmbienceBus()?.gain.value).toBe(AMBIENCE_BASE_GAIN)
    expect(mixer.getSfxBus()?.gain.value).toBe(SFX_BASE_GAIN)
    expect(mixer.getDuckBus()?.gain.value).toBe(1)

    // Repeated unlock does not recreate context or re-resume a running context.
    mixer.unlock()
    expect(factoryCalls).toBe(1)
    expect(fake.resumeCalls).toBe(1)
  })

  test("setPaused suspends and resumes without duplicate calls", () => {
    const fake = new FakeAudioContext()
    const mixer = new WebAudioMixer({ createContext: () => fake })
    mixer.unlock()
    expect(mixer.canSchedule()).toBe(true)
    expect(fake.resumeCalls).toBe(1)

    mixer.setPaused(true)
    expect(mixer.isPaused()).toBe(true)
    expect(mixer.canSchedule()).toBe(false)
    expect(fake.suspendCalls).toBe(1)
    expect(fake.state).toBe("suspended")

    mixer.setPaused(true)
    expect(fake.suspendCalls).toBe(1)

    mixer.setPaused(false)
    expect(mixer.isPaused()).toBe(false)
    expect(mixer.canSchedule()).toBe(true)
    expect(fake.resumeCalls).toBe(2)
    expect(fake.state).toBe("running")

    mixer.setPaused(false)
    expect(fake.resumeCalls).toBe(2)
  })

  test("unlock and setPaused(false) resume from interrupted state", () => {
    const fake = new FakeAudioContext()
    const readState = (ctx: AudioContextLike): AudioContextStateLike =>
      ctx.state
    fake.state = "interrupted"
    const mixer = new WebAudioMixer({ createContext: () => fake })

    mixer.unlock()
    expect(fake.resumeCalls).toBe(1)
    expect(readState(fake)).toBe("running")

    mixer.setPaused(true)
    expect(fake.suspendCalls).toBe(1)
    // Simulate iOS Safari moving the paused context into "interrupted".
    fake.state = "interrupted"

    mixer.setPaused(false)
    expect(fake.resumeCalls).toBe(2)
    expect(readState(fake)).toBe("running")
  })

  test("setPaused before unlock does not create context and prevents resume during unlock", () => {
    const fake = new FakeAudioContext()
    const mixer = new WebAudioMixer({ createContext: () => fake })

    mixer.setPaused(true)
    expect(mixer.getContext()).toBeNull()
    expect(mixer.isPaused()).toBe(true)

    mixer.unlock()
    expect(fake.resumeCalls).toBe(0)
    expect(mixer.canSchedule()).toBe(false)

    mixer.setPaused(false)
    expect(fake.resumeCalls).toBe(1)
    expect(mixer.canSchedule()).toBe(true)
  })

  test("setMuted and volume setters clamp inputs and ramp buses cleanly", () => {
    const fake = new FakeAudioContext()
    const mixer = new WebAudioMixer({ createContext: () => fake })
    mixer.unlock()

    const musicGain = asFakeGain(mixer.getMusicBus()).gain
    const ambienceGain = asFakeGain(mixer.getAmbienceBus()).gain
    const sfxGain = asFakeGain(mixer.getSfxBus()).gain

    fake.currentTime = 1.0
    mixer.setMusicVolume(2)
    mixer.setAmbienceVolume(-0.5)
    mixer.setSfxVolume(Number.NaN)

    expect(musicGain.events.at(-1)).toEqual({
      method: "linearRampToValueAtTime",
      args: [MUSIC_BASE_GAIN, 1.0 + CONTROL_RAMP_SEC],
    })
    expect(ambienceGain.events.at(-1)).toEqual({
      method: "linearRampToValueAtTime",
      args: [0, 1.0 + CONTROL_RAMP_SEC],
    })
    expect(sfxGain.events.at(-1)).toEqual({
      method: "linearRampToValueAtTime",
      args: [0, 1.0 + CONTROL_RAMP_SEC],
    })

    fake.currentTime = 2.0
    mixer.setSfxVolume(0.5)
    mixer.setAmbienceVolume(0.8)
    mixer.setMuted(true)
    expect(mixer.isMuted()).toBe(true)
    expect(mixer.canSchedule()).toBe(false)
    expect(musicGain.events.at(-1)?.args[0]).toBe(0)
    expect(ambienceGain.events.at(-1)?.args[0]).toBe(0)
    expect(sfxGain.events.at(-1)?.args[0]).toBe(0)

    // Volume change while muted does not unmute audible buses.
    const countBefore = musicGain.events.length
    mixer.setMusicVolume(0.4)
    expect(musicGain.events.length).toBe(countBefore)

    fake.currentTime = 3.0
    mixer.setMuted(false)
    expect(mixer.isMuted()).toBe(false)
    expect(mixer.canSchedule()).toBe(true)
    expect(musicGain.events.at(-1)?.args[0]).toBeCloseTo(
      MUSIC_BASE_GAIN * 0.4,
      10,
    )
    expect(ambienceGain.events.at(-1)?.args[0]).toBeCloseTo(
      AMBIENCE_BASE_GAIN * 0.8,
      10,
    )
    expect(sfxGain.events.at(-1)?.args[0]).toBeCloseTo(SFX_BASE_GAIN * 0.5, 10)
  })

  test("setDuck and scheduleDuck automate duckBus around DUCK_FACTOR", () => {
    const fake = new FakeAudioContext()
    const mixer = new WebAudioMixer({ createContext: () => fake })
    mixer.unlock()
    const duckGain = asFakeGain(mixer.getDuckBus()).gain

    fake.currentTime = 4.0
    mixer.setDuck(true)
    expect(duckGain.events.at(-1)).toEqual({
      method: "linearRampToValueAtTime",
      args: [DUCK_FACTOR, 4.0 + DUCK_RAMP_SEC],
    })

    fake.currentTime = 5.0
    mixer.setDuck(false, 0.12)
    expect(duckGain.events.at(-1)).toEqual({
      method: "linearRampToValueAtTime",
      args: [1, 5.12],
    })

    duckGain.events.length = 0
    mixer.scheduleDuck(10.0, DUCK_MS / 1000, DUCK_FACTOR, 0.05)
    expect(duckGain.events.map((e) => e.method)).toEqual([
      "cancelScheduledValues",
      "setValueAtTime",
      "linearRampToValueAtTime",
      "setValueAtTime",
      "linearRampToValueAtTime",
    ])
    expect(duckGain.events[0]?.args[0]).toBeCloseTo(10.0, 10)
    expect(duckGain.events[1]?.args).toEqual([1, 10.0])
    expect(duckGain.events[2]?.args[0]).toBeCloseTo(DUCK_FACTOR, 10)
    expect(duckGain.events[2]?.args[1]).toBeCloseTo(10.05, 10)
    expect(duckGain.events[3]?.args[0]).toBeCloseTo(DUCK_FACTOR, 10)
    expect(duckGain.events[3]?.args[1]).toBeCloseTo(10.9, 10)
    expect(duckGain.events[4]?.args[0]).toBeCloseTo(1, 10)
    expect(duckGain.events[4]?.args[1]).toBeCloseTo(10.95, 10)
  })

  test("crossfadeMusic cancels and ramps outgoing to 0 and incoming to 1", () => {
    const fake = new FakeAudioContext()
    const mixer = new WebAudioMixer({ createContext: () => fake })
    mixer.unlock()
    fake.currentTime = 2.0

    const incoming = new FakeGainNode()
    const outgoing = new FakeGainNode()
    incoming.gain.value = 0
    outgoing.gain.value = 0.7

    mixer.crossfadeMusic(incoming, outgoing)
    expect(outgoing.gain.events).toEqual([
      { method: "cancelScheduledValues", args: [2.0] },
      { method: "setValueAtTime", args: [0.7, 2.0] },
      { method: "linearRampToValueAtTime", args: [0, 2.0 + DEFAULT_FADE_SEC] },
    ])
    expect(incoming.gain.events).toEqual([
      { method: "cancelScheduledValues", args: [2.0] },
      { method: "setValueAtTime", args: [0, 2.0] },
      { method: "linearRampToValueAtTime", args: [1, 2.0 + DEFAULT_FADE_SEC] },
    ])

    // Handles null sides cleanly.
    expect(() => mixer.crossfadeMusic(null, null, 0.3)).not.toThrow()
  })

  test("getNoiseBuffer is deterministic, bounded in [-1, 1], and cached", () => {
    const fakeA = new FakeAudioContext()
    const fakeB = new FakeAudioContext()
    const mixerA = new WebAudioMixer({ createContext: () => fakeA, seed: 42 })
    const mixerB = new WebAudioMixer({ createContext: () => fakeB, seed: 42 })

    expect(mixerA.getNoiseBuffer(0.1)).toBeNull()
    mixerA.unlock()
    mixerB.unlock()

    const bufA1 = mixerA.getNoiseBuffer(0.05)
    const bufA2 = mixerA.getNoiseBuffer(0.05)
    const bufB = mixerB.getNoiseBuffer(0.05)

    expect(bufA1).not.toBeNull()
    expect(bufA1).toBe(bufA2)
    expect(fakeA.bufferCreates).toBe(1)

    const dataA = bufA1?.getChannelData(0)
    const dataB = bufB?.getChannelData(0)
    expect(dataA).toEqual(dataB)
    for (const sample of dataA ?? []) {
      expect(sample).toBeGreaterThanOrEqual(-1)
      expect(sample).toBeLessThanOrEqual(1)
    }
  })

  test("dispose disconnects graph nodes and closes the AudioContext", () => {
    const fake = new FakeAudioContext()
    const mixer = new WebAudioMixer({ createContext: () => fake })
    mixer.unlock()

    const music = asFakeNode(mixer.getMusicBus())
    const ambience = asFakeNode(mixer.getAmbienceBus())
    const sfx = asFakeNode(mixer.getSfxBus())
    const duck = asFakeNode(mixer.getDuckBus())
    const limiter = asFakeNode(mixer.getLimiter())

    mixer.dispose()
    expect(music.disconnected).toBe(true)
    expect(ambience.disconnected).toBe(true)
    expect(sfx.disconnected).toBe(true)
    expect(duck.disconnected).toBe(true)
    expect(limiter.disconnected).toBe(true)
    expect(fake.closeCalls).toBe(1)
    expect(mixer.getContext()).toBeNull()
    expect(mixer.isAvailable()).toBe(false)
    expect(mixer.canSchedule()).toBe(false)
  })

  test("silent fallback when AudioContext factory returns null or throws", () => {
    const nullMixer = new WebAudioMixer({ createContext: () => null })
    expect(() => nullMixer.unlock()).not.toThrow()
    expect(nullMixer.isAvailable()).toBe(false)
    expect(nullMixer.canSchedule()).toBe(false)
    expect(() => nullMixer.setPaused(true)).not.toThrow()
    expect(() => nullMixer.setMuted(true)).not.toThrow()
    expect(() => nullMixer.setDuck(true)).not.toThrow()
    expect(() => nullMixer.scheduleDuck(1, 0.5)).not.toThrow()
    expect(() => nullMixer.crossfadeMusic(null, null)).not.toThrow()
    expect(() => nullMixer.dispose()).not.toThrow()

    const throwMixer = new WebAudioMixer({
      createContext: () => {
        throw new Error("no audio device")
      },
    })
    expect(() => throwMixer.unlock()).not.toThrow()
    expect(throwMixer.isAvailable()).toBe(false)
    expect(throwMixer.canSchedule()).toBe(false)

    // Default mixer in Bun (no browser AudioContext) degrades silently.
    const defaultMixer = createDefaultMixer()
    expect(() => defaultMixer.unlock()).not.toThrow()
    expect(defaultMixer.isAvailable()).toBe(false)
    expect(defaultMixer.canSchedule()).toBe(false)
  })
})

describe("createSeededRng", () => {
  test("produces identical sequences for the same seed inside [0, 1)", () => {
    const a = createSeededRng(1337)
    const b = createSeededRng(1337)
    const c = createSeededRng(1338)

    const seqA = Array.from({ length: 16 }, () => a())
    const seqB = Array.from({ length: 16 }, () => b())
    const seqC = Array.from({ length: 16 }, () => c())

    expect(seqA).toEqual(seqB)
    expect(seqA).not.toEqual(seqC)
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
})

describe("MicroVariator", () => {
  test("stays within bounds and varies on every adjacent step including wrap-around", () => {
    const maxDetune = 55
    const gainFloor = 0.86
    const variator = new MicroVariator({
      maxDetuneCents: maxDetune,
      gainFloor,
      seed: 99,
      steps: 8,
    })

    const samples = Array.from({ length: 24 }, () => variator.next())
    for (let i = 0; i < samples.length; i += 1) {
      const curr = samples[i]
      if (!curr) throw new Error("missing variation sample")
      expect(curr.detuneCents).toBeGreaterThanOrEqual(-maxDetune)
      expect(curr.detuneCents).toBeLessThanOrEqual(maxDetune)
      expect(curr.gainScale).toBeGreaterThanOrEqual(gainFloor)
      expect(curr.gainScale).toBeLessThanOrEqual(1)
      expect(curr.rate).toBeCloseTo(2 ** (curr.detuneCents / 1200), 10)
      if (i > 0) {
        const prev = samples[i - 1]
        if (!prev) throw new Error("missing previous sample")
        expect(curr.detuneCents).not.toBe(prev.detuneCents)
      }
    }

    variator.reset()
    expect(variator.next()).toEqual(
      samples[0] ?? { detuneCents: 0, rate: 1, gainScale: 1 },
    )
  })

  test("varies gain when detune bound is zero", () => {
    const variator = new MicroVariator({
      maxDetuneCents: 0,
      gainFloor: 0.8,
      seed: 7,
      steps: 6,
    })
    const samples = Array.from({ length: 12 }, () => variator.next())
    for (let i = 1; i < samples.length; i += 1) {
      expect(samples[i]?.detuneCents).toBe(0)
      expect(samples[i]?.rate).toBe(1)
      expect(samples[i]?.gainScale).not.toBe(samples[i - 1]?.gainScale)
    }
  })

  test("returns neutral values when both bounds are disabled", () => {
    const variator = new MicroVariator({ maxDetuneCents: 0, gainFloor: 1 })
    expect(variator.next()).toEqual({
      detuneCents: 0,
      rate: 1,
      gainScale: 1,
    })
  })
})

describe("VoiceGate", () => {
  test("enforces maxVoices cap and releases expired voices", () => {
    const gate = new VoiceGate({ maxVoices: 3, minGapSec: 0 })
    expect(gate.tryAcquire("a", 0, 0.5)).toBe(true)
    expect(gate.tryAcquire("b", 0.1, 0.5)).toBe(true)
    expect(gate.tryAcquire("c", 0.2, 0.5)).toBe(true)
    expect(gate.activeCount(0.2)).toBe(3)
    expect(gate.tryAcquire("d", 0.3, 0.5)).toBe(false)

    // Voice "a" expires at 0.5.
    expect(gate.activeCount(0.5)).toBe(2)
    expect(gate.tryAcquire("d", 0.5, 0.5)).toBe(true)
    expect(gate.activeCount(0.5)).toBe(3)

    gate.reset()
    expect(gate.activeCount(0.5)).toBe(0)
  })

  test("enforces per-key cooldown gap independently of other keys", () => {
    const gate = new VoiceGate({ maxVoices: 10, minGapSec: 0.025 })
    expect(gate.tryAcquire("melee-hit", 1.0, 0.2)).toBe(true)
    expect(gate.tryAcquire("melee-hit", 1.01, 0.2)).toBe(false)
    expect(gate.tryAcquire("fire", 1.01, 0.2)).toBe(true)
    expect(gate.tryAcquire("melee-hit", 1.025, 0.2)).toBe(true)
  })

  test("rejects non-finite timestamps or negative durations", () => {
    const gate = new VoiceGate({ maxVoices: 4, minGapSec: 0.02 })
    expect(gate.tryAcquire("x", Number.NaN, 0.2)).toBe(false)
    expect(gate.tryAcquire("x", 0, -0.1)).toBe(false)
    expect(gate.activeCount(0)).toBe(0)
  })
})
