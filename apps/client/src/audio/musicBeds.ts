/**
 * Pure Web Audio API music-bed controller: crossfades procedural `ranch`,
 * `arena`, and `cup` beds via `AudioParam` ramps on the shared mixer, tracks
 * `DuckEnvelope` boundaries without polling intervals, and tears down all
 * active schedulers cleanly on hidden-tab pause or mute.
 */

import type { BedScene } from "./beds"
import type { DuckEnvelope } from "./duck"
import {
  DEFAULT_FADE_SEC,
  DUCK_RAMP_SEC,
  type GainNodeLike,
  rampParam,
  type WebAudioMixer,
} from "./mixer"
import { getSharedMixer } from "./playCue"
import { clampGain } from "./player"
import { BedScheduler, type SchedulerTimers } from "./synth-beds"

const DUCK_RECHECK_MS = 100

const defaultTimers: SchedulerTimers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (id) =>
    globalThis.clearTimeout(id as ReturnType<typeof setTimeout>),
}

/** Injectable dependencies for {@link MusicBeds}. */
export interface MusicBedsOptions {
  readonly mixer?: WebAudioMixer
  readonly timers?: SchedulerTimers
}

interface SceneSlot {
  readonly scene: BedScene
  readonly musicGain: GainNodeLike
  readonly ambGain: GainNodeLike
  readonly scheduler: BedScheduler
  stopTimer: unknown
}

export class MusicBeds {
  private readonly mixer: WebAudioMixer
  private readonly timers: SchedulerTimers
  private readonly slots = new Map<BedScene, SceneSlot>()
  private current: BedScene | null = null
  private muted = false
  private paused = false
  private unlocked = false
  private resumeOnUnpause = false
  private reducedMotion = false
  private volume = 1
  private duck: DuckEnvelope | null = null
  private lastDucked = false
  private duckTimer: unknown = null

  constructor(options: MusicBedsOptions = {}) {
    this.mixer = options.mixer ?? getSharedMixer()
    this.timers = options.timers ?? defaultTimers
  }

  /** Attach the pure duck envelope shared with `AudioPlayer`. */
  setDuck(envelope: DuckEnvelope): void {
    this.duck = envelope
    this.syncDuck()
  }

  /** Enable or disable calm reduced-motion bed mixes. */
  setReducedMotion(reducedMotion: boolean): void {
    if (reducedMotion === this.reducedMotion) return
    this.reducedMotion = reducedMotion
    for (const slot of this.slots.values()) {
      slot.scheduler.setCalm(reducedMotion)
    }
  }

  /**
   * Re-read the attached `DuckEnvelope` and apply sample-accurate ducking via
   * `mixer.setDuck`. Schedules a single one-shot re-check only while a duck
   * window is open so the bed pops back to exact `1.0` once it closes.
   */
  syncDuck(): void {
    try {
      const gain = this.duck ? this.duck.gain(Date.now()) : 1
      const ducked = gain < 1
      if (ducked !== this.lastDucked) {
        this.lastDucked = ducked
        this.mixer.setDuck(ducked, DUCK_RAMP_SEC)
      }
      if (ducked && !this.paused && !this.muted && this.current) {
        if (this.duckTimer === null) {
          this.duckTimer = this.timers.setTimeout(() => {
            this.duckTimer = null
            this.syncDuck()
          }, DUCK_RECHECK_MS)
        }
      } else {
        this.clearDuckTimer()
      }
    } catch {
      this.clearDuckTimer()
    }
  }

  /** Points the music at a scene (or away with `null`). Crossfades via mixer. */
  setScene(scene: BedScene | null): void {
    if (scene === this.current) return
    const from = this.current
    this.current = scene
    if (this.paused) return
    try {
      this.syncDuck()
      const outgoing = from ? (this.slots.get(from) ?? null) : null
      if (scene === null) {
        if (outgoing) this.fadeOutSlot(outgoing)
        this.clearDuckTimer()
        return
      }
      if (!this.canPlay()) {
        if (outgoing) this.fadeOutSlot(outgoing)
        return
      }
      this.crossfadeTo(scene, outgoing)
    } catch {
      // Silent fallback: beds never break gameplay.
    }
  }

  /** Muted ramps the mixer bus to 0 and tears down active bed schedulers. */
  setMuted(muted: boolean): void {
    if (muted === this.muted) return
    this.muted = muted
    try {
      this.mixer.setMuted(muted)
      if (this.paused) return
      if (muted) {
        this.clearDuckTimer()
        this.stopAllSlots()
        return
      }
      this.syncDuck()
      if (this.current && this.canPlay()) {
        this.crossfadeTo(this.current, null)
      }
    } catch {
      // Silent fallback.
    }
  }

  /**
   * Pause or resume for hidden tabs without discarding scene, mute, unlock,
   * reduced-motion, or volume state. Stops all schedulers immediately on pause.
   */
  setPaused(paused: boolean): void {
    if (paused === this.paused) return
    this.paused = paused
    if (paused) {
      this.resumeOnUnpause = this.slots.size > 0
      this.clearDuckTimer()
      this.stopAllSlots()
      try {
        this.mixer.setPaused(true)
      } catch {
        // Silent fallback.
      }
      return
    }
    const shouldResume = this.unlocked || this.resumeOnUnpause
    this.resumeOnUnpause = false
    try {
      this.mixer.setPaused(false)
      this.syncDuck()
      if (!shouldResume || this.muted || !this.current || this.volume <= 0) {
        return
      }
      if (!this.mixer.isUnlocked()) this.mixer.unlock()
      if (this.canPlay()) this.crossfadeTo(this.current, null)
    } catch {
      // Silent fallback.
    }
  }

