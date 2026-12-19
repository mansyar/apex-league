import { makeRng } from "@apex/voxel"
import * as THREE from "three"
import {
  GROUND_DRY_EARTH,
  GROUND_LUSH,
  RANCH_BLEND_HIDE_THRESHOLD,
} from "./ground"
import { HASH_GLSL } from "./shader-utils"

/**
 * Full-density instanced ranch grass: deterministic clustered tufts
 * framing a clear central clearing, one InstancedMesh draw call, lit by
 * the ranch rig (Lambert + fog) with vertex-shader wind.
 *
 * Placement is a pure function of the seed (repo seeded RNG): cluster
 * centers in the annulus clearing..outer radius, tufts jittered around
 * them, every tuft rejected out of the clearing and the food-pile disc.
 * Counts are fixed exported constants — identical on every viewport.
 * Wind is a traveling gust field evaluated in the vertex shader from
 * each instance's world origin and the shared atmosphere clock, so
 * reduced-motion freeze (frozen uTime) freezes the sway jump-free.
 */

/** Fixed tuft count on desktop and phone alike (FR-5 full density). */
export const GRASS_COUNT = 3200
/** Fixed cluster centers the tufts gather around. */
export const GRASS_CLUSTER_COUNT = 420
/** Default placement seed (scene setup always uses it — same field every load). */
export const GRASS_SEED = 20261220
/** Clear central play space radius (dressing footprint convention ≥ 2.2). */
export const GRASS_CLEARING_RADIUS = 2.2
/** Outer grass radius — inside fog far (30), so the rim dissolves in fog. */
export const GRASS_OUTER_RADIUS = 15
/** Food-pile exclusion disc, mirroring PILE_POS in scene/dressing.ts. */
export const GRASS_PILE_POS = { x: -2.4, z: 0.4 } as const
export const GRASS_PILE_CLEAR_RADIUS = 0.9
/** Geometry-local blade height the wind/gradient math normalizes against. */
export const GRASS_BLADE_HEIGHT = 0.52
/** Cluster jitter radius around each center. */
export const GRASS_CLUSTER_JITTER = 0.55

export interface GrassPlacement {
  readonly x: number
  readonly z: number
  readonly rotY: number
  readonly scale: number
  /** 0..1 deep-moss → lush instance tint. */
  readonly tone: number
  /** 0..1 warm dry-earth tint blend. */
  readonly dry: number
}

function isValidGrassSpot(x: number, z: number): boolean {
  const r = Math.hypot(x, z)
  if (r < GRASS_CLEARING_RADIUS || r > GRASS_OUTER_RADIUS) return false
  if (
    Math.hypot(x - GRASS_PILE_POS.x, z - GRASS_PILE_POS.z) <
    GRASS_PILE_CLEAR_RADIUS
  ) {
    return false
  }
  return true
}

/**
 * Pure deterministic placement: same seed ⇒ identical field, different
 * seed ⇒ different field. Always exactly GRASS_COUNT tufts, none inside
 * the clearing or the pile disc, none past the outer radius.
 */
export function computeGrassPlacements(
  seed: number = GRASS_SEED,
): GrassPlacement[] {
  const rng = makeRng(seed)
  const centers: Array<{ x: number; z: number }> = []
  for (let i = 0; i < GRASS_CLUSTER_COUNT; i++) {
    const angle = rng.next() * Math.PI * 2
    const radius =
      GRASS_CLEARING_RADIUS +
      Math.sqrt(rng.next()) * (GRASS_OUTER_RADIUS - GRASS_CLEARING_RADIUS)
    centers.push({ x: Math.cos(angle) * radius, z: Math.sin(angle) * radius })
  }
  const placements: GrassPlacement[] = []
  let guard = GRASS_COUNT * 40
  while (placements.length < GRASS_COUNT && guard-- > 0) {
    const center = centers[rng.int(GRASS_CLUSTER_COUNT)] ?? { x: 0, z: 0 }
    const jitterAngle = rng.next() * Math.PI * 2
    const jitter = Math.sqrt(rng.next()) * GRASS_CLUSTER_JITTER
    const x = center.x + Math.cos(jitterAngle) * jitter
    const z = center.z + Math.sin(jitterAngle) * jitter
    if (!isValidGrassSpot(x, z)) continue
    placements.push({
      x,
      z,
      rotY: rng.next() * Math.PI * 2,
      scale: 0.75 + rng.next() * 0.75,
      tone: rng.next(),
      dry: rng.next() < 0.18 ? 0.3 + rng.next() * 0.4 : 0,
    })
  }
  return placements
}

