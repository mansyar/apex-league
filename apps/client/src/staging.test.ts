/**
 * Staging's reduced-motion and hidden-tab contracts (FR-6, AC-6): the dense
 * reduced reporter must fire from `applyFrame`, and pausing must freeze both
 * the fighter driver and the step action loop without banking hidden time.
 *
 * Headless: a fake clock and rAF queue around real THREE groups and a real
 * synchronous voxel cast — no renderer, no wall-clock waits.
 */

import { afterEach, describe, expect, test } from "bun:test"
import {
  type FightStream,
  PLAYBACK_PHASES,
  type PlaybackStep,
  STREAM_FIELD,
  STREAM_FIELDS,
  STREAM_PHASE,
} from "@apex/sim"
import * as THREE from "three"
import { HEAVY_HIT_STOP_MS, isHitStopActive, KO_HIT_STOP_MS } from "./fx/loop"
import { createStaging } from "./staging"

interface ClockStub {
  now: number
  pending(): number
  flush(at: number): void
  restore(): void
}

/** Replace rAF and performance.now with a manually pumped queue. */
function stubClock(): ClockStub {
  const realRaf = globalThis.requestAnimationFrame
  const realCancel = globalThis.cancelAnimationFrame
  const realPerf = globalThis.performance
  const queue = new Map<number, FrameRequestCallback>()
  let nextId = 1
  const clock: ClockStub = {
    now: 0,
    pending: () => queue.size,
    flush(at) {
      clock.now = at
      const batch = [...queue.values()]
      queue.clear()
      for (const cb of batch) cb(at)
    },
    restore() {
      globalThis.requestAnimationFrame = realRaf
      globalThis.cancelAnimationFrame = realCancel
      Object.defineProperty(globalThis, "performance", {
        value: realPerf,
        configurable: true,
        writable: true,
      })
    },
  }
  globalThis.requestAnimationFrame = (cb) => {
    const id = nextId++
    queue.set(id, cb)
    return id
  }
  globalThis.cancelAnimationFrame = (id) => {
    queue.delete(id)
  }
  Object.defineProperty(globalThis, "performance", {
    value: { now: () => clock.now },
    configurable: true,
    writable: true,
  })
  return clock
}

const CASTING = {
  owned: {
    archetypeId: "draconic",
    seed: 12,
    name: "Ember Drake",
    key: "left",
    stage: "baby" as const,
    branch: "cinder_courser",
  },
  rival: {
    archetypeId: "bovine",
    seed: 15,
    name: "Tide Axolotl",
    key: "right",
  },
}

interface Rec {
  x: number
  hp: number
  phase?: number
}

/** Two-sided stream records at 20 ms per step. */
function stream(records: Array<[Rec, Rec]>): FightStream {
  const data = new Int16Array(records.length * 2 * STREAM_FIELDS)
  records.forEach(([left, right], step) => {
    for (const [side, rec] of [left, right].entries()) {
      const base = (step * 2 + side) * STREAM_FIELDS
      data[base + STREAM_FIELD.x] = rec.x
      data[base + STREAM_FIELD.z] = 0
      data[base + STREAM_FIELD.facingX] = side === 0 ? 1 : -1
      data[base + STREAM_FIELD.facingZ] = 0
      data[base + STREAM_FIELD.phase] = rec.phase ?? STREAM_PHASE.none
      data[base + STREAM_FIELD.hp] = rec.hp
    }
  })
  return {
    steps: records.length,
    stepMs: 20,
    bounds: { minX: -4000, maxX: 4000, minZ: -3000, maxZ: 3000 },
    keys: ["left", "right"],
    data,
  }
}

const JUDGE_STEP: PlaybackStep = {
  tick: 0,
  kind: "judge",
  actor: "left",
  hpAfter: { left: 40, right: 44 },
  line: "Time.",
  beats: 6,
  phases: PLAYBACK_PHASES.judge,
}

/** Reduced reporter's tell/hit flash material colours. */
const REDUCED_FLASH_COLORS = new Set([0xffb347, 0xffffff, 0xffd166])

function reducedFlashes(group: THREE.Group): THREE.Mesh[] {
  return group.children.filter(
    (child): child is THREE.Mesh =>
      child instanceof THREE.Mesh &&
      child.material instanceof THREE.MeshBasicMaterial &&
      REDUCED_FLASH_COLORS.has(child.material.color.getHex()),
  )
}

let clock: ClockStub | null = null
afterEach(() => {
  clock?.restore()
  clock = null
})

