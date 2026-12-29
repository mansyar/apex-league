import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { generate } from "@apex/voxel"
import * as THREE from "three"
import { bodyScaleFor, bodyWorldDiameter } from "./arena-scale"
import { type BodyProfile, profileFor } from "./choreo"
import { applyBranchTint, buildCreatureGroup } from "./creature"
import { createRanchMotion } from "./ranch/motion"
import { buildSpot, HOME_X } from "./roster"
import { createRanchDressing } from "./scene/dressing"
import { phaseHash } from "./scene-logic/math"
import { CHAMPION_SCALE } from "./scene-logic/stage"
import { disposeObject3D } from "./scene-utils"
import { createStaging } from "./staging"
import type { GeometryBroker } from "./voxel/broker"
import { computeGeometry } from "./voxel/compute"
import type { GeometryPayload, GeometryRequest } from "./voxel/protocol"

describe("bodyScaleFor", () => {
  test("sizes each rig to its simulated diameter", () => {
    // A tortoise (r 300) must read larger than a heron (r 180).
    expect(bodyWorldDiameter("tortoise")).toBeCloseTo(0.48)
    expect(bodyWorldDiameter("heron")).toBeCloseTo(0.288)
    expect(bodyScaleFor("tortoise", 1)).toBeCloseTo(0.48)
    expect(bodyScaleFor("heron", 1)).toBeCloseTo(0.288)
    expect(bodyScaleFor("tortoise", 2)).toBeCloseTo(0.24)
  })

  test("falls back to the default body for an unknown archetype", () => {
    expect(bodyScaleFor("not-a-creature", 1)).toBeCloseTo(0.352)
  })

  test("never divides by zero on a degenerate rig", () => {
    expect(bodyScaleFor("tortoise", 0)).toBeCloseTo(480)
  })
})

/** The nine stage-scaled amplitudes, pinned at the buildSpot boundary. */
const AMPLITUDE_KEYS = [
  "gaitAmp",
  "leanPitch",
  "swayAmp",
  "breathAmp",
  "hurtMult",
  "staggerMult",
  "windupMult",
  "recoilMult",
  "strikeMult",
] as const satisfies ReadonlyArray<keyof BodyProfile>

const info = { archetypeId: "draconic", seed: 42, name: "fig", key: "q" }
const [plain, champion, rival] = await Promise.all([
  buildSpot(info, 1, new THREE.Group()),
  buildSpot({ ...info, stage: "champion" }, 1, new THREE.Group()),
  buildSpot({ ...info, stage: "champion" }, -1, new THREE.Group()),
])

describe("buildSpot stage profile (FR-1, AC-1)", () => {
  test("a staged cast reads the composed profile, an unstaged cast the authored one", () => {
    const authored = profileFor("draconic")
    for (const key of AMPLITUDE_KEYS) {
      expect(champion.profile[key]).toBeCloseTo(
        authored[key] * CHAMPION_SCALE,
        12,
      )
    }
    expect(champion.profile.gaitFreq).toBe(authored.gaitFreq)
    expect(champion.profile.swayFreq).toBe(authored.swayFreq)
    expect(champion.profile.breathFreq).toBe(authored.breathFreq)
    expect(plain.profile).toEqual(authored)
  })

  test("the stage factor touches no sim coordinate or physical-scale bookkeeping", () => {
    for (const c of [plain, champion]) {
      expect(c.home.toArray()).toEqual([HOME_X, 0, 0])
      expect(c.stage.toArray()).toEqual([HOME_X, 0, 0])
      expect(c.smooth.toArray()).toEqual([HOME_X, 0, 0])
      expect(c.group.position.toArray()).toEqual([HOME_X, 0, 0])
      expect(c.baseScale).toBe(c.group.scale.x)
      expect(Number.isFinite(c.baseScale)).toBe(true)
      expect(c.baseScale).toBeGreaterThan(0)
    }
    expect(rival.home.toArray()).toEqual([-HOME_X, 0, 0])
    expect(rival.stage.toArray()).toEqual([-HOME_X, 0, 0])
    expect(rival.smooth.toArray()).toEqual([-HOME_X, 0, 0])
  })
})

describe("buildSpot rendered body radius feed (FR-1, AC-1, FR-2)", () => {
  test("bodyRadius is half the rendered Box3's widest ground span", async () => {
    for (const archetypeId of [
      "ray",
      "crab",
      "draconic",
      "tortoise",
      "golem",
    ]) {
      for (const stage of [undefined, "champion"] as const) {
        const arena = new THREE.Group()
        const spot = await buildSpot(
          {
            archetypeId,
            seed: 7,
            name: "measure",
            key: "q",
            ...(stage ? { stage } : {}),
          },
          1,
          arena,
        )
        arena.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(spot.group)
        const widest = Math.max(box.max.x - box.min.x, box.max.z - box.min.z)
        expect(spot.bodyRadius).toBeCloseTo(widest / 2, 10)
        expect(Number.isFinite(spot.bodyRadius)).toBe(true)
        expect(spot.bodyRadius).toBeGreaterThan(0)
      }
    }
  })
})