/** Ranch-blend visibility rule for grass (same threshold as sky/ground). */
export function isGrassVisibleForBlend(blend: number): boolean {
  return Number.isFinite(blend) && blend > RANCH_BLEND_HIDE_THRESHOLD
}

// ---------------------------------------------------------------------------
// Tuft geometry: chunky tapered blades radiating from one crown.
// ---------------------------------------------------------------------------

const BLADES = [
  { azimuth: 0.0, height: 0.48, width: 0.19, lean: 0.3 },
  { azimuth: 1.26, height: 0.37, width: 0.16, lean: 0.42 },
  { azimuth: 2.51, height: 0.52, width: 0.2, lean: 0.26 },
  { azimuth: 3.77, height: 0.42, width: 0.17, lean: 0.38 },
  { azimuth: 5.03, height: 0.45, width: 0.18, lean: 0.34 },
  { azimuth: 0.63, height: 0.33, width: 0.15, lean: 0.12 },
] as const

/** One tuft: six tapered blade triangles, base at origin, tips leaning out. */
export function createGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  for (const blade of BLADES) {
    const dirX = Math.cos(blade.azimuth)
    const dirZ = Math.sin(blade.azimuth)
    const perpX = -dirZ
    const perpZ = dirX
    const half = blade.width / 2
    const tipX = dirX * blade.height * blade.lean
    const tipZ = dirZ * blade.height * blade.lean
    positions.push(
      perpX * -half,
      0,
      perpZ * -half,
      perpX * half,
      0,
      perpZ * half,
      tipX,
      blade.height,
      tipZ,
    )
    uvs.push(0, 0, 1, 0, 0.5, 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  )
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2))
  geometry.computeVertexNormals()
  return geometry
}

// ---------------------------------------------------------------------------
// Lit wind material (Lambert + onBeforeCompile, like the ranch ground).
// ---------------------------------------------------------------------------

export const GRASS_VERTEX_DECLARATION = /* glsl */ `
uniform float uGrassTime;
varying float vGrassH;
${HASH_GLSL}
`

/** Height factor for the gradient, from the pre-transform local Y. */
export const GRASS_HEIGHT_INJECTION = /* glsl */ `
  vGrassH = clamp(transformed.y / ${GRASS_BLADE_HEIGHT.toFixed(2)}, 0.0, 1.0);
`

/**
 * Traveling gust bend applied after `project_vertex` (so the bend lives
 * in model/world space and every instance leans the same way regardless
 * of its rotY). Phase comes from the instance origin hash — no uploads.
 */
export const GRASS_WIND_INJECTION = /* glsl */ `
  #ifdef USE_INSTANCING
    vec3 grassOrigin = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float grassPhase = atmosphereHash12(grassOrigin.xz * 1.37);
    float grassBendW = vGrassH * vGrassH;
    float gustWave = sin(uGrassTime * 1.15
      + grassOrigin.x * 0.34 + grassOrigin.z * 0.21);
    float gustRipple = sin(uGrassTime * 2.3
      - grassOrigin.x * 0.72 + grassOrigin.z * 0.5 + grassPhase * 6.2831);
    float gust = 0.62 + 0.28 * gustWave + 0.16 * gustRipple;
    vec2 grassBend = vec2(0.16, 0.07) * gust * grassBendW
      + vec2(0.045) * sin(uGrassTime * 1.8 + grassPhase * 6.2831) * grassBendW;
    mvPosition.xyz += (modelViewMatrix * vec4(grassBend.x, 0.0, grassBend.y, 0.0)).xyz;
    gl_Position = projectionMatrix * mvPosition;
  #endif
`

export const GRASS_FRAGMENT_DECLARATION = /* glsl */ `
uniform vec3 uGrassTipTint;
varying float vGrassH;
`

