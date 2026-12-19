import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { archetypes, generate, type Stage, VOXEL_SIZE } from "@apex/voxel"
import * as THREE from "three"
import { buildCreatureGroupAsync } from "./creature"
import {
  createPreviewLoader,
  DEFAULT_HEAD_PIVOT,
  headPositionOf,
  type PreviewQuery,
  parsePreviewParams,
  previewCamera,
  previewInfoText,
} from "./preview"
import { disposeObject3D } from "./scene-utils"
import type { GeometryBroker } from "./voxel/broker"
import { computeGeometry } from "./voxel/compute"

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function previewQuery(overrides: Partial<PreviewQuery> = {}): PreviewQuery {
  return {
    seed: 42,
    archetype: "draconic",
    stage: "baby",
    grey: true,
    flat: false,
    angle: "3-4",
    zoom: 1,
    fit: 1,
    blink: null,
    ...overrides,
  }
}

describe("preview URL contract", () => {
  test("defaults match the historical page behavior", () => {
    expect(parsePreviewParams("")).toEqual({
      seed: 42,
      archetype: "draconic",
      stage: "baby",
      grey: true,
      flat: false,
      angle: "3-4",
      zoom: 1,
      fit: 1,
      blink: null,
    })
  })

  test("reads explicit params including color, surface, angle, zoom, scale, blink", () => {
    const known = Object.keys(archetypes)[0] ?? "draconic"
    const parsed = parsePreviewParams(
      `?seed=7&archetype=${encodeURIComponent(known)}&stage=champion&color=1&surface=0&angle=face&zoom=2&scale=0.5&blink=1.25`,
    )
    expect(parsed).toEqual({
      seed: 7,
      archetype: known,
      stage: "champion",
      grey: false,
      flat: true,
      angle: "face",
      zoom: 2,
      fit: 0.5,
      blink: "1.25",
    })
  })

  test("unknown archetype falls back to draconic and colour stays grey when absent", () => {
    const parsed = parsePreviewParams("?archetype=dragon&color=0")
    expect(parsed.archetype).toBe("draconic")
    expect(parsed.grey).toBe(false)
  })

  test("invalid scale values normalize fit to 1", () => {
    expect(parsePreviewParams("?scale=0").fit).toBe(1)
    expect(parsePreviewParams("?scale=-2").fit).toBe(1)
    expect(parsePreviewParams("?scale=abc").fit).toBe(1)
    expect(parsePreviewParams("?scale=2.5").fit).toBe(2.5)
  })

  test("an unknown stage throws through parseStage", () => {
    expect(() => parsePreviewParams("?stage=elder")).toThrow(/unknown stage/)
  })
})

describe("preview camera presets", () => {
  test("default and zoom camera", () => {
    const wide = previewCamera("3-4", 1, 1, [0, 0, 0])
    expect(wide.target).toEqual([0, 0.75, 0])
    expect(wide.position).toEqual([4.5, 3.2, 6.5])

    const zoomed = previewCamera("3-4", 2, 0.5, [0, 0, 0])
    expect(zoomed.target[0]).toBe(0)
    expect(zoomed.target[1]).toBeCloseTo((0.75 + (1 - 2) * 1.2) * 0.5)
    expect(zoomed.target[2]).toBe(0)
    expect(zoomed.position).toEqual([9, 6.4, 13])
  })

  test("side and front presets", () => {
    expect(previewCamera("side", 1, 1, [0, 0, 0]).position).toEqual([
      7, 2.2, 0.5,
    ])
    expect(previewCamera("side", 2, 1, [0, 0, 0]).position).toEqual([
      14,
      4.4 + (1 - 2) * 1.5,
      0.5,
    ])
    expect(previewCamera("front", 2, 1, [0, 0, 0]).position).toEqual([
      0.5, 6.8, 20,
    ])
  })

  test("face preset targets the fitted head and frames with zoom * fit", () => {
    const facing = previewCamera("face", 2, 0.5, [3, 4, 5])
    expect(facing.target).toEqual([3, 4, 5])
    const framing = 2 * 0.5
    expect(facing.position).toEqual([
      3 + 0.85 * framing,
      4 + 0.3 * framing,
      5 + 1.7 * framing,
    ])
  })
})

