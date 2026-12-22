import {
  createEvolutionCeremony,
  type EvolutionKind,
  type EvolutionPhase,
  smoothstep,
} from "../scene-logic"
import type { RanchState } from "./state"

/**
 * Pure evolution dissolve/reconstruct envelope for growth transitions.
 *
 * Dissolve-out is driven from the ceremony's monotonic glow progress and
 * holds fully eroded through the async swap while the replacement rig
 * builds. Reconstruct-in starts at 1 when the incoming rig mounts and
 * eases down to 0 on the clamped frame clock: a zero/hidden-tab dt holds,
 * an oversized dt advances at most 0.1 s, and reduced motion resets inert.
 * Every cancellation/failure/dispose path resets to (0, 0).
 */
export const EVOLUTION_RECONSTRUCT_TIME = 0.6

export type EvolutionFxPhase =
  | "idle"
  | "dissolving"
  | "awaiting-mount"
  | "reconstructing"

export interface EvolutionFxState {
  phase: EvolutionFxPhase
  dissolve: number
  reconstruct: number
  elapsed: number
}

/** Minimal per-rig uniform surface (gilded or dissolve-only handle). */
export interface EvolutionFxTarget {
  setDissolve(value: number): void
  setReconstruct(value: number): void
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

export function createEvolutionFxState(): EvolutionFxState {
  return { phase: "idle", dissolve: 0, reconstruct: 0, elapsed: 0 }
}

export function resetEvolutionFx(state: EvolutionFxState): void {
  state.phase = "idle"
  state.dissolve = 0
  state.reconstruct = 0
  state.elapsed = 0
}

/** Arm dissolve-out for growth only; send-off and reduced motion stay inert. */
export function beginEvolutionFx(
  state: EvolutionFxState,
  kind: EvolutionKind,
  reducedMotion: boolean,
): void {
  resetEvolutionFx(state)
  if (kind !== "growth" || reducedMotion) return
  state.phase = "dissolving"
}

/** Lift dissolve monotonically across the glow phase. */
export function dissolveEvolutionFx(
  state: EvolutionFxState,
  phase: EvolutionPhase,
  progress: number,
): void {
  if (state.phase !== "dissolving" || phase !== "glow") return
  const eased = smoothstep(clamp01(progress))
  if (eased > state.dissolve) state.dissolve = eased
}

/** The swap frame: hold the outgoing rig fully dissolved until mount. */
export function markEvolutionFxSwap(state: EvolutionFxState): void {
  if (state.phase !== "dissolving") return
  state.phase = "awaiting-mount"
  state.dissolve = 1
  state.reconstruct = 0
  state.elapsed = 0
}

/**
 * Consume the pending handoff when the incoming rig mounts. Returns true
 * when the fresh rig should start fully eroded and reconstruct in.
 */
export function mountEvolutionFxRig(
  state: EvolutionFxState,
  reducedMotion: boolean,
): boolean {
  if (state.phase !== "awaiting-mount") return false
  if (reducedMotion) {
    resetEvolutionFx(state)
    return false
  }
  state.phase = "reconstructing"
  state.dissolve = 0
  state.reconstruct = 1
  state.elapsed = 0
  return true
}

/** Advance reconstruct-in on the clamped frame clock; finish inert. */
export function advanceEvolutionFx(
  state: EvolutionFxState,
  dt: number,
  reducedMotion: boolean,
): void {
  if (state.phase !== "reconstructing") return
  if (reducedMotion) {
    resetEvolutionFx(state)
    return
  }
  const raw = Number.isFinite(dt) ? dt : 0
  const step = Math.min(Math.max(raw, 0), 0.1)
  state.elapsed += step
  const progress = Math.min(1, state.elapsed / EVOLUTION_RECONSTRUCT_TIME)
  if (progress >= 1) {
    resetEvolutionFx(state)
    return
  }
  state.reconstruct = 1 - smoothstep(progress)
}

/** A failed/superseded handoff restores the mounted rig to visible. */
export function failEvolutionFxHandoff(state: EvolutionFxState): void {
  if (state.phase !== "awaiting-mount" && state.phase !== "reconstructing") {
    return
  }
  resetEvolutionFx(state)
}

/** Write the envelope numbers to a rig handle (no allocations). */
export function applyEvolutionFx(
  target: EvolutionFxTarget | null,
  state: EvolutionFxState,
): void {
  if (!target) return
  target.setDissolve(state.dissolve)
  target.setReconstruct(state.reconstruct)
}

/** Apply the live FX state to the currently mounted ranch rig. */
export function syncRanchEvolutionFx(s: RanchState): void {
  applyEvolutionFx(s.creatureDissolve, s.evolutionFx)
}

/** Reset the ceremony machine, swap, day latch and FX state inert. */
export function clearRanchEvolution(s: RanchState): void {
  s.evolutionSwap = null
  s.evolution = createEvolutionCeremony()
  s.evolutionDay = -1
  resetEvolutionFx(s.evolutionFx)
  syncRanchEvolutionFx(s)
}

/**
 * Cancel a ceremony (plain rebuild / day straddle). When the ceremony never
 * reached its first frame, settle the pending callback now so it cannot
 * strand; an active ceremony's callback still fires on the frame's falling
 * edge.
 */
export function cancelRanchEvolution(s: RanchState): void {
  clearRanchEvolution(s)
  if (!s.evolutionActive && s.evolutionDone) {
    const done = s.evolutionDone
    s.evolutionDone = null
    done()
  }
}
