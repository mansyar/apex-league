import { describe, expect, test } from "bun:test"
import { archetypes, props } from "@apex/voxel"
import {
  createGeometryBroker,
  DEFAULT_GEOMETRY_CACHE_CAPACITY,
  GEOMETRY_FALLBACK_WARNING,
  type GeometryLogger,
  GeometryRequestCancelledError,
  type GeometryWorker,
} from "./broker"
import { computeGeometry } from "./compute"
import type {
  GeometryPayload,
  GeometryRequest,
  WorkerResponse,
} from "./protocol"
import { handleGeometryMessage } from "./worker-handler"

type Responder = (request: GeometryRequest) => {
  response: unknown
  transfer?: Transferable[]
}

class FakeWorker implements GeometryWorker {
  onmessage: ((data: unknown) => void) | null = null
  onerror: ((error: unknown) => void) | null = null
  readonly posted: GeometryRequest[] = []
  terminated = false
  private readonly autoReply: boolean
  private readonly responder: Responder

  constructor(options: { autoReply?: boolean; responder?: Responder } = {}) {
    this.autoReply = options.autoReply ?? true
    this.responder = options.responder ?? handleGeometryMessage
  }

  postMessage(message: GeometryRequest): void {
    this.posted.push(message)
    if (this.autoReply) this.respond(message)
  }

  respond(message: GeometryRequest): void {
    const result = this.responder(message)
    this.onmessage?.(result.response)
  }

  terminate(): void {
    this.terminated = true
  }
}

function createFakeFactory(
  options: { autoReply?: boolean; responder?: Responder } = {},
): { workers: FakeWorker[]; factory: () => GeometryWorker } {
  const workers: FakeWorker[] = []
  return {
    workers,
    factory: () => {
      const worker = new FakeWorker(options)
      workers.push(worker)
      return worker
    },
  }
}

function createLogger(): {
  warnings: string[]
  logger: GeometryLogger
} {
  const warnings: string[] = []
  return {
    warnings,
    logger: {
      warn: (message) => {
        warnings.push(message)
      },
    },
  }
}

function postedAt(worker: FakeWorker, index: number): GeometryRequest {
  const request = worker.posted[index]
  if (!request) throw new Error(`worker has no posted request at ${index}`)
  return request
}

function propRequest(id: number, propId: string, seed = 1): GeometryRequest {
  return { id, kind: "prop", propId, seed }
}

function echoPayload(request: GeometryRequest): {
  response: WorkerResponse
} {
  const assetId =
    request.kind === "creature" ? request.archetype : request.propId
  const dna =
    request.kind === "creature"
      ? {
          archetype: request.archetype,
          archetypeVersion: 0,
          seed: request.seed,
          proportions: {},
          styles: {},
          styleParams: {},
          rarity: [],
        }
      : { hueVariant: 0, scale: 1 }
  const grid =
    request.grid ??
    (request.kind === "creature"
      ? archetypes[request.archetype]?.grid
      : props[request.propId]?.grid) ??
    16
  const payload: GeometryPayload = {
    id: request.id,
    kind: request.kind,
    assetId,
    seed: request.seed,
    stage: request.kind === "creature" ? (request.stage ?? "baby") : null,
    grid,
    voxelSize: 1,
    dna,
    parts: [],
    pivots: {},
    parents: {},
    colors: {},
  }
  return { response: { id: request.id, ok: true, payload } }
}

function viewBytes(view: ArrayBufferView): Uint8Array {
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength)
}

function metaOf(payload: GeometryPayload): unknown {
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
  }
}

