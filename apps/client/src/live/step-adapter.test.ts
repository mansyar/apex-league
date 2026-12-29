import { describe, expect, test } from "bun:test"
import {
  type FightStream,
  STREAM_FIELD,
  STREAM_FIELDS,
  STREAM_MOVE_IDS,
  STREAM_PHASE,
  type StreamPhase,
} from "@apex/sim"
import { createLiveStepAdapter, type LiveAdapterFighter } from "./step-adapter"

const BOUNDS = { minX: -4000, maxX: 4000, minZ: -3000, maxZ: 3000 }

interface FrameSpec {
  hp: number
  phase?: StreamPhase
  moveIdx?: number
  x?: number
  z?: number
}

function makeSnapshotStream(
  left: FrameSpec,
  right: FrameSpec,
  keys: readonly [string, string] = ["trainer-a", "trainer-b"],
): FightStream {
  const data = new Int16Array(2 * STREAM_FIELDS)
  const write = (side: 0 | 1, spec: FrameSpec): void => {
    const base = side * STREAM_FIELDS
    data[base + STREAM_FIELD.x] = spec.x ?? (side === 0 ? -1200 : 1200)
    data[base + STREAM_FIELD.z] = spec.z ?? 0
    data[base + STREAM_FIELD.facingX] = side === 0 ? 1000 : -1000
    data[base + STREAM_FIELD.facingZ] = 0
    data[base + STREAM_FIELD.phase] =
      (spec.phase ?? STREAM_PHASE.none) | ((spec.moveIdx ?? 0) << 2)
    data[base + STREAM_FIELD.phaseT] = 128
    data[base + STREAM_FIELD.hp] = spec.hp
    data[base + STREAM_FIELD.hitstunMs] = 0
    data[base + STREAM_FIELD.pinned] = 0
  }
  write(0, left)
  write(1, right)
  return { steps: 1, stepMs: 20, bounds: BOUNDS, keys, data }
}

function moveIdxOf(id: string): number {
  const idx = STREAM_MOVE_IDS.indexOf(id)
  if (idx < 0) throw new Error(`Missing move in STREAM_MOVE_IDS: ${id}`)
  return idx + 1
}

const FIGHTERS: readonly [LiveAdapterFighter, LiveAdapterFighter] = [
  { trainerId: "trainer-a", name: "Ember", element: "fire" },
  { trainerId: "trainer-b", name: "Tide", element: "water" },
]

