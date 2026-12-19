import { describe, expect, test } from "bun:test"
import { generate, generateProp, VOXEL_SIZE } from "@apex/voxel"
import { buildCreatureMeshes } from "../creature"
import { computeGeometry } from "./compute"
import {
  assertGeometryRequest,
  type GeometryPayload,
  type GeometryRequest,
  geometryCacheKey,
  isGeometryPayload,
  isWorkerResponse,
  payloadTransferables,
} from "./protocol"
import { handleGeometryMessage } from "./worker-handler"

function viewBytes(view: ArrayBufferView): Uint8Array {
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength)
}

function expectSameBytes(
  actual: ArrayBufferView,
  expected: ArrayBufferView,
): void {
  expect(viewBytes(actual)).toEqual(viewBytes(expected))
}

function payloadMeta(payload: GeometryPayload): unknown {
  return {
    id: payload.id,
    kind: payload.kind,
    assetId: payload.assetId,
    seed: payload.seed,
    stage: payload.stage,
    grid: payload.grid,
    voxelSize: payload.voxelSize,
    dna: payload.dna,
    pivots: payload.pivots,
    parents: payload.parents,
    colors: payload.colors,
    palettes: payload.palettes,
    parts: payload.parts.map((part) => ({
      name: part.name,
      positions: part.positions.length,
      normals: part.normals.length,
      indices: part.indices.length,
      colors: part.colors.length,
    })),
  }
}

function expectPayloadEqual(
  actual: GeometryPayload,
  expected: GeometryPayload,
): void {
  expect(payloadMeta(actual)).toEqual(payloadMeta(expected))
  expect(actual.parts.length).toBe(expected.parts.length)
  for (let i = 0; i < expected.parts.length; i++) {
    const a = actual.parts[i]
    const b = expected.parts[i]
    if (!a || !b) throw new Error(`missing part at ${i}`)
    expect(a.name).toBe(b.name)
    expectSameBytes(a.positions, b.positions)
    expectSameBytes(a.normals, b.normals)
    expectSameBytes(a.indices, b.indices)
    expectSameBytes(a.colors, b.colors)
  }
}

function legacyPartArrays(
  geometry: ReturnType<typeof buildCreatureMeshes>[number]["geometry"],
): {
  positions: Float32Array
  normals: Float32Array
  colors: Float32Array
  index: Uint16Array | Uint32Array
} {
  const position = geometry.getAttribute("position").array
  const normal = geometry.getAttribute("normal").array
  const color = geometry.getAttribute("color").array
  const index = geometry.getIndex()?.array
  if (!index) throw new Error("expected indexed geometry")
  if (!(index instanceof Uint16Array || index instanceof Uint32Array)) {
    throw new Error("expected 16-bit or 32-bit index array")
  }
  return {
    positions: position as Float32Array,
    normals: normal as Float32Array,
    colors: color as Float32Array,
    index,
  }
}

