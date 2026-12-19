import { describe, expect, test } from "bun:test"
import { generateProp, VOXEL_SIZE } from "@apex/voxel"
import * as THREE from "three"
import { buildPropGroup, buildPropGroupAsync } from "./prop"
import {
  createGeometryBroker,
  GEOMETRY_FALLBACK_WARNING,
  GeometryRequestCancelledError,
  type GeometryWorker,
} from "./voxel/broker"
import type { GeometryRequest } from "./voxel/protocol"
import { handleGeometryMessage } from "./voxel/worker-handler"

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

function expectPropGroupsEqual(actual: THREE.Group, expected: THREE.Group) {
  expect(actual.name).toBe(expected.name)
  expect(actual.scale.toArray()).toEqual(expected.scale.toArray())
  expect(actual.userData).toEqual(expected.userData)
  const actualMeshes = meshesOf(actual)
  const expectedMeshes = meshesOf(expected)
  expect(actualMeshes.length).toBeGreaterThan(0)
  expect(actualMeshes.length).toBe(expectedMeshes.length)
  for (let i = 0; i < expectedMeshes.length; i++) {
    const a = actualMeshes[i]
    const e = expectedMeshes[i]
    if (!a || !e) throw new Error(`missing mesh at ${i}`)
    expect(a.name).toBe(e.name)
    expect(a.position.toArray()).toEqual(e.position.toArray())
    expect(a.scale.toArray()).toEqual(e.scale.toArray())
    expect(a.castShadow).toBe(e.castShadow)
    expect(a.receiveShadow).toBe(e.receiveShadow)
    const aMat = a.material
    const eMat = e.material
    if (
      !(aMat instanceof THREE.MeshLambertMaterial) ||
      !(eMat instanceof THREE.MeshLambertMaterial)
    ) {
      throw new Error(`expected Lambert material at mesh ${i}`)
    }
    expect(aMat.vertexColors).toBe(eMat.vertexColors)
    expect(aMat.color.toArray()).toEqual(eMat.color.toArray())
    for (const name of ["position", "normal", "color"]) {
      const aAttr = a.geometry.getAttribute(name)
      const eAttr = e.geometry.getAttribute(name)
      expect(aAttr.itemSize).toBe(eAttr.itemSize)
      expect(viewBytes(aAttr.array)).toEqual(viewBytes(eAttr.array))
    }
    const aIndex = a.geometry.getIndex()
    const eIndex = e.geometry.getIndex()
    if (!aIndex || !eIndex) throw new Error("expected indexed geometry")
    expect(aIndex.array.constructor).toBe(eIndex.array.constructor)
    expect(viewBytes(aIndex.array)).toEqual(viewBytes(eIndex.array))
  }
}

const PROP_PARITY_CORPUS = [
  { propId: "tuft", seed: 11 },
  { propId: "broadleafTree", seed: 3301 },
  { propId: "foodPile", seed: 3301 },
  { propId: "rock", seed: 2201 },
]

