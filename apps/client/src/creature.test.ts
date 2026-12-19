import { describe, expect, test } from "bun:test"
import { generate, type Stage } from "@apex/voxel"
import * as THREE from "three"
import {
  applyBranchTint,
  branchTint,
  buildCreatureGroup,
  buildCreatureGroupAsync,
  buildCreatureMeshes,
  geometryBrokerFor,
} from "./creature"
import {
  createGeometryBroker,
  GEOMETRY_FALLBACK_WARNING,
  GeometryRequestCancelledError,
  type GeometryWorker,
} from "./voxel/broker"
import type { GeometryRequest } from "./voxel/protocol"
import { handleGeometryMessage } from "./voxel/worker-handler"

describe("creature colour path", () => {
  // Colour used to arrive as one material colour per part. It now arrives as a
  // per-vertex COLOR attribute (albedo x ambient occlusion) with a white base,
  // so the shading must resolve to exactly the palette colour darkened by the
  // mesh's baked occlusion — no more, no less. A part may carry several
  // surface classes (zones), so the albedo is resolved per vertex from the
  // class the mesher wrote, exactly as `bakeVertexColors` does.
  test("a part renders its palette colour darkened by baked occlusion", () => {
    const { build, def } = generate("draconic", 42)
    let checked = 0
    let shaded = 0
    let mixedClassParts = 0
    for (const { part, geometry } of buildCreatureMeshes(build, def.grid)) {
      const palette = build.palettes?.[part.name] ?? [
        build.colors[part.name] ?? [1, 0, 1],
      ]
      const colour = geometry.getAttribute("color")
      expect(colour.itemSize).toBe(3)
      expect(colour.count).toBe(part.ao.length)
      const seen = new Set<number>()
      for (let i = 0; i < colour.count; i++) {
        const cls = part.classes[i] ?? 0
        seen.add(cls)
        const albedo = palette[cls]
        if (!albedo) throw new Error(`no class ${cls} for part ${part.name}`)
        const light = part.ao[i] ?? 1
        expect(colour.getX(i)).toBeCloseTo(albedo[0] * light, 5)
        expect(colour.getY(i)).toBeCloseTo(albedo[1] * light, 5)
        expect(colour.getZ(i)).toBeCloseTo(albedo[2] * light, 5)
        if (light < 1) shaded++
      }
      if (seen.size > 1) mixedClassParts++
      checked++
    }
    expect(checked).toBeGreaterThan(5)
    // Occlusion must actually reach the vertex buffer, not just the mesher.
    expect(shaded).toBeGreaterThan(0)
    // Zones must survive the trip to the renderer, not collapse to a flat coat.
    expect(mixedClassParts).toBeGreaterThan(0)
  })

  test("materials take colour from vertices, so every part shares one shader", () => {
    const { dna, build, def } = generate("draconic", 42)
    const creature = buildCreatureGroup(dna, build, def.grid)
    let meshes = 0
    creature.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      const material = object.material
      if (!(material instanceof THREE.MeshLambertMaterial)) {
        throw new Error(`expected Lambert material on ${object.name}`)
      }
      expect(material.vertexColors).toBe(true)
      meshes++
    })
    expect(meshes).toBeGreaterThan(5)
  })

  test("grey mode stays flat and unlit by vertex colours", () => {
    const { dna, build, def } = generate("draconic", 42)
    const creature = buildCreatureGroup(dna, build, def.grid, { grey: true })
    creature.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      const material = object.material
      if (!(material instanceof THREE.MeshLambertMaterial)) return
      expect(material.vertexColors).toBe(false)
    })
  }, 20_000)
})

function materialsOf(group: THREE.Object3D): THREE.MeshLambertMaterial[] {
  const materials: THREE.MeshLambertMaterial[] = []
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    const material = object.material
    if (material instanceof THREE.MeshLambertMaterial) materials.push(material)
  })
  return materials
}

const WHITE = new THREE.Color(1, 1, 1).getHex()

