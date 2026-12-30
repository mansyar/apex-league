/**
 * Companion sim telemetry sidecar contract (FR-1, FR-2, NFR-1, AC-1, AC-2).
 *
 * Separate from `./telemetry.test.ts` (the 42-fight pacing gate): these tests
 * verify the `WeakMap<BattleResult, FightTelemetry>` sidecar, typed-array
 * layout, hit classification metadata, poise-break attribution, and that the
 * 9-field `FightStream`, `BattleResult` JSON shape, and replay hashes stay
 * untouched.
 */

import { describe, expect, test } from "bun:test"
import * as simRoot from "../../index"
import { getMove } from "../moves"
import type { BattleResult, BattleSide } from "../resolver"
import { DEFAULT_POISE_MAX, POISE_BREAK_MS } from "./poise"
import type { ShotReport } from "./projectile"
import { ARENA_BOUNDS, resolveContinuous } from "./resolve"
import { DEFAULT_STAMINA_MAX } from "./stamina"
import { createFight } from "./step"
import { STREAM_FIELDS, streamOf } from "./stream"
import type { StrikeReport } from "./strike"
import {
  createTelemetryRecorder,
  type FightTelemetry,
  hitsInRange,
  readTelemetryFrame,
  rememberTelemetry,
  TELEMETRY_FIELD,
  TELEMETRY_FIELDS,
  type TelemetryFrame,
  telemetryOf,
} from "./telemetry"
import type { FightState } from "./types"

function side(over: Partial<BattleSide> = {}): BattleSide {
  return {
    name: "Ember",
    id: "ember",
    element: "fire",
    stats: { hp: 80, atk: 12, def: 8, spd: 10 },
    kit: ["spark", "flare_dart"],
    tactic: "balanced",
    temperament: "rush",
    ...over,
  }
}

function blankFrame(): TelemetryFrame {
  return {
    poise: 0,
    poiseMax: 0,
    poiseBreakMs: 0,
    stamina: 0,
    staminaMax: 0,
  }
}

function hashInt16(data: Int16Array): string {
  let hash = 2166136261
  for (let i = 0; i < data.length; i++) {
    hash ^= (data[i] as number) & 0xffff
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16)
}

function fightPair(
  poiseA = DEFAULT_POISE_MAX,
  poiseB = DEFAULT_POISE_MAX,
): FightState {
  return createFight({
    seed: 1,
    bounds: ARENA_BOUNDS,
    fighters: [
      { key: "a", spd: 10, at: { x: -500, z: 0 }, hp: 100, poiseMax: poiseA },
      { key: "b", spd: 10, at: { x: 500, z: 0 }, hp: 100, poiseMax: poiseB },
    ],
  }).state
}

function withFighter(
  state: FightState,
  index: 0 | 1,
  patch: Partial<FightState["fighters"][0]>,
): FightState {
  const next =
    index === 0
      ? ([{ ...state.fighters[0], ...patch }, state.fighters[1]] as const)
      : ([state.fighters[0], { ...state.fighters[1], ...patch }] as const)
  return { ...state, fighters: next }
}

function tracedTelemetry(
  a: BattleSide,
  b: BattleSide,
  seed = 7,
): { result: BattleResult; telemetry: FightTelemetry } {
  const result = resolveContinuous(a, b, seed)
  const telemetry = telemetryOf(result)
  if (!telemetry) throw new Error("resolveContinuous recorded no telemetry")
  return { result, telemetry }
}