describe("staging clocks and reduced motion", () => {
  test("reduced-motion dense replay fires reduced-flash markers", async () => {
    clock = stubClock()
    const arenaGroup = new THREE.Group()
    const staging = createStaging(arenaGroup)
    await staging.cast(CASTING)
    staging.setMotionPref("reduced")

    const fight = stream([
      [
        { x: 0, hp: 40 },
        { x: 1500, hp: 44 },
      ],
      [
        { x: 0, hp: 40, phase: STREAM_PHASE.startup },
        { x: 1500, hp: 44 },
      ],
      [
        { x: 0, hp: 40 },
        { x: 1500, hp: 34 },
      ],
    ])
    staging.applyFrame(fight, 1)
    expect(reducedFlashes(arenaGroup).length).toBeGreaterThan(0)

    staging.clear()
  })

  test("full-motion dense replay does not use reduced-flash markers", async () => {
    clock = stubClock()
    const arenaGroup = new THREE.Group()
    const staging = createStaging(arenaGroup)
    await staging.cast(CASTING)

    const fight = stream([
      [
        { x: 0, hp: 40 },
        { x: 1500, hp: 44 },
      ],
      [
        { x: 0, hp: 40, phase: STREAM_PHASE.startup },
        { x: 1500, hp: 44 },
      ],
    ])
    staging.applyFrame(fight, 1)
    expect(reducedFlashes(arenaGroup)).toHaveLength(0)

    staging.clear()
  })

  test("setPaused(true) freezes drive and action loops, resume re-anchors", async () => {
    clock = stubClock()
    const staging = createStaging(new THREE.Group())
    await staging.cast(CASTING)
    expect(clock.pending()).toBe(1)

    staging.applyStep(JUDGE_STEP, false)
    expect(clock.pending()).toBe(2)

    staging.setPaused(true)
    expect(clock.pending()).toBe(0)
    // Hidden-tab wall time must not enqueue any work or bank game time.
    clock.now = 100_000
    expect(clock.pending()).toBe(0)

    staging.setPaused(false)
    expect(clock.pending()).toBe(2)
    clock.flush(100_016)
    expect(clock.pending()).toBe(2)

    staging.clear()
    expect(clock.pending()).toBe(0)
  })

  test("full-motion applyFrame triggers tiered hit-stop on heavy hit and KO; reduced stays false", async () => {
    clock = stubClock()
    const staging = createStaging(new THREE.Group())
    await staging.cast({
      owned: { ...CASTING.owned, element: "fire" },
      rival: { ...CASTING.rival, element: "water" },
    })
    const fight = stream([
      [
        { x: 0, hp: 40 },
        { x: 1500, hp: 44 },
      ],
      [
        { x: 0, hp: 40 },
        { x: 1500, hp: 32 }, // heavy hit (damage 12)
      ],
      [
        { x: 0, hp: 40 },
        { x: 1500, hp: 0 }, // KO
      ],
    ])
    staging.applyFrame(fight, 0)
    expect(isHitStopActive()).toBe(false)

    staging.applyFrame(fight, 1)
    expect(isHitStopActive()).toBe(true)
    clock.now = HEAVY_HIT_STOP_MS - 1
    expect(isHitStopActive()).toBe(true)
    clock.now = HEAVY_HIT_STOP_MS
    expect(isHitStopActive()).toBe(false)

    staging.applyFrame(fight, 2)
    expect(isHitStopActive()).toBe(true)
    clock.now = HEAVY_HIT_STOP_MS + KO_HIT_STOP_MS - 1
    expect(isHitStopActive()).toBe(true)
    clock.now = HEAVY_HIT_STOP_MS + KO_HIT_STOP_MS
    expect(isHitStopActive()).toBe(false)

    staging.setMotionPref("reduced")
    const reducedFight = stream([
      [
        { x: 0, hp: 40 },
        { x: 1500, hp: 44 },
      ],
      [
        { x: 0, hp: 40 },
        { x: 1500, hp: 0 },
      ],
    ])
    staging.clear()
    await staging.cast({
      owned: { ...CASTING.owned, element: "fire" },
      rival: { ...CASTING.rival, element: "water" },
    })
    staging.setMotionPref("reduced")
    staging.applyFrame(reducedFight, 0)
    staging.applyFrame(reducedFight, 1)
    expect(isHitStopActive()).toBe(false)
    staging.clear()
  })

  test("denseMode applyStep impact does not overwrite active KO hit-stop or double-shake", async () => {
    clock = stubClock()
    const staging = createStaging(new THREE.Group())
    let shakes = 0
    staging.setBigHitHandler(() => {
      shakes += 1
    })
    await staging.cast({
      owned: { ...CASTING.owned, element: "fire" },
      rival: { ...CASTING.rival, element: "water" },
    })
    const fight = stream([
      [
        { x: 0, hp: 40 },
        { x: 1500, hp: 44 },
      ],
      [
        { x: 0, hp: 40 },
        { x: 1500, hp: 0 }, // KO -> 120 ms hit-stop + 1 shake
      ],
    ])
    staging.applyFrame(fight, 0)
    staging.applyFrame(fight, 1)
    expect(shakes).toBe(1)
    expect(isHitStopActive()).toBe(true)

    clock.now = 10
    staging.applyStep(
      {
        tick: 1,
        kind: "impact",
        actor: "left",
        damage: 20,
        hpAfter: { left: 40, right: 0 },
        line: "Boom.",
        beats: 6,
        phases: PLAYBACK_PHASES.impact,
      },
      false,
    )
    expect(shakes).toBe(1)
    clock.now = KO_HIT_STOP_MS - 1
    expect(isHitStopActive()).toBe(true)
    clock.now = KO_HIT_STOP_MS
    expect(isHitStopActive()).toBe(false)
    staging.clear()
  })
})
