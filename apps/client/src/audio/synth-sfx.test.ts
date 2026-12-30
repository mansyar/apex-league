import { describe, expect, test } from "bun:test"
import { join } from "node:path"
import { CUE_IDS } from "./cueUrls"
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
  type OscillatorNodeLike,
  type OscillatorTypeLike,
  WebAudioMixer,
} from "./mixer"
import {
  createCuePlayer,
  getSharedMixer,
  playCue,
  playElementCue,
  playWhiffCue,
  setSharedMixer,
} from "./playCue"
import {
  AUDIO_ELEMENTS,
  isAudioElement,
  playElementSfx,
} from "./synth-elements"
import {
  CueSynthEngine,
  PRIORITY_CUES,
  playCrowdAmbience,
  playWhiffWhoosh,
} from "./synth-sfx"
import {
  isStingerId,
  MOTIF_CHORD_HZ,
  MOTIF_KEY,
  MOTIF_ROOT_HZ,
  MOTIF_SEMITONES,
  midiToHz,
  playStinger,
  STINGER_IDS,
  semitoneToHz,
} from "./synth-stingers"
import { MicroVariator, VoiceGate } from "./variation"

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
    this.events.push({ method: "setValueAtTime", args: [v, t] })
  }
  linearRampToValueAtTime(v: number, t: number): void {
    this.events.push({ method: "linearRampToValueAtTime", args: [v, t] })
  }
  exponentialRampToValueAtTime(v: number, t: number): void {
    this.events.push({ method: "exponentialRampToValueAtTime", args: [v, t] })
  }
  setTargetAtTime(v: number, t: number, tc: number): void {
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

class FakeGainNode extends FakeNode implements GainNodeLike {
  readonly gain = new FakeAudioParam(1)
}

class FakeCompressorNode
  extends FakeNode
  implements DynamicsCompressorNodeLike
{
  readonly threshold = new FakeAudioParam(-24)
  readonly knee = new FakeAudioParam(30)
  readonly ratio = new FakeAudioParam(12)
  readonly attack = new FakeAudioParam(0.003)
  readonly release = new FakeAudioParam(0.25)
}

class FakeOscillatorNode extends FakeNode implements OscillatorNodeLike {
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

class FakeBiquadFilterNode extends FakeNode implements BiquadFilterNodeLike {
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
  constructor(ch: number, len: number, sr: number) {
    this.numberOfChannels = ch
    this.length = len
    this.sampleRate = sr
    this.duration = len / sr
    this.channels = Array.from({ length: ch }, () => new Float32Array(len))
  }
  getChannelData(channel: number): Float32Array {
    const d = this.channels[channel]
    if (!d) throw new Error(`missing channel ${channel}`)
    return d
  }
}

class FakeBufferSourceNode
  extends FakeNode
  implements AudioBufferSourceNodeLike
{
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

class RecordingAudioContext implements AudioContextLike {
  state: AudioContextStateLike = "suspended"
  currentTime = 0
  readonly sampleRate = 44100
  readonly destination = new FakeNode()
  readonly oscs: FakeOscillatorNode[] = []
  readonly noises: FakeBufferSourceNode[] = []
  readonly filters: FakeBiquadFilterNode[] = []
  readonly gains: FakeGainNode[] = []

  createGain(): GainNodeLike {
    const g = new FakeGainNode()
    this.gains.push(g)
    return g
  }
  createDynamicsCompressor(): DynamicsCompressorNodeLike {
    return new FakeCompressorNode()
  }
  createOscillator(): OscillatorNodeLike {
    const o = new FakeOscillatorNode()
    this.oscs.push(o)
    return o
  }
  createBiquadFilter(): BiquadFilterNodeLike {
    const f = new FakeBiquadFilterNode()
    this.filters.push(f)
    return f
  }
  createBuffer(ch: number, len: number, sr: number): AudioBufferLike {
    return new FakeAudioBuffer(ch, len, sr)
  }
  createBufferSource(): AudioBufferSourceNodeLike {
    const n = new FakeBufferSourceNode()
    this.noises.push(n)
    return n
  }
  resume(): Promise<void> {
    if (this.state !== "closed") this.state = "running"
    return Promise.resolve()
  }
  suspend(): Promise<void> {
    if (this.state !== "closed") this.state = "suspended"
    return Promise.resolve()
  }
  close(): Promise<void> {
    this.state = "closed"
    return Promise.resolve()
  }

  clearRecorded(keepGainsFrom = 4): void {
    this.oscs.length = 0
    this.noises.length = 0
    this.filters.length = 0
    this.gains.splice(keepGainsFrom)
  }

  triggerAllEnded(): void {
    for (const o of this.oscs) o.onended?.()
    for (const n of this.noises) n.onended?.()
  }

  allocatedVoiceNodes(baseGainCount = 4): FakeNode[] {
    return [
      ...this.oscs,
      ...this.noises,
      ...this.filters,
      ...this.gains.slice(baseGainCount),
    ]
  }
}

function makeMixer(): { ctx: RecordingAudioContext; mixer: WebAudioMixer } {
  const ctx = new RecordingAudioContext()
  const mixer = new WebAudioMixer({ createContext: () => ctx, seed: 42 })
  mixer.unlock()
  return { ctx, mixer }
}

function reachesTarget(node: AudioNodeLike, target: AudioNodeLike): boolean {
  const seen = new Set<AudioNodeLike>()
  const stack: AudioNodeLike[] = [node]
  while (stack.length > 0) {
    const cur = stack.pop()
    if (!cur) continue
    if (cur === target) return true
    if (seen.has(cur)) continue
    seen.add(cur)
    if (cur instanceof FakeNode) {
      for (const next of cur.connections) stack.push(next)
    }
  }
  return false
}

describe("synth-sfx complete CUE_IDS coverage and cleanup", () => {
  test("every AnyCueId schedules finite start/stop voices, routes properly, and disconnects all nodes onended", () => {
    const { ctx, mixer } = makeMixer()
    const sfxBus = mixer.getSfxBus()
    const ambienceBus = mixer.getAmbienceBus()
    if (!sfxBus || !ambienceBus) throw new Error("missing buses")
    const baseGains = ctx.gains.length

    for (const cue of CUE_IDS) {
      ctx.clearRecorded(baseGains)
      ctx.currentTime += 1.0
      const engine = new CueSynthEngine(mixer)
      const res = engine.playCue(cue, 0.85)
      expect(res.skipped, `cue ${cue} unexpectedly skipped`).toBe(false)
      expect(res.voiceCount, `cue ${cue} produced no voices`).toBeGreaterThan(0)
      expect(Number.isFinite(res.durationSec)).toBe(true)
      expect(res.durationSec).toBeGreaterThan(0)

      const sources = [...ctx.oscs, ...ctx.noises]
      expect(sources.length).toBe(res.voiceCount)
      let routedSfx = 0
      let routedAmbience = 0
      for (const src of sources) {
        expect(src.startedAt).not.toBeNull()
        expect(src.stoppedAt).not.toBeNull()
        expect(Number.isFinite(src.startedAt)).toBe(true)
        expect(Number.isFinite(src.stoppedAt)).toBe(true)
        expect((src.stoppedAt ?? 0) > (src.startedAt ?? 0)).toBe(true)
        expect(typeof src.onended).toBe("function")
        if (reachesTarget(src, sfxBus)) routedSfx += 1
        if (reachesTarget(src, ambienceBus)) routedAmbience += 1
      }
      expect(routedSfx).toBeGreaterThan(0)
      if (cue === "ko") {
        expect(routedAmbience).toBeGreaterThan(0)
      }

      ctx.triggerAllEnded()
      for (const node of ctx.allocatedVoiceNodes(baseGains)) {
        expect(node.disconnected, `node leaked for cue ${cue}`).toBe(true)
      }
    }
  })

  test("zero gain or muted skips scheduling and allocates zero nodes", () => {
    const { ctx, mixer } = makeMixer()
    const baseGains = ctx.gains.length
    const engine = new CueSynthEngine(mixer)

    expect(engine.playCue("melee-hit", 0).skipped).toBe(true)
    expect(engine.playElement("fire", 0).skipped).toBe(true)
    expect(engine.playWhiff(0).skipped).toBe(true)
    expect(engine.playCrowd("cheer", 0).skipped).toBe(true)
    expect(ctx.allocatedVoiceNodes(baseGains).length).toBe(0)

    mixer.setMuted(true)
    expect(engine.playCue("evolution", 1).skipped).toBe(true)
    expect(engine.playElement("water", 1).skipped).toBe(true)
    expect(ctx.allocatedVoiceNodes(baseGains).length).toBe(0)
  })
})

describe("synth-elements distinct signatures and calm variants", () => {
  test("isAudioElement validates all six canonical elements", () => {
    for (const el of AUDIO_ELEMENTS) expect(isAudioElement(el)).toBe(true)
    expect(isAudioElement("plasma")).toBe(false)
    expect(isAudioElement(42)).toBe(false)
  })

  test("all six elements produce distinct signatures and calm lowers gain & cutoff", () => {
    const { ctx, mixer } = makeMixer()
    const baseGains = ctx.gains.length
    const signatures = new Set<string>()

    for (const el of AUDIO_ELEMENTS) {
      ctx.clearRecorded(baseGains)
      const normal = playElementSfx(mixer, el, 1)
      const normalSig = [
        ctx.oscs
          .map((o) => `${o.type}:${Math.round(o.frequency.value)}`)
          .join(","),
        ctx.filters
          .map((f) => `${f.type}:${Math.round(f.frequency.value)}:${f.Q.value}`)
          .join(","),
        ctx.noises.length,
      ].join("|")
      signatures.add(normalSig)
      expect(normal.voiceCount).toBeGreaterThanOrEqual(2)
      ctx.triggerAllEnded()
      for (const node of ctx.allocatedVoiceNodes(baseGains)) {
        expect(node.disconnected).toBe(true)
      }

      ctx.clearRecorded(baseGains)
      const calm = playElementSfx(mixer, el, 1, undefined, { calm: true })
      expect(calm.peakGain).toBeLessThan(normal.peakGain)
      expect(calm.maxCutoffHz).toBeLessThan(normal.maxCutoffHz)
      ctx.triggerAllEnded()
      for (const node of ctx.allocatedVoiceNodes(baseGains)) {
        expect(node.disconnected).toBe(true)
      }
    }

    expect(signatures.size).toBe(AUDIO_ELEMENTS.length)
  })
})

describe("whiff whoosh and crowd ambience", () => {
  test("whiff routes to sfxBus and crowd gasp/cheer route to ambienceBus with finite stops", () => {
    const { ctx, mixer } = makeMixer()
    const sfxBus = mixer.getSfxBus()
    const ambienceBus = mixer.getAmbienceBus()
    if (!sfxBus || !ambienceBus) throw new Error("missing buses")
    const baseGains = ctx.gains.length

    ctx.clearRecorded(baseGains)
    const whiff = playWhiffWhoosh(mixer, 0.8)
    expect(whiff.voiceCount).toBe(1)
    const whiffNoise = ctx.noises[0]
    if (!whiffNoise) throw new Error("missing whiff noise")
    expect(reachesTarget(whiffNoise, sfxBus)).toBe(true)
    const whiffCalm = playWhiffWhoosh(mixer, 0.8, { calm: true })
    expect(whiffCalm.peakGain).toBeLessThan(whiff.peakGain)
    expect(whiffCalm.maxCutoffHz).toBeLessThan(whiff.maxCutoffHz)

    ctx.clearRecorded(baseGains)
    const gasp = playCrowdAmbience(mixer, "gasp", 0.9)
    expect(gasp.voiceCount).toBe(1)
    const gaspNoise = ctx.noises[0]
    if (!gaspNoise) throw new Error("missing gasp noise")
    expect(reachesTarget(gaspNoise, ambienceBus)).toBe(true)
    expect((gaspNoise.stoppedAt ?? 0) > (gaspNoise.startedAt ?? 0)).toBe(true)
    ctx.triggerAllEnded()
    for (const node of ctx.allocatedVoiceNodes(baseGains)) {
      expect(node.disconnected).toBe(true)
    }

    ctx.clearRecorded(baseGains)
    const cheer = playCrowdAmbience(mixer, "cheer", 0.9)
    expect(cheer.voiceCount).toBe(2)
    for (const n of ctx.noises) {
      expect(reachesTarget(n, ambienceBus)).toBe(true)
      expect((n.stoppedAt ?? 0) > (n.startedAt ?? 0)).toBe(true)
    }
    ctx.triggerAllEnded()
    for (const node of ctx.allocatedVoiceNodes(baseGains)) {
      expect(node.disconnected).toBe(true)
    }
  })
})

describe("synth-stingers motif metadata and multi-voice envelopes", () => {
  test("exports shared Apex motif metadata and pitch helpers", () => {
    expect(MOTIF_KEY).toBe("D-major")
    expect(MOTIF_ROOT_HZ).toBeCloseTo(293.66, 2)
    expect(MOTIF_SEMITONES).toEqual([0, 4, 7, 11, 14])
    expect(MOTIF_CHORD_HZ.length).toBe(MOTIF_SEMITONES.length)
    expect(MOTIF_CHORD_HZ[0]).toBeCloseTo(MOTIF_ROOT_HZ, 2)
    expect(semitoneToHz(MOTIF_ROOT_HZ, 12)).toBeCloseTo(MOTIF_ROOT_HZ * 2, 2)
    expect(midiToHz(69)).toBeCloseTo(440, 4)
    for (const id of STINGER_IDS) expect(isStingerId(id)).toBe(true)
    expect(isStingerId("melee-hit")).toBe(false)
  })

  test("all stingers are multi-voice harmonic phrases referencing MOTIF_ROOT_HZ and calm variants soften", () => {
    const { ctx, mixer } = makeMixer()
    const baseGains = ctx.gains.length

    for (const id of STINGER_IDS) {
      ctx.clearRecorded(baseGains)
      const info = playStinger(mixer, id, 1)
      expect(
        info.voiceCount,
        `stinger ${id} should be multi-voice`,
      ).toBeGreaterThanOrEqual(4)
      expect(info.durationSec).toBeGreaterThan(0.3)

      const freqs = ctx.oscs.map((o) => o.frequency.value)
      const sharesMotif = freqs.some((f) => {
        const semi = Math.round(12 * Math.log2(f / MOTIF_ROOT_HZ))
        const ratio = f / semitoneToHz(MOTIF_ROOT_HZ, semi)
        return Math.abs(ratio - 1) < 0.01
      })
      expect(
        sharesMotif,
        `stinger ${id} did not align with MOTIF_ROOT_HZ`,
      ).toBe(true)
      ctx.triggerAllEnded()
      for (const node of ctx.allocatedVoiceNodes(baseGains)) {
        expect(node.disconnected).toBe(true)
      }
    }

    for (const base of ["evolution", "graduation", "cup-transition"] as const) {
      const normal = playStinger(mixer, base, 1)
      const calm = playStinger(mixer, `${base}-calm`, 1)
      expect(calm.peakGain).toBeLessThan(normal.peakGain)
      expect(calm.maxCutoffHz).toBeLessThan(normal.maxCutoffHz)
    }
  })
})

describe("micro-variation and VoiceGate burst control", () => {
  test("repeated combat cues vary detune and gain while VoiceGate caps bursts and lets priority stingers pass", () => {
    const { ctx, mixer } = makeMixer()
    const variator = new MicroVariator({
      seed: 77,
      maxDetuneCents: 50,
      gainFloor: 0.85,
    })
    const gate = new VoiceGate({ maxVoices: 2, minGapSec: 0.05 })
    const engine = new CueSynthEngine(mixer, variator, gate)

    ctx.currentTime = 0
    const first = engine.playCue("melee-hit", 1)
    const firstDetune = ctx.oscs[0]?.detune.value
    expect(first.skipped).toBe(false)

    // Same timestamp hits per-key cooldown cap.
    const burst = engine.playCue("melee-hit", 1)
    expect(burst.skipped).toBe(true)

    // After cooldown gap, second voice succeeds with different detune.
    ctx.currentTime = 0.08
    const second = engine.playCue("melee-hit", 1)
    expect(second.skipped).toBe(false)
    const secondDetune = ctx.oscs[1]?.detune.value
    expect(secondDetune).not.toBe(firstDetune)

    // Third non-priority cue hits maxVoices=2 cap.
    ctx.currentTime = 0.1
    const capped = engine.playCue("fire", 1)
    expect(capped.skipped).toBe(true)

    // Priority stingers bypass VoiceGate even when capped.
    for (const cue of ["ko", "ko-bell", "verdict-0", "evolution"] as const) {
      expect(PRIORITY_CUES.has(cue)).toBe(true)
      expect(engine.playCue(cue, 1).skipped).toBe(false)
    }

    engine.reset()
    expect(engine.playCue("fire", 1).skipped).toBe(false)
  })
})

describe("playCue seam and forbidden pattern guard", () => {
  test("playCue, playElementCue, playWhiffCue, and createCuePlayer work with injected mixer and degrade silently when unavailable", () => {
    const previous = getSharedMixer()
    try {
      const { ctx, mixer } = makeMixer()
      setSharedMixer(mixer)
      playCue("melee-hit", 0.7)
      playElementCue("wind", 0.7)
      playWhiffCue(0.7)
      expect(ctx.oscs.length + ctx.noises.length).toBeGreaterThan(0)

      const nullMixer = new WebAudioMixer({ createContext: () => null })
      const nullPlayer = createCuePlayer(nullMixer)
      expect(() => nullPlayer("melee-hit", 1)).not.toThrow()

      const throwingMixer = new WebAudioMixer({
        createContext: () => {
          throw new Error("AudioContext blocked")
        },
      })
      setSharedMixer(throwingMixer)
      expect(() => playCue("evolution", 1)).not.toThrow()
      expect(() => playElementCue("earth", 1)).not.toThrow()
      expect(() => playWhiffCue(1)).not.toThrow()

      // Hidden-tab paused mixer does not unlock or schedule.
      const pausedCtx = new RecordingAudioContext()
      const pausedMixer = new WebAudioMixer({ createContext: () => pausedCtx })
      pausedMixer.setPaused(true)
      const pausedPlayer = createCuePlayer(pausedMixer)
      pausedPlayer("melee-hit", 1)
      expect(pausedMixer.isUnlocked()).toBe(false)
      expect(pausedCtx.oscs.length + pausedCtx.noises.length).toBe(0)
    } finally {
      setSharedMixer(previous)
    }
  })

  test("synth modules contain zero cloneNode, HTMLAudioElement, setInterval, or Math.random", async () => {
    const files = [
      "playCue.ts",
      "synth-sfx.ts",
      "synth-elements.ts",
      "synth-stingers.ts",
    ]
    const forbidden = [
      "cloneNode",
      "HTMLAudioElement",
      "setInterval",
      "Math.random",
    ]
    for (const file of files) {
      const text = await Bun.file(join(import.meta.dir, file)).text()
      for (const token of forbidden) {
        expect(text.includes(token), `${file} must not contain ${token}`).toBe(
          false,
        )
      }
    }
  })
})
