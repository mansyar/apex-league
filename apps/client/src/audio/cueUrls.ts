/**
 * The canonical cue-id registry for procedural Web Audio synthesis. All cues
 * are synthesized at runtime via `WebAudioMixer` and the `synth-*.ts` modules
 * (zero bundled audio files, zero network access). The `-calm` suffixed rows
 * are the reduced-motion variants of their base cue.
 */
import type { CareCueId } from "./careCues"
import type { CueId, PresentationCueId } from "./cues"

/**
 * The union of every synthesized cue: battle steps, ranch care events and
 * presentation events (20261117-polish-showcase FR-2).
 */
export type AnyCueId = CueId | CareCueId | PresentationCueId

/** Every cue id, listed so synth coverage and credits can be verified. */
export const CUE_IDS: readonly AnyCueId[] = [
  "melee-hit",
  "melee-hit-calm",
  "hit-plate",
  "hit-plate-calm",
  "fire",
  "fire-calm",
  "ko",
  "ko-bell",
  "verdict-0",
  "verdict-1",
  "care-feed",
  "care-rest",
  "care-treat",
  "care-play",
  "care-pet",
  "dawn-chime",
  "ui-navigate",
  "ui-navigate-calm",
  "ui-confirm",
  "ui-confirm-calm",
  "cup-transition",
  "cup-transition-calm",
  "evolution",
  "evolution-calm",
  "graduation",
  "graduation-calm",
] as const