describe("branch tint", () => {
  test("washes one group's materials and leaves the other untouched", () => {
    const { dna, build, def } = generate("draconic", 42)
    const tinted = buildCreatureGroup(dna, build, def.grid)
    const plain = buildCreatureGroup(dna, build, def.grid)
    const plainBefore = materialsOf(plain).map((material) =>
      material.color.getHex(),
    )
    const meshesBefore = materialsOf(tinted).length

    expect(applyBranchTint(tinted, "cinder_courser")).toBe(true)

    const wash = branchTint("cinder_courser")
    if (!wash) throw new Error("cinder_courser must have a tint")
    const tintedColours = materialsOf(tinted).map((material) =>
      material.color.getHex(),
    )
    // One wash, the same on every part; the same materials, not new ones.
    expect(new Set(tintedColours)).toEqual(new Set([wash.getHex()]))
    expect(tintedColours[0]).not.toBe(WHITE)
    expect(materialsOf(tinted)).toHaveLength(meshesBefore)
    // The sibling built from the same build keeps its own colours.
    expect(
      materialsOf(plain).map((material) => material.color.getHex()),
    ).toEqual(plainBefore)
    // A near-white wash: bright enough that the baked coat still reads.
    const hsl = wash.getHSL({ h: 0, s: 0, l: 0 })
    expect(hsl.l).toBeGreaterThan(0.75)
    expect(hsl.l).toBeLessThan(0.95)
    expect(hsl.s).toBeGreaterThan(0.2)
  })

  test("legacy, null, and unknown branches leave every colour alone", () => {
    const { dna, build, def } = generate("draconic", 42)
    for (const branch of [null, undefined, "legacy", "ember_form"]) {
      const creature = buildCreatureGroup(dna, build, def.grid)
      const before = materialsOf(creature).map((material) =>
        material.color.getHex(),
      )
      expect(applyBranchTint(creature, branch)).toBe(false)
      expect(branchTint(branch)).toBeNull()
      expect(
        materialsOf(creature).map((material) => material.color.getHex()),
      ).toEqual(before)
    }
    // Legacy is a real catalog id but never earns a wash (FR-10).
    expect(branchTint("legacy")).toBeNull()
    expect(branchTint("pyre_warden")?.getHex()).not.toBe(WHITE)
  })
})

class FakeGeometryWorker implements GeometryWorker {
  onmessage: ((data: unknown) => void) | null = null
  onerror: ((error: unknown) => void) | null = null
  readonly posted: GeometryRequest[] = []
  terminated = false
  private readonly autoReply: boolean

  constructor(options: { autoReply?: boolean } = {}) {
    this.autoReply = options.autoReply ?? true
  }

  postMessage(message: GeometryRequest): void {
    this.posted.push(message)
    if (!this.autoReply) return
    this.onmessage?.(handleGeometryMessage(message).response)
  }

  terminate(): void {
    this.terminated = true
  }
}

function createFakeBroker(options: { autoReply?: boolean } = {}): {
  broker: ReturnType<typeof createGeometryBroker>
  workers: FakeGeometryWorker[]
} {
  const workers: FakeGeometryWorker[] = []
  const broker = createGeometryBroker({
    workerFactory: () => {
      const worker = new FakeGeometryWorker(options)
      workers.push(worker)
      return worker
    },
    logger: { warn: () => {} },
  })
  return { broker, workers }
}

function viewBytes(view: ArrayBufferView): Uint8Array {
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength)
}

function meshesOf(group: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = []
  group.traverse((object) => {
    if (object instanceof THREE.Mesh) meshes.push(object)
  })
  return meshes
}

function parentChain(object: THREE.Object3D): string[] {
  const chain: string[] = []
  let current = object.parent
  while (current) {
    chain.push(current.name)
    current = current.parent
  }
  return chain
}

function expectGeometryDataEqual(
  actual: THREE.BufferGeometry,
  expected: THREE.BufferGeometry,
): void {
  for (const name of ["position", "normal", "color"]) {
    const a = actual.getAttribute(name)
    const e = expected.getAttribute(name)
    expect(a.itemSize).toBe(e.itemSize)
    expect(viewBytes(a.array)).toEqual(viewBytes(e.array))
  }
  const actualIndex = actual.getIndex()
  const expectedIndex = expected.getIndex()
  if (!actualIndex || !expectedIndex) {
    throw new Error("expected indexed geometry")
  }
  expect(actualIndex.array.constructor).toBe(expectedIndex.array.constructor)
  expect(viewBytes(actualIndex.array)).toEqual(viewBytes(expectedIndex.array))
}

