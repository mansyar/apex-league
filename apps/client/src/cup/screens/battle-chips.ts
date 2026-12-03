/**
 * The battle chrome (cup_modules_per_screen split): the pause pill, the speed
 * pill and the replay control floating over the arena. The shared session is
 * created after this chrome (cup/arena.ts), so every read goes through the
 * getter at call time.
 */
import {
  buildPlaybackPill,
  createPausePresenter,
  type PausePresenter,
} from "../../battleUI"

/** The slice of the shared battle session the cup chrome drives. */
export interface BattleControls {
  setPaused(paused: boolean): void
  replay(): void
}

export interface BattleChips {
  battleChips: HTMLElement
  fastButton: HTMLButtonElement
  pauseButton: HTMLButtonElement
  replayButton: HTMLButtonElement
  /** The one pause flag on this surface. */
  pause: PausePresenter
  /** A run starts: running (or hidden in an instant dump); replay withdrawn. */
  start(instant?: boolean): void
  /** Apply the instant mode after the run, keeping a finished Replay (F1). */
  markInstant(instant: boolean): void
  /** The verdict landed: pause disabled, replay offered (FR-3, FR-4). */
  finish(): void
}

/** The battle chrome: pause and replay joined to the existing speed pill. */
export function buildBattleChips(
  session: () => BattleControls,
  onPause?: (paused: boolean) => void,
): BattleChips {
  const battleChips = document.createElement("div")
  battleChips.className = "cup-battle-chips is-hidden"

  const pauseButton = buildPlaybackPill("Pause", "cup-pause kit-surface")

  const fastButton = document.createElement("button")
  fastButton.type = "button"
  fastButton.className = "cup-speed kit-surface"

  const replayButton = buildPlaybackPill("Replay", "cup-replay kit-surface")
  replayButton.hidden = true

  battleChips.append(pauseButton, fastButton, replayButton)

  const pause = createPausePresenter({
    button: pauseButton,
    session: {
      setPaused: (paused) => {
        session().setPaused(paused)
        // FR-1: a manual pause holds the scene and staging too, through the
        // same sink the hidden-tab path drives.
        onPause?.(paused)
      },
    },
  })

  replayButton.addEventListener("click", () => {
    // Replay starts from a running state: a held pill never carries in.
    pause.start()
    session().replay()
  })

  return {
    battleChips,
    fastButton,
    pauseButton,
    replayButton,
    pause,
    start(instant = false) {
      pause.start(instant)
      replayButton.hidden = true
    },
    markInstant(instant) {
      // Never touches the replay control: the instant dump already finished.
      pause.setInstant(instant)
    },
    finish() {
      pause.finish()
      replayButton.hidden = false
      replayButton.disabled = false
    },
  }
}

/** The slice of the chrome `beginWithChrome` needs. */
export interface ChromeArm {
  start(instant?: boolean): void
  markInstant(instant: boolean): void
}

/**
 * Arm the chrome, run the bout, then apply its mode (F1). The order matters:
 * an instant dump finishes synchronously inside `begin`, so arming afterwards
 * would re-hide the Replay the finish just offered. Exported so a test can pin
 * the order against a fake `begin` instead of the real one.
 */
export function beginWithChrome(
  chips: ChromeArm,
  begin: () => "paced" | "instant",
): "paced" | "instant" {
  chips.start()
  const path = begin()
  if (path === "instant") chips.markInstant(true)
  return path
}
