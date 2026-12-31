/**
 * Imperative cue player seam routed through the pure Web Audio API mixer and
 * procedural synth recipes. Failures degrade silently so audio never breaks
 * gameplay.
 */

import type { AnyCueId } from "./cueUrls"
import { createDefaultMixer, type WebAudioMixer } from "./mixer"
import { type CuePlayer, clampGain } from "./player"
import type { AudioElement } from "./synth-elements"
import { CueSynthEngine } from "./synth-sfx"

let sharedMixer: WebAudioMixer = createDefaultMixer()
let sharedEngine: CueSynthEngine = new CueSynthEngine(sharedMixer)

function ensureUnlocked(mixer: WebAudioMixer): void {
  if (!mixer.isUnlocked() && !mixer.isPaused()) mixer.unlock()
}

/** Return the process-wide {@link WebAudioMixer} used by {@link playCue}. */
export function getSharedMixer(): WebAudioMixer {
  return sharedMixer
}

/** Replace the shared {@link WebAudioMixer} and reset the shared engine. */
export function setSharedMixer(mixer: WebAudioMixer): void {
  sharedMixer = mixer
  sharedEngine = new CueSynthEngine(mixer)
}

/** Build a {@link CuePlayer} backed by the given (or shared) mixer. */
export function createCuePlayer(mixer?: WebAudioMixer): CuePlayer {
  const target = mixer ?? sharedMixer
  const engine = mixer ? new CueSynthEngine(mixer) : sharedEngine
  return (cue: AnyCueId, gain = 1): void => {
    try {
      ensureUnlocked(target)
      engine.playCue(cue, clampGain(gain))
    } catch {
      // Silent fallback: audio errors must never escape into gameplay.
    }
  }
}

/** Play any bundled cue id through the shared Web Audio mixer. */
export function playCue(cue: AnyCueId, gain = 1): void {
  try {
    ensureUnlocked(sharedMixer)
    sharedEngine.playCue(cue, clampGain(gain))
  } catch {
    // Silent fallback: audio errors must never escape into gameplay.
  }
}

/** Play an elemental attack/impact cue through the shared Web Audio mixer. */
export function playElementCue(
  element: AudioElement,
  gain = 1,
  calm = false,
): void {
  try {
    ensureUnlocked(sharedMixer)
    sharedEngine.playElement(element, clampGain(gain), calm)
  } catch {
    // Silent fallback: audio errors must never escape into gameplay.
  }
}

/** Play a whiff whoosh cue through the shared Web Audio mixer. */
export function playWhiffCue(gain = 1, calm = false): void {
  try {
    ensureUnlocked(sharedMixer)
    sharedEngine.playWhiff(clampGain(gain), calm)
  } catch {
    // Silent fallback: audio errors must never escape into gameplay.
  }
}
