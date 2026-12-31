import { describe, expect, test } from "bun:test"
import { readdirSync } from "node:fs"
import { join } from "node:path"
import { BED_SCENES } from "./beds"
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
  BED_METADATA,
  BedScheduler,
  type SchedulerTimers,
  scheduleBedBar,
} from "./synth-beds"
import { MOTIF_KEY, MOTIF_ROOT_HZ } from "./synth-stingers"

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
  disconnected = false
  connections: AudioNodeLike[] = []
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

class RecordingAudioContext implements AudioContextLike {
  state: AudioContextStateLike = "running"
  currentTime = 0
  readonly sampleRate = 44100
  readonly destination = new FakeNode()
  readonly oscs: FakeOsc[] = []
  readonly noises: FakeBufferSource[] = []
  createGain(): GainNodeLike {
    return new FakeGain()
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

function makeMixer(): { ctx: RecordingAudioContext; mixer: WebAudioMixer } {
  const ctx = new RecordingAudioContext()
  const mixer = new WebAudioMixer({ createContext: () => ctx })
  mixer.unlock()
  return { ctx, mixer }
}

function findFiles(
  dir: string,
  predicate: (name: string) => boolean,
): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...findFiles(full, predicate))
    else if (predicate(entry.name)) out.push(full)
  }
  return out
}

function requireBus(bus: GainNodeLike | null, label: string): GainNodeLike {
  if (!bus) throw new Error(`expected ${label}`)
  return bus
}