  /** First-gesture unlock entry point: starts the current bed if allowed. */
  resume(): void {
    this.unlocked = true
    if (this.paused) return
    try {
      this.mixer.unlock()
      this.syncDuck()
      if (!this.muted && this.current && this.volume > 0 && this.canPlay()) {
        const active = this.slots.get(this.current)
        if (!active || active.stopTimer !== null) {
          this.crossfadeTo(this.current, null)
        }
      }
    } catch {
      // Silent fallback.
    }
  }

  /** Apply persisted music level (0..1) to music & ambience buses. */
  setVolume(volume: number): void {
    const next = clampGain(volume)
    if (next === this.volume) return
    this.volume = next
    try {
      this.mixer.setMusicVolume(next)
      this.mixer.setAmbienceVolume(next)
      if (this.paused || this.muted || !this.current) return
      if (next <= 0) {
        const active = this.slots.get(this.current)
        if (active) this.fadeOutSlot(active)
        return
      }
      this.syncDuck()
      if (this.canPlay()) {
        const active = this.slots.get(this.current)
        if (!active || active.stopTimer !== null) {
          this.crossfadeTo(this.current, null)
        }
      }
    } catch {
      // Silent fallback.
    }
  }

  /** Stop all active schedulers and disconnect all slot gain nodes. */
  dispose(): void {
    this.clearDuckTimer()
    this.stopAllSlots()
    this.current = null
  }

  private canPlay(): boolean {
    return (
      !this.paused &&
      !this.muted &&
      this.volume > 0 &&
      this.unlocked &&
      this.mixer.canSchedule()
    )
  }

  private crossfadeTo(scene: BedScene, outgoing: SceneSlot | null): void {
    const ctx = this.mixer.getContext()
    const musicBus = this.mixer.getMusicBus()
    const ambBus = this.mixer.getAmbienceBus()
    if (!ctx || !musicBus || !ambBus) return

    let incoming = this.slots.get(scene) ?? null
    const now = this.mixer.getNow()
    if (incoming) {
      if (incoming.stopTimer !== null) {
        this.timers.clearTimeout(incoming.stopTimer)
        incoming.stopTimer = null
      }
      if (!incoming.scheduler.isRunning()) incoming.scheduler.start()
    } else {
      const musicGain = ctx.createGain()
      const ambGain = ctx.createGain()
      musicGain.gain.value = 0
      musicGain.gain.setValueAtTime(0, now)
      ambGain.gain.value = 0
      ambGain.gain.setValueAtTime(0, now)
      musicGain.connect(musicBus)
      ambGain.connect(ambBus)
      const scheduler = new BedScheduler(
        this.mixer,
        scene,
        musicGain,
        ambGain,
        {
          calm: this.reducedMotion,
          timers: this.timers,
          onTick: () => this.syncDuck(),
        },
      )
      incoming = { scene, musicGain, ambGain, scheduler, stopTimer: null }
      this.slots.set(scene, incoming)
      scheduler.start()
    }

    const out = outgoing && outgoing.scene !== scene ? outgoing : null
    this.mixer.crossfadeMusic(
      incoming.musicGain,
      out?.musicGain ?? null,
      DEFAULT_FADE_SEC,
    )
    rampParam(incoming.ambGain.gain, 1, DEFAULT_FADE_SEC, now)
    if (out) {
      rampParam(out.ambGain.gain, 0, DEFAULT_FADE_SEC, now)
      this.scheduleSlotStop(out)
    }
  }

  private fadeOutSlot(slot: SceneSlot): void {
    const now = this.mixer.getNow()
    this.mixer.crossfadeMusic(null, slot.musicGain, DEFAULT_FADE_SEC)
    rampParam(slot.ambGain.gain, 0, DEFAULT_FADE_SEC, now)
    this.scheduleSlotStop(slot)
  }

  private scheduleSlotStop(slot: SceneSlot): void {
    if (slot.stopTimer !== null) this.timers.clearTimeout(slot.stopTimer)
    slot.stopTimer = this.timers.setTimeout(
      () => {
        slot.stopTimer = null
        this.teardownSlot(slot)
      },
      Math.ceil(DEFAULT_FADE_SEC * 1000),
    )
  }

  private teardownSlot(slot: SceneSlot): void {
    if (slot.stopTimer !== null) {
      this.timers.clearTimeout(slot.stopTimer)
      slot.stopTimer = null
    }
    slot.scheduler.stop()
    try {
      slot.musicGain.disconnect()
    } catch {
      // Ignore disconnect errors on closed graphs.
    }
    try {
      slot.ambGain.disconnect()
    } catch {
      // Ignore disconnect errors on closed graphs.
    }
    if (this.slots.get(slot.scene) === slot) this.slots.delete(slot.scene)
  }

  private stopAllSlots(): void {
    const all = [...this.slots.values()]
    for (const slot of all) this.teardownSlot(slot)
  }

  private clearDuckTimer(): void {
    if (this.duckTimer !== null) {
      this.timers.clearTimeout(this.duckTimer)
      this.duckTimer = null
    }
  }
}

/** Factory matching {@link MusicBeds} constructor options. */
export function createMusicBeds(options?: MusicBedsOptions): MusicBeds {
  return new MusicBeds(options)
}
