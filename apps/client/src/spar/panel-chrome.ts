/**
 * The spar fight chrome (spar_modules split, Espresso Trailkeeper Phase 4):
 * pause, speed, replay, the collapsible battle log and the back-to-ranch
 * chip, grouped in the corner cluster. Behaviour stays in spar.ts.
 */
import { buildPlaybackPill, renderSpeedButton } from "../battleUI"

export interface SparFightChrome {
  fastButton: HTMLButtonElement
  pauseButton: HTMLButtonElement
  replayButton: HTMLButtonElement
  logBox: HTMLElement
  logToggle: HTMLButtonElement
  log: HTMLElement
  close: HTMLButtonElement
  chips: HTMLElement
}

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/** Build the fight chrome cluster once; spar.ts binds the controls. */
export function buildFightChrome(): SparFightChrome {
  const fastButton = el("button", "spar-fast kit-line")
  fastButton.type = "button"
  renderSpeedButton(fastButton, "paced")
  fastButton.style.display = "none"

  // The shared pause pill (FR-1); spar.ts binds it to the session presenter.
  const pauseButton = buildPlaybackPill("Pause", "spar-pause kit-line")

  // One general replay control: the reduced-motion slow pass for every finish.
  const replayButton = buildPlaybackPill("Replay", "spar-replay kit-line")
  replayButton.style.display = "none"

  // Secondary log (Phase D): the battle-HUD announcer carries the live
  // line, so the full log demotes to a compact collapsible box — closed
  // by default, opens on demand, still records every event.
  const logBox = el("div", "spar-logbox kit-line")
  const logToggle = el("button", "spar-log-toggle", "Battle log")
  logToggle.type = "button"
  logToggle.setAttribute("aria-expanded", "false")
  const log = el("div", "spar-log")
  log.hidden = true
  logBox.append(logToggle, log)

  const close = el(
    "button",
    "spar-close kit-chip is-accent",
    "Back to the ranch",
  )
  close.type = "button"
  close.style.display = "none"

  // Fight chrome: while the panel is hidden the arena plays full-bleed and
  // these chips are the only controls left.
  const chips = el("div", "spar-chips")
  chips.style.display = "none"
  chips.append(pauseButton, fastButton, replayButton, logBox, close)

  return {
    fastButton,
    pauseButton,
    replayButton,
    logBox,
    logToggle,
    log,
    close,
    chips,
  }
}