function expectCreatureGroupsEqual(
  actual: THREE.Group,
  expected: THREE.Group,
): void {
  expect(actual.name).toBe(expected.name)
  expect(actual.scale.toArray()).toEqual(expected.scale.toArray())
  expect(actual.userData.dna).toEqual(expected.userData.dna)
  const actualMeshes = meshesOf(actual)
  const expectedMeshes = meshesOf(expected)
  expect(actualMeshes.length).toBeGreaterThan(0)
  expect(actualMeshes.map((mesh) => mesh.name)).toEqual(
    expectedMeshes.map((mesh) => mesh.name),
  )
  for (let i = 0; i < expectedMeshes.length; i++) {
    const a = actualMeshes[i]
    const e = expectedMeshes[i]
    if (!a || !e) throw new Error(`missing mesh at ${i}`)
    expect(a.name).toBe(e.name)
    expect(a.position.toArray()).toEqual(e.position.toArray())
    expect(a.scale.toArray()).toEqual(e.scale.toArray())
    expect(parentChain(a)).toEqual(parentChain(e))
    expect(a.castShadow).toBe(e.castShadow)
    expect(a.receiveShadow).toBe(e.receiveShadow)
    const aMat = a.material
    const eMat = e.material
    if (
      !(aMat instanceof THREE.MeshLambertMaterial) ||
      !(eMat instanceof THREE.MeshLambertMaterial)
    ) {
      throw new Error(`expected Lambert material on ${a.name}`)
    }
    expect(aMat.vertexColors).toBe(eMat.vertexColors)
    expect(aMat.color.toArray()).toEqual(eMat.color.toArray())
    expectGeometryDataEqual(a.geometry, e.geometry)
  }
}

const CREATURE_PARITY_CORPUS: Array<{
  archetype: string
  seed: number
  stage?: Stage
}> = [
  { archetype: "draconic", seed: 42 },
  { archetype: "draconic", seed: 42, stage: "juvenile" },
  { archetype: "draconic", seed: 42, stage: "champion" },
  { archetype: "axolotl", seed: 7, stage: "champion" },
]

