import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { type AnyCueId, CUE_IDS } from "./cueUrls"
import { DUCK_FACTOR, DUCK_MS, DuckEnvelope, ducksFor } from "./duck"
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
import { MusicBeds } from "./musicBeds"
import { AudioPlayer, type CueHook } from "./player"
import type { SchedulerTimers } from "./synth-beds"

/** Every id that must dip the music (FR-4): punctuation, not routine UI. */
const PRIORITY: readonly AnyCueId[] = [
  "ko",
  "ko-bell",
  "verdict-0",
  "verdict-1",
  "cup-transition",
  "cup-transition-calm",
  "evolution",
  "evolution-calm",
  "graduation",
  "graduation-calm",
]

/** Routine UI navigation/confirm that must never pump the music. */
const UI: readonly AnyCueId[] = [
  "ui-navigate",
  "ui-navigate-calm",
  "ui-confirm",
  "ui-confirm-calm",
]

/** Ordinary battle/care punctuation that must never duck. */
const ORDINARY: readonly AnyCueId[] = [
  "melee-hit",
  "melee-hit-calm",
  "hit-plate",
  "hit-plate-calm",
  "fire",
  "fire-calm",
  "care-feed",
  "care-rest",
  "care-treat",
  "care-play",
  "care-pet",
  "dawn-chime",
]

describe("ducksFor", () => {
  test("includes every priority cue and its calm variant", () => {
    for (const cue of PRIORITY) expect(ducksFor(cue)).toBe(true)
  })

  test("excludes ordinary battle and care cues", () => {
    for (const cue of ORDINARY) expect(ducksFor(cue)).toBe(false)
  })

  test("excludes routine UI navigation and confirm cues", () => {
    for (const cue of UI) expect(ducksFor(cue)).toBe(false)
  })

  test("classifies every bundled cue id (exhaustive over CUE_IDS)", () => {
    const priority = new Set<AnyCueId>(PRIORITY)
    for (const cue of CUE_IDS) expect(ducksFor(cue)).toBe(priority.has(cue))
  })
})

describe("DuckEnvelope", () => {
  test("the factor is well below 1 and the window is short", () => {
    expect(DUCK_FACTOR).toBeGreaterThan(0)
    expect(DUCK_FACTOR).toBeLessThan(1)
    expect(DUCK_MS).toBeGreaterThan(0)
    expect(DUCK_MS).toBeLessThanOrEqual(1000)
  })

  test("gain is exactly 1 before any duck and after the window expires", () => {
    const env = new DuckEnvelope()
    expect(env.gain(0)).toBe(1)
    env.duck(1000)
    expect(env.gain(1000)).toBe(DUCK_FACTOR)
    expect(env.gain(1000 + DUCK_MS - 1)).toBe(DUCK_FACTOR)
    expect(env.gain(1000 + DUCK_MS)).toBe(1)
    expect(env.gain(1000 + DUCK_MS + 1)).toBe(1)
  })

  test("a later duck extends instead of shortening an open window", () => {
    const env = new DuckEnvelope()
    env.duck(1000, 900) // closes at 1900
    env.duck(1200, 200) // would close at 1400 — must not shorten
    expect(env.gain(1500)).toBe(DUCK_FACTOR)
    expect(env.gain(1900)).toBe(1)
    env.duck(1800, 200) // closes at 2000
    expect(env.gain(1950)).toBe(DUCK_FACTOR)
    expect(env.gain(2000)).toBe(1)
  })

  test("clear cancels an active window and restores exactly 1", () => {
    const env = new DuckEnvelope()
    env.duck(1000)
    expect(env.gain(1000)).toBe(DUCK_FACTOR)
    env.clear()
    expect(env.gain(1000)).toBe(1)
    expect(env.gain(1001)).toBe(1)
  })

  test("the default window uses DUCK_MS", () => {
    const env = new DuckEnvelope()
    env.duck(500)
    expect(env.gain(500 + DUCK_MS - 1)).toBe(DUCK_FACTOR)
    expect(env.gain(500 + DUCK_MS)).toBe(1)
  })
})

describe("AudioPlayer cue hook", () => {
  const recorder = (): { cues: AnyCueId[]; hook: CueHook } => {
    const cues: AnyCueId[] = []
    return {
      cues,
      hook: (cue) => {
        cues.push(cue)
      },
    }
  }

  test("fires with the cue only once the gates pass", () => {
    const { cues, hook } = recorder()
    const player = new AudioPlayer(() => {}, hook)
    player.play("ko") // locked
    player.unlock()
    player.setMuted(true)
    player.play("ko") // muted
    player.setMuted(false)
    player.setVolumes({ music: 1, sfx: 0 })
    player.play("ko") // zero SFX
    expect(cues).toEqual([])
    player.setVolumes({ music: 1, sfx: 1 })
    player.play("ko")
    player.play("melee-hit")
    expect(cues).toEqual(["ko", "melee-hit"])
  })

  test("a throwing hook is swallowed and never breaks playback", () => {
    const played: AnyCueId[] = []
    const player = new AudioPlayer(
      (cue) => {
        played.push(cue)
      },
      () => {
        throw new Error("hook exploded")
      },
    )
    player.unlock()
    expect(() => player.play("verdict-0")).not.toThrow()
    expect(played).toEqual(["verdict-0"])
  })
})