describe("buildSpot rendered height feed (FR-1, AC-1)", () => {
  test("bodyHeight is the normalized rig's measured Box3 height", async () => {
    for (const archetypeId of [
      "ray",
      "crab",
      "draconic",
      "tortoise",
      "golem",
    ]) {
      for (const stage of [undefined, "champion"] as const) {
        const arena = new THREE.Group()
        const spot = await buildSpot(
          {
            archetypeId,
            seed: 7,
            name: "measure",
            key: "q",
            ...(stage ? { stage } : {}),
          },
          1,
          arena,
        )
        arena.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(spot.group)
        expect(spot.bodyHeight).toBeCloseTo(box.max.y - box.min.y, 10)
        expect(Number.isFinite(spot.bodyHeight)).toBe(true)
        expect(spot.bodyHeight).toBeGreaterThan(0)
      }
    }
  })
})

// ---------------------------------------------------------------------------
// Phase 3: async runtime migration contracts — visual parity with the sync
// builder, latest-wins stale disposal, and the no-direct-generation audit.
// ---------------------------------------------------------------------------

interface MeshContractRow {
  name: string
  position: number[]
  scale: number[]
  color: string
}

function meshContract(root: THREE.Object3D): MeshContractRow[] {
  const rows: MeshContractRow[] = []
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const material = obj.material
    const color =
      material instanceof THREE.MeshLambertMaterial
        ? material.color.getHexString()
        : ""
    rows.push({
      name: obj.name,
      position: obj.position.toArray(),
      scale: obj.scale.toArray(),
      color,
    })
  })
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

describe("async builder visual-contract parity (AC-2)", () => {
  test("buildSpot keeps the sync rig's part names, pivots, scales and tint", async () => {
    const arena = new THREE.Group()
    const spot = await buildSpot(
      { ...info, branch: "cinder_courser" },
      1,
      arena,
    )
    const { dna, build, def } = generate("draconic", 42, "baby")
    const reference = buildCreatureGroup(dna, build, def.grid)
    applyBranchTint(reference, "cinder_courser")

    const inner = spot.group.children[0]
    expect(inner).toBeDefined()
    const actual = inner ? meshContract(inner) : []
    expect(actual.length).toBeGreaterThan(0)
    expect(actual).toEqual(meshContract(reference))
  })
})

interface PendingRequest {
  request: GeometryRequest
  resolve: (payload: GeometryPayload) => void
}

