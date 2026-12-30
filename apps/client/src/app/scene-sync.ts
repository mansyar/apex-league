import {
  chooseStarter,
  createInitialState,
  getSpecies,
  nextArenaCamera,
  setArenaCamera,
} from "@apex/sim"
import type { SceneHandle } from "../scene"
import { visualSeedOf } from "../staging-seed"
import type { GameStore } from "../store"

/** Deterministic clearing seed for Draft Day starter previews so ranch props
 * stay calm across swaps and repeat visits hit the voxel LRU cache. */
export const STARTER_PREVIEW_SEED = 42

export interface SyncSceneOptions {
  /** Fires only when the latest creature mount resolves and is not superseded. */
  readonly onMounted?: () => void
}

/**
 * Scene sync (composition-root split): the reducers that keep the 3D ranch in
 * step with the saved game state, plus the saved camera preference. Moved out
 * of `main.ts` unchanged — the bodies are the originals; only the closed-over
 * module bindings became parameters.
 */
export interface SceneSync {
  /** Cheap scene reducers: pile visibility + mood idle. */
  sceneVisuals(): void
  /** Rebuild the mounted creature and its props from the current state.
   * Resolves when the latest sync has applied; stale sync work never
   * overwrites newer state (latest-wins token). */
  syncScene(options?: SyncSceneOptions): Promise<void>
  /** Mount a deterministic baby starter preview on the clearing without
   * mutating the store, or pass `null` to clear the preview. */
  previewStarter(speciesId: string | null): Promise<void>
  /** Push the saved camera style into the scene (boot and every change). */
  applyCameraStyle(): void
  /** Cycle spectator → cinematic → broadcast, persist, and apply live (FR4). */
  toggleArenaCamera(): void
}

export interface SceneSyncOptions {
  /** Fires false when a sync starts and true once the latest sync settles,
   * including the no-creature and swallowed-error paths. */
  readonly onReadyChange?: (ready: boolean) => void
  /** Reports whether an arena overlay is active so ranch mounts never force
   * the ranch creature visible mid-battle. */
  readonly isInArena?: () => boolean
}

export function createSceneSync(
  scene: SceneHandle,
  store: GameStore,
  options: SceneSyncOptions = {},
): SceneSync {
  /** Latest-wins token: an older sync's async continuation is ignored. */
  let syncToken = 0
  /** Active Draft Day starter preview species, if any. */
  let previewSpeciesId: string | null = null
  const reportReady = (ready: boolean): void => {
    options.onReadyChange?.(ready)
  }
  /** Cheap scene reducers: pile visibility + mood idle. Fired after any
   * sim mutation — the scene no-ops internally when nothing changed. */
  const sceneVisuals = (): void => {
    // The ranch frame's night-settle retire reads the sim day (the
    // morning-after's day tint must not outlive its day — FR-3), and a day
    // 0 default could never retire. Push the day down on every visuals
    // pass: every day mover (advanceDay) lands here, right after its
    // commit, before the next frame runs.
    scene.setRanchDay(store.get().day)
    const creature = store.get().creature
    if (!creature) return
    scene.setFedToday(creature.fedToday)
    scene.updateConditions(creature.conditions)
  }

  /** Sequence the dressing scatter after the creature mount so the ranch
   * composes around the actual rig; a superseding sync owns the later
   * scatter and an older completion simply stops. */
  const mountWithProps = (
    token: number,
    archetypeId: string,
    visualSeed: number,
    stage: "baby" | "juvenile" | "champion",
    branch: string | null,
    propsSeed: number,
    showCreature: boolean,
    onMounted?: () => void,
  ): Promise<void> => {
    const creatureWork = scene.setCreature(
      archetypeId,
      visualSeed,
      stage,
      branch,
    )
    sceneVisuals()
    return creatureWork.then(
      () => {
        if (token !== syncToken) return
        if (showCreature && !options.isInArena?.()) {
          scene.setRanchCreatureVisible(true)
        }
        onMounted?.()
        return scene.setProps(propsSeed).then(
          () => {
            if (token === syncToken) reportReady(true)
          },
          () => {
            if (token === syncToken) reportReady(true)
          },
        )
      },
      () => {
        if (token === syncToken) reportReady(true)
      },
    )
  }

  const previewStarter = (speciesId: string | null): Promise<void> => {
    if (speciesId === null) {
      previewSpeciesId = null
      if (!store.get().creature) {
        syncToken += 1
        scene.setRanchCreatureVisible(false)
        reportReady(true)
      }
      return Promise.resolve()
    }
    if (store.get().creature) return Promise.resolve()
    const species = getSpecies(speciesId)
    if (!species?.available) return Promise.resolve()
    const preview = chooseStarter(
      createInitialState(),
      speciesId,
      STARTER_PREVIEW_SEED,
    ).creature
    if (!preview) return Promise.resolve()
    const visualSeed = visualSeedOf(preview.stats, "baby", null)
    const token = ++syncToken
    previewSpeciesId = speciesId
    reportReady(false)
    return mountWithProps(
      token,
      species.archetypeId,
      visualSeed,
      "baby",
      null,
      STARTER_PREVIEW_SEED,
      true,
    )
  }

  const syncScene = (syncOptions?: SyncSceneOptions): Promise<void> => {
    const creature = store.get().creature
    if (!creature) {
      if (previewSpeciesId !== null) return Promise.resolve()
      syncToken += 1
      reportReady(false)
      reportReady(true)
      return Promise.resolve()
    }
    const hadPreview = previewSpeciesId !== null
    previewSpeciesId = null
    const token = ++syncToken
    reportReady(false)
    // Visual DNA seed: derived from the creature's rolled base so the look
    // is stable across sessions and days, yet varies per partner. Training
    // gains ride the `trained` counters and never touch the seed; the stage
    // offset cancels evolution's stat boost so the individual stays the one
    // rolled at creation — only its stage presentation changes.
    const visualSeed = visualSeedOf(
      creature.stats,
      creature.stage,
      creature.branch,
    )
    return mountWithProps(
      token,
      getSpecies(creature.speciesId)?.archetypeId ?? "draconic",
      visualSeed,
      creature.stage,
      creature.branch,
      visualSeed,
      hadPreview,
      syncOptions?.onMounted,
    )
  }

  // The camera style is a saved preference (v9, three modes in v27); reduced
  // motion keeps Spectator fixed wide and pins non-Spectator modes to tracked
  // broadcast action.
  const applyCameraStyle = (): void => {
    scene.setArenaCameraStyle(store.get().settings.arenaCamera)
  }

  /** Cycle the saved camera preference and apply it live (FR4). */
  const toggleArenaCamera = (): void => {
    const current = store.get()
    store.commit(
      setArenaCamera(current, nextArenaCamera(current.settings.arenaCamera)),
    )
    applyCameraStyle()
  }

  return {
    sceneVisuals,
    syncScene,
    previewStarter,
    applyCameraStyle,
    toggleArenaCamera,
  }
}
