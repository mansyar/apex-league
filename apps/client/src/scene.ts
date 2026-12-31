import { type Group, Vector3 } from "three"
import { AtmosphereController } from "./atmosphere/controller"
import { disposeGrass, isGrassVisibleForBlend } from "./atmosphere/grass"
import {
  applyGrounding,
  computeGroundingInto,
  type GroundingPlacementScratch,
  measureBaseFootprintRadius,
  RANCH_BLEND_HIDE_THRESHOLD,
} from "./atmosphere/ground"
import { disposePollen, isPollenVisibleForBlend } from "./atmosphere/pollen"
import { resolveMotionPref } from "./motion"
import {
  type ArenaStyle,
  type CameraIntent,
  createOrbitCamera,
} from "./orbit-camera"
import { createRanchMotion } from "./ranch/motion"
import { createRanchDressing, PILE_POS } from "./scene/dressing"
import { createSceneFrame } from "./scene/frame"
import { createPetGesture } from "./scene/pet"
import type { ArenaFrameSink, SceneHandle, SceneHooks } from "./scene/types"
import { setupRanchScene } from "./scene-setup"
import { disposeObject3D } from "./scene-utils"

export type { SceneHandle, SceneHooks } from "./scene/types"

/**
 * Bootstrap the 3D scene: camera, lights, ground, and the owned creature
 * performing condition-driven procedural idles via the part-hierarchy rig.
 *
 * This file is the composition root (20261020-client-decomposition): the
 * render surface and lighting rig live in `scene-setup.ts`, the seeded
 * dressing in `scene/dressing.ts`, the ambient pet gesture in `scene/pet.ts`
 * and the frame loop in `scene/frame.ts`; `scene/types.ts` owns the exported
 * handle contract.
 */
