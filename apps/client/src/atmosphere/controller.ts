/**
 * The shared atmosphere clock and blend state.
 *
 * One accumulated, deterministic time drives every atmosphere shader
 * (sky now, ground and grass in later phases). The frame loop owns the
 * dt clamp; this controller owns accumulation and the reduced-motion
 * freeze:
 *
 * - `update(dt, reducedMotion)` advances time by dt only when motion is
 *   not reduced. Under reduced motion the accumulated value is returned
 *   bit-identical — frozen, never reset — so toggling the preference on
 *   or off resumes from exactly where the sky stopped: jump-free.
 * - Negative and non-finite dt clamp to a no-op here, so a bad frame
 *   delta can never run the clouds backwards or poison the clock.
 * - Time keeps accumulating in arena mode too (the ranch sky is simply
 *   hidden), so returning to the ranch never jumps.
 *
 * Phase 3 extends this file with the ground-detail layer bindings.
 */
export class AtmosphereController {
  private accumulated = 0
  private blendValue = 1

  /** Accumulated atmosphere seconds since creation (frozen when reduced). */
  get time(): number {
    return this.accumulated
  }

  /** Ranch↔arena cross-fade, 0..1 (1 = full ranch atmosphere). */
  get blend(): number {
    return this.blendValue
  }

  /**
   * Advance the clock by `dt` seconds unless reduced motion freezes it.
   * Returns the accumulated time (the value shaders should consume).
   */
  update(dt: number, reducedMotion: boolean): number {
    if (!reducedMotion && Number.isFinite(dt) && dt > 0) {
      this.accumulated += dt
    }
    return this.accumulated
  }

  /** Set the ranch↔arena blend, clamped to 0..1 (non-finite reads as 0). */
  setBlend(k: number): void {
    this.blendValue = Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 0
  }
}
