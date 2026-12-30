import { describe, expect, test } from "bun:test"
import {
  type ArenaCameraMode,
  advanceDay,
  chooseStarter,
  createInitialState,
  type GameState,
  loadGame,
  type SaveAdapter,
} from "@apex/sim"
import * as THREE from "three"
import type { CameraIntent } from "../orbit-camera"
import type { SceneHandle } from "../scene"
import { visualSeedOf } from "../staging-seed"
import { createGameStore } from "../store"
import { createSceneSync, STARTER_PREVIEW_SEED } from "./scene-sync"

test("reports readiness false while syncing and true only when the latest sync settles", async () => {
  const store = createGameStore(startState(), fakeAdapter(), { now: () => 0 })
  const base = fakeScene()
  const creatureWaiters: Array<() => void> = []
  const propWaiters: Array<() => void> = []
  const scene: SceneHandle = {
    ...base,
    setCreature() {
      return new Promise<void>((resolve) => {
        creatureWaiters.push(resolve)
      })
    },
    setProps() {
      return new Promise<void>((resolve) => {
        propWaiters.push(resolve)
      })
    },
  }
  const ready: boolean[] = []
  const sync = createSceneSync(scene, store, {
    onReadyChange: (value) => ready.push(value),
  })
  const first = sync.syncScene()
  expect(ready).toEqual([false])
  const second = sync.syncScene()
  expect(ready).toEqual([false, false])

  resolveWaiter(creatureWaiters, 0)
  await first
  expect(ready).toEqual([false, false])

  resolveWaiter(creatureWaiters, 1)
  await flushMicrotasks()
  expect(ready).toEqual([false, false])

  resolveWaiter(propWaiters, 0)
  await second
  expect(ready).toEqual([false, false, true])
})

test("reports ready on the no-creature path and swallowed mount failures", async () => {
  const emptyStore = createGameStore(createInitialState(), fakeAdapter(), {
    now: () => 0,
  })
  const emptyReady: boolean[] = []
  const emptySync = createSceneSync(fakeScene(), emptyStore, {
    onReadyChange: (value) => emptyReady.push(value),
  })
  await emptySync.syncScene()
  expect(emptyReady).toEqual([false, true])

  const store = createGameStore(startState(), fakeAdapter(), { now: () => 0 })
  const failingScene: SceneHandle = {
    ...fakeScene(),
    setCreature() {
      return Promise.reject(new Error("mount failed"))
    },
  }
  const failedReady: boolean[] = []
  const failingSync = createSceneSync(failingScene, store, {
    onReadyChange: (value) => failedReady.push(value),
  })
  await failingSync.syncScene()
  expect(failedReady).toEqual([false, true])
})

/**
 * The scene sync's morning-after day push (postcup_morning_after carry-over):
 * the ranch frame's night-settle retire reads the sim day it is handed, and
 * the sync is the only app seam that runs on every day mover — these tests
 * pin the push so the tint cannot silently outlive its day (FR-3).
 */

function fakeAdapter(): SaveAdapter {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (_key, value) => {
      map.set(_key, value)
    },
    removeItem: (key) => {
      map.delete(key)
    },
  }
}

function startState(): GameState {
  return chooseStarter(createInitialState(), "fire_drake", 42)
}

/** A SceneHandle stub that records the day latch and applied camera styles. */
function fakeScene(): SceneHandle & {
  days: number[]
  cameraStyles: ArenaCameraMode[]
} {
  const days: number[] = []
  const cameraStyles: ArenaCameraMode[] = []
  return {
    days,
    cameraStyles,
    sceneRoot: new THREE.Scene(),
    setCameraMode() {},
    setRanchBlend() {},
    setPaused() {},
    dispose() {},
    setCreature() {
      return Promise.resolve()
    },
    updateConditions() {},
    setProps() {
      return Promise.resolve()
    },
    setFedToday() {
      return Promise.resolve()
    },
    shake() {},
    setArenaCameraStyle(style) {
      cameraStyles.push(style)
    },
    applyDirectorIntent(_intent: CameraIntent) {},
    setMotionReduced() {},
    setRanchCreatureVisible() {},
    startFeedCeremony() {},
    startRestCeremony() {},
    startTreatCeremony() {},
    startPlayCeremony() {},
    startEvolutionCeremony() {},
    startMorningAfterCeremony() {},
    setRanchDay(day) {
      days.push(day)
    },
  }
}

