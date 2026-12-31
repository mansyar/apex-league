import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import {
  chooseStarter,
  createInitialState,
  type GameState,
  setMuted,
  setReducedMotion,
} from "@apex/sim"
import type { AnyCueId } from "../audio/cueUrls"
import { DUCK_FACTOR } from "../audio/duck"
import {
  type AudioBufferLike,
  type AudioBufferSourceNodeLike,
  type AudioContextLike,
  type AudioNodeLike,
  type AudioParamLike,
  type BiquadFilterNodeLike,
  type BiquadFilterTypeLike,
  type DynamicsCompressorNodeLike,
  type GainNodeLike,
  type OscillatorNodeLike,
  type OscillatorTypeLike,
  WebAudioMixer,
} from "../audio/mixer"
import { getSharedMixer, setSharedMixer } from "../audio/playCue"
import { createGameStore, type GameStore } from "../store"
import { createAudioWiring } from "./audio"

/** Minimal Storage stub so tests never touch localStorage. */
const memoryStorage = (): Storage => {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key)
    },
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

let ctxCreated = 0
let oscStarted = 0

function makeFakeParam(initial = 0): AudioParamLike {
  return {
    value: initial,
    setValueAtTime(v) {
      this.value = v
    },
    linearRampToValueAtTime(v) {
      this.value = v
    },
    exponentialRampToValueAtTime(v) {
      this.value = v
    },
    setTargetAtTime(v) {
      this.value = v
    },
    cancelScheduledValues() {},
  }
}

function makeFakeNode(): AudioNodeLike {
  return { connect() {}, disconnect() {} }
}

function createFakeAudioContext(): AudioContextLike {
  ctxCreated += 1
  return {
    state: "running",
    currentTime: 0,
    sampleRate: 44100,
    destination: makeFakeNode(),
    createGain: (): GainNodeLike => ({
      ...makeFakeNode(),
      gain: makeFakeParam(1),
    }),
    createDynamicsCompressor: (): DynamicsCompressorNodeLike => ({
      ...makeFakeNode(),
      threshold: makeFakeParam(-24),
      knee: makeFakeParam(30),
      ratio: makeFakeParam(12),
      attack: makeFakeParam(0.003),
      release: makeFakeParam(0.25),
    }),
    createOscillator: (): OscillatorNodeLike => ({
      ...makeFakeNode(),
      type: "sine" as OscillatorTypeLike,
      frequency: makeFakeParam(440),
      detune: makeFakeParam(0),
      onended: null,
      start() {
        oscStarted += 1
      },
      stop() {},
    }),
    createBiquadFilter: (): BiquadFilterNodeLike => ({
      ...makeFakeNode(),
      type: "lowpass" as BiquadFilterTypeLike,
      frequency: makeFakeParam(1000),
      Q: makeFakeParam(1),
      gain: makeFakeParam(0),
    }),
    createBuffer: (ch, len, sr): AudioBufferLike => {
      const data = new Float32Array(len)
      return {
        length: len,
        sampleRate: sr,
        duration: len / sr,
        numberOfChannels: ch,
        getChannelData: () => data,
      }
    },
    createBufferSource: (): AudioBufferSourceNodeLike => ({
      ...makeFakeNode(),
      buffer: null,
      loop: false,
      playbackRate: makeFakeParam(1),
      detune: makeFakeParam(0),
      onended: null,
      start() {},
      stop() {},
    }),
    resume: () => Promise.resolve(),
    suspend: () => Promise.resolve(),
    close: () => Promise.resolve(),
  }
}

const makeStore = (overrides?: (state: GameState) => GameState): GameStore => {
  const base = chooseStarter(createInitialState(), "fire_drake", 42)
  const initial = overrides ? overrides(base) : base
  return createGameStore(initial, memoryStorage())
}