describe("geometry request protocol", () => {
  test("accepts valid requests and rejects invalid fields", () => {
    const valid: GeometryRequest[] = [
      { id: 0, kind: "creature", archetype: "draconic", seed: 42 },
      {
        id: 1,
        kind: "creature",
        archetype: "draconic",
        seed: 42,
        stage: "champion",
        grid: 16,
      },
      { id: 2, kind: "prop", propId: "rock", seed: 7 },
    ]
    for (const request of valid) {
      expect(() => assertGeometryRequest(request)).not.toThrow()
    }

    const invalid: unknown[] = [
      null,
      [],
      { id: -1, kind: "prop", propId: "rock", seed: 1 },
      { id: 1.5, kind: "prop", propId: "rock", seed: 343 },
      { id: 1, kind: "prop", propId: "rock", seed: 1.5 },
      { id: 1, kind: "prop", propId: "rock", seed: Number.NaN },
      { id: 1, kind: "prop", propId: "rock", seed: Number.POSITIVE_INFINITY },
      { id: 1, kind: "prop", propId: "", seed: 1 },
      { id: 1, kind: "prop", propId: "rock", seed: 1, grid: 0 },
      { id: 1, kind: "prop", propId: "rock", seed: 1, grid: 2.5 },
      { id: 1, kind: "prop", propId: "rock", seed: 1, stage: "champion" },
      {
        id: 1,
        kind: "creature",
        archetype: "draconic",
        seed: 1,
        stage: "adult",
      },
      { id: 1, kind: "creature", archetype: "", seed: 1 },
      { id: 1, kind: "unknown", assetId: "x", seed: 1 },
    ]
    for (const request of invalid) {
      expect(() => assertGeometryRequest(request)).toThrow()
    }
  })

  test("cache keys separate kinds, stages, grids, seeds and ids", () => {
    const base = {
      id: 1,
      kind: "creature" as const,
      archetype: "draconic",
      seed: 42,
    }
    const key = geometryCacheKey(base)
    expect(geometryCacheKey({ ...base, id: 99 })).toBe(key)
    expect(geometryCacheKey({ ...base, stage: "baby" })).toBe(key)
    expect(geometryCacheKey({ ...base, stage: "juvenile" })).not.toBe(key)
    expect(geometryCacheKey({ ...base, stage: "champion" })).not.toBe(key)
    expect(geometryCacheKey({ ...base, grid: 24 })).not.toBe(key)
    expect(geometryCacheKey({ ...base, grid: 48 })).not.toBe(key)
    expect(geometryCacheKey({ ...base, seed: 43 })).not.toBe(key)
    expect(geometryCacheKey({ ...base, archetype: "bovine" })).not.toBe(key)
    const propKey = geometryCacheKey({
      id: 1,
      kind: "prop",
      propId: "draconic",
      seed: 42,
    })
    expect(propKey).not.toBe(key)
    expect(
      geometryCacheKey({
        id: 1,
        kind: "prop",
        propId: "draconic",
        seed: 42,
        grid: 16,
      }),
    ).not.toBe(propKey)
  })

  test("structural guards accept computed payloads and reject malformed ones", () => {
    const payload = computeGeometry({
      id: 1,
      kind: "prop",
      propId: "rock",
      seed: 3,
    })
    expect(isGeometryPayload(payload)).toBe(true)
    expect(isWorkerResponse({ id: 1, ok: true, payload })).toBe(true)
    expect(isWorkerResponse({ id: 1, ok: false, error: "nope" })).toBe(true)

    expect(isGeometryPayload(null)).toBe(false)
    expect(isGeometryPayload({ ...payload, parts: "bad" })).toBe(false)
    expect(
      isGeometryPayload({
        ...payload,
        parts: [{ ...payload.parts[0], positions: [1, 2, 3] }],
      }),
    ).toBe(false)
    expect(isGeometryPayload({ ...payload, grid: 0 })).toBe(false)
    expect(isGeometryPayload({ ...payload, colors: { rock: [1, 2] } })).toBe(
      false,
    )
    expect(isWorkerResponse({ id: 1, ok: true, payload: { nope: true } })).toBe(
      false,
    )
    expect(isWorkerResponse({ id: 1, ok: false })).toBe(false)
    expect(isWorkerResponse({ ok: true })).toBe(false)
  })
})

const PARITY_CORPUS: GeometryRequest[] = [
  { id: 1, kind: "creature", archetype: "draconic", seed: 42 },
  {
    id: 2,
    kind: "creature",
    archetype: "draconic",
    seed: 42,
    stage: "juvenile",
  },
  {
    id: 3,
    kind: "creature",
    archetype: "draconic",
    seed: 42,
    stage: "champion",
  },
  {
    id: 4,
    kind: "creature",
    archetype: "axolotl",
    seed: 7,
    stage: "champion",
  },
  { id: 5, kind: "prop", propId: "tuft", seed: 11 },
  { id: 6, kind: "prop", propId: "broadleafTree", seed: 3301 },
  { id: 7, kind: "prop", propId: "foodPile", seed: 3301 },
]

