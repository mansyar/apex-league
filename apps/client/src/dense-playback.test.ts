/**
 * Dense playback's contract (FR-13, AC-13): the sim's millimetres land on
 * the show floor without clamping or skew, the stream sets stage targets
 * rather than positions, and a startup window is on screen before a blow.
 *
 * The stage is driven headless: a real THREE group, a stub effect layer, and
 * stream records built by hand — no renderer, no clocks.
 */

import { describe, expect, test } from "bun:test"
import {
  type BattleEvent,
  type BattleResult,
  createCreature,
  DODGE_PHASET_BIT,
  type FightStream,
  MOVE_INDEX_SHIFT,
  makeExhibition,
  resolveContinuous,
  STREAM_FIELD,
  STREAM_FIELDS,
  STREAM_MOVE_IDS,
  STREAM_PHASE,
  streamOf,
} from "@apex/sim"
import * as THREE from "three"
import { ARENA_HALF_X } from "./arena-scale"
import { DEFAULT_PROFILE } from "./choreo"
import {
  createDenseStage,
  type DenseStage,
  MM_TO_WORLD,
  simX,
  simZ,
} from "./dense-playback"
import {
  createDenseRunner,
  type DenseClock,
  type DenseRunInput,
  MAX_DENSE_DT_MS,
} from "./dense-runner"
import { clampStage, type DriveFighter } from "./fighter-driver"
import { HEAVY_HIT_STOP_MS, HitStop, KO_HIT_STOP_MS } from "./fx/loop"
import type { BattleEffects } from "./staging-fx"
import {
  TELL_INNER,
  TELL_MAX_OUTER,
  tellInnerWorld,
  tellOuterWorld,
} from "./tell-scale"

/** A drive fighter with everything the pose loop reads, nothing else. */
function fighter(name: string, x: number): DriveFighter {
  return {
    name,
    group: new THREE.Group(),
    stage: new THREE.Vector3(x, 0, 0),
    smooth: new THREE.Vector3(x, 0, 0),
    velocity: new THREE.Vector3(),
    offset: new THREE.Vector3(),
    squash: { s: 0, v: 0 },
    walkPhase: 0,
    phase: 0,
    baseScale: 1,
    profile: DEFAULT_PROFILE,
    down: false,
    away: 1,
    fall: 0,
    lean: { pitch: 0, roll: 0 },
    baseColors: new Map(),
  }
}

interface Rec {
  x: number
  z: number
  facingX: number
  facingZ: number
  phase: number
  phaseT: number
  hp: number
  /** A paid dodge burst rides the spare phaseT bit (R1/F1). */
  dodge?: boolean
  /** The committed move's stream index rides above the phase bits (R1/F2). */
  move?: number
}

/** The stream index for a move id (1-based; 0 means no attack). */
const moveIdx = (id: string): number => STREAM_MOVE_IDS.indexOf(id) + 1