function deferredBroker() {
  const pending: PendingRequest[] = []
  const broker: GeometryBroker = {
    request(request) {
      return new Promise<GeometryPayload>((resolve) => {
        pending.push({ request, resolve })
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
  const respondRange = (start: number, end: number): void => {
    for (let i = start; i < end; i++) respond(i)
  }
  return { broker, pending, respond, respondRange }
}

function seedsIn(root: THREE.Object3D): number[] {
  const seeds: number[] = []
  root.traverse((obj) => {
    const dna: unknown = obj.userData.dna
    if (dna && typeof dna === "object" && "seed" in dna) {
      const seed = dna.seed
      if (typeof seed === "number") seeds.push(seed)
    }
  })
  return seeds
}

function stubAnimationFrames(): () => void {
  const raf = Object.getOwnPropertyDescriptor(
    globalThis,
    "requestAnimationFrame",
  )
  const caf = Object.getOwnPropertyDescriptor(
    globalThis,
    "cancelAnimationFrame",
  )
  Object.defineProperty(globalThis, "requestAnimationFrame", {
    value: () => 0,
    configurable: true,
    writable: true,
  })
  Object.defineProperty(globalThis, "cancelAnimationFrame", {
    value: () => {},
    configurable: true,
    writable: true,
  })
  return () => {
    if (raf) Object.defineProperty(globalThis, "requestAnimationFrame", raf)
    else Reflect.deleteProperty(globalThis, "requestAnimationFrame")
    if (caf) Object.defineProperty(globalThis, "cancelAnimationFrame", caf)
    else Reflect.deleteProperty(globalThis, "cancelAnimationFrame")
  }
}

describe("arena cast latest-wins sequencing (FR-2, FR-6, NFR-2)", () => {
  test("a newer cast wins; a superseded cast disposes without mounting", async () => {
    const restoreFrames = stubAnimationFrames()
    const geometryProto = THREE.BufferGeometry.prototype
    const originalDispose = geometryProto.dispose
    let disposedGeometries = 0
    geometryProto.dispose = function (this: THREE.BufferGeometry) {
      disposedGeometries += 1
      originalDispose.call(this)
    }
    try {
      const arena = new THREE.Group()
      const fake = deferredBroker()
      const staging = createStaging(arena, fake.broker)

      const stale = staging.cast({
        owned: { archetypeId: "draconic", seed: 11, name: "stale" },
        rival: { archetypeId: "draconic", seed: 12, name: "stale-rival" },
      })
      expect(fake.pending.length).toBe(2)
      const latest = staging.cast({
        owned: { archetypeId: "draconic", seed: 21, name: "latest" },
        rival: { archetypeId: "draconic", seed: 22, name: "latest-rival" },
      })
      expect(fake.pending.length).toBe(4)

      // The newer cast resolves first and mounts both fighters.
      fake.respond(2)
      fake.respond(3)
      await latest
      expect(arena.children.length).toBe(2)
      expect(seedsIn(arena).sort((a, b) => a - b)).toEqual([21, 22])
      const afterMount = disposedGeometries

      // The superseded cast resolves late: disposed, never mounted.
      fake.respond(0)
      fake.respond(1)
      await stale
      expect(arena.children.length).toBe(2)
      expect(seedsIn(arena).sort((a, b) => a - b)).toEqual([21, 22])
      expect(disposedGeometries).toBeGreaterThan(afterMount)

      staging.clear()
      expect(arena.children.length).toBe(0)
    } finally {
      geometryProto.dispose = originalDispose
      restoreFrames()
    }
  })
})

describe("ranch dressing latest-wins sequencing (FR-2, FR-3, NFR-2)", () => {
  test("stale scatter and teardown discard props; latest scatter replaces", async () => {
    const scene = new THREE.Scene()
    const disposed: THREE.Group[] = []
    const disposeGroup = (group: THREE.Group): void => {
      disposed.push(group)
      disposeObject3D(group)
      scene.remove(group)
    }
    const motion = createRanchMotion({
      scene,
      disposeGroup,
      onCreatureMoved() {},
      pileX: 0,
      pileZ: 0,
    })
    const fake = deferredBroker()
    const dressing = createRanchDressing({
      scene,
      motion,
      disposeGroup,
      broker: fake.broker,
    })

    // 16 tufts + 5 bushes + 5 landmarks per scatter.
    const stale = dressing.setProps(101)
    expect(fake.pending.length).toBe(26)
    const latest = dressing.setProps(202)
    expect(fake.pending.length).toBe(52)

    fake.respondRange(0, 26)
    await stale
    expect(scene.children.length).toBe(0)
    expect(disposed.length).toBe(26)

    fake.respondRange(26, 52)
    await latest
    expect(scene.children.length).toBe(1)
    const firstScenery = scene.children[0]
    expect(firstScenery?.name).toBe("ranch-scenery")
    expect(firstScenery?.children.length).toBe(26)
    expect(disposed.length).toBe(26)

    // A new seed replaces the mounted scenery and disposes the old one.
    const replaced = dressing.setProps(303)
    expect(fake.pending.length).toBe(78)
    fake.respondRange(52, 78)
    await replaced
    expect(scene.children.length).toBe(1)
    expect(scene.children[0]).not.toBe(firstScenery)
    expect(disposed.length).toBe(27)

    // The food pile builds asynchronously and renders once visible.
    const fed = dressing.setFedToday(true)
    expect(fake.pending.length).toBe(79)
    expect(fake.pending[78]?.request.kind).toBe("prop")
    fake.respond(78)
    await fed
    expect(scene.children.length).toBe(2)

    // Teardown cancels an in-flight scatter and disposes every mounted group.
    const pendingScatter = dressing.setProps(404)
    expect(fake.pending.length).toBe(105)
    dressing.dispose()
    expect(scene.children.length).toBe(0)
    expect(disposed.length).toBe(29)
    fake.respondRange(79, 105)
    await pendingScatter
    expect(scene.children.length).toBe(0)
    expect(disposed.length).toBe(55)
  })

  test("a repeated same-seed call while its scatter is in flight waits for the mount", async () => {
    const scene = new THREE.Scene()
    const disposed: THREE.Group[] = []
    const disposeGroup = (group: THREE.Group): void => {
      disposed.push(group)
      disposeObject3D(group)
      scene.remove(group)
    }
    const motion = createRanchMotion({
      scene,
      disposeGroup,
      onCreatureMoved() {},
      pileX: 0,
      pileZ: 0,
    })
    const fake = deferredBroker()
    const dressing = createRanchDressing({
      scene,
      motion,
      disposeGroup,
      broker: fake.broker,
    })

    let secondResolved = false
    const first = dressing.setProps(101)
    const second = dressing.setProps(101).then(() => {
      secondResolved = true
    })
    // The repeat coalesces onto the in-flight scatter instead of a no-op.
    expect(fake.pending.length).toBe(26)
    await Promise.resolve()
    expect(secondResolved).toBe(false)
    expect(scene.children.length).toBe(0)

    fake.respondRange(0, 26)
    await Promise.all([first, second])
    expect(secondResolved).toBe(true)
    expect(scene.children.length).toBe(1)
    expect(scene.children[0]?.name).toBe("ranch-scenery")
    expect(disposed).toEqual([])
    dressing.dispose()
  })
})

// ---------------------------------------------------------------------------
// AC-7 audit: runtime orchestration modules must never reach synchronous
// voxel generation directly — async builders (or the broker fallback) own it.
// ---------------------------------------------------------------------------

const FORBIDDEN_GENERATION_CALLS: ReadonlyArray<{
  label: string
  pattern: RegExp
}> = [
  { label: "buildCreatureGroup()", pattern: /\bbuildCreatureGroup\s*\(/ },
  { label: "buildCreatureMeshes()", pattern: /\bbuildCreatureMeshes\s*\(/ },
  { label: "buildPropGroup()", pattern: /\bbuildPropGroup\s*\(/ },
  { label: "computeGeometry()", pattern: /\bcomputeGeometry\s*\(/ },
  { label: "generate()", pattern: /\bgenerate\s*\(/ },
  { label: "generateProp()", pattern: /\bgenerateProp\s*\(/ },
  { label: "voxelize()", pattern: /\bvoxelize\s*\(/ },
  { label: "meshGrid()", pattern: /\bmeshGrid\s*\(/ },
  { label: "bakeVertexColors()", pattern: /\bbakeVertexColors\s*\(/ },
]

function runtimeSourcesIn(
  dir: string,
  prefix: string,
): Array<{ path: string; source: string }> {
  const out: Array<{ path: string; source: string }> = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const relative = `${prefix}/${entry.name}`
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...runtimeSourcesIn(full, relative))
    } else if (
      entry.name.endsWith(".ts") &&
      !entry.name.includes(".test.") &&
      !entry.name.endsWith(".d.ts")
    ) {
      out.push({ path: relative, source: readFileSync(full, "utf8") })
    }
  }
  return out
}

function runtimeSources(): Array<{ path: string; source: string }> {
  const direct = [
    "roster.ts",
    "staging.ts",
    "scene.ts",
    "app/scene-sync.ts",
  ].map((path) => ({
    path,
    source: readFileSync(join(import.meta.dir, path), "utf8"),
  }))
  return [
    ...direct,
    ...runtimeSourcesIn(join(import.meta.dir, "ranch"), "ranch"),
    ...runtimeSourcesIn(join(import.meta.dir, "scene"), "scene"),
  ]
}

describe("no direct synchronous generation in runtime modules (AC-7)", () => {
  test("ranch, scene, roster, staging and scene-sync call only async builders", () => {
    const files = runtimeSources()
    const paths = files.map((file) => file.path)
    expect(paths).toContain("roster.ts")
    expect(paths).toContain("staging.ts")
    expect(paths).toContain("scene.ts")
    expect(paths).toContain("app/scene-sync.ts")
    expect(paths).toContain("ranch/mount.ts")
    expect(paths).toContain("scene/dressing.ts")
    expect(files.length).toBeGreaterThanOrEqual(19)

    const offenders: string[] = []
    for (const { path, source } of files) {
      for (const { label, pattern } of FORBIDDEN_GENERATION_CALLS) {
        if (pattern.test(source)) offenders.push(`${path}: ${label}`)
      }
    }
    expect(offenders).toEqual([])
  })
})

describe("deterministic combatant idle phase (FR-3, AC-3)", () => {
  test("buildSpot derives phase deterministically from HOME_X * away and info.seed", async () => {
    const first = await buildSpot(info, 1, new THREE.Group())
    const second = await buildSpot(info, 1, new THREE.Group())
    expect(first.phase).toBe(second.phase)
    expect(first.phase).toBe(phaseHash(HOME_X * 1, 0, info.seed))
    expect(first.phase).toBeGreaterThanOrEqual(0)
    expect(first.phase).toBeLessThan(Math.PI * 2)

    const awaySide = await buildSpot(info, -1, new THREE.Group())
    expect(awaySide.phase).toBe(phaseHash(HOME_X * -1, 0, info.seed))
    expect(awaySide.phase).not.toBe(first.phase)

    const otherSeed = await buildSpot(
      { ...info, seed: info.seed + 1 },
      1,
      new THREE.Group(),
    )
    expect(otherSeed.phase).toBe(phaseHash(HOME_X * 1, 0, info.seed + 1))
    expect(otherSeed.phase).not.toBe(first.phase)
  })

  test("roster.ts contains no Math.random", () => {
    const source = readFileSync(join(import.meta.dir, "roster.ts"), "utf8")
    expect(source).not.toMatch(/Math\.random/)
  })
})