describe("createAudioWiring.playPresentationCue", () => {
  const realWindow = globalThis.window
  const realDocument = (globalThis as { document?: unknown }).document
  const realNow = Date.now
  const previousMixer = getSharedMixer()
  const listeners = new Map<string, Array<() => void>>()
  let fakeMixer = new WebAudioMixer({ createContext: createFakeAudioContext })
  let clock = 1000

  beforeEach(() => {
    listeners.clear()
    ctxCreated = 0
    oscStarted = 0
    clock = 1000
    fakeMixer = new WebAudioMixer({ createContext: createFakeAudioContext })
    setSharedMixer(fakeMixer)
    ;(globalThis as Record<string, unknown>).window = {
      addEventListener: (type: string, fn: () => void) => {
        const list = listeners.get(type) ?? []
        list.push(fn)
        listeners.set(type, list)
      },
      setTimeout: (): number => 1,
      clearTimeout: (): void => {},
    }
    Date.now = (): number => clock
  })

  afterEach(() => {
    fakeMixer.dispose()
    setSharedMixer(previousMixer)
    ;(globalThis as Record<string, unknown>).window = realWindow
    if (realDocument === undefined)
      delete (globalThis as { document?: unknown }).document
    else (globalThis as Record<string, unknown>).document = realDocument
    Date.now = realNow
  })

  const unlock = (): void => {
    listeners.get("pointerdown")?.[0]?.()
  }

  test("dispatches every presentation cue through cueForPresentationEvent when unlocked", () => {
    const played: AnyCueId[] = []
    const store = makeStore()
    const audio = createAudioWiring(store, (cue) => {
      played.push(cue)
    })

    // Locked before first gesture: stays silent.
    audio.playPresentationCue({ kind: "navigate" })
    expect(played).toEqual([])

    unlock()
    audio.playPresentationCue({ kind: "navigate" })
    audio.playPresentationCue({ kind: "confirm" })
    audio.playPresentationCue({ kind: "cup-transition" })
    audio.playPresentationCue({ kind: "evolution" })
    audio.playPresentationCue({ kind: "graduation" })

    expect(played).toEqual([
      "ui-navigate",
      "ui-confirm",
      "cup-transition",
      "evolution",
      "graduation",
    ])
  })

  test("swaps to -calm variants when reducedMotion is enabled", () => {
    const played: AnyCueId[] = []
    const store = makeStore((s) => setReducedMotion(s, true))
    const audio = createAudioWiring(store, (cue) => {
      played.push(cue)
    })
    unlock()

    audio.playPresentationCue({ kind: "navigate" })
    audio.playPresentationCue({ kind: "confirm" })
    audio.playPresentationCue({ kind: "cup-transition" })
    audio.playPresentationCue({ kind: "evolution" })
    audio.playPresentationCue({ kind: "graduation" })

    expect(played).toEqual([
      "ui-navigate-calm",
      "ui-confirm-calm",
      "cup-transition-calm",
      "evolution-calm",
      "graduation-calm",
    ])
  })

  test("silences presentation cues when muted", () => {
    const played: AnyCueId[] = []
    const store = makeStore((s) => setMuted(s, true))
    const audio = createAudioWiring(store, (cue) => {
      played.push(cue)
    })
    unlock()

    audio.playPresentationCue({ kind: "evolution" })
    audio.playPresentationCue({ kind: "graduation" })
    audio.playPresentationCue({ kind: "cup-transition" })
    audio.playPresentationCue({ kind: "navigate" })
    audio.playPresentationCue({ kind: "confirm" })

    expect(played).toEqual([])
  })

  test("silences presentation cues on instant dumps (with or without reducedMotion)", () => {
    const played: AnyCueId[] = []
    const store = makeStore()
    const audio = createAudioWiring(store, (cue) => {
      played.push(cue)
    })
    unlock()

    audio.playPresentationCue({ kind: "evolution" }, true)
    store.commit(setReducedMotion(store.get(), true))
    audio.playPresentationCue({ kind: "graduation" }, true)

    expect(played).toEqual([])
  })

  test("ducks music bed for priority presentation cues only", () => {
    const played: AnyCueId[] = []
    const store = makeStore()
    const audio = createAudioWiring(store, (cue) => {
      played.push(cue)
    })
    unlock()

    audio.playPresentationCue({ kind: "navigate" })
    expect(audio.duck.gain(clock)).toBe(1)

    audio.playPresentationCue({ kind: "confirm" })
    expect(audio.duck.gain(clock)).toBe(1)

    audio.playPresentationCue({ kind: "evolution" })
    expect(audio.duck.gain(clock)).toBe(DUCK_FACTOR)
  })

  test("playStepCue rings ko-bell once on terminal KO and resets on the next fight", () => {
    const played: AnyCueId[] = []
    const store = makeStore()
    const audio = createAudioWiring(store, (cue) => {
      played.push(cue)
    })
    unlock()

    const koStep = {
      tick: 12,
      kind: "down",
      actor: "Ember",
      hpAfter: {},
      line: "Down!",
      beats: 3,
      phases: { windup: 0.2, contact: 0.35, recovery: 0.45 },
      ko: true,
    } as const

    // Instant dump stays silent.
    audio.playStepCue(koStep, true)
    expect(played).toEqual([])

    // Double KO at same tick: ko thud per step, bell once.
    audio.playStepCue(koStep, false)
    audio.playStepCue(koStep, false)
    expect(played).toEqual(["ko", "ko-bell", "ko"])

    // Next fight's non-KO step resets the bell latch.
    audio.playStepCue(
      { ...koStep, tick: 1, kind: "melee", hit: true, ko: undefined },
      false,
    )
    audio.playStepCue(koStep, false)
    expect(played).toEqual([
      "ko",
      "ko-bell",
      "ko",
      "melee-hit",
      "ko",
      "ko-bell",
    ])

    // Muted stays silent.
    played.length = 0
    store.commit(setMuted(store.get(), true))
    audio.playStepCue(koStep, false)
    expect(played).toEqual([])
  })

  test("unmuting mid-double-KO at the same tick still rings ko-bell", () => {
    const played: AnyCueId[] = []
    const store = makeStore((s) => setMuted(s, true))
    const audio = createAudioWiring(store, (cue) => {
      played.push(cue)
    })
    unlock()

    const koStep = {
      tick: 12,
      kind: "down",
      actor: "Ember",
      hpAfter: {},
      line: "Down!",
      beats: 3,
      phases: { windup: 0.2, contact: 0.35, recovery: 0.45 },
      ko: true,
    } as const

    // First KO step muted: neither ko nor ko-bell fires, and tick 12 must not latch.
    audio.playStepCue(koStep, false)
    expect(played).toEqual([])

    // Unmute before second KO step at the exact same tick.
    store.commit(setMuted(store.get(), false))
    audio.playStepCue(koStep, false)
    expect(played).toEqual(["ko", "ko-bell"])

    // Third KO step at tick 12 is now suppressed by the latch.
    audio.playStepCue(koStep, false)
    expect(played).toEqual(["ko", "ko-bell", "ko"])
  })

  test("hidden-tab boot pauses beds before setting ranch scene and waits for unpause and unlock", () => {
    ;(globalThis as Record<string, unknown>).document = { hidden: true }
    const store = makeStore()
    const audio = createAudioWiring(store, () => {})

    // No AudioContext created or bed oscillators started on background-tab boot.
    expect(ctxCreated).toBe(0)
    expect(oscStarted).toBe(0)
    expect(fakeMixer.isPaused()).toBe(true)

    // Unpausing before user gesture unlock still does not play.
    audio.beds.setPaused(false)
    expect(ctxCreated).toBe(0)
    expect(oscStarted).toBe(0)

    // Re-pause, unlock while hidden: still parked until unpaused.
    audio.beds.setPaused(true)
    unlock()
    expect(oscStarted).toBe(0)
    expect(fakeMixer.isPaused()).toBe(true)

    // Now both unpaused and unlocked: ranch bed starts scheduling via Web Audio.
    audio.beds.setPaused(false)
    expect(ctxCreated).toBe(1)
    expect(fakeMixer.isPaused()).toBe(false)
    expect(oscStarted).toBeGreaterThan(0)
  })
})