describe("synth-beds metadata and recipes", () => {
  test("all three scene beds share MOTIF_KEY and MOTIF_ROOT_HZ with distinct tempos", () => {
    const bpms = new Set<number>()
    for (const scene of BED_SCENES) {
      const meta = BED_METADATA[scene]
      expect(meta.key).toBe(MOTIF_KEY)
      expect(meta.rootHz).toBe(MOTIF_ROOT_HZ)
      expect(meta.hasAmbience).toBe(true)
      expect(meta.barSec).toBeCloseTo((4 * 60) / meta.bpm)
      bpms.add(meta.bpm)
    }
    expect(bpms.size).toBe(3)
    expect(BED_METADATA.ranch.bpm).toBeLessThan(BED_METADATA.arena.bpm)
    expect(BED_METADATA.arena.bpm).toBeLessThan(BED_METADATA.cup.bpm)
  })

  test("scheduleBedBar emits finite, self-cleaning graphs for every scene and calm variant", () => {
    for (const scene of BED_SCENES) {
      const { ctx, mixer } = makeMixer()
      const musicDest = requireBus(mixer.getMusicBus(), "musicBus")
      const ambDest = requireBus(mixer.getAmbienceBus(), "ambienceBus")
      const full = scheduleBedBar(mixer, scene, 1, 0.5, musicDest, ambDest)
      expect(full.voiceCount).toBeGreaterThan(0)
      expect(full.hasAmbience).toBe(true)
      expect(full.durationSec).toBeCloseTo(BED_METADATA[scene].barSec)

      for (const osc of ctx.oscs) {
        expect(osc.startedAt).not.toBeNull()
        expect(osc.stoppedAt).not.toBeNull()
        expect((osc.stoppedAt ?? 0) > (osc.startedAt ?? 0)).toBe(true)
        osc.onended?.()
        expect(osc.disconnected).toBe(true)
      }
      for (const noise of ctx.noises) {
        expect(noise.startedAt).not.toBeNull()
        expect(noise.stoppedAt).not.toBeNull()
        expect((noise.stoppedAt ?? 0) > (noise.startedAt ?? 0)).toBe(true)
        noise.onended?.()
        expect(noise.disconnected).toBe(true)
      }

      const calmMixer = makeMixer()
      const calm = scheduleBedBar(
        calmMixer.mixer,
        scene,
        1,
        0.5,
        requireBus(calmMixer.mixer.getMusicBus(), "musicBus"),
        requireBus(calmMixer.mixer.getAmbienceBus(), "ambienceBus"),
        { calm: true },
      )
      expect(calm.peakGain).toBeLessThan(full.peakGain)
      expect(calm.maxCutoffHz).toBeLessThan(full.maxCutoffHz)
    }
  })

  test("BedScheduler advances bars with lookahead and cancels cleanly on stop", () => {
    const { ctx, mixer } = makeMixer()
    let nextId = 1
    const pending = new Map<number, () => void>()
    const timers: SchedulerTimers = {
      setTimeout: (fn) => {
        const id = nextId++
        pending.set(id, fn)
        return id
      },
      clearTimeout: (id) => {
        pending.delete(id as number)
      },
    }
    const fireNext = (): void => {
      const first = pending.entries().next()
      if (first.done) return
      const [id, fn] = first.value
      pending.delete(id)
      fn()
    }
    let ticks = 0
    const sched = new BedScheduler(
      mixer,
      "arena",
      requireBus(mixer.getMusicBus(), "musicBus"),
      requireBus(mixer.getAmbienceBus(), "ambienceBus"),
      {
        timers,
        onTick: () => {
          ticks += 1
        },
      },
    )
    sched.start()
    expect(sched.isRunning()).toBe(true)
    expect(sched.getScheduledBars()).toBe(1)
    expect(sched.hasPendingTimer()).toBe(true)
    expect(ticks).toBe(1)

    ctx.currentTime = BED_METADATA.arena.barSec
    fireNext()
    expect(sched.getScheduledBars()).toBe(2)
    expect(sched.getBarIndex()).toBe(2)

    sched.stop()
    expect(sched.isRunning()).toBe(false)
    expect(sched.hasPendingTimer()).toBe(false)
    expect(pending.size).toBe(0)
    for (const src of [...ctx.oscs, ...ctx.noises]) {
      expect(src.disconnected).toBe(true)
    }
  })

  test("BedScheduler.getActiveCount tracks scheduled voices and drains to 0 on onended", () => {
    const { ctx, mixer } = makeMixer()
    const timers: SchedulerTimers = {
      setTimeout: () => 1,
      clearTimeout: () => {},
    }
    const sched = new BedScheduler(
      mixer,
      "ranch",
      requireBus(mixer.getMusicBus(), "musicBus"),
      requireBus(mixer.getAmbienceBus(), "ambienceBus"),
      { timers },
    )
    expect(sched.getActiveCount()).toBe(0)
    sched.start()
    const scheduledSources = [...ctx.oscs, ...ctx.noises]
    expect(scheduledSources.length).toBeGreaterThan(0)
    expect(sched.getActiveCount()).toBe(scheduledSources.length)

    const first = scheduledSources[0]
    first?.onended?.()
    expect(sched.getActiveCount()).toBe(scheduledSources.length - 1)
    expect(first?.disconnected).toBe(true)

    for (const src of scheduledSources.slice(1)) {
      src.onended?.()
      expect(src.disconnected).toBe(true)
    }
    expect(sched.getActiveCount()).toBe(0)
    sched.stop()
  })
})

describe("AC-1 and AC-8 static audits", () => {
  test("zero non-test audio modules contain cloneNode, HTMLAudioElement, setInterval, or Math.random", async () => {
    const audioSrcDir = import.meta.dir
    const files = findFiles(
      audioSrcDir,
      (name) => name.endsWith(".ts") && !name.endsWith(".test.ts"),
    )
    const forbidden = [
      "cloneNode",
      "HTMLAudioElement",
      "setInterval",
      "Math.random",
    ]
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      const raw = await Bun.file(file).text()
      const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")
      for (const token of forbidden) {
        expect(
          code.includes(token),
          `${file} code must not contain ${token}`,
        ).toBe(false)
      }
    }
  })

  test("zero .ogg files exist under apps/client/public/audio/ and CREDITS.md documents procedural synthesis", async () => {
    const publicAudioDir = join(import.meta.dir, "..", "..", "public", "audio")
    const oggs = findFiles(publicAudioDir, (name) => name.endsWith(".ogg"))
    expect(oggs).toEqual([])
    const credits = await Bun.file(join(publicAudioDir, "CREDITS.md")).text()
    expect(credits.toLowerCase()).toContain("procedural")
    expect(credits.toLowerCase()).toContain("d-major")
  })
})