describe("preview info text and head position", () => {
  test("info readout lists styles in DNA order", () => {
    expect(previewInfoText(42, "baby", { coat: "a", cape: "b" })).toBe(
      "seed 42 · baby · coat=a cape=b",
    )
  })

  test("finds the head in world space, including through a parent transform", () => {
    const root = new THREE.Group()
    root.position.set(1, 2, 3)
    const head = new THREE.Object3D()
    head.name = "head"
    head.position.set(3, 4, 5)
    root.add(head)
    expect(headPositionOf(root)).toEqual([4, 6, 8])
  })

  test("falls back to the default head pivot when the part is absent", () => {
    const position = headPositionOf(new THREE.Group())
    expect(position).toEqual([
      DEFAULT_HEAD_PIVOT[0] * VOXEL_SIZE,
      DEFAULT_HEAD_PIVOT[1] * VOXEL_SIZE,
      DEFAULT_HEAD_PIVOT[2] * VOXEL_SIZE,
    ])
  })

  test("async-built creature head matches the generator's declared pivot", async () => {
    const broker: GeometryBroker = {
      request: async (request) => computeGeometry(request),
      cancel: () => false,
      dispose: () => {},
    }
    const creature = await buildCreatureGroupAsync("draconic", 42, {
      stage: "baby",
      broker,
    })
    try {
      const { build } = generate("draconic", 42, "baby")
      const pivot = build.pivots.head ?? DEFAULT_HEAD_PIVOT
      const position = headPositionOf(creature)
      expect(position[0]).toBeCloseTo(pivot[0] * VOXEL_SIZE, 4)
      expect(position[1]).toBeCloseTo(pivot[1] * VOXEL_SIZE, 4)
      expect(position[2]).toBeCloseTo(pivot[2] * VOXEL_SIZE, 4)
    } finally {
      disposeObject3D(creature)
    }
  })
})

interface PendingBuild {
  archetype: string
  seed: number
  options: { stage: Stage; grey: boolean; flat: boolean }
  pending: Deferred<THREE.Group>
}

function fakePreviewLoader() {
  const calls: PendingBuild[] = []
  const disposed: THREE.Group[] = []
  const loader = createPreviewLoader({
    build(archetype, seed, options) {
      const pending = deferred<THREE.Group>()
      calls.push({
        archetype,
        seed,
        options: {
          stage: options.stage,
          grey: options.grey,
          flat: options.flat,
        },
        pending,
      })
      return pending.promise
    },
    dispose(group) {
      disposed.push(group)
    },
  })
  return {
    loader,
    calls,
    disposed,
    fulfill(index: number, name = `creature-${index}`): THREE.Group {
      const call = calls[index]
      if (!call) throw new Error(`no build call at ${index}`)
      const group = new THREE.Group()
      group.name = name
      call.pending.resolve(group)
      return group
    },
    reject(index: number, reason: unknown) {
      const call = calls[index]
      if (!call) throw new Error(`no build call at ${index}`)
      call.pending.reject(reason)
    },
  }
}