describe("async prop assembly", () => {
  test("worker-built props match the synchronous path across the prop registry", async () => {
    const { broker, workers } = createFakeBroker()
    for (const entry of PROP_PARITY_CORPUS) {
      const expected = buildPropGroup(entry.propId, entry.seed)
      const actual = await buildPropGroupAsync(entry.propId, entry.seed, {
        broker,
      })
      expectPropGroupsEqual(actual, expected)
    }
    expect(workers).toHaveLength(1)
    const worker = workers[0]
    if (!worker) throw new Error("expected a fake worker")
    expect(worker.posted).toHaveLength(PROP_PARITY_CORPUS.length)
    for (let i = 0; i < PROP_PARITY_CORPUS.length; i++) {
      const entry = PROP_PARITY_CORPUS[i]
      const request = worker.posted[i]
      if (!entry || !request) throw new Error(`missing request ${i}`)
      expect(request.kind).toBe("prop")
      if (request.kind === "prop") {
        expect(request.propId).toBe(entry.propId)
        expect(request.seed).toBe(entry.seed)
      }
    }
  }, 120_000)

  test("worker-built props keep name, scale, colours and shadow flags", async () => {
    const { broker } = createFakeBroker()
    const group = await buildPropGroupAsync("rock", 2201, { broker })
    const { build } = generateProp("rock", 2201)
    expect(group.name).toBe("rock")
    expect(group.scale.toArray()).toEqual([VOXEL_SIZE, VOXEL_SIZE, VOXEL_SIZE])
    const meshes = meshesOf(group)
    expect(meshes.length).toBeGreaterThan(0)
    const palette = Object.values(build.colors)
    for (const mesh of meshes) {
      expect(mesh.name).toBe("")
      expect(mesh.castShadow).toBe(true)
      expect(mesh.receiveShadow).toBe(true)
      const material = mesh.material
      if (!(material instanceof THREE.MeshLambertMaterial)) {
        throw new Error("expected Lambert material")
      }
      expect(material.vertexColors).toBe(false)
      const colour = material.color
      expect(
        palette.some(
          (rgb) =>
            Math.abs(rgb[0] - colour.r) < 1e-6 &&
            Math.abs(rgb[1] - colour.g) < 1e-6 &&
            Math.abs(rgb[2] - colour.b) < 1e-6,
        ),
      ).toBe(true)
    }
  }, 120_000)

  test("cached prop payload buffers are copied per group", async () => {
    const { broker, workers } = createFakeBroker()
    const first = await buildPropGroupAsync("tuft", 11, { broker })
    const worker = workers[0]
    if (!worker) throw new Error("expected a fake worker")
    expect(worker.posted).toHaveLength(1)

    const firstMeshes = meshesOf(first)
    expect(firstMeshes.length).toBeGreaterThan(0)
    for (const mesh of firstMeshes) {
      mesh.geometry.getAttribute("color").array.fill(0)
      mesh.geometry.dispose()
    }

    const second = await buildPropGroupAsync("tuft", 11, { broker })
    expect(worker.posted).toHaveLength(1)
    expectPropGroupsEqual(second, buildPropGroup("tuft", 11))
    expect(second).not.toBe(first)
  }, 120_000)

  test("falls back to synchronous compute when the worker cannot start", async () => {
    const warnings: string[] = []
    const expected = buildPropGroup("rock", 2201)
    const actual = await buildPropGroupAsync("rock", 2201, {
      brokerOptions: {
        workerFactory: () => {
          throw new Error("no worker in tests")
        },
        logger: { warn: (message) => warnings.push(message) },
      },
    })
    expectPropGroupsEqual(actual, expected)
    expect(
      warnings.every((message) => message === GEOMETRY_FALLBACK_WARNING),
    ).toBe(true)
    expect(warnings.length).toBeLessThanOrEqual(1)
  }, 120_000)

  test("invalid inputs reject cleanly and cancellation propagates", async () => {
    const { broker, workers } = createFakeBroker()
    await expect(
      buildPropGroupAsync("not_a_prop", 42, { broker }),
    ).rejects.toThrow(/unknown prop/)
    await expect(buildPropGroupAsync("", 42, { broker })).rejects.toThrow(
      /invalid prop id/,
    )
    await expect(
      buildPropGroupAsync("rock", Number.NaN, { broker }),
    ).rejects.toThrow(/invalid seed/)
    await expect(
      buildPropGroupAsync("rock", 42, { broker, grid: 0 }),
    ).rejects.toThrow(/invalid grid/)
    expect(workers).toHaveLength(1)
    expect(workers[0]?.posted).toHaveLength(1)

    const pendingBroker = createFakeBroker({ autoReply: false })
    const pending = buildPropGroupAsync("rock", 2201, {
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

    const next = buildPropGroupAsync("rock", 2201, {
      broker: pendingBroker.broker,
    })
    const nextPosted = worker.posted[1]
    if (!nextPosted) throw new Error("expected a second posted request")
    worker.onmessage?.(handleGeometryMessage(nextPosted).response)
    const group = await next
    expectPropGroupsEqual(group, buildPropGroup("rock", 2201))
  }, 120_000)
})