/** Base-darkening + warm dry tip gradient over the instance tint. */
export const GRASS_FRAGMENT_INJECTION = /* glsl */ `
  {
    float grassBaseShade = mix(0.66, 1.0, smoothstep(0.0, 0.55, vGrassH));
    vec3 grassTip = mix(vec3(1.0), uGrassTipTint, smoothstep(0.5, 1.0, vGrassH));
    diffuseColor.rgb *= grassBaseShade * grassTip;
  }
`

/** Warm dry-tip multiplier (linear working space) — tips go ember-gold. */
export const GRASS_TIP_TINT = new THREE.Color(1.35, 1.12, 0.55)

/**
 * The lit grass material: Lambert (ranch lights + fog keep working)
 * with shader wind and the height gradient injected. Its uGrassTime
 * uniform object is shared with {@link setGrassTime} via userData so
 * the frame loop can drive it without recompilation.
 */
export function createRanchGrassMaterial(): THREE.MeshLambertMaterial {
  const timeUniform = { value: 0 }
  const material = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrassTime = timeUniform
    shader.uniforms.uGrassTipTint = { value: GRASS_TIP_TINT }
    shader.vertexShader =
      GRASS_VERTEX_DECLARATION +
      shader.vertexShader
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>${GRASS_HEIGHT_INJECTION}`,
        )
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>${GRASS_WIND_INJECTION}`,
        )
    shader.fragmentShader =
      GRASS_FRAGMENT_DECLARATION +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>${GRASS_FRAGMENT_INJECTION}`,
      )
  }
  material.customProgramCacheKey = () => "ranch-grass-lambert-v1"
  material.userData.uGrassTime = timeUniform
  return material
}

/** Drive the grass wind clock from the atmosphere controller (frozen ⇒ still). */
export function setGrassTime(grass: THREE.InstancedMesh, time: number): void {
  const uniform = (grass.material as THREE.MeshLambertMaterial).userData
    ?.uGrassTime as { value: number } | undefined
  if (uniform && Number.isFinite(time)) uniform.value = time
}

/** Moss greens harmonized with the ground palette stops (ground.ts). */
export const GRASS_DEEP = 0x2e472b
export const GRASS_LUSH = GROUND_LUSH
export const GRASS_DRY = GROUND_DRY_EARTH

function grassColorFor(placement: GrassPlacement): THREE.Color {
  const color = new THREE.Color(GRASS_DEEP)
  color.lerp(new THREE.Color(GRASS_LUSH), placement.tone)
  if (placement.dry > 0) color.lerp(new THREE.Color(GRASS_DRY), placement.dry)
  return color
}

/**
 * The ranch grass field (named "ranch-grass"): one InstancedMesh of
 * GRASS_COUNT tufts from the deterministic placement, per-instance moss
 * tint, no shadow casting. Drive wind with {@link setGrassTime}.
 */
export function createRanchGrass(
  seed: number = GRASS_SEED,
): THREE.InstancedMesh {
  const placements = computeGrassPlacements(seed)
  const mesh = new THREE.InstancedMesh(
    createGrassTuftGeometry(),
    createRanchGrassMaterial(),
    placements.length,
  )
  const dummy = new THREE.Object3D()
  placements.forEach((placement, i) => {
    dummy.position.set(placement.x, 0, placement.z)
    dummy.rotation.set(0, placement.rotY, 0)
    dummy.scale.setScalar(placement.scale)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    mesh.setColorAt(i, grassColorFor(placement))
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.name = "ranch-grass"
  mesh.castShadow = false
  // No shadow receiving either: the creature's shadow lands in the
  // grass-free clearing, and per-fragment shadow sampling over every
  // blade is pure cost on both desktop and phone GPUs.
  mesh.receiveShadow = false
  mesh.frustumCulled = false
  return mesh
}

/**
 * Free every grass GPU resource: instance buffers, geometry, material.
 * (Scene dispose also traverses the graph; explicit so Points-style
 * leaks can't hide here and tests can spy the calls.)
 */
export function disposeGrass(grass: THREE.InstancedMesh): void {
  grass.dispose()
  grass.geometry.dispose()
  const material = grass.material as THREE.Material | THREE.Material[]
  if (Array.isArray(material)) {
    for (const m of material) m.dispose()
  } else {
    material.dispose()
  }
}