class FakeAudioParam implements AudioParamLike {
  value: number
  constructor(initial = 0) {
    this.value = initial
  }
  setValueAtTime(v: number): void {
    this.value = v
  }
  linearRampToValueAtTime(v: number): void {
    this.value = v
  }
  exponentialRampToValueAtTime(v: number): void {
    this.value = v
  }
  setTargetAtTime(v: number): void {
    this.value = v
  }
  cancelScheduledValues(): void {}
}

class FakeNode implements AudioNodeLike {
  connect(): void {}
  disconnect(): void {}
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
  start(): void {}
  stop(): void {}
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
  start(): void {}
  stop(): void {}
}

class FakeAudioContext implements AudioContextLike {
  state: AudioContextStateLike = "running"
  currentTime = 0
  readonly sampleRate = 44100
  readonly destination = new FakeNode()
  createGain(): GainNodeLike {
    return new FakeGain()
  }
  createDynamicsCompressor(): DynamicsCompressorNodeLike {
    return new FakeCompressor()
  }
  createOscillator(): OscillatorNodeLike {
    return new FakeOsc()
  }
  createBiquadFilter(): BiquadFilterNodeLike {
    return new FakeFilter()
  }
  createBuffer(ch: number, len: number, sr: number): AudioBufferLike {
    return new FakeBuffer(ch, len, sr)
  }
  createBufferSource(): AudioBufferSourceNodeLike {
    return new FakeBufferSource()
  }
  resume(): Promise<void> {
    this.state = "running"
    return Promise.resolve()
  }
  suspend(): Promise<void> {
    this.state = "suspended"
    return Promise.resolve()
  }
  close(): Promise<void> {
    this.state = "closed"
    return Promise.resolve()
  }
}

function makeManualTimers(): {
  timers: SchedulerTimers
  runPending: () => void
} {
  let nextId = 1
  const map = new Map<number, () => void>()
  return {
    timers: {
      setTimeout: (fn) => {
        const id = nextId++
        map.set(id, fn)
        return id
      },
      clearTimeout: (id) => {
        map.delete(id as number)
      },
    },
    runPending: () => {
      const fns = [...map.values()]
      map.clear()
      for (const fn of fns) fn()
    },
  }
}

describe("MusicBeds duck composition (Web Audio, DOM-free)", () => {
  const realNow = Date.now
  let clock = 1000

  beforeEach(() => {
    clock = 1000
    Date.now = (): number => clock
  })

  afterEach(() => {
    Date.now = realNow
  })

  test("mute toggle and scene change mid-duck restore exact user volume and duckBus gain", () => {
    const ctx = new FakeAudioContext()
    const mixer = new WebAudioMixer({ createContext: () => ctx })
    const manual = makeManualTimers()
    const envelope = new DuckEnvelope()
    const beds = new MusicBeds({ mixer, timers: manual.timers })
    beds.setDuck(envelope)
    beds.setVolume(0.8)
    beds.setScene("ranch")
    beds.resume()

    const musicBus = mixer.getMusicBus() as FakeGain
    const duckBus = mixer.getDuckBus() as FakeGain
    expect(musicBus.gain.value).toBeCloseTo(MUSIC_BASE_GAIN * 0.8)
    expect(duckBus.gain.value).toBe(1)

    // Priority cue ducks via duckBus.
    envelope.duck(clock)
    beds.syncDuck()
    expect(duckBus.gain.value).toBe(DUCK_FACTOR)

    // Mute mid-duck silences bus; unmute mid-duck keeps duck active.
    beds.setMuted(true)
    expect(musicBus.gain.value).toBe(0)
    beds.setMuted(false)
    expect(musicBus.gain.value).toBeCloseTo(MUSIC_BASE_GAIN * 0.8)
    expect(duckBus.gain.value).toBe(DUCK_FACTOR)

    // Scene change mid-duck carries duck cleanly.
    beds.setScene("arena")
    expect(duckBus.gain.value).toBe(DUCK_FACTOR)

    // Window ends -> exact 1.0 restored.
    clock += DUCK_MS + 100
    manual.runPending()
    expect(duckBus.gain.value).toBe(1)
    expect(musicBus.gain.value).toBeCloseTo(MUSIC_BASE_GAIN * 0.8)
    beds.dispose()
  })

  test("a fresh bed started mid-duck stays ducked, then restores exactly", () => {
    const ctx = new FakeAudioContext()
    const mixer = new WebAudioMixer({ createContext: () => ctx })
    const manual = makeManualTimers()
    const envelope = new DuckEnvelope()
    const beds = new MusicBeds({ mixer, timers: manual.timers })
    beds.setDuck(envelope)
    beds.setVolume(0.6)
    beds.setScene("ranch")
    beds.resume()

    const musicBus = mixer.getMusicBus() as FakeGain
    const duckBus = mixer.getDuckBus() as FakeGain
    envelope.duck(clock)
    beds.syncDuck()
    expect(duckBus.gain.value).toBe(DUCK_FACTOR)

    beds.setVolume(0.9)
    beds.setScene("cup")
    expect(duckBus.gain.value).toBe(DUCK_FACTOR)
    expect(musicBus.gain.value).toBeCloseTo(MUSIC_BASE_GAIN * 0.9)

    clock += DUCK_MS + 100
    beds.syncDuck()
    expect(duckBus.gain.value).toBe(1)
    expect(musicBus.gain.value).toBeCloseTo(MUSIC_BASE_GAIN * 0.9)
    beds.dispose()
  })
})