describe("createLiveStepAdapter", () => {
  test("captures opening maxHp on the first valid snapshot", () => {
    const adapter = createLiveStepAdapter(FIGHTERS)
    expect(adapter.maxHp()).toBeNull()

    const first = adapter.push(makeSnapshotStream({ hp: 180 }, { hp: 210 }), 0)
    expect(first).toEqual({
      maxHp: [180, 210],
      opened: true,
      steps: [],
    })
    expect(adapter.maxHp()).toEqual([180, 210])

    const next = adapter.push(makeSnapshotStream({ hp: 180 }, { hp: 210 }), 2)
    expect(next).toEqual({
      maxHp: [180, 210],
      opened: false,
      steps: [],
    })
  })

  test("ignores zero-HP opening snapshots without latching bogus maxHp", () => {
    const adapter = createLiveStepAdapter(FIGHTERS)
    expect(
      adapter.push(makeSnapshotStream({ hp: 0 }, { hp: 100 }), 0),
    ).toBeNull()
    expect(adapter.push(makeSnapshotStream({ hp: 0 }, { hp: 0 }), 1)).toBeNull()
    expect(adapter.maxHp()).toBeNull()

    const valid = adapter.push(makeSnapshotStream({ hp: 150 }, { hp: 160 }), 2)
    expect(valid?.opened).toBe(true)
    expect(valid?.maxHp).toEqual([150, 160])
  })

  test("ignores duplicate, out-of-order, negative, and empty snapshots", () => {
    const adapter = createLiveStepAdapter(FIGHTERS)
    expect(
      adapter.push(makeSnapshotStream({ hp: 100 }, { hp: 100 }), -1),
    ).toBeNull()
    expect(
      adapter.push(
        {
          steps: 0,
          stepMs: 20,
          bounds: BOUNDS,
          keys: ["a", "b"],
          data: new Int16Array(0),
        },
        0,
      ),
    ).toBeNull()

    expect(
      adapter.push(makeSnapshotStream({ hp: 100 }, { hp: 100 }), 5)?.opened,
    ).toBe(true)
    expect(
      adapter.push(makeSnapshotStream({ hp: 80 }, { hp: 100 }), 5),
    ).toBeNull()
    expect(
      adapter.push(makeSnapshotStream({ hp: 80 }, { hp: 100 }), 3),
    ).toBeNull()

    const newer = adapter.push(makeSnapshotStream({ hp: 80 }, { hp: 100 }), 7)
    expect(newer?.steps).toHaveLength(1)
    expect(newer?.steps[0]?.damage).toBe(20)
  })

  test("emits deduplicated projectile launch steps across startup and active", () => {
    const adapter = createLiveStepAdapter(FIGHTERS)
    const sparkIdx = moveIdxOf("spark")
    adapter.push(makeSnapshotStream({ hp: 180 }, { hp: 180 }), 0)

    const startup = adapter.push(
      makeSnapshotStream(
        { hp: 180, phase: STREAM_PHASE.startup, moveIdx: sparkIdx },
        { hp: 180 },
      ),
      2,
    )
    expect(startup?.steps).toHaveLength(1)
    expect(startup?.steps[0]).toMatchObject({
      tick: 2,
      kind: "projectile",
      actor: "Ember",
      actorKey: "trainer-a",
      target: "Tide",
      moveId: "spark",
      element: "fire",
    })

    // Same attack continuing into active must not emit a duplicate launch.
    const active = adapter.push(
      makeSnapshotStream(
        { hp: 180, phase: STREAM_PHASE.active, moveIdx: sparkIdx },
        { hp: 180 },
      ),
      4,
    )
    expect(active?.steps).toEqual([])

    // Recovery closes the window; the next startup fires again.
    adapter.push(
      makeSnapshotStream(
        { hp: 180, phase: STREAM_PHASE.recovery, moveIdx: sparkIdx },
        { hp: 180 },
      ),
      6,
    )
    const secondLaunch = adapter.push(
      makeSnapshotStream(
        { hp: 180, phase: STREAM_PHASE.startup, moveIdx: sparkIdx },
        { hp: 180 },
      ),
      10,
    )
    expect(secondLaunch?.steps).toHaveLength(1)
    expect(secondLaunch?.steps[0]?.kind).toBe("projectile")
    expect(secondLaunch?.steps[0]?.moveId).toBe("spark")
  })

  test("does not emit projectile launches for basic melee strikes", () => {
    const adapter = createLiveStepAdapter(FIGHTERS)
    const basicIdx = moveIdxOf("basic")
    adapter.push(makeSnapshotStream({ hp: 180 }, { hp: 180 }), 0)

    const startup = adapter.push(
      makeSnapshotStream(
        { hp: 180, phase: STREAM_PHASE.startup, moveIdx: basicIdx },
        { hp: 180 },
      ),
      2,
    )
    expect(startup?.steps).toEqual([])

    const landed = adapter.push(
      makeSnapshotStream(
        { hp: 180, phase: STREAM_PHASE.active, moveIdx: basicIdx },
        { hp: 169 },
      ),
      4,
    )
    expect(landed?.steps).toHaveLength(1)
    expect(landed?.steps[0]).toMatchObject({
      kind: "melee",
      actor: "Ember",
      actorKey: "trainer-a",
      target: "Tide",
      moveId: "basic",
      hit: true,
      damage: 11,
      hpAfter: { "trainer-a": 180, "trainer-b": 169 },
    })
    expect(landed?.steps[0]?.element).toBeUndefined()
  })

  test("falls back cleanly to attacker element on legacy moveIdx 0", () => {
    const adapter = createLiveStepAdapter(FIGHTERS)
    adapter.push(makeSnapshotStream({ hp: 180 }, { hp: 180 }), 0)

    const launch = adapter.push(
      makeSnapshotStream(
        { hp: 180 },
        { hp: 180, phase: STREAM_PHASE.startup, moveIdx: 0 },
      ),
      2,
    )
    expect(launch?.steps).toHaveLength(1)
    expect(launch?.steps[0]).toMatchObject({
      kind: "projectile",
      actor: "Tide",
      actorKey: "trainer-b",
      target: "Ember",
      element: "water",
    })
    expect(launch?.steps[0]?.moveId).toBeUndefined()

    const deduped = adapter.push(
      makeSnapshotStream(
        { hp: 180 },
        { hp: 180, phase: STREAM_PHASE.active, moveIdx: 0 },
      ),
      4,
    )
    expect(deduped?.steps).toEqual([])

    const hit = adapter.push(makeSnapshotStream({ hp: 162 }, { hp: 180 }), 6)
    expect(hit?.steps).toHaveLength(1)
    expect(hit?.steps[0]).toMatchObject({
      kind: "impact",
      actor: "Tide",
      actorKey: "trainer-b",
      target: "Ember",
      element: "water",
      hit: true,
      damage: 18,
      reaction: "stagger",
      hpAfter: { "trainer-a": 162, "trainer-b": 180 },
    })
    expect(hit?.steps[0]?.moveId).toBeUndefined()
  })

  test("uses trainerId keys in mirror matches and emits progressive hpAfter", () => {
    const mirror: readonly [LiveAdapterFighter, LiveAdapterFighter] = [
      { trainerId: "seat-0", name: "Ember", element: "fire" },
      { trainerId: "seat-1", name: "Ember", element: "fire" },
    ]
    const adapter = createLiveStepAdapter(mirror)
    adapter.push(
      makeSnapshotStream({ hp: 100 }, { hp: 100 }, ["seat-0", "seat-1"]),
      0,
    )

    const bothHit = adapter.push(
      makeSnapshotStream({ hp: 85 }, { hp: 90 }, ["seat-0", "seat-1"]),
      3,
    )
    expect(bothHit?.steps).toHaveLength(2)
    expect(bothHit?.steps[0]).toMatchObject({
      actorKey: "seat-1",
      damage: 15,
      hpAfter: { "seat-0": 85, "seat-1": 100 },
    })
    expect(bothHit?.steps[1]).toMatchObject({
      actorKey: "seat-0",
      damage: 10,
      hpAfter: { "seat-0": 85, "seat-1": 90 },
    })
  })

  test("marks lethal HP drop as down reaction and ignores later zero-HP repeats", () => {
    const adapter = createLiveStepAdapter(FIGHTERS)
    adapter.push(makeSnapshotStream({ hp: 120 }, { hp: 14 }), 0)

    const koHit = adapter.push(makeSnapshotStream({ hp: 120 }, { hp: 0 }), 4)
    expect(koHit?.steps).toHaveLength(1)
    expect(koHit?.steps[0]).toMatchObject({
      damage: 14,
      hit: true,
      reaction: "down",
      hpAfter: { "trainer-a": 120, "trainer-b": 0 },
    })

    const repeat = adapter.push(makeSnapshotStream({ hp: 120 }, { hp: 0 }), 6)
    expect(repeat?.steps).toEqual([])
  })

  test("synthesizes terminal verdict steps for ko, forfeit, and draw", () => {
    const koAdapter = createLiveStepAdapter(FIGHTERS)
    koAdapter.push(makeSnapshotStream({ hp: 100 }, { hp: 10 }), 0)
    const koSteps = koAdapter.finish({
      code: "ABCD",
      reason: "ko",
      winnerSeat: 0,
    })
    expect(koSteps).toHaveLength(1)
    expect(koSteps[0]).toMatchObject({
      kind: "down",
      actor: "Tide",
      actorKey: "trainer-b",
      target: "Ember",
      ko: true,
      hpAfter: { "trainer-a": 100, "trainer-b": 0 },
    })

    const forfeitAdapter = createLiveStepAdapter(FIGHTERS)
    const forfeitSteps = forfeitAdapter.finish({
      code: "ABCD",
      reason: "forfeit",
      winnerSeat: 1,
    })
    expect(forfeitSteps).toHaveLength(1)
    expect(forfeitSteps[0]).toMatchObject({
      kind: "judge",
      actor: "Tide",
      actorKey: "trainer-b",
    })
    expect(forfeitSteps[0]?.line).toContain("forfeit")

    const drawAdapter = createLiveStepAdapter(FIGHTERS)
    drawAdapter.push(makeSnapshotStream({ hp: 10 }, { hp: 10 }), 0)
    const drawSteps = drawAdapter.finish({
      code: "ABCD",
      reason: "double_ko",
      winnerSeat: null,
    })
    expect(drawSteps).toHaveLength(1)
    expect(drawSteps[0]).toMatchObject({
      kind: "judge",
      actor: "Ember",
      actorKey: "trainer-a",
    })
    expect(drawSteps[0]?.line.toLowerCase()).toContain("draw")
  })

  test("reset clears opening maxHp and attack deduplication state", () => {
    const adapter = createLiveStepAdapter(FIGHTERS)
    const sparkIdx = moveIdxOf("spark")
    adapter.push(makeSnapshotStream({ hp: 100 }, { hp: 100 }), 0)
    adapter.push(
      makeSnapshotStream(
        { hp: 100, phase: STREAM_PHASE.startup, moveIdx: sparkIdx },
        { hp: 100 },
      ),
      2,
    )
    adapter.reset()
    expect(adapter.maxHp()).toBeNull()

    const reopened = adapter.push(
      makeSnapshotStream(
        { hp: 140, phase: STREAM_PHASE.startup, moveIdx: sparkIdx },
        { hp: 140 },
      ),
      0,
    )
    expect(reopened?.opened).toBe(true)
    expect(reopened?.maxHp).toEqual([140, 140])
    expect(reopened?.steps).toHaveLength(1)
    expect(reopened?.steps[0]?.kind).toBe("projectile")
  })
})