describe("FightTelemetry sidecar (FR-1, AC-1)", () => {
  test("defines the 5-field layout and leaves FightStream at 9 fields", () => {
    expect(STREAM_FIELDS).toBe(9)
    expect(TELEMETRY_FIELDS).toBe(5)
    expect(TELEMETRY_FIELD).toEqual({
      poise: 0,
      poiseMax: 1,
      poiseBreakMs: 2,
      stamina: 3,
      staminaMax: 4,
    })
  })

  test("records per-step poise and stamina matching stream length and pools", () => {
    const a = side()
    const b = side({
      name: "Fern",
      id: "fern",
      element: "plant",
      stats: { hp: 80, atk: 10, def: 8, spd: 10 },
      kit: ["vine_whip", "seed_shot"],
    })
    const { result, telemetry } = tracedTelemetry(a, b, 7)
    const stream = streamOf(result)
    expect(stream).toBeDefined()
    if (!stream) throw new Error("missing stream")

    expect(telemetry.steps).toBe(stream.steps)
    expect(telemetry.stepMs).toBe(stream.stepMs)
    expect(telemetry.keys).toEqual(stream.keys)
    expect(telemetry.data.length).toBeGreaterThanOrEqual(
      telemetry.steps * 2 * TELEMETRY_FIELDS,
    )

    const frame = blankFrame()
    const open0 = readTelemetryFrame(telemetry, 0, 0, frame)
    expect(open0).toEqual({
      poise: DEFAULT_POISE_MAX,
      poiseMax: DEFAULT_POISE_MAX,
      poiseBreakMs: 0,
      stamina: DEFAULT_STAMINA_MAX,
      staminaMax: DEFAULT_STAMINA_MAX,
    })

    let staminaSpent = false
    let poiseDamaged = false
    for (let step = 0; step < telemetry.steps; step++) {
      for (const s of [0, 1] as const) {
        readTelemetryFrame(telemetry, step, s, frame)
        expect(frame.poiseMax).toBe(DEFAULT_POISE_MAX)
        expect(frame.staminaMax).toBe(DEFAULT_STAMINA_MAX)
        expect(frame.poise).toBeGreaterThanOrEqual(0)
        expect(frame.poise).toBeLessThanOrEqual(frame.poiseMax)
        expect(frame.stamina).toBeGreaterThanOrEqual(0)
        expect(frame.stamina).toBeLessThanOrEqual(frame.staminaMax)
        expect(frame.poiseBreakMs).toBeGreaterThanOrEqual(0)
        if (frame.stamina < frame.staminaMax) staminaSpent = true
        if (frame.poise < frame.poiseMax) poiseDamaged = true
      }
    }
    expect(staminaSpent).toBe(true)
    expect(poiseDamaged).toBe(true)
  })

  test("readTelemetryFrame clamps steps and reuses the caller's object", () => {
    const { telemetry } = tracedTelemetry(
      side(),
      side({ name: "Brook", id: "brook" }),
      7,
    )
    const frame = blankFrame()
    expect(readTelemetryFrame(telemetry, 0, 0, frame)).toBe(frame)

    const beforeStart = readTelemetryFrame(telemetry, -10, 0, blankFrame())
    const atStart = readTelemetryFrame(telemetry, 0, 0, blankFrame())
    expect(beforeStart).toEqual(atStart)

    const pastEnd = readTelemetryFrame(telemetry, 999_999, 1, blankFrame())
    const atEnd = readTelemetryFrame(
      telemetry,
      telemetry.steps - 1,
      1,
      blankFrame(),
    )
    expect(pastEnd).toEqual(atEnd)
  })

  test("stays out of serialized BattleResult and preserves replay hashes", () => {
    const a = side()
    const b = side({
      name: "Fern",
      id: "fern",
      element: "plant",
      stats: { hp: 80, atk: 10, def: 8, spd: 10 },
      kit: ["vine_whip", "seed_shot"],
    })
    const baselines = [
      { seed: 7, winner: "Ember", steps: 424, hash: "7b146c24", events: 61 },
      { seed: 11, winner: "Ember", steps: 315, hash: "25e946c4", events: 46 },
      { seed: 42, winner: "Ember", steps: 303, hash: "9af89da3", events: 44 },
    ]
    for (const expected of baselines) {
      const { result, telemetry } = tracedTelemetry(a, b, expected.seed)
      const stream = streamOf(result)
      if (!stream) throw new Error("missing stream")
      expect(result.winner).toBe(expected.winner)
      expect(result.reason).toBe("ko")
      expect(result.events.length).toBe(expected.events)
      expect(stream.steps).toBe(expected.steps)
      expect(hashInt16(stream.data)).toBe(expected.hash)
      expect(telemetry.steps).toBe(expected.steps)

      const restored = JSON.parse(JSON.stringify(result)) as BattleResult
      expect(Object.keys(restored).sort()).toEqual([
        "dodges",
        "events",
        "finalHp",
        "reason",
        "winner",
      ])
      expect(telemetryOf(restored)).toBeUndefined()
    }
  })

  test("rememberTelemetry attaches telemetry to a verdict via WeakMap", () => {
    const verdict: BattleResult = {
      winner: null,
      reason: "time",
      finalHp: {},
      events: [],
    }
    expect(telemetryOf(verdict)).toBeUndefined()
    const { telemetry } = tracedTelemetry(
      side(),
      side({ name: "Brook", id: "brook" }),
      7,
    )
    expect(rememberTelemetry(verdict, telemetry)).toBe(verdict)
    expect(telemetryOf(verdict)).toBe(telemetry)
  })

  test("stops recording when capacity is reached", () => {
    const first = fightPair()
    const recorder = createTelemetryRecorder(
      ["a", "b"],
      2,
      [
        { atk: 10, def: 10 },
        { atk: 10, def: 10 },
      ],
      first,
    )
    recorder.push({ ...first, step: 1 }, first, [], [])
    recorder.push({ ...first, step: 2 }, { ...first, step: 1 }, [], [])
    const telemetry = recorder.finish()
    expect(telemetry.steps).toBe(2)
  })

  test("re-exports public telemetry API from @apex/sim root", () => {
    expect(simRoot.TELEMETRY_FIELDS).toBe(5)
    expect(simRoot.TELEMETRY_FIELD).toEqual(TELEMETRY_FIELD)
    expect(simRoot.telemetryOf).toBe(telemetryOf)
    expect(simRoot.rememberTelemetry).toBe(rememberTelemetry)
    expect(simRoot.readTelemetryFrame).toBe(readTelemetryFrame)
    expect(simRoot.hitsInRange).toBe(hitsInRange)
  })
})