describe("preview async loader sequencing", () => {
  test("forwards query options to the async builder and returns the group", async () => {
    const fake = fakePreviewLoader()
    const loading = fake.loader.load(
      previewQuery({
        seed: 9,
        archetype: "drake-test",
        stage: "champion",
        grey: false,
        flat: true,
      }),
    )
    const first = fake.calls[0]
    if (!first) throw new Error("expected a build call")
    expect(fake.calls).toHaveLength(1)
    expect(first.archetype).toBe("drake-test")
    expect(first.seed).toBe(9)
    expect(first.options).toEqual({
      stage: "champion",
      grey: false,
      flat: true,
    })
    expect(first.pending).toBeDefined()
    const group = fake.fulfill(0)
    expect(await loading).toBe(group)
    expect(fake.disposed).toEqual([])
  })

  test("out-of-order resolution keeps only the latest and disposes the stale group", async () => {
    const fake = fakePreviewLoader()
    const first = fake.loader.load(previewQuery({ seed: 1 }))
    const second = fake.loader.load(previewQuery({ seed: 2 }))
    const latest = fake.fulfill(1, "latest")
    expect(await second).toBe(latest)
    const stale = fake.fulfill(0, "stale")
    expect(await first).toBeNull()
    expect(fake.disposed).toEqual([stale])
    expect(fake.disposed).not.toContain(latest)
  })

  test("a newer successful load replaces the active group and disposes the old one", async () => {
    const fake = fakePreviewLoader()
    const first = fake.loader.load(previewQuery({ seed: 1 }))
    const oldGroup = fake.fulfill(0, "old")
    expect(await first).toBe(oldGroup)

    const second = fake.loader.load(previewQuery({ seed: 2 }))
    expect(fake.disposed).toEqual([])
    const newGroup = fake.fulfill(1, "new")
    expect(await second).toBe(newGroup)
    expect(fake.disposed).toEqual([oldGroup])
  })

  test("a failed replacement keeps the active group mounted", async () => {
    const fake = fakePreviewLoader()
    const first = fake.loader.load(previewQuery({ seed: 1 }))
    const active = fake.fulfill(0, "active")
    expect(await first).toBe(active)

    const failed = fake.loader.load(previewQuery({ seed: 2 }))
    fake.reject(1, new Error("worker failed"))
    expect(await failed).toBeNull()
    expect(fake.disposed).toEqual([])

    fake.loader.dispose()
    expect(fake.disposed).toEqual([active])
  })

  test("synchronous builder throws resolve to null rather than rejecting", async () => {
    const disposed: THREE.Group[] = []
    const loader = createPreviewLoader({
      build() {
        throw new Error("sync boom")
      },
      dispose(group) {
        disposed.push(group)
      },
    })
    expect(await loader.load(previewQuery())).toBeNull()
    expect(disposed).toEqual([])
  })

  test("dispose invalidates an in-flight load and disposes its late result", async () => {
    const fake = fakePreviewLoader()
    const loading = fake.loader.load(previewQuery({ seed: 3 }))
    fake.loader.dispose()
    const late = fake.fulfill(0, "late")
    expect(await loading).toBeNull()
    expect(fake.disposed).toEqual([late])
  })

  test("dispose is idempotent and disposes the active group once", async () => {
    const fake = fakePreviewLoader()
    const loading = fake.loader.load(previewQuery({ seed: 4 }))
    const active = fake.fulfill(0, "active")
    expect(await loading).toBe(active)
    fake.loader.dispose()
    fake.loader.dispose()
    expect(fake.disposed).toEqual([active])
  })
})

describe("preview module async-builder audit", () => {
  const source = readFileSync(join(import.meta.dir, "preview.ts"), "utf8")

  test("preview routes through the async worker-backed builder", () => {
    expect(source).toContain("buildCreatureGroupAsync(")
  })

  test("preview contains no direct sync generation/build call", () => {
    for (const pattern of [
      /\bbuildCreatureGroup\s*\(/,
      /\bbuildCreatureMeshes\s*\(/,
      /\bbuildPropGroup\s*\(/,
      /\bcomputeGeometry\s*\(/,
      /\bgenerate\s*\(/,
      /\bgenerateProp\s*\(/,
      /\bvoxelize\s*\(/,
      /\bmeshGrid\s*\(/,
      /\bbakeVertexColors\s*\(/,
    ]) {
      expect(pattern.test(source)).toBe(false)
    }
  })

  test("bootPreview setup failures are caught at the call site", () => {
    expect(source).toContain("bootPreview().catch((error: unknown) => {")
  })
})