function expectPayloadEqual(
  actual: GeometryPayload,
  expected: GeometryPayload,
): void {
  expect(metaOf(actual)).toEqual(metaOf(expected))
  expect(actual.parts.length).toBe(expected.parts.length)
  actual.parts.forEach((part, index) => {
    const other = expected.parts[index]
    if (!other) throw new Error(`missing expected part ${index}`)
    expect(part.name).toBe(other.name)
    expect(viewBytes(part.positions)).toEqual(viewBytes(other.positions))
    expect(viewBytes(part.normals)).toEqual(viewBytes(other.normals))
    expect(viewBytes(part.indices)).toEqual(viewBytes(other.indices))
    expect(viewBytes(part.colors)).toEqual(viewBytes(other.colors))
  })
}

describe("geometry broker cache and coalescing", () => {
  test("cold request uses the worker, coalesces identical in-flight requests, and serves cache hits without worker work", async () => {
    const fake = createFakeFactory({ autoReply: false, responder: echoPayload })
    const { logger } = createLogger()
    const broker = createGeometryBroker({
      workerFactory: fake.factory,
      logger,
    })
    const first = broker.request(propRequest(1, "tuft", 5))
    const second = broker.request(propRequest(2, "tuft", 5))
    const worker = fake.workers[0]
    if (!worker) throw new Error("worker was not created")
    expect(worker.posted.length).toBe(1)
    worker.respond(postedAt(worker, 0))
    const [resultA, resultB] = await Promise.all([first, second])
    expect(resultA.id).toBe(1)
    expect(resultB.id).toBe(2)
    expect(resultA.assetId).toBe("tuft")
    expect(resultA.parts).toBe(resultB.parts)

    const cached = await broker.request(propRequest(3, "tuft", 5))
    expect(worker.posted.length).toBe(1)
    expect(cached.id).toBe(3)
    expect(cached.parts).toBe(resultA.parts)
    broker.dispose()
  })

  test("default 64-entry LRU evicts the least recently used entry and recomputes on demand", async () => {
    expect(DEFAULT_GEOMETRY_CACHE_CAPACITY).toBe(64)
    const fake = createFakeFactory({ responder: echoPayload })
    const { logger } = createLogger()
    const broker = createGeometryBroker({
      workerFactory: fake.factory,
      logger,
    })
    const send = (index: number, id: number) =>
      broker.request(propRequest(id, "tuft", index + 1))
    for (let i = 0; i < 64; i++) {
      await send(i, i + 1)
    }
    const worker = fake.workers[0]
    if (!worker) throw new Error("worker was not created")
    expect(worker.posted.length).toBe(64)

    await send(0, 1000) // hit: refresh prop-0 as most recent
    expect(worker.posted.length).toBe(64)
    await send(64, 1001) // miss: evicts prop-1
    expect(worker.posted.length).toBe(65)
    await send(0, 1002) // still cached
    expect(worker.posted.length).toBe(65)
    await send(1, 1003) // evicted: recomputes
    expect(worker.posted.length).toBe(66)
    broker.dispose()
  })

  test("injected capacity bounds the cache with LRU eviction", async () => {
    const fake = createFakeFactory({ responder: echoPayload })
    const { logger } = createLogger()
    const broker = createGeometryBroker({
      capacity: 2,
      workerFactory: fake.factory,
      logger,
    })
    await broker.request(propRequest(1, "tuft"))
    await broker.request(propRequest(2, "bush"))
    const worker = fake.workers[0]
    if (!worker) throw new Error("worker was not created")
    expect(worker.posted.length).toBe(2)
    await broker.request(propRequest(3, "tuft")) // hit, refresh tuft
    await broker.request(propRequest(4, "rock")) // evicts bush
    expect(worker.posted.length).toBe(3)
    await broker.request(propRequest(5, "tuft")) // hit
    expect(worker.posted.length).toBe(3)
    const recomputed = await broker.request(propRequest(6, "bush")) // miss
    expect(worker.posted.length).toBe(4)
    expect(recomputed.assetId).toBe("bush")
    broker.dispose()
  })

  test("out-of-order worker replies resolve each pending request by id", async () => {
    const fake = createFakeFactory({ autoReply: false, responder: echoPayload })
    const { logger } = createLogger()
    const broker = createGeometryBroker({
      workerFactory: fake.factory,
      logger,
    })
    const alpha = broker.request(propRequest(1, "tuft"))
    const beta = broker.request(propRequest(2, "bush"))
    const worker = fake.workers[0]
    if (!worker) throw new Error("worker was not created")
    expect(worker.posted.length).toBe(2)
    worker.respond(postedAt(worker, 1))
    worker.respond(postedAt(worker, 0))
    const [alphaPayload, betaPayload] = await Promise.all([alpha, beta])
    expect(alphaPayload.id).toBe(1)
    expect(alphaPayload.assetId).toBe("tuft")
    expect(betaPayload.id).toBe(2)
    expect(betaPayload.assetId).toBe("bush")
    broker.dispose()
  })
})

