import * as THREE from "three"
import {
  FBM_GLSL,
  HASH_GLSL,
  VALUE_NOISE_GLSL,
} from "../atmosphere/shader-utils"
import { ARENA_GEOMETRY_BUDGET, ARENA_PALETTE } from "./params"

/**
 * Lit procedural broadcast court floor.
 *
 * `MeshLambertMaterial` + `onBeforeCompile` injects deterministic
 * world-space court panels/seams, aggregate grain, subtle scuff/wear, and
 * a soft lit sheen into the diffuse colour. The detail is a pure function
 * of world XZ and the camera view — static, no time uniform, no textures,
 * no assets — so receiveShadow, fog, and the base slate tone are untouched.
 */

/** Distinct shader cache key so the arena floor never aliases ranch ground. */
export const ARENA_FLOOR_SHADER_KEY = "arena-floor-lambert-v1"

/** World-space panel size for the court floor (x, z). */
export const ARENA_FLOOR_PANEL = { x: 1.6, z: 1.2 } as const

/** Vertex injection: world position, computed after begin_vertex. */
export const ARENA_FLOOR_VERTEX_INJECTION = /* glsl */ `
  vArenaWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
`

/**
 * Fragment injection (runs at color_fragment): court panels/seams,
 * deterministic panel tone, aggregate grain, scuff/wear, and soft sheen.
 * No time uniform, no textures.
 */
export const ARENA_FLOOR_FRAGMENT_INJECTION = /* glsl */ `
  {
    vec2 arenaXZ = vArenaWorldPos.xz;
    vec2 panelCoord = arenaXZ / vec2(1.6, 1.2);
    vec2 panelCell = floor(panelCoord);
    vec2 panelDist = abs(fract(panelCoord) - 0.5);
    vec2 seamAxis = smoothstep(0.488, 0.496, panelDist);
    float seam = max(seamAxis.x, seamAxis.y);
    float panelId = atmosphereHash12(panelCell + vec2(17.0, 3.0));
    float panelTone = 0.965 + 0.07 * panelId;
    float grainFine = atmosphereNoise(arenaXZ * 38.0);
    float grainMid = atmosphereNoise(arenaXZ * 11.0);
    float wearField = atmosphereFbm(arenaXZ * 0.55 + vec2(2.1, 7.3), 3);
    float scuff = atmosphereFbm(arenaXZ * vec2(2.4, 0.7) + vec2(6.7, 1.9), 2);
    vec3 col = diffuseColor.rgb * panelTone;
    col *= 0.965 + 0.055 * grainFine;
    col *= 0.985 + 0.03 * grainMid;
    float wear = smoothstep(0.56, 0.82, wearField) * 0.22;
    wear += smoothstep(0.62, 0.78, scuff) * 0.10;
    col = mix(col, uArenaFloorWear, clamp(wear, 0.0, 0.32));
    col = mix(col, uArenaFloorSeam, seam * 0.16);
    vec3 viewDir = normalize(cameraPosition - vArenaWorldPos);
    float grazing = 1.0 - clamp(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0, 1.0);
    float sheenNoise = 0.65 + 0.35 * atmosphereFbm(arenaXZ * 0.22 + vec2(9.1, 4.4), 2);
    float sheen = pow(grazing, 2.2) * sheenNoise;
    col += vec3(0.10, 0.11, 0.13) * sheen;
    diffuseColor.rgb = col;
  }
`

const ARENA_FLOOR_FRAGMENT_HEADER = /* glsl */ `
varying vec3 vArenaWorldPos;
uniform vec3 uArenaFloorSeam;
uniform vec3 uArenaFloorWear;
${HASH_GLSL}
${VALUE_NOISE_GLSL}
${FBM_GLSL}
`

/**
 * The lit court-floor material: Lambert (real shadows + fog keep working)
 * with the world-space court detail injected. A fresh material per call,
 * owned and disposed by the arena set that mounts it.
 */
export function createArenaFloorMaterial(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ color: ARENA_PALETTE.floor })
  const seam = new THREE.Color(ARENA_PALETTE.floorLine)
  const wear = new THREE.Color(ARENA_PALETTE.floorWear)
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uArenaFloorSeam = { value: seam }
    shader.uniforms.uArenaFloorWear = { value: wear }
    shader.vertexShader =
      "varying vec3 vArenaWorldPos;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>${ARENA_FLOOR_VERTEX_INJECTION}`,
      )
    shader.fragmentShader =
      ARENA_FLOOR_FRAGMENT_HEADER +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>${ARENA_FLOOR_FRAGMENT_INJECTION}`,
      )
  }
  material.customProgramCacheKey = () => ARENA_FLOOR_SHADER_KEY
  return material
}

/**
 * The lit court-floor disc (named "arena-floor"): same footprint, layer,
 * rotation, and shadow contract as the flat placeholder it replaces.
 */
export function createArenaFloor(): THREE.Mesh {
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(
      ARENA_GEOMETRY_BUDGET.floorRadius,
      ARENA_GEOMETRY_BUDGET.floorSegments,
    ),
    createArenaFloorMaterial(),
  )
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  floor.name = "arena-floor"
  floor.userData.arenaRole = "floor"
  return floor
}
