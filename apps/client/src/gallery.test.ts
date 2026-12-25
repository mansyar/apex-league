import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { archetypes, type Stage } from "@apex/voxel"
import * as THREE from "three"
import {
  createGalleryBatch,
  GALLERY_VARIANTS,
  type GalleryBatchDeps,
  type GallerySpecimen,
  galleryRarityNote,
  gallerySpecimens,
  parseGalleryParams,
} from "./gallery"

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

function expectSameGroups(
  actual: readonly THREE.Group[],
  expected: readonly THREE.Group[],
) {
  expect(actual.length).toBe(expected.length)
  for (let i = 0; i < expected.length; i++) {
    expect(actual[i]).toBe(expected[i])
  }
}

interface PendingBuild {
  archetype: string
  seed: number
  stage: Stage
  pending: Deferred<THREE.Group>
}

function fakeGallery() {
  const calls: PendingBuild[] = []
  const disposed: THREE.Group[] = []
  const mounts: Array<{
    specimens: readonly GallerySpecimen[]
    groups: readonly THREE.Group[]
  }> = []
  const deps: GalleryBatchDeps = {
    build(archetype, seed, options) {
      const pending = deferred<THREE.Group>()
      calls.push({ archetype, seed, stage: options.stage, pending })
      return pending.promise
    },
    mount(specimens, groups) {
      mounts.push({ specimens, groups: [...groups] })
    },
    dispose(group) {
      disposed.push(group)
    },
  }
  return {
    deps,
    calls,
    disposed,
    mounts,
    fulfill(index: number): THREE.Group {
      const call = calls[index]
      if (!call) throw new Error(`no build call at ${index}`)
      const group = new THREE.Group()
      group.name = `${call.archetype}:${call.seed}:${call.stage}`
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

describe("gallery URL contract", () => {
  test("defaults match the historical page behavior", () => {
    expect(parseGalleryParams("")).toEqual({
      stage: "baby",
      archetype: "draconic",
      seedText: "42",
    })
  })

  test("accepts explicit stage, archetype, and raw seed text", () => {
    const known = Object.keys(archetypes)[0]
    expect(known).toBeDefined()
    expect(
      parseGalleryParams(
        `?stage=champion&archetype=${encodeURIComponent(known ?? "")}&seed=007`,
      ),
    ).toEqual({
      stage: "champion",
      archetype: known ?? "draconic",
      seedText: "007",
    })
  })

  test("mixed stays mixed; unknown archetypes fall back to draconic", () => {
    expect(parseGalleryParams("?archetype=mixed").archetype).toBe("mixed")
    expect(parseGalleryParams("?archetype=dragon").archetype).toBe("draconic")
  })

  test("an unknown stage throws through parseStage", () => {
    expect(() => parseGalleryParams("?stage=elder")).toThrow(/unknown stage/)
  })
})

describe("gallery line-up layout", () => {
  test("single-archetype row preserves seeds, spacing, and names", () => {
    const specimens = gallerySpecimens(42, "draconic")
    expect(specimens.length).toBe(GALLERY_VARIANTS)
    for (let i = 0; i < specimens.length; i++) {
      const specimen = specimens[i]
      expect(specimen?.seed).toBe(42 + i)
      expect(specimen?.archetype).toBe("draconic")
      expect(specimen?.x).toBeCloseTo(
        (i - (GALLERY_VARIANTS - 1) / 2) * 2 - 0.9,
      )
      expect(specimen?.name).toBe(`creature-${42 + i}`)
    }
  })

  test("mixed rotates the whole registry in registration order", () => {
    const roster = Object.keys(archetypes)
    const specimens = gallerySpecimens(100, "mixed")
    expect(specimens.map((specimen) => specimen.archetype)).toEqual(
      specimens.map((_, i) => roster[i % roster.length] ?? "draconic"),
    )
  })

  test("mixed cycles a short roster and falls back safely on an empty one", () => {
    expect(
      gallerySpecimens(7, "mixed", ["alpha", "beta"]).map(
        (specimen) => specimen.archetype,
      ),
    ).toEqual([
      "alpha",
      "beta",
      "alpha",
      "beta",
      "alpha",
      "beta",
      "alpha",
      "beta",
    ])
    expect(
      gallerySpecimens(7, "mixed", []).every(
        (specimen) => specimen.archetype === "draconic",
      ),
    ).toBe(true)
  })
})

describe("gallery rarity note", () => {
  const groupWith = (rarity: string[]) => {
    const group = new THREE.Group()
    group.userData.dna = { rarity }
    return group
  }

  test("empty and all-empty rolls read as no rare tiers", () => {
    expect(galleryRarityNote([])).toBe("no rare tiers rolled")
    expect(galleryRarityNote([groupWith([]), groupWith([])])).toBe(
      "no rare tiers rolled",
    )
  })

  test("joins each creature's rarity with + and skips empty rolls", () => {
    expect(
      galleryRarityNote([
        groupWith(["rare"]),
        groupWith([]),
        groupWith(["epic", "rare"]),
      ]),
    ).toBe("rare: rare, epic+rare")
  })
})

describe("gallery async batch sequencing", () => {
  test("mounts only after every specimen resolves, in specimen order", async () => {
    const fake = fakeGallery()
    const batch = createGalleryBatch(fake.deps)
    const specimens = gallerySpecimens(42, "draconic")
    const rendering = batch.render(specimens, "juvenile")
    expect(fake.calls.map((call) => call.stage)).toEqual(
      specimens.map(() => "juvenile"),
    )
    expect(fake.calls.map((call) => call.seed)).toEqual(
      specimens.map((specimen) => specimen.seed),
    )
    expect(fake.mounts.length).toBe(0)
    const groups: THREE.Group[] = []
    for (let i = specimens.length - 1; i >= 0; i--) {
      groups[i] = fake.fulfill(i)
    }
    expect(fake.mounts.length).toBe(0)
    await rendering
    expect(fake.mounts.length).toBe(1)
    expect(fake.mounts[0]?.specimens).toBe(specimens)
    expectSameGroups(fake.mounts[0]?.groups ?? [], groups)
    expect(fake.disposed).toEqual([])
  })

  test("a newer render supersedes a stale batch and disposes it", async () => {
    const fake = fakeGallery()
    const batch = createGalleryBatch(fake.deps)
    const specimens = gallerySpecimens(42, "draconic")
    const first = batch.render(specimens, "baby")
    const firstGroups = specimens.map((_, i) => fake.fulfill(i))
    const second = batch.render(specimens, "champion")
    expect(fake.calls.length).toBe(GALLERY_VARIANTS * 2)
    expect(fake.calls.slice(8).every((call) => call.stage === "champion")).toBe(
      true,
    )
    await first
    expect(fake.mounts.length).toBe(0)
    expectSameGroups(fake.disposed, firstGroups)

    const secondGroups: THREE.Group[] = []
    for (let i = 15; i >= 8; i--) {
      secondGroups[i - 8] = fake.fulfill(i)
    }
    await second
    expect(fake.mounts.length).toBe(1)
    expectSameGroups(fake.mounts[0]?.groups ?? [], secondGroups)
    expectSameGroups(fake.disposed, firstGroups)
  })

  test("a stale batch resolving after the latest mounted disposes only itself", async () => {
    const fake = fakeGallery()
    const batch = createGalleryBatch(fake.deps)
    const specimens = gallerySpecimens(42, "draconic")
    const stale = batch.render(specimens, "baby")
    const latest = batch.render(specimens, "champion")
    const latestGroups = specimens.map((_, i) => fake.fulfill(8 + i))
    await latest
    expect(fake.mounts.length).toBe(1)
    expectSameGroups(fake.mounts[0]?.groups ?? [], latestGroups)

    const staleGroups = specimens.map((_, i) => fake.fulfill(i))
    await stale
    expect(fake.mounts.length).toBe(1)
    expectSameGroups(fake.mounts[0]?.groups ?? [], latestGroups)
    expectSameGroups(fake.disposed, staleGroups)
  })

  test("keeps the mounted line-up until the replacement resolves", async () => {
    const fake = fakeGallery()
    const batch = createGalleryBatch(fake.deps)
    const specimens = gallerySpecimens(42, "draconic")
    const first = batch.render(specimens, "baby")
    const firstGroups = specimens.map((_, i) => fake.fulfill(i))
    await first

    const second = batch.render(specimens, "juvenile")
    expect(fake.mounts.length).toBe(1)
    expect(fake.disposed).toEqual([])
    const secondGroups = specimens.map((_, i) => fake.fulfill(8 + i))
    await second
    expect(fake.mounts.length).toBe(2)
    expectSameGroups(fake.mounts[1]?.groups ?? [], secondGroups)
    expectSameGroups(fake.disposed, firstGroups)
  })

  test("stale intermediate renders never disturb the current line-up", async () => {
    const fake = fakeGallery()
    const batch = createGalleryBatch(fake.deps)
    const specimens = gallerySpecimens(42, "draconic")
    const mounted = batch.render(specimens, "baby")
    const mountedGroups = specimens.map((_, i) => fake.fulfill(i))
    await mounted

    const stale = batch.render(specimens, "juvenile")
    const latest = batch.render(specimens, "champion")
    const staleGroups = specimens.map((_, i) => fake.fulfill(8 + i))
    await stale
    expect(fake.mounts.length).toBe(1)
    expectSameGroups(fake.disposed, staleGroups)
    const latestGroups = specimens.map((_, i) => fake.fulfill(16 + i))
    await latest
    expect(fake.mounts.length).toBe(2)
    expectSameGroups(fake.mounts[1]?.groups ?? [], latestGroups)
    expectSameGroups(fake.disposed, [...staleGroups, ...mountedGroups])
  })

  test("a partially failed batch mounts nothing and disposes its siblings", async () => {
    const fake = fakeGallery()
    const batch = createGalleryBatch(fake.deps)
    const specimens = gallerySpecimens(42, "draconic")
    const rendering = batch.render(specimens, "baby")
    const fulfilled: THREE.Group[] = []
    for (let i = 0; i < specimens.length; i++) {
      if (i === 3) fake.reject(i, new Error("geometry failed"))
      else fulfilled.push(fake.fulfill(i))
    }
    await rendering
    expect(fake.mounts.length).toBe(0)
    expectSameGroups(fake.disposed, fulfilled)
  })

  test("a failed replacement leaves the current line-up mounted", async () => {
    const fake = fakeGallery()
    const batch = createGalleryBatch(fake.deps)
    const specimens = gallerySpecimens(42, "draconic")
    const mounted = batch.render(specimens, "baby")
    const mountedGroups = specimens.map((_, i) => fake.fulfill(i))
    await mounted

    const failed = batch.render(specimens, "juvenile")
    const failedGroups: THREE.Group[] = []
    for (let i = 0; i < specimens.length; i++) {
      if (i === 5) fake.reject(8 + i, new Error("geometry failed"))
      else failedGroups.push(fake.fulfill(8 + i))
    }
    await failed
    expect(fake.mounts.length).toBe(1)
    expectSameGroups(fake.mounts[0]?.groups ?? [], mountedGroups)
    expectSameGroups(fake.disposed, failedGroups)

    batch.clear()
    expectSameGroups(fake.disposed, [...failedGroups, ...mountedGroups])
  })

  test("clear invalidates an in-flight batch and disposes it when it resolves", async () => {
    const fake = fakeGallery()
    const batch = createGalleryBatch(fake.deps)
    const specimens = gallerySpecimens(42, "draconic")
    const rendering = batch.render(specimens, "baby")
    const pendingGroups = specimens.map((_, i) => fake.fulfill(i))
    batch.clear()
    await rendering
    expect(fake.mounts.length).toBe(0)
    expectSameGroups(fake.disposed, pendingGroups)
  })

  test("synchronous builder throws fail the batch and dispose siblings", async () => {
    const shared = new THREE.Group()
    const disposed: THREE.Group[] = []
    let calls = 0
    const batch = createGalleryBatch({
      build() {
        calls += 1
        if (calls === 2) throw new Error("sync boom")
        return Promise.resolve(shared)
      },
      mount() {
        throw new Error("must not mount")
      },
      dispose(group) {
        disposed.push(group)
      },
    })
    await batch.render(gallerySpecimens(1, "draconic"), "baby")
    expect(calls).toBe(GALLERY_VARIANTS)
    expect(disposed.length).toBe(GALLERY_VARIANTS - 1)
    expect(disposed.every((group) => group === shared)).toBe(true)
  })
})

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

describe("page module async-builder audit", () => {
  const pages = ["gallery.ts", "preview.ts"].map((name) => ({
    name,
    source: readFileSync(join(import.meta.dir, name), "utf8"),
  }))

  test("gallery and preview route through the async worker-backed builder", () => {
    for (const page of pages) {
      expect(page.source).toContain("buildCreatureGroupAsync(")
    }
  })

  test("gallery and preview contain no direct sync generation/build call", () => {
    const offenders: string[] = []
    for (const page of pages) {
      for (const { label, pattern } of FORBIDDEN_GENERATION_CALLS) {
        if (pattern.test(page.source)) offenders.push(`${page.name}: ${label}`)
      }
    }
    expect(offenders).toEqual([])
  })
})

describe("gallery wave-5 archetype reachability", () => {
  const wave5 = ["badger", "frog", "pangolin"] as const

  test("accepts badger, frog, and pangolin via the registry-backed query seam", () => {
    for (const id of wave5) {
      expect(id in archetypes).toBe(true)
      expect(parseGalleryParams(`?archetype=${id}`).archetype).toBe(id)
      const specimens = gallerySpecimens(42, id)
      expect(specimens).toHaveLength(GALLERY_VARIANTS)
      expect(specimens.every((specimen) => specimen.archetype === id)).toBe(
        true,
      )
    }
  })

  test("gallery.ts derives its roster from archetypes without hardcoding wave-5 IDs", () => {
    const source = readFileSync(join(import.meta.dir, "gallery.ts"), "utf8")
    expect(source).toContain("Object.keys(archetypes)")
    expect(source).toContain("raw in archetypes")
    for (const id of wave5) {
      expect(source).not.toContain(id)
    }
  })
})