describe("async creature assembly", () => {
  test("worker-built groups match the synchronous rig across species and stages", async () => {
    const { broker, workers } = createFakeBroker()
    for (const entry of CREATURE_PARITY_CORPUS) {
      const generated = generate(entry.archetype, entry.seed, entry.stage)
      const expected = buildCreatureGroup(
        generated.dna,
        generated.build,
        generated.def.grid,
      )
      const actual = await buildCreatureGroupAsync(
        entry.archetype,
        entry.seed,
        {
          broker,
          ...(entry.stage !== undefined ? { stage: entry.stage } : {}),
        },
      )
      expectCreatureGroupsEqual(actual, expected)
    }
    expect(workers).toHaveLength(1)
    expect(workers[0]?.posted).toHaveLength(CREATURE_PARITY_CORPUS.length)
  }, 120_000)

  test("worker-built groups preserve grey and flat material modes", async () => {
    const { broker } = createFakeBroker()
    for (const options of [{ grey: true }, { flat: true }]) {
      const generated = generate("draconic", 42)
      const expected = buildCreatureGroup(
        generated.dna,
        generated.build,
        generated.def.grid,
        options,
      )
      const actual = await buildCreatureGroupAsync("draconic", 42, {
        broker,
        ...options,
      })
      expectCreatureGroupsEqual(actual, expected)
    }
  }, 120_000)

  test("cached payload buffers are copied per group, so edits and disposal stay local", async () => {
    const { broker, workers } = createFakeBroker()
    const first = await buildCreatureGroupAsync("draconic", 42, { broker })
    const worker = workers[0]
    if (!worker) throw new Error("expected a fake worker")
    expect(worker.posted).toHaveLength(1)

    const firstMeshes = meshesOf(first)
    expect(firstMeshes.length).toBeGreaterThan(0)
    for (const mesh of firstMeshes) {
      mesh.geometry.getAttribute("position").array.fill(0)
      mesh.geometry.dispose()
      if (mesh.material instanceof THREE.MeshLambertMaterial) {
        mesh.material.dispose()
      }
    }

    const second = await buildCreatureGroupAsync("draconic", 42, { broker })
    expect(worker.posted).toHaveLength(1)
    const generated = generate("draconic", 42)
    const expected = buildCreatureGroup(
      generated.dna,
      generated.build,
      generated.def.grid,
    )
    expectCreatureGroupsEqual(second, expected)
    expect(second).not.toBe(first)
  }, 120_000)

  test("falls back to synchronous compute when the worker cannot start", async () => {
    const warnings: string[] = []
    const generated = generate("draconic", 42)
    const expected = buildCreatureGroup(
      generated.dna,
      generated.build,
      generated.def.grid,
    )
    const actual = await buildCreatureGroupAsync("draconic", 42, {
      brokerOptions: {
        workerFactory: () => {
          throw new Error("no worker in tests")
        },
        logger: { warn: (message) => warnings.push(message) },
      },
    })
    expectCreatureGroupsEqual(actual, expected)
    expect(
      warnings.every((message) => message === GEOMETRY_FALLBACK_WARNING),
    ).toBe(true)
    expect(warnings.length).toBeLessThanOrEqual(1)
  }, 120_000)

  test("invalid inputs reject cleanly without touching the cache", async () => {
    const { broker, workers } = createFakeBroker()
    await expect(
      buildCreatureGroupAsync("not_a_species", 42, { broker }),
    ).rejects.toThrow(/unknown archetype/)
    await expect(
      buildCreatureGroupAsync("draconic", 42, {
        broker,
        stage: "adult" as never,
      }),
    ).rejects.toThrow(/invalid stage/)
    await expect(
      buildCreatureGroupAsync("draconic", 42, { broker, grid: 0 }),
    ).rejects.toThrow(/invalid grid/)
    await expect(
      buildCreatureGroupAsync("draconic", Number.NaN, { broker }),
    ).rejects.toThrow(/invalid seed/)
    await expect(buildCreatureGroupAsync("", 42, { broker })).rejects.toThrow(
      /invalid archetype/,
    )
    expect(workers).toHaveLength(1)
    expect(workers[0]?.posted).toHaveLength(1)
  }, 120_000)

  test("cancellation rejects the pending build and declares the flight free", async () => {
    const pendingBroker = createFakeBroker({ autoReply: false })
    const pending = buildCreatureGroupAsync("draconic", 42, {
      broker: pendingBroker.broker,
    })
    const worker = pendingBroker.workers[0]
    if (!worker) throw new Error("expected a fake worker")
    const posted = worker.posted[0]
    if (!posted) throw new Error("expected a posted request")
    const outcome = pending.then(
      () => null,
      (error: unknown) => error,
    )
    expect(pendingBroker.broker.cancel(posted.id)).toBe(true)
    expect(await outcome).toBeInstanceOf(GeometryRequestCancelledError)

    const next = buildCreatureGroupAsync("draconic", 42, {
      broker: pendingBroker.broker,
    })
    const nextPosted = worker.posted[1]
    if (!nextPosted) throw new Error("expected a second posted request")
    worker.onmessage?.(handleGeometryMessage(nextPosted).response)
    const group = await next
    expect(meshesOf(group).length).toBeGreaterThan(0)
  }, 120_000)

  test("shares one lazy default broker unless a seam is injected", () => {
    const first = geometryBrokerFor({})
    const second = geometryBrokerFor({})
    expect(first).toBe(second)
    const injected = createFakeBroker().broker
    expect(geometryBrokerFor({ broker: injected })).toBe(injected)
    const fresh = geometryBrokerFor({ brokerOptions: {} })
    expect(fresh).not.toBe(first)
  })
})