describe("FightTelemetry hit classification (FR-2, AC-2)", () => {
  test("classifies super, resist, neutral, and secondary-affinity cancel", () => {
    const fireVsPlant = tracedTelemetry(
      side({ element: "fire" }),
      side({ name: "Fern", id: "fern", element: "plant" }),
      7,
    )
    expect(
      fireVsPlant.telemetry.hits
        .filter((h) => h.attackerSide === 0)
        .every((h) => h.effectiveness === "super"),
    ).toBe(true)
    expect(
      fireVsPlant.telemetry.hits
        .filter((h) => h.attackerSide === 1)
        .every((h) => h.effectiveness === "resist"),
    ).toBe(true)
    expect(fireVsPlant.telemetry.hits.some((h) => h.attackerSide === 0)).toBe(
      true,
    )
    expect(fireVsPlant.telemetry.hits.some((h) => h.attackerSide === 1)).toBe(
      true,
    )

    // Secondary affinity water resists fire, cancelling fire->plant to neutral.
    const canceled = tracedTelemetry(
      side({ element: "fire" }),
      side({ name: "Kelp", id: "kelp", element: "plant", affinity: "water" }),
      7,
    )
    expect(
      canceled.telemetry.hits
        .filter((h) => h.attackerSide === 0)
        .every((h) => h.effectiveness === "neutral"),
    ).toBe(true)
  })

  test("records rearCounter, move label fallback, and hit shots only", () => {
    const before = fightPair(20, 20)
    const after = { ...before, step: 1 }
    const recorder = createTelemetryRecorder(
      ["a", "b"],
      4,
      [
        { atk: 12, def: 10, element: "fire" },
        { atk: 10, def: 10, element: "plant" },
      ],
      before,
    )

    const strikes: StrikeReport[] = [
      {
        attackerKey: "a",
        targetKey: "b",
        moveId: "basic",
        damage: 14,
        poiseDamage: 5,
        position: "rear",
        counter: true,
        interrupted: false,
      },
      {
        attackerKey: "b",
        targetKey: "a",
        moveId: "unknown_move",
        damage: 5,
        poiseDamage: 3,
        position: "rear",
        counter: false,
        interrupted: false,
      },
      {
        attackerKey: "a",
        targetKey: "b",
        moveId: "basic",
        damage: 9,
        poiseDamage: 5,
        position: "flank",
        counter: true,
        interrupted: false,
      },
    ]
    const shots: ShotReport[] = [
      {
        ownerKey: "a",
        targetKey: "b",
        moveId: "spark",
        outcome: "dodged",
        damage: 0,
        poiseDamage: 0,
        position: "front",
        counter: false,
        interrupted: false,
        dir: { x: 1000, z: 0 },
      },
      {
        ownerKey: "a",
        targetKey: "b",
        moveId: "spark",
        outcome: "missed",
        damage: 0,
        poiseDamage: 0,
        position: "front",
        counter: false,
        interrupted: false,
        dir: { x: 1000, z: 0 },
      },
      {
        ownerKey: "a",
        targetKey: "b",
        moveId: "spark",
        outcome: "range",
        damage: 0,
        poiseDamage: 0,
        position: "front",
        counter: false,
        interrupted: false,
        dir: { x: 1000, z: 0 },
      },
      {
        ownerKey: "a",
        targetKey: "b",
        moveId: "spark",
        outcome: "hit",
        damage: 11,
        poiseDamage: 4,
        position: "front",
        counter: false,
        interrupted: false,
        dir: { x: 1000, z: 0 },
      },
    ]
    recorder.push(after, before, strikes, shots)
    const telemetry = recorder.finish()

    expect(telemetry.hits).toHaveLength(4)
    expect(telemetry.hits[0]).toEqual({
      step: 1,
      attackerSide: 0,
      targetSide: 1,
      moveId: "basic",
      label: getMove("basic")?.displayName ?? "basic",
      damage: 14,
      poiseDamage: 5,
      effectiveness: "super",
      position: "rear",
      counter: true,
      rearCounter: true,
      poiseBreak: false,
      kind: "strike",
    })
    expect(telemetry.hits[1]?.label).toBe("unknown_move")
    expect(telemetry.hits[1]?.effectiveness).toBe("resist")
    expect(telemetry.hits[1]?.rearCounter).toBe(false)
    expect(telemetry.hits[2]?.rearCounter).toBe(false)
    expect(telemetry.hits[3]?.kind).toBe("shot")
    expect(telemetry.hits[3]?.moveId).toBe("spark")
    expect(telemetry.hits[3]?.label).toBe(getMove("spark")?.displayName ?? "")
  })

  test("attributes poiseBreak once to the finishing blow on a 0 -> >0 transition", () => {
    const before = withFighter(fightPair(20, 20), 1, {
      poise: 10,
      poiseBreakMs: 0,
    })
    const brokenAfter = withFighter({ ...before, step: 1 }, 1, {
      poise: 0,
      poiseBreakMs: POISE_BREAK_MS,
    })
    const stillBroken = withFighter({ ...brokenAfter, step: 2 }, 1, {
      poise: 0,
      poiseBreakMs: POISE_BREAK_MS - 20,
    })

    const recorder = createTelemetryRecorder(
      ["a", "b"],
      4,
      [
        { atk: 10, def: 10 },
        { atk: 10, def: 10 },
      ],
      before,
    )

    // Step 1: strike removes 4 (10 -> 6), shot removes 6 (6 -> 0, breaks!).
    recorder.push(
      brokenAfter,
      before,
      [
        {
          attackerKey: "a",
          targetKey: "b",
          moveId: "basic",
          damage: 6,
          poiseDamage: 4,
          position: "front",
          counter: false,
          interrupted: false,
        },
      ],
      [
        {
          ownerKey: "a",
          targetKey: "b",
          moveId: "spark",
          outcome: "hit",
          damage: 8,
          poiseDamage: 6,
          position: "front",
          counter: false,
          interrupted: false,
          dir: { x: 1000, z: 0 },
        },
        {
          ownerKey: "a",
          targetKey: "b",
          moveId: "spark",
          outcome: "hit",
          damage: 5,
          poiseDamage: 4,
          position: "front",
          counter: false,
          interrupted: false,
          dir: { x: 1000, z: 0 },
        },
      ],
    )

    // Step 2: victim is already broken; no new poiseBreak flag.
    recorder.push(
      stillBroken,
      brokenAfter,
      [
        {
          attackerKey: "a",
          targetKey: "b",
          moveId: "basic",
          damage: 6,
          poiseDamage: 4,
          position: "front",
          counter: false,
          interrupted: false,
        },
      ],
      [],
    )

    const telemetry = recorder.finish()
    expect(telemetry.hits.map((h) => h.poiseBreak)).toEqual([
      false,
      true,
      false,
      false,
    ])
    expect(hitsInRange(telemetry, 1, 1)).toHaveLength(3)
    expect(hitsInRange(telemetry, 2, 2)).toHaveLength(1)
    expect(hitsInRange(telemetry, 1, 2)).toHaveLength(4)
    expect(hitsInRange(telemetry, 3, 1)).toEqual([])
  })
})
