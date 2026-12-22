import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import type { CreatureDissolveHandle } from "../creature-fx"
import type { FaceEyes } from "../face-motion"
import { retireMorningAfterTint } from "../scene-logic"
import { disposeObject3D } from "../scene-utils"
import type { GeometryBroker } from "../voxel/broker"
import { computeGeometry } from "../voxel/compute"
import type { GeometryPayload, GeometryRequest } from "../voxel/protocol"
import { createApi } from "./api"
import { updateRanch } from "./frame"
/**
 * Ranch frame — the morning-after leg (postcup_morning_after FR-2/FR-3):
 * the ceremony owns the pose while active, settles into the day-long idle
 * tint, and hands the legs back to the idle leg when it's done. Real
 * Three groups drive the writers; only the machine's own dt moves
 * anything, so every expectation is deterministic.
 */
import { applyMorningAfterIdle, applyMorningAfterPose } from "./poses"
import { ranchMotionFactors } from "./profile"
import { createRanchState, type RanchState } from "./state"
import type { RanchMotionDeps } from "./types"

const HEAD_BASE_Y = 1.5
const DT = 0.0625

const deps: RanchMotionDeps = {
  scene: new THREE.Scene(),
  disposeGroup: () => {},
  onCreatureMoved: () => {},
  pileX: 0,
  pileZ: 0,
}

/** Boot a minimal ranch state with a named rig the pose writers can read. */
function boot(): { s: RanchState; head: THREE.Mesh; body: THREE.Mesh } {
  const s = createRanchState(deps)
  const root = new THREE.Group()
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshLambertMaterial(),
  )
  body.name = "body"
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.5, 0.5),
    new THREE.MeshLambertMaterial(),
  )
  head.name = "head"
  head.position.set(0, HEAD_BASE_Y, 0.4)
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.2, 0.5),
    new THREE.MeshLambertMaterial(),
  )
  tail.name = "tail"
  tail.position.set(0, 0.8, -0.6)
  root.add(body, head, tail)
  const eyes: FaceEyes = {}
  s.creatureGroup = root
  s.rigParts = { body, head, tail, eyes }
  s.headBaseY = HEAD_BASE_Y
  return { s, head, body }
}

/** Frame steps; every step advances the sim clock by dt. */
function steps(s: RanchState, n: number): void {
  for (let i = 1; i <= n; i++) {
    updateRanch(s, i * DT, DT, true)
  }
}

describe("ranch frame — the morning-after leg (FR-2/FR-3)", () => {
  test("the ceremony drives the creature's pose through the frame loop", () => {
    const { s, head } = boot()
    s.morningAfter.begin(
      { class: "title", amplifiers: [], bossId: null },
      false,
    )
    steps(s, 24)
    expect(s.morningAfterActive).toBe(true)
    expect(head.rotation.x).toBeLessThan(0)
    expect(head.position.y).toBeGreaterThan(HEAD_BASE_Y)
  })

  test("a long run settles the ceremony and holds the soft day tint", () => {
    const { s, head, body } = boot()
    s.morningAfter.begin(
      { class: "title", amplifiers: [], bossId: null },
      false,
    )
    steps(s, 400)
    expect(s.morningAfterActive).toBe(false)
    const emissive = (body.material as THREE.MeshLambertMaterial).emissive
    expect(emissive.r).toBe(0)
    // The day tint keeps the proud bearing, softly, all day (FR-3).
    expect(head.rotation.x).toBeLessThan(0)
    expect(head.rotation.x).toBeGreaterThan(-0.12)
  })

  test("the night settle clears the tint — the idle pose returns to rest", () => {
    const { s, head } = boot()
    s.morningAfter.begin(
      { class: "title", amplifiers: [], bossId: null },
      false,
    )
    steps(s, 400)
    retireMorningAfterTint(s.morningAfterTint, 13)
    expect(s.morningAfterTint.active).toBe(false)
    steps(s, 4)
    expect(Math.abs(head.rotation.x)).toBe(0)
    expect(head.position.y).toBe(HEAD_BASE_Y)
  })

  test("a player intent during the ceremony hands the creature back", () => {
    const { s } = boot()
    s.morningAfter.begin(
      { class: "title", amplifiers: [], bossId: null },
      false,
    )
    steps(s, 4)
    expect(s.morningAfterActive).toBe(true)
    s.morningAfter.dismiss()
    updateRanch(s, 5 * DT, DT, true)
    expect(s.morningAfterActive).toBe(true)
    steps(s, 20)
    expect(s.morningAfterActive).toBe(false)
  })

  test("reduced motion holds the outcome pose from the very first frame", () => {
    const { s, head, body } = boot()
    s.morningAfter.begin({ class: "title", amplifiers: [], bossId: null }, true)
    updateRanch(s, DT, DT, true)
    expect(head.rotation.x).toBeLessThan(0)
    const emissive = (body.material as THREE.MeshLambertMaterial).emissive
    expect(emissive.r).toBeGreaterThan(0)
  })
})

