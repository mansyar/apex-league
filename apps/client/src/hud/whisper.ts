import { getTrainingProgram, type TrainingProgram } from "@apex/sim"

/** The transient confirmation/whisper surface above the Compass Ribbon. */
export interface WhisperRefs {
  root: HTMLElement
  say(message: string): void
}

/** What the whisper says after tonight's training changes. */
export function trainingWhisper(program: TrainingProgram | null): string {
  if (program === null) return "Training cleared for tonight."
  return `${getTrainingProgram(program).label} set for tonight.`
}

/** What the whisper says after Advance Day settles into a new morning. */
export function advanceWhisper(day: number): string {
  return `Day ${day} begins at first light.`
}

/**
 * Build the wine-breath whisper: one polite live region that fades a truthful
 * line in for a few seconds and clears itself again. It stays in the DOM at
 * all times so screen readers hear each new line.
 */
export function buildWhisper(): WhisperRefs {
  const root = document.createElement("div")
  root.className = "hud-whisper whisper"
  root.setAttribute("role", "status")
  root.setAttribute("aria-live", "polite")
  root.setAttribute("aria-atomic", "true")
  let timer = 0
  return {
    root,
    say(message: string) {
      if (message === "") return
      root.textContent = message
      root.classList.add("is-visible")
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        root.classList.remove("is-visible")
      }, 3200)
    },
  }
}
