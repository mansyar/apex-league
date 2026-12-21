import * as THREE from "three"
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js"
import { RenderPass } from "three/addons/postprocessing/RenderPass.js"
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js"
import { type ArenaGrade, attachArenaGrade } from "./arena/grade"
import { createRanchGrass } from "./atmosphere/grass"
import { createGroundingBlob, createRanchGround } from "./atmosphere/ground"
import { createRanchPollen } from "./atmosphere/pollen"
import { createRanchSky } from "./atmosphere/sky"
import { RANCH_SKY } from "./environment"
import { BASE_FOV } from "./orbit-camera"
import { arenaFramingAdjust } from "./scene-logic"

/**
 * Ranch environment palette (golden hour, reskinned for the GLSL
 * living-ranch atmosphere). Amber light still pools at the horizon,
 * but the rig now harmonizes with the bold sky: a warmer, stronger
 * ember key sun, a violet-rose hemisphere sky tint, and an ember rim
 * from the far side to silhouette the creature. These tones are the
 * identity of the ranch look — retune them together, never one alone.
 * Creature materials are untouched: only how the rig lights them
 * changes, keeping vertex-color/AO identity and silhouette readable.
 */
const SKY_HORIZON = RANCH_SKY // dusk amber, pools at the horizon
export const RANCH_KEY_COLOR = 0xffbe6b // warm ember sun
export const RANCH_RIM_COLOR = 0xff8a52 // ember rim from the far side
export const RANCH_AMBIENT_COLOR = 0xa79cc8 // soft violet fill
export const RANCH_HEMI_SKY_COLOR = 0xd78fa3 // violet-rose sky bounce
export const RANCH_HEMI_GROUND_COLOR = 0x33473a // deep moss bounce
export const RANCH_AMBIENT_INTENSITY = 0.35
export const RANCH_HEMI_INTENSITY = 1.25
export const RANCH_SUN_INTENSITY = 2.4
export const RANCH_RIM_INTENSITY = 0.75
/** Ranch sun position — must keep matching the sky shader's sun (palette SUN_POSITION). */
export const RANCH_SUN_POSITION: readonly [number, number, number] = [4, 6, 2]

/** The lighting rig scene.ts cross-fades away when the arena takes over. */
export interface RanchLights {
  ambient: THREE.AmbientLight
  hemi: THREE.HemisphereLight
  sun: THREE.DirectionalLight
  rim: THREE.DirectionalLight
}

/** Everything `createScene` needs to own its render surface and set dressing. */
export interface RanchSetup {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  /** Bloom post pass, or null when the environment couldn't support it. */
  composer: EffectComposer | null
  /** Arena-only split-tone grade after bloom, or null when unavailable. */
  grade: ArenaGrade | null
  lights: RanchLights
  /** Ranch rig intensities captured at setup for the blend writes. */
  ranchRig: { ambient: number; hemi: number; sun: number; rim: number }
  /** The golden-hour sky dome (hidden when the arena blend kicks in). */
  sky: THREE.Mesh
  /** The mossy ranch ground disc (named "ranch-ground" for blend hides). */
  ground: THREE.Mesh
  /** Soft radial contact blob grounding the creature (scene-driven). */
  groundingBlob: THREE.Mesh
  /** Full-density instanced grass field framing the clearing. */
  grass: THREE.InstancedMesh
  /** Luminous pollen/dust motes drifting through the ranch air. */
  pollen: THREE.Points
}

/**
 * Bootstrap the shared render surface: renderer, golden-hour sky dome,
 * fog, camera, bloom post pass, the ranch lighting rig, shadows and the
 * mossy ground. Pure scene dressing — the creature, orbit input and
 * per-frame animation live with their callers.
 */