describe("sceneVisuals' morning-after day push", () => {
  test("the sim day rides every visuals pass, creature or not", () => {
    const store = createGameStore(createInitialState(), fakeAdapter(), {
      now: () => 0,
    })
    const scene = fakeScene()
    const sync = createSceneSync(scene, store)
    sync.sceneVisuals()
    expect(scene.days).toEqual([store.get().day])
  })

  test("a day advance reaches the frame before the next render", () => {
    const store = createGameStore(startState(), fakeAdapter(), { now: () => 0 })
    const scene = fakeScene()
    const sync = createSceneSync(scene, store)
    sync.sceneVisuals()
    const next = advanceDay(store.get())
    store.commit(next)
    sync.sceneVisuals()
    expect(scene.days.at(-1)).toBe(next.day)
    expect(scene.days.length).toBe(2)
  })
})

function resolveWaiter(waiters: Array<() => void>, index: number): void {
  const resolve = waiters[index]
  if (!resolve) throw new Error(`no pending waiter at ${index}`)
  resolve()
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe("scene sync async sequencing (FR-2, FR-3, NFR-2)", () => {
  test("a superseded sync completion never issues the stale prop scatter", async () => {
    const store = createGameStore(startState(), fakeAdapter(), {
      now: () => 0,
    })
    const base = fakeScene()
    const propsSeeds: number[] = []
    const creatureWaiters: Array<() => void> = []
    const propWaiters: Array<() => void> = []
    const scene: SceneHandle = {
      ...base,
      setCreature() {
        return new Promise<void>((resolve) => {
          creatureWaiters.push(resolve)
        })
      },
      setProps(seed) {
        propsSeeds.push(seed)
        return new Promise<void>((resolve) => {
          propWaiters.push(resolve)
        })
      },
    }
    const sync = createSceneSync(scene, store)

    const first = sync.syncScene()
    expect(creatureWaiters.length).toBe(1)
    const next = chooseStarter(createInitialState(), "fire_drake", 77)
    store.commit(next)
    const second = sync.syncScene()
    expect(creatureWaiters.length).toBe(2)

    // The stale creature mount completes first: it must not scatter props.
    resolveWaiter(creatureWaiters, 0)
    await first
    expect(propsSeeds).toEqual([])

    // The latest creature mount completes: it scatters the latest seed once.
    resolveWaiter(creatureWaiters, 1)
    await flushMicrotasks()
    expect(propsSeeds.length).toBe(1)
    const creature = next.creature
    if (!creature) throw new Error("expected a starter creature")
    expect(propsSeeds[0]).toBe(
      visualSeedOf(creature.stats, creature.stage, creature.branch),
    )
    resolveWaiter(propWaiters, 0)
    await second
    expect(propsSeeds.length).toBe(1)
  })
})

describe("arena camera scene sync (FR-3, FR-4, AC-3, AC-4)", () => {
  test("cycles every mode, applies each live and persists each choice", () => {
    const adapter = fakeAdapter()
    const store = createGameStore(startState(), adapter, { now: () => 0 })
    const scene = fakeScene()
    const sync = createSceneSync(scene, store)

    sync.applyCameraStyle()
    expect(scene.cameraStyles).toEqual(["spectator"])

    const transitions: ArenaCameraMode[] = [
      "cinematic",
      "broadcast",
      "spectator",
    ]
    for (const mode of transitions) {
      sync.toggleArenaCamera()
      expect(store.get().settings.arenaCamera).toBe(mode)
      expect(scene.cameraStyles.at(-1)).toBe(mode)
      expect(loadGame(adapter)?.settings.arenaCamera).toBe(mode)
    }
    expect(scene.cameraStyles).toEqual([
      "spectator",
      "cinematic",
      "broadcast",
      "spectator",
    ])
  })

  test("rapid cycling applies every transition but persists the final mode", () => {
    const adapter = fakeAdapter()
    const store = createGameStore(startState(), adapter, { now: () => 0 })
    const scene = fakeScene()
    const sync = createSceneSync(scene, store)
    for (let press = 0; press < 4; press++) sync.toggleArenaCamera()
    expect(scene.cameraStyles).toEqual([
      "cinematic",
      "broadcast",
      "spectator",
      "cinematic",
    ])
    expect(store.get().settings.arenaCamera).toBe("cinematic")
    expect(loadGame(adapter)?.settings.arenaCamera).toBe("cinematic")
  })

  test("a reload applies the persisted camera mode to the live scene", () => {
    const adapter = fakeAdapter()
    const firstStore = createGameStore(startState(), adapter, { now: () => 0 })
    const firstSync = createSceneSync(fakeScene(), firstStore)
    firstSync.toggleArenaCamera()
    firstSync.toggleArenaCamera()
    expect(firstStore.get().settings.arenaCamera).toBe("broadcast")

    const reloaded = loadGame(adapter)
    expect(reloaded).not.toBeNull()
    if (!reloaded) return
    const scene = fakeScene()
    const store = createGameStore(reloaded, adapter, { now: () => 0 })
    const sync = createSceneSync(scene, store)
    sync.applyCameraStyle()
    expect(scene.cameraStyles).toEqual(["broadcast"])
    expect(store.get().settings.arenaCamera).toBe("broadcast")
  })

  test("applyCameraStyle pushes each saved mode on boot", () => {
    for (const mode of ["spectator", "cinematic", "broadcast"] as const) {
      const store = createGameStore(startState(), fakeAdapter(), {
        now: () => 0,
      })
      // Seed via a commit so the persisted-mode path is exercised.
      store.commit({
        ...store.get(),
        settings: { ...store.get().settings, arenaCamera: mode },
      })
      const scene = fakeScene()
      const sync = createSceneSync(scene, store)
      sync.applyCameraStyle()
      expect(scene.cameraStyles).toEqual([mode])
    }
  })
})

describe("starter clearing preview (Draft Day FR-2, AC-2)", () => {
  function recordingScene() {
    const creatures: Array<{
      archetypeId: string
      seed: number
      stage: string
      branch: string | null
    }> = []
    const propsSeeds: number[] = []
    const visibility: boolean[] = []
    const scene: SceneHandle = {
      ...fakeScene(),
      setCreature(archetypeId, seed, stage = "baby", branch = null) {
        creatures.push({ archetypeId, seed, stage, branch })
        return Promise.resolve()
      },
      setProps(seed) {
        propsSeeds.push(seed)
        return Promise.resolve()
      },
      setRanchCreatureVisible(visible) {
        visibility.push(visible)
      },
    }
    return { scene, creatures, propsSeeds, visibility }
  }

  test("mounts deterministic baby starter preview and scatters STARTER_PREVIEW_SEED without mutating store", async () => {
    const store = createGameStore(createInitialState(), fakeAdapter(), {
      now: () => 0,
    })
    const { scene, creatures, propsSeeds, visibility } = recordingScene()
    const ready: boolean[] = []
    const sync = createSceneSync(scene, store, {
      onReadyChange: (value) => ready.push(value),
    })

    await sync.previewStarter("fire_drake")
    await sync.previewStarter("fire_drake")

    expect(store.get().creature).toBeNull()
    expect(creatures.length).toBe(2)
    expect(creatures[0]).toEqual(creatures[1])
    expect(creatures[0]?.stage).toBe("baby")
    expect(creatures[0]?.branch).toBeNull()
    expect(creatures[0]?.archetypeId).toBe("draconic")
    const expected = chooseStarter(
      createInitialState(),
      "fire_drake",
      STARTER_PREVIEW_SEED,
    ).creature
    if (!expected) throw new Error("expected preview creature")
    expect(creatures[0]?.seed).toBe(visualSeedOf(expected.stats, "baby", null))
    expect(propsSeeds).toEqual([STARTER_PREVIEW_SEED, STARTER_PREVIEW_SEED])
    expect(visibility).toEqual([true, true])
    expect(ready).toEqual([false, true, false, true])

    // A no-creature syncScene while preview is active preserves the preview.
    await sync.syncScene()
    expect(visibility).toEqual([true, true])
    expect(ready).toEqual([false, true, false, true])
  })

  test("rapid switching drops stale async completions and skips superseded prop scatters", async () => {
    const store = createGameStore(createInitialState(), fakeAdapter(), {
      now: () => 0,
    })
    const creatureWaiters: Array<() => void> = []
    const propsSeeds: number[] = []
    const visibility: boolean[] = []
    const ready: boolean[] = []
    const scene: SceneHandle = {
      ...fakeScene(),
      setCreature() {
        return new Promise<void>((resolve) => {
          creatureWaiters.push(resolve)
        })
      },
      setProps(seed) {
        propsSeeds.push(seed)
        return Promise.resolve()
      },
      setRanchCreatureVisible(visible) {
        visibility.push(visible)
      },
    }
    const sync = createSceneSync(scene, store, {
      onReadyChange: (value) => ready.push(value),
    })

    const first = sync.previewStarter("fire_drake")
    const second = sync.previewStarter("plant_ox")
    const third = sync.previewStarter("water_axolotl")

    resolveWaiter(creatureWaiters, 0)
    await first
    resolveWaiter(creatureWaiters, 1)
    await second
    expect(propsSeeds).toEqual([])
    expect(visibility).toEqual([])
    expect(ready).toEqual([false, false, false])

    resolveWaiter(creatureWaiters, 2)
    await third
    expect(propsSeeds).toEqual([STARTER_PREVIEW_SEED])
    expect(visibility).toEqual([true])
    expect(ready).toEqual([false, false, false, true])
  })

  test("previewStarter(null) cancels in-flight preview and hides only when no real creature exists", async () => {
    const store = createGameStore(createInitialState(), fakeAdapter(), {
      now: () => 0,
    })
    const creatureWaiters: Array<() => void> = []
    const propsSeeds: number[] = []
    const visibility: boolean[] = []
    const ready: boolean[] = []
    const scene: SceneHandle = {
      ...fakeScene(),
      setCreature() {
        return new Promise<void>((resolve) => {
          creatureWaiters.push(resolve)
        })
      },
      setProps(seed) {
        propsSeeds.push(seed)
        return Promise.resolve()
      },
      setRanchCreatureVisible(visible) {
        visibility.push(visible)
      },
    }
    const sync = createSceneSync(scene, store, {
      onReadyChange: (value) => ready.push(value),
    })

    const pending = sync.previewStarter("fire_drake")
    await sync.previewStarter(null)
    resolveWaiter(creatureWaiters, 0)
    await pending

    expect(propsSeeds).toEqual([])
    expect(visibility).toEqual([false])
    expect(ready).toEqual([false, true])

    // Once a real creature exists, previewStarter(null) must not hide it.
    store.commit(chooseStarter(createInitialState(), "fire_drake", 99))
    await sync.previewStarter(null)
    expect(visibility).toEqual([false])
  })

  test("syncScene after chooseStarter or cloud adoption cancels preview and restores visibility", async () => {
    const store = createGameStore(createInitialState(), fakeAdapter(), {
      now: () => 0,
    })
    const creatureWaiters: Array<() => void> = []
    const propsSeeds: number[] = []
    const visibility: boolean[] = []
    const scene: SceneHandle = {
      ...fakeScene(),
      setCreature() {
        return new Promise<void>((resolve) => {
          creatureWaiters.push(resolve)
        })
      },
      setProps(seed) {
        propsSeeds.push(seed)
        return Promise.resolve()
      },
      setRanchCreatureVisible(visible) {
        visibility.push(visible)
      },
    }
    const sync = createSceneSync(scene, store)

    const preview = sync.previewStarter("fire_drake")
    const adopted = chooseStarter(createInitialState(), "water_axolotl", 123)
    store.replaceState(adopted, null)
    const synced = sync.syncScene()

    resolveWaiter(creatureWaiters, 0)
    await preview
    expect(propsSeeds).toEqual([])

    resolveWaiter(creatureWaiters, 1)
    await synced
    const creature = adopted.creature
    if (!creature) throw new Error("expected adopted creature")
    const expectedSeed = visualSeedOf(
      creature.stats,
      creature.stage,
      creature.branch,
    )
    expect(propsSeeds).toEqual([expectedSeed])
    expect(visibility).toEqual([true])
  })

  test("previewStarter is a no-op when a real creature exists or species is unknown/unavailable", async () => {
    const emptyStore = createGameStore(createInitialState(), fakeAdapter(), {
      now: () => 0,
    })
    const emptyRec = recordingScene()
    const emptySync = createSceneSync(emptyRec.scene, emptyStore)
    await emptySync.previewStarter("does_not_exist")
    expect(emptyRec.creatures).toEqual([])
    expect(emptyRec.propsSeeds).toEqual([])

    const store = createGameStore(startState(), fakeAdapter(), { now: () => 0 })
    const rec = recordingScene()
    const sync = createSceneSync(rec.scene, store)
    await sync.previewStarter("fire_drake")
    expect(rec.creatures).toEqual([])
    expect(rec.propsSeeds).toEqual([])
  })

  test("syncScene without active preview does not force ranch creature visible", async () => {
    const store = createGameStore(startState(), fakeAdapter(), { now: () => 0 })
    const rec = recordingScene()
    const sync = createSceneSync(rec.scene, store)
    await sync.syncScene()
    expect(rec.visibility).toEqual([])
  })

  test("syncScene replacing an active preview reveals creature only outside arena", async () => {
    let inArena = false
    const store = createGameStore(createInitialState(), fakeAdapter(), {
      now: () => 0,
    })
    const rec = recordingScene()
    const sync = createSceneSync(rec.scene, store, {
      isInArena: () => inArena,
    })

    // Preview while outside arena, then enter arena before confirming sync.
    await sync.previewStarter("fire_drake")
    expect(rec.visibility).toEqual([true])
    inArena = true
    store.commit(chooseStarter(createInitialState(), "water_axolotl", 55))
    await sync.syncScene()
    expect(rec.visibility).toEqual([true])

    // Outside arena, replacing an active preview reveals the creature.
    const outsideStore = createGameStore(createInitialState(), fakeAdapter(), {
      now: () => 0,
    })
    const outsideRec = recordingScene()
    const outsideSync = createSceneSync(outsideRec.scene, outsideStore, {
      isInArena: () => false,
    })
    await outsideSync.previewStarter("fire_drake")
    outsideStore.commit(
      chooseStarter(createInitialState(), "water_axolotl", 56),
    )
    await outsideSync.syncScene()
    expect(outsideRec.visibility).toEqual([true, true])
  })

  test("syncScene({ onMounted }) fires only when latest creature mount resolves", async () => {
    const store = createGameStore(startState(), fakeAdapter(), { now: () => 0 })
    const creatureWaiters: Array<{
      resolve: () => void
      reject: (err: Error) => void
    }> = []
    const scene: SceneHandle = {
      ...fakeScene(),
      setCreature() {
        return new Promise<void>((resolve, reject) => {
          creatureWaiters.push({ resolve, reject })
        })
      },
    }
    const sync = createSceneSync(scene, store)
    let calls = 0

    // Winning mount fires onMounted once.
    const first = sync.syncScene({ onMounted: () => calls++ })
    expect(calls).toBe(0)
    creatureWaiters[0]?.resolve()
    await first
    expect(calls).toBe(1)

    // Superseded by newer syncScene: stale callback never fires.
    let staleCalls = 0
    let freshCalls = 0
    const superseded = sync.syncScene({ onMounted: () => staleCalls++ })
    const fresh = sync.syncScene({ onMounted: () => freshCalls++ })
    creatureWaiters[1]?.resolve()
    await superseded
    expect(staleCalls).toBe(0)
    creatureWaiters[2]?.resolve()
    await fresh
    expect(staleCalls).toBe(0)
    expect(freshCalls).toBe(1)

    // Rejected mount never fires onMounted.
    let rejectedCalls = 0
    const rejected = sync.syncScene({ onMounted: () => rejectedCalls++ })
    creatureWaiters[3]?.reject(new Error("boom"))
    await rejected
    expect(rejectedCalls).toBe(0)

    // Superseded by previewStarter (on no-creature store): stale callback never fires.
    const emptyStore = createGameStore(createInitialState(), fakeAdapter(), {
      now: () => 0,
    })
    const previewWaiters: Array<() => void> = []
    const previewScene: SceneHandle = {
      ...fakeScene(),
      setCreature() {
        return new Promise<void>((resolve) => {
          previewWaiters.push(resolve)
        })
      },
    }
    const previewSync = createSceneSync(previewScene, emptyStore)
    emptyStore.commit(chooseStarter(createInitialState(), "fire_drake", 88))
    let previewStaleCalls = 0
    const pendingSync = previewSync.syncScene({
      onMounted: () => previewStaleCalls++,
    })
    emptyStore.replaceState(createInitialState(), null)
    const pendingPreview = previewSync.previewStarter("plant_ox")
    previewWaiters[0]?.()
    await pendingSync
    previewWaiters[1]?.()
    await pendingPreview
    expect(previewStaleCalls).toBe(0)
  })
})