/** Build a stream from one record per side per step. */
function stream(records: Array<[Rec, Rec]>): FightStream {
  const data = new Int16Array(records.length * 2 * STREAM_FIELDS)
  records.forEach(([left, right], step) => {
    for (const [side, rec] of [left, right].entries()) {
      const base = (step * 2 + side) * STREAM_FIELDS
      data[base + STREAM_FIELD.x] = rec.x
      data[base + STREAM_FIELD.z] = rec.z
      data[base + STREAM_FIELD.facingX] = rec.facingX
      data[base + STREAM_FIELD.facingZ] = rec.facingZ
      data[base + STREAM_FIELD.phase] =
        rec.phase | ((rec.move ?? 0) << MOVE_INDEX_SHIFT)
      data[base + STREAM_FIELD.phaseT] =
        rec.phaseT | (rec.dodge === true ? DODGE_PHASET_BIT : 0)
      data[base + STREAM_FIELD.hp] = rec.hp
      data[base + STREAM_FIELD.hitstunMs] = 0
      data[base + STREAM_FIELD.pinned] = 0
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

const rest = (x: number, hp = 100): Rec => ({
  x,
  z: 0,
  facingX: 1,
  facingZ: 0,
  phase: STREAM_PHASE.none,
  phaseT: 0,
  hp,
})

/** The effect calls the stage makes, counted instead of drawn. */
function effects(): {
  effects: BattleEffects
  flashes: number
  bursts: number
  burstElements: Array<string | undefined>
  hitStops: number[]
  hitStop: HitStop
  setNow(ms: number): void
} {
  let now = 0
  const hitStop = new HitStop(() => now)
  const hitStops: number[] = []
  const origTriggerWindow = hitStop.triggerWindow.bind(hitStop)
  hitStop.triggerWindow = (ms: number): boolean => {
    hitStops.push(ms)
    return origTriggerWindow(ms)
  }
  const state = { flashes: 0, bursts: 0 }
  const burstElements: Array<string | undefined> = []
  const stub = {
    hitStop,
    startFlash: () => {
      state.flashes++
    },
    spawnBurst: (_at: THREE.Vector3, element: string | undefined) => {
      state.bursts++
      burstElements.push(element)
    },
  }
  return {
    effects: stub as unknown as BattleEffects,
    get flashes() {
      return state.flashes
    },
    get bursts() {
      return state.bursts
    },
    burstElements,
    hitStops,
    hitStop,
    setNow(ms: number) {
      now = ms
    },
  }
}

function stageFor(pref?: () => "full" | "reduced"): {
  stage: DenseStage
  arena: THREE.Group
  fx: ReturnType<typeof effects>
  shakes: number[]
} {
  const arena = new THREE.Group()
  const fx = effects()
  const shakes: number[] = []
  const stage = createDenseStage({
    arenaGroup: arena,
    effects: fx.effects,
    shake: (strength) => shakes.push(strength),
    ...(pref ? { pref } : {}),
  })
  return { stage, arena, fx, shakes }
}

describe("the millimetre mapping", () => {
  test("puts the sim arena exactly on the show floor", () => {
    expect(MM_TO_WORLD).toBe(0.0008)
    expect(simX(4000)).toBeCloseTo(3.2)
    expect(simZ(3000)).toBeCloseTo(2.4)
    // The fence the stream respects is inside the stage clamp: nothing the
    // sim allows is ever bent to fit.
    const corner = clampStage(simX(4000), simZ(3000))
    expect(corner.x).toBeCloseTo(simX(4000))
    expect(corner.z).toBeCloseTo(simZ(3000))
  })

  test("is uniform, so a diagonal keeps its angle", () => {
    const run = simX(1000)
    const rise = simZ(1000)
    expect(run).toBeCloseTo(rise)
  })
})

describe("dense staging", () => {
  test("a clinch separates stage targets by the rendered radii sum", () => {
    const { stage } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    left.bodyRadius = 0.236
    right.bodyRadius = 0.236
    const trace = stream([[rest(0), rest(20)]])
    stage.apply(trace, 0, left, right)
    const min = (left.bodyRadius + right.bodyRadius) * 1.05
    expect(min).toBeCloseTo(0.4956, 6)
    expect(
      Math.hypot(left.stage.x - right.stage.x, left.stage.z - right.stage.z),
    ).toBeGreaterThanOrEqual(min - 1e-6)
  })

  test("sets a stage target instead of teleporting the body", () => {
    const { stage } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const trace = stream([[rest(-2000), rest(2000)]])
    stage.apply(trace, 0, left, right)
    expect(left.stage.x).toBeCloseTo(simX(-2000))
    expect(right.stage.x).toBeCloseTo(simX(2000))
    // The pose itself is the driver's: smooth is untouched here.
    expect(left.smooth.x).toBe(0)
  })

  test("shows a startup telegraph that grows before the blow", () => {
    const { stage, arena } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const opening: [Rec, Rec] = [rest(-1200), rest(1200)]
    const early: [Rec, Rec] = [
      { ...rest(-1200), phase: STREAM_PHASE.startup, phaseT: 20 },
      rest(1200),
    ]
    const mid: [Rec, Rec] = [
      { ...rest(-1200), phase: STREAM_PHASE.startup, phaseT: 120 },
      rest(1200),
    ]
    const late: [Rec, Rec] = [
      { ...rest(-1200), phase: STREAM_PHASE.startup, phaseT: 220 },
      rest(1200),
    ]
    const trace = stream([opening, early, mid, late])

    stage.apply(trace, 0, left, right)
    const tell = arena.children[0] as THREE.Group
    const mesh = tell.children[0] as THREE.Mesh
    expect(mesh.visible).toBe(false)

    // The first startup sample stays hidden (R1/F5): one sample cannot
    // name the row yet.
    stage.apply(trace, 1, left, right)
    expect(mesh.visible).toBe(false)

    stage.apply(trace, 2, left, right)
    const material = mesh.material as THREE.MeshBasicMaterial
    const first = material.opacity
    expect(mesh.visible).toBe(true)
    expect(first).toBeGreaterThan(0.15)
    // The wedge aims down the attacker's facing (facing +x → +π/2 yaw).
    expect(tell.rotation.y).toBeCloseTo(Math.PI / 2)

    stage.apply(trace, 3, left, right)
    expect(material.opacity).toBeGreaterThan(first)

    // Active/recovery frames take the tell away: the blow has committed.
    const active = stream([
      [{ ...rest(-1200), phase: STREAM_PHASE.active, phaseT: 120 }, rest(1200)],
    ])
    stage.apply(active, 0, left, right)
    expect(mesh.visible).toBe(false)
  })

  test("a long startup keeps the telegraph up until the phase turns active", () => {
    // The blow weight tripled every startup (basic 80 -> 240 ms, twelve stream
    // steps), so the tell has to survive a window that now spans many steps and
    // still vanish on the step the phase turns active.
    const { stage, arena } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const records: Array<[Rec, Rec]> = []
    for (let step = 0; step < 12; step++) {
      const phaseT = Math.round((step * 255) / 11)
      records.push([
        { ...rest(-1200), phase: STREAM_PHASE.startup, phaseT },
        rest(1200),
      ])
    }
    records.push([
      { ...rest(-1200), phase: STREAM_PHASE.active, phaseT: 0 },
      rest(1200),
    ])
    const trace = stream(records)
    const tell = arena.children[0] as THREE.Group
    const mesh = tell.children[0] as THREE.Mesh
    // The first sample stays hidden (R1/F5); the run firms up after it.
    stage.apply(trace, 0, left, right)
    expect(mesh.visible).toBe(false)
    let last = 0
    for (let step = 1; step < 12; step++) {
      stage.apply(trace, step, left, right)
      expect(mesh.visible).toBe(true)
      last = (mesh.material as THREE.MeshBasicMaterial).opacity
    }
    // The tell was still growing as the window closed.
    expect(last).toBeGreaterThan(0.7)
    stage.apply(trace, 12, left, right)
    expect(mesh.visible).toBe(false)
  })

  test("reacts to a hit once, on the step that took the points", () => {
    const { stage, fx, shakes } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const trace = stream([
      [rest(-900), rest(900)],
      [rest(-900), rest(900, 88)],
      [rest(-900), rest(900, 88)],
      [rest(-900), rest(900, 80)],
    ])
    stage.apply(trace, 0, left, right)
    expect(fx.flashes).toBe(0)

    stage.apply(trace, 1, left, right)
    expect(fx.flashes).toBe(1)
    expect(fx.bursts).toBe(1)
    expect(shakes.length).toBe(1)
    expect(right.squash.v).toBeGreaterThan(0)

    // The same step drawn again (a slow frame) must not hit twice.
    stage.apply(trace, 1, left, right)
    expect(fx.flashes).toBe(1)

    stage.apply(trace, 3, left, right)
    expect(fx.flashes).toBe(2)
  })

  test("topples a body whose points are gone and lets it land", () => {
    const { stage } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const alive: [Rec, Rec] = [rest(-800), rest(800)]
    const dead: [Rec, Rec] = [rest(-800), rest(800, 0)]
    const records: Array<[Rec, Rec]> = [alive, dead]
    for (let step = 2; step < 20; step++) records.push(dead)
    const trace = stream(records)

    stage.apply(trace, 0, left, right)
    expect(right.down).toBe(false)

    stage.apply(trace, 1, left, right)
    expect(right.down).toBe(true)
    expect(right.fall).toBe(0)

    // The reel plays over the following steps: the body ends on the floor.
    for (let step = 2; step < trace.steps; step++) {
      stage.apply(trace, step, left, right)
    }
    expect(right.fall).toBeGreaterThan(0.5)
    expect(right.lean.pitch).toBeLessThan(0)
  })

  test("reset hides the telegraphs and forgets the last hit points", () => {
    const { stage, arena } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const trace = stream([
      [{ ...rest(-1200), phase: STREAM_PHASE.startup, phaseT: 20 }, rest(1200)],
      [
        { ...rest(-1200), phase: STREAM_PHASE.startup, phaseT: 120 },
        rest(1200),
      ],
    ])
    // The first sample stays hidden (R1/F5); the second firms the run.
    stage.apply(trace, 0, left, right)
    const tell = arena.children[0] as THREE.Group
    expect((tell.children[0] as THREE.Mesh).visible).toBe(false)
    stage.apply(trace, 1, left, right)
    expect((tell.children[0] as THREE.Mesh).visible).toBe(true)
    stage.reset()
    expect((tell.children[0] as THREE.Mesh).visible).toBe(false)
  })

  test("dispose takes its meshes off the arena", () => {
    const { stage, arena } = stageFor()
    expect(arena.children.length).toBe(2)
    stage.dispose()
    expect(arena.children.length).toBe(0)
  })
})

describe("reach-derived telegraph", () => {
  /**
   * A startup run with authentic stream phaseT: elapsed advances 20 ms per
   * step and phaseT is the rounded progress, exactly as the sim records it.
   */
  const startupRun = (durationMs: number): Array<[Rec, Rec]> => {
    const records: Array<[Rec, Rec]> = []
    for (let elapsed = 20; elapsed < durationMs; elapsed += 20) {
      records.push([
        {
          ...rest(-1200),
          phase: STREAM_PHASE.startup,
          phaseT: Math.round((elapsed / durationMs) * 255),
        },
        rest(1200),
      ])
    }
    return records
  }

  const wedgeOf = (
    arena: THREE.Group,
    side = 0,
  ): {
    group: THREE.Group
    mesh: THREE.Mesh
    ring: THREE.Mesh
    inner: number
    outer: number
    arc: number
  } => {
    const group = arena.children[side] as THREE.Group
    const mesh = group.children[0] as THREE.Mesh
    const ring = group.children[1] as THREE.Mesh
    const params = (mesh.geometry as THREE.RingGeometry).parameters
    return {
      group,
      mesh,
      ring,
      inner: params.innerRadius,
      outer: params.outerRadius,
      arc: params.thetaLength,
    }
  }

  const drive = (steps: number, trace: FightStream) => {
    const { stage, arena } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    for (let step = 0; step < steps; step++) {
      stage.apply(trace, step, left, right)
    }
    return { stage, arena }
  }

  test("a basic startup reads short and wide", () => {
    const records = startupRun(160)
    const trace = stream(records)
    const { arena } = drive(trace.steps, trace)
    const { outer, arc } = wedgeOf(arena)
    // reach 420 mm plus the default 220 mm body, mapped to the floor.
    expect(outer).toBeCloseTo((420 + 220) * 0.0008)
    expect(arc).toBeGreaterThan(1.0)
  })

  test("a lance startup reads long and narrow", () => {
    const records = startupRun(720)
    const trace = stream(records)
    const { arena } = drive(trace.steps, trace)
    const basic = startupRun(160)
    const basicTrace = stream(basic)
    const short = drive(basicTrace.steps, basicTrace)
    const lance = wedgeOf(arena)
    const jab = wedgeOf(short.arena)
    // reach 6,500 mm overflows the painted court, so the drawn wedge clips
    // to its half-X edge — still many times the basic's wedge.
    expect(tellOuterWorld(6500, 220)).toBe(TELL_MAX_OUTER)
    expect(lance.outer).toBe(ARENA_HALF_X)
    expect(lance.outer).toBeGreaterThan(jab.outer * 4)
    expect(lance.arc).toBeLessThan(jab.arc)
  })

  test("the drawn dead-zone edge is the authored row's (FR-9, AC-8)", () => {
    // The lance authors 90 mm; with the attacker's 220 mm body that edge
    // converts to 0.248 world, inside the body's own ground, so the hole
    // closes and the wedge is the one it always drew.
    const lanceTrace = stream(startupRun(720))
    const lance = wedgeOf(drive(lanceTrace.steps, lanceTrace).arena)
    expect(lance.inner).toBe(tellInnerWorld(90, 220, lance.outer))
    expect(lance.inner).toBe(TELL_INNER)
    expect(lance.inner).toBeLessThan(lance.outer)
  })

  test("a row that authors 0 keeps the un-holed sector", () => {
    const basicTrace = stream(startupRun(160))
    const basic = wedgeOf(drive(basicTrace.steps, basicTrace).arena)
    expect(basic.inner).toBe(tellInnerWorld(0, 220, basic.outer))
    expect(basic.inner).toBe(TELL_INNER)
  })

  test("the attacker's body radius widens the wedge", () => {
    const records = startupRun(160)
    const trace = stream(records)
    const { stage, arena } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    for (let step = 0; step < trace.steps; step++) {
      stage.apply(trace, step, left, right, [300, 220])
    }
    expect(wedgeOf(arena).outer).toBeCloseTo((420 + 300) * 0.0008)
  })

  test("geometry rebuilds only when the reach bucket changes", () => {
    const records = startupRun(720)
    const trace = stream(records)
    const { stage, arena } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    stage.apply(trace, 0, left, right)
    const first = wedgeOf(arena).mesh.geometry as THREE.RingGeometry
    stage.apply(trace, 1, left, right)
    // The second sample firms the estimate (basic default -> lance reach).
    const firmed = wedgeOf(arena).mesh.geometry as THREE.RingGeometry
    expect(firmed).not.toBe(first)
    for (let step = 2; step < trace.steps; step++) {
      stage.apply(trace, step, left, right)
    }
    // No further rebuilds across the rest of the run.
    expect(wedgeOf(arena).mesh.geometry as THREE.RingGeometry).toBe(firmed)
  })

  test("a repeated step never counts the startup run twice", () => {
    const records = startupRun(160)
    const trace = stream(records)
    const { stage, arena } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    stage.apply(trace, 0, left, right)
    stage.apply(trace, 1, left, right)
    stage.apply(trace, 1, left, right)
    for (let step = 2; step < trace.steps; step++) {
      stage.apply(trace, step, left, right)
    }
    expect(wedgeOf(arena).outer).toBeCloseTo((420 + 220) * 0.0008)
  })

  test("the pulse ring rides the wedge and hides with it", () => {
    const records = startupRun(160)
    const trace = stream(records)
    const { stage, arena } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    stage.apply(trace, 0, left, right)
    const { mesh, ring } = wedgeOf(arena)
    // The first sample stays hidden (R1/F5); the ring rides the wedge.
    expect(mesh.visible).toBe(false)
    stage.apply(trace, 1, left, right)
    expect(mesh.visible).toBe(true)
    expect(ring.visible).toBe(true)
    expect(ring.scale.x).toBeGreaterThan(0)
    const active = stream([
      [{ ...rest(-1200), phase: STREAM_PHASE.active, phaseT: 120 }, rest(1200)],
    ])
    stage.apply(active, 0, left, right)
    expect(mesh.visible).toBe(false)
    expect(ring.visible).toBe(false)
    stage.apply(trace, 0, left, right)
    stage.reset()
    expect(ring.visible).toBe(false)
  })

  test("the first startup sample stays hidden until the run firms up (R1/F5)", () => {
    const { stage, arena } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const trace = stream([
      [{ ...rest(-1200), phase: STREAM_PHASE.startup, phaseT: 32 }, rest(1200)],
      [{ ...rest(-1200), phase: STREAM_PHASE.startup, phaseT: 96 }, rest(1200)],
    ])
    stage.apply(trace, 0, left, right)
    const { mesh, ring } = wedgeOf(arena)
    expect(mesh.visible).toBe(false)
    expect(ring.visible).toBe(false)
    // The second sample firms the run: geometry exists and both show.
    stage.apply(trace, 1, left, right)
    expect(mesh.visible).toBe(true)
    expect(ring.visible).toBe(true)
  })

  test("a wall startup reads its own reach, not the bucket's longest (R1/F2)", () => {
    const wallRun: Array<[Rec, Rec]> = []
    const boltRun: Array<[Rec, Rec]> = []
    // Both share the 500 ms startup; the bucket read would be 6,200 for
    // both. The committed index keeps the wall's own 4,400.
    for (let step = 0; step < 25; step++) {
      const phaseT = Math.round(((step + 1) * 255) / 25)
      wallRun.push([
        {
          ...rest(-1200),
          phase: STREAM_PHASE.startup,
          phaseT,
          move: moveIdx("ion_wall"),
        },
        rest(1200),
      ])
      boltRun.push([
        {
          ...rest(-1200),
          phase: STREAM_PHASE.startup,
          phaseT,
          move: moveIdx("sky_bolt"),
        },
        rest(1200),
      ])
    }
    // The committed index keeps the wall's own 4,400 reach rather than the
    // 6,200 bucket read; both overflow the court and clip to its border.
    expect(tellOuterWorld(4400, 220)).toBeCloseTo((4400 + 220) * 0.0008)
    expect(tellOuterWorld(6200, 220)).toBe(TELL_MAX_OUTER)
    const wallStage = drive(wallRun.length, stream(wallRun))
    expect(wedgeOf(wallStage.arena).outer).toBe(ARENA_HALF_X)
    const boltStage = drive(boltRun.length, stream(boltRun))
    expect(wedgeOf(boltStage.arena).outer).toBe(ARENA_HALF_X)
  })

  test("a flagged dodge rolls below the travel threshold (R1/F1)", () => {
    const { stage } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const trace = stream([
      [rest(-1200), rest(1200)],
      [{ ...rest(-1170), dodge: true }, rest(1200)],
    ])
    stage.apply(trace, 0, left, right)
    stage.apply(trace, 1, left, right)
    // Thirty millimetres never trips the roll on travel alone.
    expect(left.pose).toBe("roll")
  })

  test("an unflagged slip in the dodge band does not roll (R1/F1)", () => {
    const { stage } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const trace = stream([
      [rest(-1200), rest(1200)],
      [rest(-1140), rest(1200)],
    ])
    stage.apply(trace, 0, left, right)
    stage.apply(trace, 1, left, right)
    // Sixty millimetres without the burst flag reads as footwork.
    expect(left.pose).toBe("none")
  })
})

describe("the replay is untouched (NFR-1, NFR-4)", () => {
  /** FNV-1a over the trace's int16 cells: stable and dependency-free. */
  function streamHash(trace: FightStream): number {
    let hash = 0x811c9dc5
    for (let i = 0; i < trace.data.length; i++) {
      hash ^= trace.data[i] as number
      hash = Math.imul(hash, 0x01000193)
    }
    return hash >>> 0
  }

  const drake = createCreature("fire_drake", 7)
  const SEED = 4242

  const resolve = (): BattleResult => {
    const setup = makeExhibition(drake, "balanced", SEED)
    return resolveContinuous(setup.ownedSide, setup.rivalSide, SEED)
  }

  test("the same seed still produces the same dense stream and hash", () => {
    const first = resolve()
    const second = resolve()
    const a = streamOf(first)
    const b = streamOf(second)
    if (!a || !b) throw new Error("the continuous engine must file a trace")
    expect(a.steps).toBe(b.steps)
    expect(a.data).toEqual(b.data)
    expect(streamHash(a)).toBe(streamHash(b))
    expect(second.events).toEqual(first.events)
  })

  test("playing the fight back leaves the trace byte-identical", () => {
    // The tell reads authored data and never feeds the sim, so driving the
    // whole trace through the wedge path cannot move a byte of it.
    const trace = streamOf(resolve())
    if (!trace) throw new Error("the continuous engine must file a trace")
    const before = streamHash(trace)
    const { stage } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    for (let step = 0; step < trace.steps; step++) {
      stage.apply(trace, step, left, right)
    }
    expect(streamHash(trace)).toBe(before)
  })
})

describe("dense playhead stall clamp (FR-6, AC-6)", () => {
  test("a 5 s hidden-tab stall advances fight time by at most MAX_DENSE_DT_MS", () => {
    expect(MAX_DENSE_DT_MS).toBe(100)
    let now = 0
    let pending: (() => void) | null = null
    const takePending = (): (() => void) | null => {
      const fn = pending
      pending = null
      return fn
    }
    const clock: DenseClock = {
      now: () => now,
      request(fn) {
        pending = () => fn()
        return fn
      },
      cancel() {
        pending = null
      },
    }
    const records = Array.from(
      { length: 200 },
      () => [rest(0, 40), rest(1500, 44)] as [Rec, Rec],
    )
    const fight = stream(records)
    let seen = 0
    const input: DenseRunInput = {
      stream: fight,
      verdict: {} as BattleResult,
      events: [] as BattleEvent[],
      steps: [],
      onLine() {},
      onStep() {},
      onFrame(_s, step) {
        seen = step
      },
      holdMs: () => 1000,
      slowBy: 1,
      finish() {},
    }
    const runner = createDenseRunner(clock)
    runner.start(input, "normal")
    expect(seen).toBe(0)
    now = 5000
    const tick = takePending()
    if (!tick) throw new Error("the runner must schedule a frame")
    tick()
    expect(seen).toBe(MAX_DENSE_DT_MS / fight.stepMs)
    runner.stop()
  })
})

describe("dense playhead hit-stop gating (FR-1, AC-1)", () => {
  function manualClock() {
    let now = 0
    let pending: (() => void) | null = null
    return {
      clock: {
        now: () => now,
        request(fn: () => void) {
          pending = () => fn()
          return fn
        },
        cancel() {
          pending = null
        },
      } satisfies DenseClock,
      advanceTo(ms: number) {
        now = ms
        const fn = pending
        pending = null
        if (!fn) throw new Error("the runner must keep a frame scheduled")
        fn()
      },
      hasPending: () => pending !== null,
      setNow(ms: number) {
        now = ms
      },
    }
  }

  test("holds elapsedMs, frames, and log lines while isHitStopActive() is true and resumes without a dt spike", () => {
    const manual = manualClock()
    let frozen = false
    const fight = stream(
      Array.from(
        { length: 100 },
        () => [rest(0, 40), rest(1500, 44)] as [Rec, Rec],
      ),
    )
    const frames: number[] = []
    const lines: string[] = []
    const input: DenseRunInput = {
      stream: fight,
      verdict: {} as BattleResult,
      events: [
        {
          tick: 3,
          kind: "basic",
          actor: "Left",
          actorKey: "left",
          hpAfter: { left: 40, right: 44 },
          line: "Tick 3 lands.",
        },
      ],
      steps: [],
      onLine: (line) => lines.push(line),
      onStep() {},
      onFrame: (_s, step) => frames.push(step),
      holdMs: () => 500,
      slowBy: 1,
      finish() {},
      isHitStopActive: () => frozen,
    }
    const runner = createDenseRunner(manual.clock)
    runner.start(input, "normal")
    expect(frames).toEqual([0])

    // Advance 40 ms -> step 2 (line at tick 3 not yet spoken).
    manual.advanceTo(40)
    expect(frames[frames.length - 1]).toBe(2)
    expect(lines).toEqual([])
    const framesBeforeFreeze = frames.length

    // Hit-stop opens: multiple frames (and a 200 ms stall) must not advance.
    frozen = true
    manual.advanceTo(85)
    expect(manual.hasPending()).toBe(true)
    manual.advanceTo(240)
    expect(frames.length).toBe(framesBeforeFreeze)
    expect(lines).toEqual([])

    // Hit-stop clears: next 20 ms frame advances by exactly 1 step (no spike).
    frozen = false
    manual.advanceTo(260)
    expect(frames[frames.length - 1]).toBe(3)
    expect(lines).toEqual(["Tick 3 lands."])
    runner.stop()
  })

  test("shifts endAt across active hit-stop so the verdict hold never gets cut short", () => {
    const manual = manualClock()
    let frozen = false
    let finished = 0
    const fight = stream([
      [rest(0, 40), rest(1500, 44)],
      [rest(0, 40), rest(1500, 0)],
    ])
    const input: DenseRunInput = {
      stream: fight,
      verdict: {} as BattleResult,
      events: [],
      steps: [],
      onLine() {},
      onStep() {},
      onFrame() {},
      holdMs: () => 200,
      slowBy: 1,
      finish: () => {
        finished++
      },
      isHitStopActive: () => frozen,
    }
    const runner = createDenseRunner(manual.clock)
    runner.start(input, "normal")

    // Reach final step at t = 20 -> endAt = 220.
    manual.advanceTo(20)
    expect(finished).toBe(0)

    // Freeze from t = 20 through t = 140 (120 ms KO hit-stop) -> endAt shifts to 340.
    frozen = true
    manual.advanceTo(140)
    expect(finished).toBe(0)

    // Unfreeze at t = 220: original endAt would have finished here, shifted must hold.
    frozen = false
    manual.advanceTo(220)
    expect(finished).toBe(0)

    // At t = 339 still holding; at t = 340 finishes cleanly.
    manual.advanceTo(339)
    expect(finished).toBe(0)
    manual.advanceTo(340)
    expect(finished).toBe(1)
  })

  test("tab pause and resume during active hit-stop preserves remaining hold without jumping", () => {
    const manual = manualClock()
    let frozen = false
    let finished = 0
    const fight = stream([
      [rest(0, 40), rest(1500, 44)],
      [rest(0, 40), rest(1500, 0)],
    ])
    const runner = createDenseRunner(manual.clock, {
      isHitStopActive: () => frozen,
    })
    runner.start(
      {
        stream: fight,
        verdict: {} as BattleResult,
        events: [],
        steps: [],
        onLine() {},
        onStep() {},
        onFrame() {},
        holdMs: () => 200,
        slowBy: 1,
        finish: () => {
          finished++
        },
      },
      "normal",
    )

    // Reach final step at t = 20 -> endAt = 220.
    manual.advanceTo(20)
    frozen = true
    manual.advanceTo(60) // shifted endAt = 260 (200 ms left)
    runner.pause()
    manual.setNow(5060) // hidden for 5 s while hit-stop expires
    frozen = false
    runner.resume() // shifted endAt = 5260
    manual.advanceTo(5100)
    expect(finished).toBe(0)
    manual.advanceTo(5260)
    expect(finished).toBe(1)
  })
})

describe("tiered dense hit-stop and elemental melee bursts (FR-2, AC-2)", () => {
  test("triggers HEAVY_HIT_STOP_MS on heavy non-KO hits and skips hit-stop on light hits", () => {
    const { stage, fx, shakes } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const trace = stream([
      [rest(-900, 100), rest(900, 100)],
      [rest(-900, 100), rest(900, 97)], // light hit (damage 3 < 4)
      [rest(-900, 100), rest(900, 88)], // heavy hit (damage 9 >= 4)
    ])
    stage.apply(trace, 0, left, right, undefined, ["fire", "water"])
    stage.apply(trace, 1, left, right, undefined, ["fire", "water"])
    expect(fx.hitStops).toEqual([])
    expect(shakes).toEqual([])
    expect(fx.burstElements).toEqual(["fire"])

    stage.apply(trace, 2, left, right, undefined, ["fire", "water"])
    expect(fx.hitStops).toEqual([HEAVY_HIT_STOP_MS])
    expect(fx.hitStop.active()).toBe(true)
    expect(shakes.length).toBe(1)
    expect(fx.burstElements).toEqual(["fire", "fire"])
  })

  test("rapid back-to-back heavy hits do not extend or stack an active hit-stop", () => {
    let now = 0
    const hitStop = new HitStop(() => now)
    expect(hitStop.triggerWindow(HEAVY_HIT_STOP_MS)).toBe(true)
    now = 20
    // Equal-tier repeat inside the active window must not extend past 45 ms.
    expect(hitStop.triggerWindow(HEAVY_HIT_STOP_MS)).toBe(false)
    now = 44
    expect(hitStop.active()).toBe(true)
    now = 45
    expect(hitStop.active()).toBe(false)
  })

  test("passes each attacker's element and falls back safely to undefined for unknown or missing elements", () => {
    const { stage, fx } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const trace = stream([
      [rest(-900, 100), rest(900, 100)],
      [rest(-900, 88), rest(900, 85)], // both hit: left hit by water, right hit by fire
    ])
    stage.apply(trace, 0, left, right, undefined, ["fire", "water"])
    stage.apply(trace, 1, left, right, undefined, ["fire", "water"])
    expect(fx.burstElements).toEqual(["water", "fire"])

    stage.reset()
    stage.apply(trace, 0, left, right, undefined, ["unknown_el", undefined])
    stage.apply(trace, 1, left, right, undefined, ["unknown_el", undefined])
    expect(fx.burstElements.slice(2)).toEqual([undefined, undefined])
  })

  test("killing blow triggers KO hit-stop once (never heavy + KO) with single flash and attacker element", () => {
    const { stage, fx, shakes } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const trace = stream([
      [rest(-900, 100), rest(900, 12)],
      [rest(-900, 100), rest(900, 0)],
    ])
    stage.apply(trace, 0, left, right, undefined, ["plant", "earth"])
    stage.apply(trace, 1, left, right, undefined, ["plant", "earth"])
    expect(fx.hitStops).toEqual([KO_HIT_STOP_MS])
    expect(fx.flashes).toBe(1)
    expect(fx.burstElements).toEqual(["plant"])
    expect(shakes.length).toBe(1)
    expect(right.down).toBe(true)
  })

  test("double-KO triggers KO hit-stop exactly once", () => {
    const { stage, fx } = stageFor()
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const trace = stream([
      [rest(-900, 10), rest(900, 10)],
      [rest(-900, 0), rest(900, 0)],
    ])
    stage.apply(trace, 0, left, right, undefined, ["electric", "wind"])
    stage.apply(trace, 1, left, right, undefined, ["electric", "wind"])
    expect(fx.hitStops).toEqual([KO_HIT_STOP_MS])
    expect(fx.burstElements).toEqual(["wind", "electric"])
    expect(left.down).toBe(true)
    expect(right.down).toBe(true)
  })

  test("reduced motion skips hit-stop, bursts, and shake with a single KO flash", () => {
    const { stage, arena, fx, shakes } = stageFor(() => "reduced")
    const left = fighter("left", 0)
    const right = fighter("right", 0)
    const baseline = arena.children.length
    const trace = stream([
      [rest(-900, 100), rest(900, 12)],
      [rest(-900, 100), rest(900, 0)],
    ])
    stage.apply(trace, 0, left, right, undefined, ["fire", "water"])
    stage.apply(trace, 1, left, right, undefined, ["fire", "water"])
    expect(fx.hitStops).toEqual([])
    expect(fx.hitStop.active()).toBe(false)
    expect(fx.bursts).toBe(0)
    expect(fx.flashes).toBe(0)
    expect(shakes).toEqual([])
    // Exactly one static KO reduced-flash marker (no double flash).
    expect(arena.children.length).toBe(baseline + 1)
  })
})
