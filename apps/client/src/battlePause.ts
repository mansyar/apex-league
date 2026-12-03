/**
 * The shared pause/replay controls (2026-12-03): one pill view and one
 * presenter both battle chromes bind to the single battle session. Split out
 * of battleUI (and re-exported there) so no module crosses the 12 KB cap.
 */

/** A chrome pill: type, class and starting label in one place. */
export function buildPlaybackPill(
  label: string,
  className: string,
): HTMLButtonElement {
  const button = document.createElement("button")
  button.type = "button"
  button.className = className
  button.textContent = label
  return button
}

/** The pause pill's state, shared by the spar and cup chromes (FR-2). */
export interface PauseButtonState {
  paused: boolean
  finished: boolean
  instant: boolean
}

/** One mapping for both shells: a verdict cannot be paused (FR-3) and an
 * instant dump has nothing to hold (FR-8). */
export function pauseButtonView(state: PauseButtonState) {
  return {
    label: state.paused ? "Resume" : "Pause",
    pressed: state.paused,
    disabled: state.finished,
    hidden: state.instant,
  }
}

/** Paint the shared view onto a button. */
export function renderPauseButton(
  button: HTMLButtonElement,
  state: PauseButtonState,
): ReturnType<typeof pauseButtonView> {
  const view = pauseButtonView(state)
  button.textContent = view.label
  button.setAttribute("aria-pressed", view.pressed ? "true" : "false")
  button.disabled = view.disabled
  button.hidden = view.hidden
  return view
}

/**
 * The one pause control both battle shells bind: it owns the pill's view and
 * the only paused flag on that surface (the session publishes no paused read).
 * Resume runs before every verdict, replay and teardown.
 */
export function createPausePresenter(options: {
  button: HTMLButtonElement
  session: { setPaused(paused: boolean): void }
}) {
  const { button, session } = options
  let paused = false
  let finished = false
  let instant = false
  const render = (): void => {
    renderPauseButton(button, { paused, finished, instant })
  }
  const resume = (): void => {
    if (!paused) return
    paused = false
    session.setPaused(false)
    render()
  }
  const presenter = {
    /** The one flag this surface owns. */
    paused: () => paused,
    /** A fresh run, or a replay: running unless this is an instant dump. */
    start(nextInstant = false) {
      resume()
      finished = false
      instant = nextInstant
      render()
    },
    /**
     * Apply the reduced-motion mode after a synchronous dump already landed
     * its verdict (F1): the pill hides, but a finish the dump produced stays.
     */
    setInstant(next: boolean) {
      instant = next
      render()
    },
    /** Tab-hide pause (F5) or the pill: the same one flag either way. */
    set(next: boolean) {
      // An instant dump has nothing to hold; a verdict cannot be paused.
      if (instant || finished || next === paused) return
      paused = next
      session.setPaused(paused)
      render()
    },
    /** The verdict landed: clear the hold and disable the pill. */
    finish() {
      resume()
      finished = true
      instant = false
      render()
    },
    /** Teardown: never leave the shared session held (FR-4). */
    resume,
  }
  button.addEventListener("click", () => presenter.set(!paused))
  render()
  return presenter
}

/** The presenter shape both chromes speak. */
export type PausePresenter = ReturnType<typeof createPausePresenter>
