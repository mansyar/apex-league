export interface CreatureFxUniform {
  value: number
}

export interface CreatureFxRigUniforms {
  readonly time: CreatureFxUniform
  readonly reduced: CreatureFxUniform
  readonly dissolve: CreatureFxUniform
  readonly reconstruct: CreatureFxUniform
}

export const CREATURE_FX_TIME_DEFAULT = 0
export const CREATURE_FX_REDUCED_DEFAULT = 0
export const CREATURE_FX_DISSOLVE_DEFAULT = 0
export const CREATURE_FX_RECONSTRUCT_DEFAULT = 0

/** Shared clock uniforms (one instance per page, driven by scene/frame.ts). */
export const CREATURE_FX_TIME_UNIFORM: CreatureFxUniform = {
  value: CREATURE_FX_TIME_DEFAULT,
}
export const CREATURE_FX_REDUCED_UNIFORM: CreatureFxUniform = {
  value: CREATURE_FX_REDUCED_DEFAULT,
}

/** Per-rig dissolve/reconstruct uniforms; fresh and inert at attach time. */
export function createCreatureFxRigUniforms(): CreatureFxRigUniforms {
  return {
    time: CREATURE_FX_TIME_UNIFORM,
    reduced: CREATURE_FX_REDUCED_UNIFORM,
    dissolve: { value: CREATURE_FX_DISSOLVE_DEFAULT },
    reconstruct: { value: CREATURE_FX_RECONSTRUCT_DEFAULT },
  }
}

function validTime(time: number): boolean {
  return Number.isFinite(time) && time >= 0
}

/**
 * Drive the shared creature clock from the atmosphere clock. Invalid times
 * never reach a uniform; reduced motion freezes the time and suppresses the
 * twinkle while keeping the static sheen.
 */
export function setCreatureFxClock(time: number, reducedMotion: boolean): void {
  const reduced = reducedMotion === true
  CREATURE_FX_REDUCED_UNIFORM.value = reduced ? 1 : 0
  if (!reduced && validTime(time)) {
    CREATURE_FX_TIME_UNIFORM.value = time
  }
}

/** Reset shared uniforms to inert defaults (tests / full teardown). */
export function resetCreatureFxClock(): void {
  CREATURE_FX_TIME_UNIFORM.value = CREATURE_FX_TIME_DEFAULT
  CREATURE_FX_REDUCED_UNIFORM.value = CREATURE_FX_REDUCED_DEFAULT
}