describe("geometry broker cancellation and validation", () => {
  test("cancel rejects the pending request, ignores the stale reply, and frees the key", async () => {
    const fake = createFakeFactory({ autoReply: false, responder: echoPayload })
    const { logger } = createLogger()
    const broker = createGeometryBroker({
      workerFactory: fake.factory,
      logger,
    })
    let cancelled: unknown
    const pending = broker
      .request(propRequest(1, "tuft", 3))
      .catch((error: unknown) => {
        cancelled = error
        return null
      })
    const worker = fake.workers[0]
    if (!worker) throw new Error("worker was not created")
    expect(broker.cancel(1)).toBe(true)
    expect(broker.cancel(1)).toBe(false)
    expect(broker.cancel(999)).toBe(false)
    await pending
    expect(cancelled).toBeInstanceOf(GeometryRequestCancelledError)
    worker.respond(postedAt(worker, 0)) // stale reply ignored

    const fresh = broker.request(propRequest(2, "tuft", 3))
    expect(worker.posted.length).toBe(2)
    worker.respond(postedAt(worker, 1))
    const result = await fresh
    expect(result.id).toBe(2)
    expect(result.assetId).toBe("tuft")
    broker.dispose()
  })

  test("cancelling one coalesced request leaves its sibling pending", async () => {
    const fake = createFakeFactory({ autoReply: false, responder: echoPayload })
    const { logger } = createLogger()
    const broker = createGeometryBroker({
      workerFactory: fake.factory,
      logger,
    })
    const kept = broker.request(propRequest(10, "tuft", 4))
    let cancelled: unknown
    const dropped = broker
      .request(propRequest(11, "tuft", 4))
      .catch((error: unknown) => {
        cancelled = error
        return null
      })
    const worker = fake.workers[0]
    if (!worker) throw new Error("worker was not created")
    expect(worker.posted.length).toBe(1)
    expect(broker.cancel(11)).toBe(true)
    await dropped
    expect(cancelled).toBeInstanceOf(GeometryRequestCancelledError)
    worker.respond(postedAt(worker, 0))
    const result = await kept
    expect(result.id).toBe(10)
    expect(result.assetId).toBe("tuft")
    broker.dispose()
  })

  test("invalid capacity, invalid requests, unknown ids, and duplicate active ids reject cleanly without poisoning the cache", async () => {
    for (const capacity of [0, -1, 1.5, Number.NaN]) {
      expect(() => createGeometryBroker({ capacity })).toThrow(
        /invalid geometry cache capacity/,
      )
    }

    const fake = createFakeFactory()
    const { logger, warnings } = createLogger()
    let factoryCalls = 0
    const broker = createGeometryBroker({
      workerFactory: () => {
        factoryCalls++
        return fake.factory()
      },
      logger,
    })

    const badRequests: unknown[] = [
      { id: 1, kind: "prop", propId: "rock", seed: 1.5 },
      { id: 1, kind: "prop", propId: "rock", seed: 1, grid: 0 },
      { id: 1, kind: "prop", propId: "rock", seed: 1, stage: "champion" },
      {
        id: 1,
        kind: "creature",
        archetype: "draconic",
        seed: 1,
        stage: "adult",
      },
      { id: 1, kind: "nope", seed: 1 },
    ]
    for (const bad of badRequests) {
      await expect(
        broker.request(bad as unknown as GeometryRequest),
      ).rejects.toBeInstanceOf(Error)
    }
    expect(factoryCalls).toBe(0)
    expect(warnings).toEqual([])

    await expect(
      broker.request({
        id: 2,
        kind: "creature",
        archetype: "not_a_species",
        seed: 42,
      }),
    ).rejects.toThrow(/unknown archetype/)
    const worker = fake.workers[0]
    if (!worker) throw new Error("worker was not created")
    expect(worker.posted.length).toBe(1)
    const unknownAgain = broker.request({
      id: 3,
      kind: "creature",
      archetype: "not_a_species",
      seed: 42,
    })
    expect(worker.posted.length).toBe(2)
    await expect(unknownAgain).rejects.toThrow(/unknown archetype/)

    const deferred = createFakeFactory({
      autoReply: false,
      responder: echoPayload,
    })
    const secondBroker = createGeometryBroker({
      workerFactory: deferred.factory,
      logger,
    })
    const firstPending = secondBroker.request(propRequest(5, "tuft"))
    await expect(secondBroker.request(propRequest(5, "bush"))).rejects.toThrow(
      /already in flight/,
    )
    const deferredWorker = deferred.workers[0]
    if (!deferredWorker) throw new Error("worker was not created")
    deferredWorker.respond(postedAt(deferredWorker, 0))
    const resolved = await firstPending
    expect(resolved.id).toBe(5)
    expect(resolved.assetId).toBe("tuft")
    secondBroker.dispose()
    broker.dispose()
  })
})