export function createScene(
  container: HTMLElement,
  hooks: SceneHooks = {},
): SceneHandle {
  const setup = setupRanchScene(container)
  const {
    renderer,
    scene,
    camera,
    lights,
    ranchRig,
    sky,
    ground,
    groundingBlob,
    grass,
    pollen,
  } = setup
  // Mutable because the tick's context-loss fallback can drop the
  // composer mid-session (degrades to the plain renderer).
  const composer = { current: setup.composer }
  // Arena-only grade pass; disposed/dropped together with the composer.
  const grade = { current: setup.grade }

  // The shared atmosphere clock: deterministic accumulated time driving
  // the ranch sky, grass wind, and pollen drift. Ground detail is static
  // (a pure function of world XZ, no time uniform).
  const atmosphere = new AtmosphereController()

  // Drag-to-orbit camera around the creature, so the idles can be
  // inspected from any angle — and a broadcast pit member while a fight
  // plays (fixed framing, cinematic director, punch shake). All camera
  // state lives in the orbit-camera module.
  const cameraRig = createOrbitCamera(camera, renderer.domElement)

  // Honor reduced motion: keep the gentle breath, drop the bounce.
  /** Save v5 pref wins when set; null defers to the OS media query. */
  let motionReduced: boolean | null = null
  /**
   * Live effective motion flag — re-derived by setMotionReduced. The idle
   * machines capture it at creation and are rebuilt on a flip, so every
   * consumer reads a current value.
   */
  let reducedMotion = resolveMotionPref(motionReduced)

  const disposeGroup = (group: Group): void => {
    disposeObject3D(group)
    scene.remove(group)
  }

  // Grounding blob state: the ranch blend gates visibility (same rule
  // as the ground disc), and the footprint is measured ONCE per rig
  // (normalized to unit holder scale), then scaled by the live holder
  // scale each frame — evolution growth tracks with no per-frame Box3.
  let ranchBlendValue = 1
  let blobSource: Group | null = null
  let blobBaseFootprint = 0
  // Single preallocated placement scratch: updateGroundingBlob runs
  // per frame and must allocate zero objects.
  const groundingScratch: GroundingPlacementScratch = {
    x: 0,
    z: 0,
    y: 0,
    scale: 0,
    radius: 0,
    visible: false,
  }

  function updateGroundingBlob(x?: number, z?: number): void {
    const group = motion.group
    if (!group) {
      groundingBlob.visible = false
      return
    }
    if (group !== blobSource) {
      blobSource = group
      blobBaseFootprint = measureBaseFootprintRadius(group)
    }
    const holderScale =
      Number.isFinite(group.scale.x) && group.scale.x > 0 ? group.scale.x : 1
    // group.visible folds into the blend: a hidden group passes blend 0,
    // which the threshold rule turns into visible=false — identical to
    // AND-ing visibility after the fact.
    computeGroundingInto(
      groundingScratch,
      x ?? group.position.x,
      z ?? group.position.z,
      blobBaseFootprint * holderScale,
      group.visible ? ranchBlendValue : 0,
    )
    applyGrounding(groundingBlob, groundingScratch)
  }

  // The creature's whole performing life — mood idles, the feed ceremony,
  // wandering, evolution, wind sway — lives in the ranch-motion module;
  // the scene wires it into the frame loop and the HUD-facing handle.
  // onCreatureMoved fires per ranch frame after the pose is laid, so it
  // is the blob's per-frame drive (exact XZ + live holder scale).
  const motion = createRanchMotion({
    scene,
    disposeGroup,
    pileX: PILE_POS.x,
    pileZ: PILE_POS.z,
    onCreatureMoved: (away, x, z, dt) => {
      cameraRig.track(away, x, z, dt)
      updateGroundingBlob(x, z)
    },
  })

  // A tap on the creature pets it (ranch_rituals_20261018 FR6).
  const pet = createPetGesture({
    canvas: renderer.domElement,
    camera,
    mode: () => cameraRig.mode(),
    group: () => motion.group,
    startPet: () => motion.startPet(),
    onPet: hooks.onPet,
  })

  // The seeded scenery ring and the food-pile landmark.
  const dressing = createRanchDressing({ scene, motion, disposeGroup })

  // Attached by main.ts once the arena is built; driven from the frame tick.
  let arenaSink: ArenaFrameSink | null = null

  // The clamped frame clock, hidden-tab pause and resize wiring.
  const frame = createSceneFrame({
    container,
    renderer,
    scene,
    camera,
    composer,
    grade,
    motion,
    cameraRig,
    reducedMotion: () => reducedMotion,
    atmosphere,
    sky,
    grass,
    pollen,
    arena: () => arenaSink,
    onGraphics: hooks.onGraphics,
  })

  // Single preallocated vector for world-to-NDC telemetry projection.
  const projectScratch = new Vector3()

  const handle: SceneHandle = {
    sceneRoot: scene,
    attachArena(arena) {
      arenaSink = arena
    },
    setCameraMode: (mode) => cameraRig.setMode(mode),
    cameraPosition: () => camera.position,
    projectWorld(point) {
      if (
        !Number.isFinite(point.x) ||
        !Number.isFinite(point.y) ||
        !Number.isFinite(point.z)
      ) {
        return null
      }
      projectScratch.set(point.x, point.y, point.z).project(camera)
      return { x: projectScratch.x, y: projectScratch.y, z: projectScratch.z }
    },
    shake: (strength) => cameraRig.shake(strength),
    /** Choose the arena camera style (FR6). */
    setArenaCameraStyle(style: ArenaStyle) {
      cameraRig.setArenaStyle(style)
    },
    /** Feed the director's latest shot; stale intents settle to broadcast. */
    applyDirectorIntent(intent: CameraIntent) {
      cameraRig.applyDirectorIntent(intent)
    },
    setMotionReduced(v) {
      motionReduced = v
      const next = resolveMotionPref(motionReduced)
      if (next === reducedMotion) return
      reducedMotion = next
      cameraRig.resetShake()
      // The idle machines captured the previous flag at creation; rebuild
      // them so the new motion mode applies immediately (the wanderer
      // pauses its rhythm, the walk restarts from home — an accessibility
      // flip legitimately resets ornamental motion).
      motion.setReducedMotion(next)
    },
    /** Cross-fade the ranch "set" (rig, sunset dome, ground, scenery). */
    setRanchBlend(k) {
      const blend = Math.min(1, Math.max(0, k))
      ranchBlendValue = blend
      lights.ambient.intensity = ranchRig.ambient * blend
      lights.hemi.intensity = ranchRig.hemi * blend
      lights.sun.intensity = ranchRig.sun * blend
      lights.rim.intensity = ranchRig.rim * blend
      sky.visible = blend > RANCH_BLEND_HIDE_THRESHOLD
      ground.visible = blend > RANCH_BLEND_HIDE_THRESHOLD
      grass.visible = isGrassVisibleForBlend(blend)
      pollen.visible = isPollenVisibleForBlend(blend)
      // Same hide rule as the ground (computeGrounding): no blob in arena.
      updateGroundingBlob()
      atmosphere.setBlend(blend)
      dressing.setBlend(blend)
      // Grade activates/fades inversely with ranch blend (arena-only).
      grade.current?.setBlend(1 - blend)
    },
    setPaused(next) {
      frame.setPaused(next)
    },
    dispose() {
      arenaSink = null
      motion.dispose()
      dressing.dispose()
      frame.dispose()
      pet.dispose()
      cameraRig.dispose()
      // Grass instance buffers need their explicit dispose (the scene
      // traversal below frees its geometry/material too — double-free
      // of three.js resources is a harmless no-op event).
      disposeGrass(grass)
      // Points are not Meshes: the traversal below misses pollen, so
      // free its geometry/material explicitly.
      disposePollen(pollen)
      // Free every geometry/material on the scene to avoid GPU leaks when
      // scenes are swapped (ranch <-> arena later).
      disposeObject3D(scene)
      renderer.dispose()
      renderer.domElement.remove()
    },
    setCreature(archetypeId, seed, stage = "baby", branch = null) {
      const pending = motion.rebuild(archetypeId, seed, stage, branch)
      // A plain rebuild cancels an in-flight evolution ceremony (the new
      // rig already reflects the caller's intent); the ceremony's own
      // swap calls rebuild directly, so it survives.
      motion.clearEvolution()
      // Re-measure/place the grounding blob for the freshly mounted rig
      // (the per-frame drive also catches it, this just avoids a stale
      // first frame after a swap).
      void pending.then(() => updateGroundingBlob())
      return pending
    },
    startEvolutionCeremony(
      archetypeId,
      seed,
      targetStage,
      onDone,
      branch,
      kind,
    ) {
      motion.startEvolution(
        archetypeId,
        seed,
        targetStage,
        onDone,
        branch,
        kind,
      )
    },
    startMorningAfterCeremony(derivation) {
      motion.startMorningAfter(derivation)
    },
    setRanchDay(day) {
      motion.setRanchDay(day)
    },
    setProps(visualSeed) {
      return dressing.setProps(visualSeed)
    },
    setFedToday(fedToday) {
      return dressing.setFedToday(fedToday)
    },
    updateConditions(conditions) {
      motion.updateConditions(conditions)
    },
    startFeedCeremony() {
      motion.startFeed()
    },
    startRestCeremony() {
      motion.startRest()
    },
    startTreatCeremony() {
      motion.startTreat()
    },
    startPlayCeremony() {
      motion.startPlay()
    },
    setRanchCreatureVisible(visible) {
      if (motion.group) motion.group.visible = visible
      // The blob grounds the creature — never float it alone in arena.
      updateGroundingBlob()
    },
  }

  return handle
}
