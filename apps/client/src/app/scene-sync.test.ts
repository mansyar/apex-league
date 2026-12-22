import { describe, expect, test } from "bun:test"
import {
  advanceDay,
  chooseStarter,
  createInitialState,
  type GameState,
  type SaveAdapter,
} from "@apex/sim"
import * as THREE from "three"
import type { CameraIntent } from "../orbit-camera"
import type { SceneHandle } from "../scene"
import { visualSeedOf } from "../staging-seed"
import { createGameStore } from "../store"
import { createSceneSync } from "./scene-sync"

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

/** A SceneHandle stub that only records the day latch (and nothing else). */
function fakeScene(): SceneHandle & { days: number[] } {
  const days: number[] = []
  return {
    days,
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
    setArenaCameraStyle() {},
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