describe("pure geometry compute", () => {
  test("worker handler and synchronous compute are byte-identical across species, stages, and props", () => {
    for (const request of PARITY_CORPUS) {
      const dispatch = handleGeometryMessage(request)
      expect(dispatch.response.ok).toBe(true)
      if (!dispatch.response.ok) continue
      const sync = computeGeometry(request)
      expectPayloadEqual(dispatch.response.payload, sync)
      expect(dispatch.response.payload.parts.length).toBeGreaterThan(0)
      expect(
        dispatch.response.payload.parts.some(
          (part) => part.positions.length > 0,
        ),
      ).toBe(true)
      expect(dispatch.transfer).toEqual(
        payloadTransferables(dispatch.response.payload),
      )
      expect(dispatch.transfer.length).toBe(
        dispatch.response.payload.parts.length * 4,
      )
      for (const buffer of dispatch.transfer) {
        expect(buffer).toBeInstanceOf(ArrayBuffer)
      }
    }
  }, 20_000)

  test("compute matches the existing synchronous creature and prop assembly", () => {
    const creature = computeGeometry({
      id: 1,
      kind: "creature",
      archetype: "draconic",
      seed: 42,
    })
    const generated = generate("draconic", 42)
    expect(creature.grid).toBe(generated.def.grid)
    expect(creature.stage).toBe("baby")
    expect(creature.voxelSize).toBe(VOXEL_SIZE)
    expect(creature.pivots).toEqual(generated.build.pivots)
    expect(creature.parents).toEqual(generated.build.parents)
    expect(creature.colors).toEqual(generated.build.colors)
    expect(creature.palettes).toEqual(generated.build.palettes)
    expect(creature.dna).toEqual(generated.dna)
    const creatureMeshes = buildCreatureMeshes(
      generated.build,
      generated.def.grid,
    )
    expect(creature.parts.length).toBe(creatureMeshes.length)
    creature.parts.forEach((part, index) => {
      const legacy = creatureMeshes[index]
      if (!legacy) throw new Error(`missing legacy part ${index}`)
      expect(part.name).toBe(legacy.part.name)
      const arrays = legacyPartArrays(legacy.geometry)
      expectSameBytes(part.positions, arrays.positions)
      expectSameBytes(part.normals, arrays.normals)
      expectSameBytes(part.colors, arrays.colors)
      expect([...part.indices]).toEqual([...arrays.index])
    })

    const prop = computeGeometry({
      id: 2,
      kind: "prop",
      propId: "tuft",
      seed: 11,
    })
    const generatedProp = generateProp("tuft", 11)
    expect(prop.grid).toBe(generatedProp.def.grid)
    expect(prop.stage).toBeNull()
    expect(prop.pivots).toEqual({})
    expect(prop.parents).toEqual({})
    expect(prop.dna).toEqual(generatedProp.dna)
    const propMeshes = buildCreatureMeshes(
      generatedProp.build,
      generatedProp.def.grid,
    )
    expect(prop.parts.length).toBe(propMeshes.length)
    prop.parts.forEach((part, index) => {
      const legacy = propMeshes[index]
      if (!legacy) throw new Error(`missing legacy prop part ${index}`)
      expect(part.name).toBe(legacy.part.name)
      const arrays = legacyPartArrays(legacy.geometry)
      expectSameBytes(part.positions, arrays.positions)
      expectSameBytes(part.normals, arrays.normals)
      expectSameBytes(part.colors, arrays.colors)
      expect([...part.indices]).toEqual([...arrays.index])
    })
  }, 20_000)

  test("unknown ids, invalid seeds/stages/grids, and malformed messages fail cleanly", () => {
    expect(() =>
      computeGeometry({
        id: 1,
        kind: "creature",
        archetype: "not_a_species",
        seed: 42,
      }),
    ).toThrow(/unknown archetype/)
    expect(() =>
      computeGeometry({ id: 1, kind: "prop", propId: "not_a_prop", seed: 42 }),
    ).toThrow(/unknown prop/)
    expect(() =>
      computeGeometry({
        id: 1,
        kind: "creature",
        archetype: "draconic",
        seed: 42,
        stage: "adult" as never,
      }),
    ).toThrow(/invalid stage/)
    expect(() =>
      computeGeometry({
        id: 1,
        kind: "prop",
        propId: "rock",
        seed: 42,
        grid: 0,
      }),
    ).toThrow(/invalid grid/)
    expect(() =>
      computeGeometry({
        id: 1,
        kind: "prop",
        propId: "rock",
        seed: 1.25,
      }),
    ).toThrow(/invalid seed/)

    const badRequest = handleGeometryMessage({
      id: 9,
      kind: "prop",
      propId: "not_a_prop",
      seed: 1,
    })
    expect(badRequest.response.ok).toBe(false)
    if (!badRequest.response.ok) {
      expect(badRequest.response.error).toContain("unknown prop")
    }
    expect(badRequest.transfer).toEqual([])

    const malformed = handleGeometryMessage(null)
    expect(malformed.response.ok).toBe(false)
    expect(malformed.response.id).toBe(-1)
    expect(malformed.transfer).toEqual([])
  })
})