export function setupRanchScene(container: HTMLElement): RanchSetup {
  // No usable WebGL at boot (blocked, blacklisted driver, no GPU): name it
  // plainly. main.ts catches this and renders the failure plate (F7).
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true })
  } catch (cause) {
    throw new Error("WebGL unavailable", { cause })
  }
  renderer.setPixelRatio(window.devicePixelRatio)
  renderer.setSize(container.clientWidth, container.clientHeight)
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()

  // Golden-hour sky: the shared atmosphere dome (indigo zenith through
  // violet/rose to the ember horizon), replacing the flat color
  // background. The dome has no fog of its own — its haze band IS the
  // horizon color the ground fades into.
  const sky = createRanchSky()
  scene.add(sky)

  // Linear fog in the horizon tone: distant ground dissolves into the
  // sunset while the creature (always well inside the near plane) stays
  // crisp even at maximum zoom-out.
  scene.fog = new THREE.Fog(SKY_HORIZON, 16, 30)

  // F6 (responsive_foundation_20261013): narrow viewports widen the lens
  // on top of the base FOV (see orbit-camera's BASE_FOV / resize()).
  const camera = new THREE.PerspectiveCamera(
    BASE_FOV +
      arenaFramingAdjust(container.clientWidth / (container.clientHeight || 1))
        .fovAdd,
    container.clientWidth / (container.clientHeight || 1),
    0.1,
    100,
  )

  // -- Bloom post pass (FR7) --------------------------------------------------
  // Arena-only post processing: bright additive VFX (projectile glows,
  // hit flashes, bursts) bloom softly over the dark show floor. Built
  // defensively - a weak GPU or missing addon support degrades to the
  // plain renderer instead of breaking the game.
  let composer: EffectComposer | null = null
  try {
    composer = new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene, camera))
    composer.addPass(
      new UnrealBloomPass(
        new THREE.Vector2(container.clientWidth, container.clientHeight),
        0.32,
        0.4,
        0.72,
      ),
    )
    composer.setSize(container.clientWidth, container.clientHeight)
  } catch {
    composer = null
  }
  // Arena grade rides after bloom with its own safe fallback: a failed
  // grade build leaves the bloom composer (or plain renderer) untouched.
  const grade = composer ? attachArenaGrade(composer) : null

  // Lighting rig (reskinned): warmer/stronger ember key from the sun
  // side, ember rim from the far side to silhouette the creature. A
  // hemisphere ramp gives violet-rose light from the sky above and a
  // deep moss bounce from below — harmonizing the bold sky without
  // washing out vertex-color/AO readability.
  const lights: RanchLights = {
    ambient: new THREE.AmbientLight(
      RANCH_AMBIENT_COLOR,
      RANCH_AMBIENT_INTENSITY,
    ),
    hemi: new THREE.HemisphereLight(
      RANCH_HEMI_SKY_COLOR,
      RANCH_HEMI_GROUND_COLOR,
      RANCH_HEMI_INTENSITY,
    ),
    sun: new THREE.DirectionalLight(RANCH_KEY_COLOR, RANCH_SUN_INTENSITY),
    rim: new THREE.DirectionalLight(RANCH_RIM_COLOR, RANCH_RIM_INTENSITY),
  }
  lights.sun.position.set(...RANCH_SUN_POSITION)
  lights.rim.position.set(-5, 3, -4)
  scene.add(lights.ambient, lights.hemi, lights.sun, lights.rim)
  // Ranch rig intensities kept so the set can be cross-faded away when the
  // arena takes over (arena blend drives its own rig from zero).
  const ranchRig = {
    ambient: lights.ambient.intensity,
    hemi: lights.hemi.intensity,
    sun: lights.sun.intensity,
    rim: lights.rim.intensity,
  } as const

  // Real drop-in shadows: the creature's parts cast, the ground receives.
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  // Palettes are hand-tuned for a linear response; tone mapping stays off
  // explicitly so a three.js default flip can't silently retune the look.
  renderer.toneMapping = THREE.NoToneMapping
  lights.sun.castShadow = true
  lights.sun.shadow.mapSize.set(1024, 1024)
  lights.sun.shadow.camera.left = -9
  lights.sun.shadow.camera.right = 9
  lights.sun.shadow.camera.top = 9
  lights.sun.shadow.camera.bottom = -9
  lights.sun.shadow.camera.near = 1
  lights.sun.shadow.camera.far = 20

  // Mossy ground: the custom stylized lit disc (world-space moss and
  // terrain variation, rim tinted to the horizon) — as wide as the sky
  // dome, so the moss always runs to the horizon and meets the dome at
  // its equator. Fog takes over at distance. It belongs to the ranch
  // set: arena views dissolve the horizon into fog, not moss.
  const ground = createRanchGround()
  scene.add(ground)

  // Soft radial contact blob grounding the creature on the new ground;
  // scene.ts drives it per frame from the pet group's live pose.
  const groundingBlob = createGroundingBlob()
  scene.add(groundingBlob)

  // Full-density deterministic grass clusters framing the clearing —
  // ranch set only (arena blend hides it), wind driven by the shared
  // atmosphere clock from scene/frame.ts.
  const grass = createRanchGrass()
  scene.add(grass)

  // Full-density luminous pollen motes: ranch set only, drift/shimmer
  // driven by the same atmosphere clock (frozen under reduced motion).
  const pollen = createRanchPollen()
  scene.add(pollen)

  return {
    renderer,
    scene,
    camera,
    composer,
    grade,
    lights,
    ranchRig,
    sky,
    ground,
    groundingBlob,
    grass,
    pollen,
  }
}
