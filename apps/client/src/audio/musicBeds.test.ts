import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { DUCK_FACTOR, DUCK_MS, DuckEnvelope } from "./duck"
import { MusicBeds } from "./musicBeds"

class FakeAudio {
  static readonly created: FakeAudio[] = []
  static rejectPlay = false
  loop = false
  preload = ""
  paused = true
  volume = 0
  playCalls = 0
  pauseCalls = 0
  readonly src: string

  constructor(src: string) {
    this.src = src
    FakeAudio.created.push(this)
  }

  play(): Promise<void> {
    this.playCalls += 1
    if (FakeAudio.rejectPlay) {
      return Promise.reject(new Error("NotAllowedError"))
    }
    this.paused = false
    return Promise.resolve()
  }

  pause(): void {
    this.pauseCalls += 1
    this.paused = true
  }
}

describe("MusicBeds pause/resume gate", () => {
  const realWindow = globalThis.window
  const realAudio = globalThis.Audio
  const realNow = Date.now
  let clock = 1000
  let tick: (() => void) | null = null
  let nextTimerId = 1
  let activeTimers = new Set<number>()
  let clearCalls = 0

  beforeEach(() => {
    FakeAudio.created.length = 0
    FakeAudio.rejectPlay = false
    clock = 1000
    tick = null
    nextTimerId = 1
    activeTimers = new Set()
    clearCalls = 0
    ;(globalThis as Record<string, unknown>).window = {
      setInterval: (fn: () => void): number => {
        const id = nextTimerId++
        activeTimers.add(id)
        tick = fn
        return id
      },
      clearInterval: (id: number): void => {
        clearCalls += 1
        activeTimers.delete(id)
        if (activeTimers.size === 0) tick = null
      },
    }
    ;(globalThis as Record<string, unknown>).Audio = FakeAudio
    Date.now = (): number => clock
  })

  afterEach(() => {
    ;(globalThis as Record<string, unknown>).window = realWindow
    ;(globalThis as Record<string, unknown>).Audio = realAudio
    Date.now = realNow
  })

  const drive = (steps: number): void => {
    for (let i = 0; i < steps; i += 1) {
      if (!tick) break
      tick()
    }
  }

  const bed = (index: number): FakeAudio => {
    const el = FakeAudio.created[index]
    if (!el) throw new Error(`no music element created at index ${index}`)
    return el
  }

  test("pause clears active fade timer, pauses audio, and unpause restores playback", () => {
    const beds = new MusicBeds()
    beds.setVolume(0.8)
    beds.setScene("ranch")
    beds.resume()
    drive(16)
    const ranch = bed(0)
    expect(ranch.paused).toBe(false)
    expect(ranch.volume).toBeCloseTo(0.35 * 0.8)

    beds.setPaused(true)
    expect(ranch.paused).toBe(true)
    expect(ranch.volume).toBe(0)
    expect(clearCalls).toBe(1)
    expect(activeTimers.size).toBe(0)

    // Idempotent repeat pause does not lose resume state.
    beds.setPaused(true)
    expect(clearCalls).toBe(1)

    beds.setPaused(false)
    expect(ranch.paused).toBe(false)
    drive(16)
    expect(ranch.volume).toBeCloseTo(0.35 * 0.8)
  })

  test("does not resume after pause when autoplay was blocked and unlock never ran", () => {
    FakeAudio.rejectPlay = true
    const beds = new MusicBeds()
    beds.setScene("ranch")
    const ranch = bed(0)
    expect(ranch.playCalls).toBe(1)
    expect(ranch.paused).toBe(true)

    beds.setPaused(true)
    FakeAudio.rejectPlay = false
    beds.setPaused(false)

    expect(ranch.playCalls).toBe(1)
    expect(ranch.paused).toBe(true)
    expect(activeTimers.size).toBe(0)
  })

  test("hidden boot defers scene playback until both unpaused and unlocked", () => {
    const beds = new MusicBeds()
    beds.setPaused(true)
    beds.setScene("ranch")
    expect(FakeAudio.created.length).toBe(0)

    // Unpause while still locked: must stay silent.
    beds.setPaused(false)
    expect(FakeAudio.created.length).toBe(0)

    // Pause again, unlock gesture fires while hidden: must not play yet.
    beds.setPaused(true)
    beds.resume()
    expect(FakeAudio.created.length).toBe(0)

    // Returning to visible now plays because unlocked + unmuted + unpaused.
    beds.setPaused(false)
    const ranch = bed(0)
    expect(ranch.loop).toBe(true)
    expect(ranch.paused).toBe(false)
    drive(16)
    expect(ranch.volume).toBeCloseTo(0.35)
  })

  test("mute overrides resume across pause transitions", () => {
    const beds = new MusicBeds()
    beds.setScene("ranch")
    beds.resume()
    drive(16)
    const ranch = bed(0)

    beds.setPaused(true)
    beds.setMuted(true)
    beds.setPaused(false)
    expect(ranch.paused).toBe(true)
    expect(activeTimers.size).toBe(0)

    // Unmuting while paused stays silent until unpaused.
    beds.setPaused(true)
    beds.setMuted(false)
    expect(ranch.paused).toBe(true)
    beds.setPaused(false)
    expect(ranch.paused).toBe(false)
    drive(16)
    expect(ranch.volume).toBeCloseTo(0.35)
  })

  test("zero volume prevents resume on unpause; non-zero volume applies after unpause", () => {
    const beds = new MusicBeds()
    beds.setScene("ranch")
    beds.resume()
    drive(16)
    const ranch = bed(0)

    beds.setPaused(true)
    beds.setVolume(0)
    beds.setPaused(false)
    expect(ranch.paused).toBe(true)

    beds.setPaused(true)
    beds.setVolume(0.5)
    expect(ranch.paused).toBe(true)
    beds.setPaused(false)
    expect(ranch.paused).toBe(false)
    drive(16)
    expect(ranch.volume).toBeCloseTo(0.35 * 0.5)
  })

  test("scene change while paused waits until unpause and pauses both mid-crossfade beds", () => {
    const beds = new MusicBeds()
    beds.setScene("ranch")
    beds.resume()
    drive(16)
    const ranch = bed(0)

    // Mid-crossfade pause stops both beds cleanly.
    beds.setScene("arena")
    const arena = bed(1)
    drive(3)
    beds.setPaused(true)
    expect(ranch.paused).toBe(true)
    expect(arena.paused).toBe(true)
    expect(ranch.volume).toBe(0)
    expect(arena.volume).toBe(0)

    // Switching scene again while paused must not create or start the new bed.
    beds.setScene("cup")
    expect(FakeAudio.created.length).toBe(2)

    beds.setPaused(false)
    const cup = bed(2)
    expect(ranch.paused).toBe(true)
    expect(arena.paused).toBe(true)
    expect(cup.paused).toBe(false)
    drive(16)
    expect(cup.volume).toBeCloseTo(0.35)
  })

  test("restores exact ducked or unducked level after pause depending on envelope clock", () => {
    const envelope = new DuckEnvelope()
    const beds = new MusicBeds()
    beds.setDuck(envelope)
    beds.setVolume(0.8)
    beds.setScene("ranch")
    beds.resume()
    drive(16)
    const ranch = bed(0)
    const userLevel = 0.35 * 0.8

    // Still inside duck window when unpaused.
    envelope.duck(clock)
    drive(5)
    expect(ranch.volume).toBeCloseTo(userLevel * DUCK_FACTOR)
    beds.setPaused(true)
    expect(ranch.paused).toBe(true)
    beds.setPaused(false)
    drive(16)
    expect(ranch.volume).toBeCloseTo(userLevel * DUCK_FACTOR)

    // Duck expires while paused: resumes directly to full user level.
    beds.setPaused(true)
    clock += DUCK_MS + 100
    beds.setPaused(false)
    drive(16)
    expect(ranch.volume).toBeCloseTo(userLevel)
  })
})
