import * as THREE from "three"
import { atmosphereColors, sunDirection } from "./palette"
import { ATMOSPHERE_GLSL } from "./shader-utils"

/**
 * The ranch sky dome: a bold golden-hour shader over the shared
 * atmosphere palette.
 *
 * Deep indigo zenith cools through violet and rose into the ember
 * horizon — the exact RANCH_SKY fog color, so the mossy ground fades
 * into the dome with no seam. A sun disc and halo sit toward the ranch
 * sun light's direction; two fbm cloud layers drift on the shared
 * atmosphere clock; an interleaved-gradient dither keeps the gradient
 * bands invisible. Everything is a pure function of direction and
 * uTime — deterministic, texture-free.
 */

const VERTEX_SHADER = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const FRAGMENT_SHADER = /* glsl */ `
varying vec3 vDir;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uViolet;
uniform vec3 uRose;
uniform vec3 uSunCore;
uniform vec3 uSunGlow;
uniform vec3 uCloudLit;
uniform vec3 uCloudShadow;
${ATMOSPHERE_GLSL}
void main() {
  vec3 dir = normalize(vDir);
  float h = clamp(dir.y, 0.0, 1.0);

  // Vertical gradient, compressed low because the orbit camera looks
  // slightly down: indigo must already read at the top of the frame
  // while the ember band still pools at the horizon.
  vec3 col = uHorizon;
  col = mix(col, uRose, smoothstep(0.0, 0.07, h));
  col = mix(col, uViolet, smoothstep(0.05, 0.20, h));
  col = mix(col, uZenith, smoothstep(0.16, 0.42, h));

  float sd = dot(dir, uSunDir);
  float sunAmount = max(sd, 0.0);

  // Halo glow plus ember pooling toward the sun's azimuth at the horizon.
  col += uSunGlow * (pow(sunAmount, 6.0) * 0.30 + pow(sunAmount, 32.0) * 0.55);
  col += uSunGlow * pow(sunAmount, 3.0) * exp(-h * 7.0) * 0.35;

  // Two deterministic cloud layers projected on the dome, drifting with
  // the atmosphere clock and fading out into the horizon haze.
  vec2 sp = dir.xz / (h + 0.18);
  float cloudFade = smoothstep(0.005, 0.10, h);
  float sunTint = 0.75 + 0.45 * pow(sunAmount, 2.0);

  float n1 = atmosphereFbm(sp * 0.9 + vec2(uTime * 0.016, uTime * 0.005), 4);
  float cov1 = smoothstep(0.53, 0.74, n1);
  vec3 cloudCol1 = mix(uCloudShadow, uCloudLit, smoothstep(0.35, 0.85, n1)) * sunTint;
  col = mix(col, cloudCol1, cov1 * cloudFade * 0.85);

  float n2 = atmosphereFbm(
    sp * 2.3 + vec2(7.31, 3.97) - vec2(uTime * 0.008, uTime * 0.011), 3);
  float cov2 = smoothstep(0.56, 0.80, n2);
  vec3 cloudCol2 = mix(uCloudShadow, uCloudLit, smoothstep(0.35, 0.85, n2)) * sunTint;
  col = mix(col, cloudCol2, cov2 * cloudFade * 0.6);

  // Sun disc over the clouds (the sun sits high; clouds pass below it).
  float disc = smoothstep(0.99935, 0.99965, sd);
  col = mix(col, uSunCore, disc);

  // Horizon haze: settles into the exact fog color at y=0 so the
  // ground-to-sky seam is invisible.
  float haze = 1.0 - smoothstep(0.0, 0.055, abs(dir.y));
  col = mix(col, uHorizon, haze);

  // Dither against gradient banding on 8-bit framebuffers.
  col += (atmosphereDither(gl_FragCoord.xy) - 0.5) / 255.0;

  gl_FragColor = vec4(col, 1.0);
}
`

/**
 * Create the ranch sky dome (named "ranch-sky"), ready to drive with
 * {@link setSkyTime}. Radius matches the ranch ground disc so the dome
 * rim meets the moss exactly at the horizon.
 */
export function createRanchSky(): THREE.Mesh {
  const colors = atmosphereColors()
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(40, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: sunDirection() },
        uHorizon: { value: colors.horizon },
        uZenith: { value: colors.zenith },
        uViolet: { value: colors.violet },
        uRose: { value: colors.rose },
        uSunCore: { value: colors.sunCore },
        uSunGlow: { value: colors.sunGlow },
        uCloudLit: { value: colors.cloudLit },
        uCloudShadow: { value: colors.cloudShadow },
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  )
  sky.name = "ranch-sky"
  return sky
}

/** Drive the sky's uTime uniform from the atmosphere clock. */
export function setSkyTime(sky: THREE.Mesh, time: number): void {
  const material = sky.material as THREE.ShaderMaterial
  const uniform = material.uniforms?.uTime
  if (uniform && Number.isFinite(time)) uniform.value = time
}