// The writer imports keep the twin contract visible in one file: the
// ceremony may use the strongest form, the tint only the soft one — the
// apply* helpers are exercised directly in ranch/morning-after.test.ts.
void applyMorningAfterPose
void applyMorningAfterIdle

// ---------------------------------------------------------------------------
// The frame is the single place factors are derived: every frame, from the
// live rig's archetype, stage and calm flag. Nothing is latched in a module,
// so a dense field, a mid-ceremony swap or a paused tab cannot strand a
// stale factor (FR-2/FR-5, AC-2/AC-5).
// ---------------------------------------------------------------------------

/** Sample the breath at its own peak for a factor set: sin(t * 2 * tempo)
 * is 1 there, so the readout isolates amplitude from the tempo retiming. */
function peakT(
  archetypeId: string,
  stage: "baby" | "juvenile" | "champion",
  calm = false,
): number {
  return Math.PI / (4 * ranchMotionFactors(archetypeId, stage, calm).tempo)
}

function factorBoot(
  archetypeId: string,
  stage: "baby" | "juvenile" | "champion",
) {
  const rig = boot()
  rig.s.archetypeId = archetypeId
  rig.s.currentStage = stage
  return rig
}

describe("ranch frame — per-frame factor derivation (FR-2/FR-5, AC-2/AC-5)", () => {
  test("two creatures in one dense field keep independent factors", () => {
    const heavy = factorBoot("bovine", "champion")
    const light = factorBoot("falcon", "baby")
    const heavyT = peakT("bovine", "champion")
    const lightT = peakT("falcon", "baby")
    updateRanch(heavy.s, heavyT, DT, true)
    // Breath squash/stretch writes Y = 1 + profile.breathAmp * amplitude.
    const first = heavy.body.scale.y
    updateRanch(light.s, lightT, DT, true)
    const other = light.body.scale.y
    expect(other).not.toBeCloseTo(first, 6)
    // Running the other creature in between does not alter the first one.
    updateRanch(heavy.s, heavyT, DT, true)
    expect(heavy.body.scale.y).toBeCloseTo(first, 12)
    // Each matches its own freshly derived factor exactly.
    expect(first).toBeCloseTo(
      1 + 0.035 * ranchMotionFactors("bovine", "champion", false).amplitude,
      12,
    )
    expect(other).toBeCloseTo(
      1 + 0.035 * ranchMotionFactors("falcon", "baby", false).amplitude,
      12,
    )
  })

  test("an unknown archetype keeps its stage factor and stays finite", () => {
    const rig = factorBoot("mystery_beast", "champion")
    updateRanch(rig.s, peakT("mystery_beast", "champion"), DT, true)
    const f = ranchMotionFactors("mystery_beast", "champion", false)
    expect(f.amplitude).toBeCloseTo(1.15, 12)
    expect(rig.body.scale.y).toBeCloseTo(1 + 0.035 * f.amplitude, 12)
    expect(Number.isFinite(rig.head.position.y)).toBe(true)
  })

  test("reduced motion damps the frame's factor toward neutral", () => {
    const full = factorBoot("bovine", "champion")
    const calm = factorBoot("bovine", "champion")
    calm.s.reducedMotion = true
    updateRanch(full.s, peakT("bovine", "champion"), DT, true)
    updateRanch(calm.s, peakT("bovine", "champion", true), DT, true)
    expect(Math.abs(calm.body.scale.y - 1)).toBeLessThan(
      Math.abs(full.body.scale.y - 1),
    )
    expect(calm.body.scale.y).toBeCloseTo(
      1 + 0.035 * ranchMotionFactors("bovine", "champion", true).amplitude,
      12,
    )
  })

  test("a mid-ceremony evolution swap retargets the factor with no latch", async () => {
    const rig = factorBoot("bovine", "baby")
    let done = 0
    createApi(rig.s).startEvolution("draconic", 7, "juvenile", () => done++)
    for (let i = 1; i <= 200; i++) updateRanch(rig.s, i * DT, DT, true)
    // The swap's async rebuild mounts the juvenile rig; drain it before
    // reading the latched identity.
    await rig.s.pendingRebuild
    expect(done).toBe(1)
    expect(rig.s.currentStage).toBe("juvenile")
    // The swap rebuilt the rig and the frame must read its new archetype,
    // not the identity it started the ceremony with.
    expect(rig.s.archetypeId).toBe("draconic")
    expect(Number.isFinite(rig.s.creatureGroup?.scale.x ?? Number.NaN)).toBe(
      true,
    )
  })

  test("paused and overlong frames never produce NaN or skip a phase", () => {
    const rig = factorBoot("draconic", "champion")
    createApi(rig.s).startRest()
    for (let i = 1; i <= 200; i++) {
      // A hidden tab reports dt=0; a long stall reports an oversized dt the
      // machines clamp internally. Neither may move phase order or NaN a pose.
      updateRanch(rig.s, i * DT, i % 3 === 0 ? 4 : 0, true)
      expect(Number.isFinite(rig.body.scale.y)).toBe(true)
      expect(Number.isFinite(rig.head.position.y)).toBe(true)
      expect(Number.isFinite(rig.s.creatureGroup?.position.y ?? 0)).toBe(true)
    }
    expect(rig.s.restActive).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Growth-evolution dissolve/reconstruct FX (FR-1, FR-2, FR-6, FR-7):
// dissolve-out rides the glow, holds through the async swap, and the incoming
// rig reconstructs in on the clamped frame clock. Send-off never dissolves;
// failures/cancellations/day straddles/reduced toggles clamp inert.
// ---------------------------------------------------------------------------

interface PendingEvolutionGeometry {
  request: GeometryRequest
  resolve: (payload: GeometryPayload) => void
  reject: (error: Error) => void
}

function deferredEvolutionBroker() {
  const pending: PendingEvolutionGeometry[] = []
  const broker: GeometryBroker = {
    request(request) {
      return new Promise<GeometryPayload>((resolve, reject) => {
        pending.push({ request, resolve, reject })
      })
    },
    cancel() {
      return false
    },
    dispose() {},
  }
  const respond = (index: number): void => {
    const entry = pending[index]
    if (!entry) throw new Error(`no pending geometry request at ${index}`)
    entry.resolve(computeGeometry(entry.request))
  }
  const reject = (index: number, error: Error): void => {
    const entry = pending[index]
    if (!entry) throw new Error(`no pending geometry request at ${index}`)
    entry.reject(error)
  }
  return { broker, pending, respond, reject }
}

function fakeDissolveTarget(): CreatureDissolveHandle & {
  readonly maxDissolve: number
} {
  let dissolve = 0
  let reconstruct = 0
  let disposed = false
  let maxDissolve = 0
  return {
    get dissolve() {
      return dissolve
    },
    get reconstruct() {
      return reconstruct
    },
    get disposed() {
      return disposed
    },
    get maxDissolve() {
      return maxDissolve
    },
    setDissolve(value: number) {
      const clean = Number.isFinite(value) ? value : 0
      dissolve = Math.min(1, Math.max(0, clean))
      if (dissolve > maxDissolve) maxDissolve = dissolve
    },
    setReconstruct(value: number) {
      const clean = Number.isFinite(value) ? value : 0
      reconstruct = Math.min(1, Math.max(0, clean))
    },
    reset() {
      dissolve = 0
      reconstruct = 0
    },
    dispose() {
      disposed = true
      dissolve = 0
      reconstruct = 0
    },
  }
}

function evolutionBoot(
  archetypeId: string,
  stage: "baby" | "juvenile" | "champion",
  broker: GeometryBroker,
) {
  const scene = new THREE.Scene()
  const disposed: THREE.Group[] = []
  const localDeps: RanchMotionDeps = {
    scene,
    disposeGroup(group) {
      disposed.push(group)
      disposeObject3D(group)
      scene.remove(group)
    },
    onCreatureMoved() {},
    pileX: 0,
    pileZ: 0,
    broker,
  }
  const s = createRanchState(localDeps)
  const root = new THREE.Group()
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshLambertMaterial(),
  )
  body.name = "body"
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.5, 0.5),
    new THREE.MeshLambertMaterial(),
  )
  head.name = "head"
  head.position.set(0, HEAD_BASE_Y, 0.4)
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.2, 0.5),
    new THREE.MeshLambertMaterial(),
  )
  tail.name = "tail"
  root.add(body, head, tail)
  root.position.set(1, 0, -1)
  const target = fakeDissolveTarget()
  s.creatureGroup = root
  s.creatureDissolve = target
  s.rigParts = { body, head, tail, eyes: {} }
  s.headBaseY = HEAD_BASE_Y
  s.archetypeId = archetypeId
  s.currentStage = stage
  return { s, target, disposed, scene }
}