describe("geometry broker worker failure and lifecycle", () => {
  test("falls back on unavailable, constructor, runtime error, and malformed workers with one warning and identical geometry", async () => {
    const { logger, warnings } = createLogger()
    const fallbackWarningState = { warned: false }
    const baseRequest: GeometryRequest = {
      id: 7,
      kind: "prop",
      propId: "tuft",
      seed: 11,
    }
    const expected = computeGeometry(baseRequest)
    const expectedWithId = (id: number): GeometryPayload => ({
      ...expected,
      id,
    })

    // 1. Worker unavailable: default factory sees `typeof Worker === "undefined"`.
    const hadWorker = "Worker" in globalThis
    const originalWorker = globalThis.Worker
    let unavailablePayload: GeometryPayload
    try {
      Object.defineProperty(globalThis, "Worker", {
        value: undefined,
        configurable: true,
        writable: true,
      })
      const unavailable = createGeometryBroker({
        logger,
        fallbackWarningState,
      })
      unavailablePayload = await unavailable.request(baseRequest)
      unavailable.dispose()
    } finally {
      if (hadWorker) {
        Object.defineProperty(globalThis, "Worker", {
          value: originalWorker,
          configurable: true,
          writable: true,
        })
      } else {
        Reflect.deleteProperty(globalThis, "Worker")
      }
    }
    expectPayloadEqual(unavailablePayload, expected)

    // 2. Worker constructor throws.
    const constructorFail = createGeometryBroker({
      workerFactory: () => {
        throw new Error("constructor failed")
      },
      logger,
      fallbackWarningState,
    })
    const constructorPayload = await constructorFail.request({
      ...baseRequest,
      id: 8,
    })
    constructorFail.dispose()
    expectPayloadEqual(constructorPayload, expectedWithId(8))

    // 3. Worker runtime error while a request is pending.
    const crashFake = createFakeFactory({
      autoReply: false,
      responder: echoPayload,
    })
    const crashing = createGeometryBroker({
      workerFactory: crashFake.factory,
      logger,
      fallbackWarningState,
    })
    const pendingCrash = crashing.request({ ...baseRequest, id: 9 })
    const crashWorker = crashFake.workers[0]
    if (!crashWorker) throw new Error("worker was not created")
    expect(crashWorker.posted.length).toBe(1)
    crashWorker.onerror?.(new Error("worker crashed"))
    const crashPayload = await pendingCrash
    expect(crashWorker.terminated).toBe(true)
    expectPayloadEqual(crashPayload, expectedWithId(9))
    const afterCrash = await crashing.request({ ...baseRequest, id: 10 })
    expect(crashFake.workers.length).toBe(1)
    expectPayloadEqual(afterCrash, expectedWithId(10))
    crashing.dispose()

    // 4. Worker returns a malformed response.
    const malformedFake = createFakeFactory({
      responder: (request) => ({
        response: { id: request.id, ok: true, payload: { nope: true } },
      }),
    })
    const malformed = createGeometryBroker({
      workerFactory: malformedFake.factory,
      logger,
      fallbackWarningState,
    })
    const malformedPayload = await malformed.request({
      ...baseRequest,
      id: 11,
    })
    const malformedWorker = malformedFake.workers[0]
    if (!malformedWorker) throw new Error("worker was not created")
    expect(malformedWorker.terminated).toBe(true)
    expectPayloadEqual(malformedPayload, expectedWithId(11))
    malformed.dispose()

    expect(warnings).toEqual([GEOMETRY_FALLBACK_WARNING])
  }, 20_000)

  test("worker success with a mismatched seed, stage, or grid triggers fallback", async () => {
    const { logger, warnings } = createLogger()
    const fallbackWarningState = { warned: false }
    const request: GeometryRequest = {
      id: 21,
      kind: "creature",
      archetype: "draconic",
      seed: 42,
      stage: "juvenile",
    }
    const wrongPayload = computeGeometry({
      ...request,
      seed: request.seed + 1,
      stage: "champion",
    })
    const fake = createFakeFactory({
      responder: () => ({
        response: { id: request.id, ok: true, payload: wrongPayload },
      }),
    })
    const broker = createGeometryBroker({
      workerFactory: fake.factory,
      logger,
      fallbackWarningState,
    })
    const result = await broker.request(request)
    const worker = fake.workers[0]
    if (!worker) throw new Error("worker was not created")
    expect(worker.terminated).toBe(true)
    expect(warnings).toEqual([GEOMETRY_FALLBACK_WARNING])
    expectPayloadEqual(result, computeGeometry(request))
    broker.dispose()
  }, 20_000)

  test("dispose terminates the worker, clears listeners and cache, rejects pending work, and keeps returned payloads intact", async () => {
    const fake = createFakeFactory({ autoReply: false })
    const { warnings, logger } = createLogger()
    const broker = createGeometryBroker({
      workerFactory: fake.factory,
      logger,
    })
    const firstPromise = broker.request(propRequest(1, "tuft", 11))
    const worker = fake.workers[0]
    if (!worker) throw new Error("worker was not created")
    worker.respond(postedAt(worker, 0))
    const first = await firstPromise
    const part = first.parts[0]
    if (!part) throw new Error("expected a computed part")
    const originalPositions = new Uint8Array(part.positions)

    let pendingError: unknown
    const pending = broker
      .request(propRequest(2, "rock", 4))
      .catch((error: unknown) => {
        pendingError = error
        return null
      })
    expect(worker.posted.length).toBe(2)

    broker.dispose()
    expect(worker.terminated).toBe(true)
    expect(worker.onmessage).toBeNull()
    expect(worker.onerror).toBeNull()
    await pending
    expect(pendingError).toBeInstanceOf(Error)

    // Already-returned payload buffers remain readable after cache clear.
    expect(new Uint8Array(part.positions)).toEqual(originalPositions)
    expect(first.assetId).toBe("tuft")
    await expect(broker.request(propRequest(3, "bush", 2))).rejects.toThrow(
      /disposed/,
    )
    broker.dispose()
    expect(warnings).toEqual([])
  }, 20_000)
})
