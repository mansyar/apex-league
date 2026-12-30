import type { PlaybackStep } from "@apex/sim"
import {
  cueForPresentationEvent,
  cueForStep,
  type PresentationCueEvent,
} from "../audio/cues"
import { DuckEnvelope, ducksFor } from "../audio/duck"
import { MusicBeds } from "../audio/musicBeds"
import { playCue } from "../audio/playCue"
import { AudioPlayer, type CuePlayer } from "../audio/player"
import type { GameStore } from "../store"

/**
 * Audio wiring (composition-root split): the player, the three music beds,
 * the first-gesture unlock, and the playback/presentation cue bridges. Moved
 * out of `main.ts` unchanged; the handles stay exposed so the composition root
 * can keep its mute/volume fanout in registration order.
 */
export interface AudioWiring {
  /** SFX player: holds the unlock gate and the persisted mix. */
  readonly player: AudioPlayer
  /** Ranch, arena and cup music beds. */
  readonly beds: MusicBeds
  /** The single duck window shared by the player hook and the beds. */
  readonly duck: DuckEnvelope
  /** One playback step through the pure cue table into the player. */
  playStepCue(step: PlaybackStep, instant: boolean): void
  /** One presentation event through the pure cue table into the player. */
  playPresentationCue(event: PresentationCueEvent, instant?: boolean): void
}

export function createAudioWiring(
  store: GameStore,
  play: CuePlayer = playCue,
): AudioWiring {
  // Battle audio (audio_foundation_20261017 FR3): the pure cue table gates
  // every playback step, the player holds the unlock/mute gate, and playCue
  // voices the bundled CC0 assets. Unlock waits for the first gesture
  // (autoplay policy); the persisted mute rides the store fanout; instant
  // reduced-motion dumps stay silent by design.
  // One pure envelope drives both sides: the player hook opens a window for
  // priority cues, the beds read the same gain when computing their target.
  const duck = new DuckEnvelope()
  const player = new AudioPlayer(play, (cue) => {
    if (ducksFor(cue)) duck.duck(Date.now())
  })
  // Music beds: ranch loop by default, crossfaded to the arena/cup loops by
  // the shared enter/exit choreography, faded out while muted.
  const beds = new MusicBeds()
  beds.setDuck(duck)
  if (typeof document !== "undefined" && document.hidden) beds.setPaused(true)
  beds.setScene("ranch")
  const unlockAudio = (): void => {
    player.unlock()
    beds.resume() // the boot-time play() may have been autoplay-rejected
  }
  window.addEventListener("pointerdown", unlockAudio, { once: true })
  window.addEventListener("keydown", unlockAudio, { once: true })
  let lastKoBellTick: number | null = null
  const playStepCue = (step: PlaybackStep, instant: boolean): void => {
    if (instant) return // dump mode: no sound
    const { settings } = store.get()
    const cue = cueForStep(step, settings)
    if (cue) player.play(cue)
    if (step.kind === "down" && step.ko === true) {
      if (lastKoBellTick !== step.tick) {
        const bell = cueForStep({ ...step, bell: true }, settings)
        if (bell) {
          lastKoBellTick = step.tick
          player.play(bell)
        }
      }
    } else {
      lastKoBellTick = null
    }
  }
  const playPresentationCue = (
    event: PresentationCueEvent,
    instant = false,
  ): void => {
    const { settings } = store.get()
    const cue = cueForPresentationEvent(event, {
      muted: settings.muted,
      reducedMotion: settings.reducedMotion,
      instant,
    })
    if (cue) player.play(cue)
  }

  return { player, beds, duck, playStepCue, playPresentationCue }
}