function runEvolutionFrames(
  s: RanchState,
  from: number,
  count: number,
  dt = DT,
): number {
  for (let i = 0; i < count; i++) {
    updateRanch(s, (from + i) * DT, dt, true)
  }
  return from + count
}

describe("ranch frame — growth evolution dissolve/reconstruct FX", () => {
  test("baby-to-juvenile dissolves through glow, holds across a slow swap, then reconstructs in", async () => {
    const fake = deferredEvolutionBroker()
    const { s, target } = evolutionBoot("draconic", "baby", fake.broker)
    const api = createApi(s)
    let done = 0
    api.startEvolution("draconic", 7, "juvenile", () => {
      done++
    })
    let frame = 0
    let lastDissolve = 0
    let sawPartial = false
    while (frame < 300 && fake.pending.length === 0) {
      updateRanch(s, frame * DT, DT, true)
      frame++
      expect(Number.isFinite(target.dissolve)).toBe(true)
      expect(Number.isFinite(target.reconstruct)).toBe(true)
      expect(target.reconstruct).toBe(0)
      expect(target.dissolve).toBeGreaterThanOrEqual(lastDissolve)
      lastDissolve = target.dissolve
      if (target.dissolve > 0 && target.dissolve < 1) sawPartial = true
    }
    expect(fake.pending.length).toBe(1)
    expect(sawPartial).toBe(true)
    expect(target.dissolve).toBe(1)
    expect(done).toBe(0)
    const outgoingRig = s.creatureGroup
    // Slow rebuild: the ceremony settles while the outgoing rig stays eroded.
    frame = runEvolutionFrames(s, frame, 200)
    expect(done).toBe(1)
    expect(target.dissolve).toBe(1)
    expect(target.reconstruct).toBe(0)
    expect(s.creatureGroup).toBe(outgoingRig)
    expect(target.disposed).toBe(false)

    fake.respond(0)
    await s.pendingRebuild
    const incoming = s.creatureDissolve
    if (!incoming) throw new Error("missing incoming dissolve handle")
    expect(s.creatureGroup).not.toBe(outgoingRig)
    expect(target.disposed).toBe(true)
    expect(incoming.dissolve).toBe(0)
    expect(incoming.reconstruct).toBe(1)
    expect(s.currentStage).toBe("juvenile")
    // Hidden-tab resume frame (dt=0) holds the reconstruction; a normal frame
    // advances it, and 0.6s at 60fps lands inert.
    updateRanch(s, frame * DT, 0, true)
    expect(incoming.reconstruct).toBe(1)
    updateRanch(s, (frame + 1) * DT, DT, true)
    expect(incoming.reconstruct).toBeGreaterThan(0)
    expect(incoming.reconstruct).toBeLessThan(1)
    runEvolutionFrames(s, frame + 2, 40)
    expect(incoming.reconstruct).toBe(0)
    expect(incoming.dissolve).toBe(0)
    expect(s.evolutionFx.phase).toBe("idle")
  })

  test("juvenile-to-champion uses the same envelope and a repeated ceremony resets cleanly", async () => {
    const fake = deferredEvolutionBroker()
    const { s, target } = evolutionBoot("draconic", "juvenile", fake.broker)
    const api = createApi(s)
    let done = 0
    api.startEvolution("draconic", 8, "champion", () => {
      done++
    })
    let frame = 0
    while (frame < 300 && fake.pending.length === 0) {
      updateRanch(s, frame * DT, DT, true)
      frame++
    }
    expect(fake.pending.length).toBe(1)
    expect(target.dissolve).toBe(1)
    fake.respond(0)
    await s.pendingRebuild
    const firstIncoming = s.creatureDissolve
    if (!firstIncoming) throw new Error("missing champion dissolve handle")
    expect(firstIncoming.reconstruct).toBe(1)
    frame = runEvolutionFrames(s, frame, 45)
    expect(done).toBe(1)
    expect(s.currentStage).toBe("champion")
    expect(firstIncoming.reconstruct).toBe(0)
    expect(s.evolutionFx.phase).toBe("idle")

    // A second growth ceremony on the now-mounted rig starts from zero again.
    let doneAgain = 0
    api.startEvolution("draconic", 9, "champion", () => {
      doneAgain++
    })
    while (frame < 600 && fake.pending.length === 1) {
      updateRanch(s, frame * DT, DT, true)
      frame++
    }
    expect(fake.pending.length).toBe(2)
    expect(firstIncoming.dissolve).toBe(1)
    expect(firstIncoming.reconstruct).toBe(0)
    fake.respond(1)
    await s.pendingRebuild
    const secondIncoming = s.creatureDissolve
    if (!secondIncoming) throw new Error("missing repeated dissolve handle")
    expect(firstIncoming.disposed).toBe(true)
    expect(secondIncoming.reconstruct).toBe(1)
    expect(secondIncoming.dissolve).toBe(0)
    runEvolutionFrames(s, frame, 45)
    expect(doneAgain).toBe(1)
    expect(secondIncoming.reconstruct).toBe(0)
    expect(secondIncoming.dissolve).toBe(0)
    expect(s.evolutionFx.phase).toBe("idle")
  })

  test("graduation send-off reuses the ceremony with zero dissolve or reconstruct", async () => {
    const fake = deferredEvolutionBroker()
    const { s, target } = evolutionBoot("draconic", "juvenile", fake.broker)
    const api = createApi(s)
    let done = 0
    api.startEvolution(
      "draconic",
      8,
      "juvenile",
      () => {
        done++
      },
      null,
      "send-off",
    )
    let frame = 0
    while (frame < 300 && fake.pending.length === 0) {
      updateRanch(s, frame * DT, DT, true)
      frame++
      expect(target.dissolve).toBe(0)
      expect(target.reconstruct).toBe(0)
      expect(s.evolutionFx.dissolve).toBe(0)
    }
    expect(fake.pending.length).toBe(1)
    expect(target.maxDissolve).toBe(0)
    fake.respond(0)
    await s.pendingRebuild
    const incoming = s.creatureDissolve
    if (!incoming) throw new Error("missing send-off dissolve handle")
    expect(incoming.dissolve).toBe(0)
    expect(incoming.reconstruct).toBe(0)
    runEvolutionFrames(s, frame, 200)
    expect(done).toBe(1)
    expect(target.maxDissolve).toBe(0)
    expect(incoming.dissolve).toBe(0)
    expect(incoming.reconstruct).toBe(0)
    expect(s.evolutionFx.phase).toBe("idle")
  })

  test("failed growth rebuild restores the outgoing rig visible and still fires onDone", async () => {
    const fake = deferredEvolutionBroker()
    const { s, target } = evolutionBoot("draconic", "baby", fake.broker)
    const api = createApi(s)
    let done = 0
    api.startEvolution("draconic", 7, "juvenile", () => {
      done++
    })
    let frame = 0
    while (frame < 300 && fake.pending.length === 0) {
      updateRanch(s, frame * DT, DT, true)
      frame++
    }
    expect(fake.pending.length).toBe(1)
    expect(target.dissolve).toBe(1)
    const outgoingRig = s.creatureGroup
    fake.reject(0, new Error("voxel build failed"))
    await s.pendingRebuild
    expect(s.creatureGroup).toBe(outgoingRig)
    expect(s.creatureDissolve).toBe(target)
    expect(target.disposed).toBe(false)
    expect(s.evolutionFx.dissolve).toBe(0)
    expect(s.evolutionFx.reconstruct).toBe(0)
    expect(target.dissolve).toBe(0)
    expect(target.reconstruct).toBe(0)
    frame = runEvolutionFrames(s, frame, 200)
    expect(done).toBe(1)
    expect(target.dissolve).toBe(0)
    expect(target.reconstruct).toBe(0)
  })

  test("superseded swap rebuild disposes its late rig; the latest mount reveals cleanly", async () => {
    const fake = deferredEvolutionBroker()
    const { s, target, disposed, scene } = evolutionBoot(
      "draconic",
      "baby",
      fake.broker,
    )
    const api = createApi(s)
    let done = 0
    api.startEvolution("draconic", 7, "juvenile", () => {
      done++
    })
    let frame = 0
    while (frame < 300 && fake.pending.length === 0) {
      updateRanch(s, frame * DT, DT, true)
      frame++
    }
    expect(fake.pending.length).toBe(1)
    const outgoingRig = s.creatureGroup
    if (!outgoingRig) throw new Error("missing outgoing rig")
    // A plain rebuild supersedes the swap's in-flight build.
    const replacement = api.rebuild("draconic", 42, "juvenile", null)
    expect(fake.pending.length).toBe(2)
    fake.respond(0)
    await Promise.resolve()
    await Promise.resolve()
    expect(s.creatureGroup).toBe(outgoingRig)
    fake.respond(1)
    await replacement
    await s.pendingRebuild
    expect(s.creatureGroup).not.toBe(outgoingRig)
    expect(disposed).toContain(outgoingRig)
    expect(scene.children.length).toBe(1)
    const incoming = s.creatureDissolve
    if (!incoming) throw new Error("missing superseded dissolve handle")
    expect(incoming.reconstruct).toBe(1)
    expect(incoming.dissolve).toBe(0)
    runEvolutionFrames(s, frame, 45)
    expect(done).toBe(1)
    // The latched target stage is superseded by the plain rebuild's stage.
    expect(s.evolutionFx.phase).toBe("idle")
    expect(target.disposed).toBe(true)
    expect(incoming.reconstruct).toBe(0)
    expect(incoming.dissolve).toBe(0)
  })

  test("clearEvolution mid-ceremony clamps dissolve inert and still fires onDone", () => {
    const fake = deferredEvolutionBroker()
    const { s, target } = evolutionBoot("draconic", "baby", fake.broker)
    const api = createApi(s)
    let done = 0
    api.startEvolution("draconic", 7, "juvenile", () => {
      done++
    })
    let frame = 0
    while (
      frame < 300 &&
      fake.pending.length === 0 &&
      (target.dissolve === 0 || target.dissolve === 1)
    ) {
      updateRanch(s, frame * DT, DT, true)
      frame++
    }
    expect(target.dissolve).toBeGreaterThan(0)
    expect(target.dissolve).toBeLessThan(1)
    expect(fake.pending.length).toBe(0)
    expect(done).toBe(0)
    api.clearEvolution()
    expect(target.dissolve).toBe(0)
    expect(target.reconstruct).toBe(0)
    expect(s.evolutionFx.phase).toBe("idle")
    expect(s.evolutionSwap).toBeNull()
    expect(s.evolutionDay).toBe(-1)
    frame = runEvolutionFrames(s, frame, 1)
    expect(done).toBe(1)

    // Clearing before the first frame settles the callback synchronously.
    let earlyDone = 0
    api.startEvolution("draconic", 7, "juvenile", () => {
      earlyDone++
    })
    api.clearEvolution()
    expect(earlyDone).toBe(1)
    expect(target.dissolve).toBe(0)
    expect(fake.pending.length).toBe(0)
    runEvolutionFrames(s, frame, 2)
  })

  test("mid-ceremony day straddle cancels the envelope inert and still fires onDone", () => {
    const fake = deferredEvolutionBroker()
    const { s, target } = evolutionBoot("draconic", "baby", fake.broker)
    const api = createApi(s)
    let done = 0
    api.startEvolution("draconic", 7, "juvenile", () => {
      done++
    })
    let frame = 0
    while (
      frame < 300 &&
      fake.pending.length === 0 &&
      (target.dissolve === 0 || target.dissolve === 1)
    ) {
      updateRanch(s, frame * DT, DT, true)
      frame++
    }
    expect(target.dissolve).toBeGreaterThan(0)
    expect(target.dissolve).toBeLessThan(1)
    expect(fake.pending.length).toBe(0)
    s.day = 1
    frame = runEvolutionFrames(s, frame, 1)
    expect(done).toBe(1)
    expect(target.dissolve).toBe(0)
    expect(target.reconstruct).toBe(0)
    expect(s.evolutionDay).toBe(-1)
    expect(s.evolutionSwap).toBeNull()
    expect(s.evolutionFx.phase).toBe("idle")
    expect(fake.pending.length).toBe(0)
    runEvolutionFrames(s, frame, 2)
  })

  test("reduced motion swaps instantly with inert FX; mid-glow toggle clamps inert", async () => {
    // Reduced before start: instant swap, no dissolve on either rig.
    const reducedFake = deferredEvolutionBroker()
    const reduced = evolutionBoot("draconic", "baby", reducedFake.broker)
    const reducedApi = createApi(reduced.s)
    reducedApi.setReducedMotion(true)
    let reducedDone = 0
    reducedApi.startEvolution("draconic", 7, "juvenile", () => {
      reducedDone++
    })
    expect(reduced.target.dissolve).toBe(0)
    updateRanch(reduced.s, DT, DT, true)
    expect(reducedFake.pending.length).toBe(1)
    expect(reduced.target.dissolve).toBe(0)
    expect(reduced.target.reconstruct).toBe(0)
    reducedFake.respond(0)
    await reduced.s.pendingRebuild
    const reducedIncoming = reduced.s.creatureDissolve
    if (!reducedIncoming) throw new Error("missing reduced dissolve handle")
    expect(reducedIncoming.dissolve).toBe(0)
    expect(reducedIncoming.reconstruct).toBe(0)
    runEvolutionFrames(reduced.s, 2, 200)
    expect(reducedDone).toBe(1)
    expect(reducedIncoming.dissolve).toBe(0)
    expect(reducedIncoming.reconstruct).toBe(0)

    // Toggling reduced mid-glow clamps the live dissolve inert immediately.
    const fake = deferredEvolutionBroker()
    const { s, target } = evolutionBoot("draconic", "juvenile", fake.broker)
    const api = createApi(s)
    let done = 0
    api.startEvolution("draconic", 8, "champion", () => {
      done++
    })
    let frame = 0
    while (
      frame < 400 &&
      fake.pending.length === 0 &&
      (target.dissolve === 0 || target.dissolve === 1)
    ) {
      updateRanch(s, frame * DT, DT, true)
      frame++
    }
    expect(target.dissolve).toBeGreaterThan(0)
    expect(target.dissolve).toBeLessThan(1)
    expect(fake.pending.length).toBe(0)
    api.setReducedMotion(true)
    expect(target.dissolve).toBe(0)
    expect(target.reconstruct).toBe(0)
    expect(s.evolutionFx.phase).toBe("idle")
    while (frame < 400 && fake.pending.length === 0) {
      updateRanch(s, frame * DT, DT, true)
      frame++
      expect(target.dissolve).toBe(0)
      expect(target.reconstruct).toBe(0)
    }
    expect(fake.pending.length).toBe(1)
    fake.respond(0)
    await s.pendingRebuild
    const incoming = s.creatureDissolve
    if (!incoming) throw new Error("missing toggled dissolve handle")
    runEvolutionFrames(s, frame, 200)
    expect(done).toBe(1)
    expect(target.maxDissolve).toBeGreaterThan(0)
    expect(incoming.dissolve).toBe(0)
    expect(incoming.reconstruct).toBe(0)
    api.setReducedMotion(false)
    expect(incoming.dissolve).toBe(0)
    expect(incoming.reconstruct).toBe(0)
  })
})
