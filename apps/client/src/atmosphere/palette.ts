import * as THREE from "three"
import { RANCH_SKY } from "../environment"
import { formatGlslFloat } from "./shader-utils"

/**
 * The shared atmosphere palette: every stop of the ranch sky plus the
 * sun and cloud tints, authored around the one locked seam color.
 */

// The horizon/fog seam contract: this IS RANCH_SKY (environment.ts). The
// sky's haze band settles into exactly this color at y=0 and the ranch
// fog is this color, so ground dissolves into sky with no visible seam.
// Never retune one without the other — never retune this value at all
// without retuning every consumer of RANCH_SKY together.
export const ATMOSPHERE_HORIZON = RANCH_SKY

/** Deep indigo zenith — the cold top of the golden-hour dome. */
export const SKY_ZENITH = 0x1b2450
/** Violet mid-band between the zenith and the rose. */
export const SKY_VIOLET = 0x5b3a78
/** Rose band pooling above the ember horizon. */
export const SKY_ROSE = 0xcf6f7d
/** Near-white sun core. */
export const SUN_CORE = 0xfff3d0
/** Amber halo around the sun disc. */
export const SUN_GLOW = 0xffb45e
/** Warm lit underside of the drifting clouds. */
export const CLOUD_LIT = 0xffcf9e
/** Violet-grey cloud shadow. */
export const CLOUD_SHADOW = 0x77679e

/** The ranch sun light position (scene-setup rig) — the sky sun matches it. */
export const SUN_POSITION: readonly [number, number, number] = [4, 6, 2]

/** Normalized direction toward the ranch sun, matching the light rig. */
export function sunDirection(): THREE.Vector3 {
  const [x, y, z] = SUN_POSITION
  return new THREE.Vector3(x, y, z).normalize()
}

/**
 * A sky-shader color for a hex stop. The sky ShaderMaterial writes raw
 * output (NoToneMapping, no colorspace chunk), while three's built-in
 * materials convert linear to sRGB on output — so uniform colors carry
 * display-space (sRGB-encoded) components. A stop then displays as its
 * authored hex, and the horizon displays as exactly RANCH_SKY, matching
 * the fogged ground rim pixel for pixel.
 */
export function skyColor(hex: number): THREE.Color {
  return new THREE.Color(hex).convertLinearToSRGB()
}

/** The full atmosphere palette as fresh THREE.Color instances. */
export function atmosphereColors(): {
  horizon: THREE.Color
  zenith: THREE.Color
  violet: THREE.Color
  rose: THREE.Color
  sunCore: THREE.Color
  sunGlow: THREE.Color
  cloudLit: THREE.Color
  cloudShadow: THREE.Color
} {
  return {
    horizon: skyColor(ATMOSPHERE_HORIZON),
    zenith: skyColor(SKY_ZENITH),
    violet: skyColor(SKY_VIOLET),
    rose: skyColor(SKY_ROSE),
    sunCore: skyColor(SUN_CORE),
    sunGlow: skyColor(SUN_GLOW),
    cloudLit: skyColor(CLOUD_LIT),
    cloudShadow: skyColor(CLOUD_SHADOW),
  }
}

/**
 * The GLSL `vec3(...)` literal for a hex stop, in the same display space
 * the sky uniforms carry — for shaders that bake palette stops in as
 * constants (the later ground/grass layers) instead of uniforms.
 */
export function glslVec3(hex: number): string {
  const c = skyColor(hex)
  return `vec3(${formatGlslFloat(c.r)}, ${formatGlslFloat(c.g)}, ${formatGlslFloat(c.b)})`
}
