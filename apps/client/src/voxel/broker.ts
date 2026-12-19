/**
 * Main-thread geometry broker: bounded LRU cache, in-flight coalescing,
 * per-request cancellation with stale-reply guards, worker transport with a
 * one-warning synchronous fallback, and disposal.
 */
import { archetypes, props } from "@apex/voxel"
import { computeGeometry } from "./compute"
import {
  assertGeometryRequest,
  type GeometryPayload,
  type GeometryRequest,
  geometryCacheKey,
  isWorkerResponse,
} from "./protocol"

export const DEFAULT_GEOMETRY_CACHE_CAPACITY = 64

export const GEOMETRY_FALLBACK_WARNING =
  "Geometry worker unavailable; falling back to synchronous voxel generation."

/** Minimal worker transport; tests inject a fake implementation. */
export interface GeometryWorker {
  postMessage(message: GeometryRequest): void
  terminate(): void
  onmessage: ((data: unknown) => void) | null
  onerror: ((error: unknown) => void) | null
}

export interface GeometryLogger {
  warn(message: string): void
}

/** Mutable once-per-session latch for the fallback warning; injectable for tests. */
export interface FallbackWarningState {
  warned: boolean
}

export interface GeometryBrokerOptions {
  /** LRU capacity in entries; positive integer, default 64. */
  capacity?: number
  /** Worker factory, injectable for tests. Defaults to the Vite module worker. */
  workerFactory?: () => GeometryWorker
  /** Warning sink, injectable for tests. Defaults to `console`. */
  logger?: GeometryLogger
  /**
   * Once-per-session fallback warning latch. Defaults to a module-global
   * singleton shared across brokers; tests inject a fresh latch for isolation.
   */
  fallbackWarningState?: FallbackWarningState
}

export interface GeometryBroker {
  request(request: GeometryRequest): Promise<GeometryPayload>
  cancel(id: number): boolean
  dispose(): void
}

export class GeometryRequestCancelledError extends Error {
  constructor(id: number) {
    super(`geometry request ${id} was cancelled`)
    this.name = "GeometryRequestCancelledError"
  }
}

interface PendingEntry {
  id: number
  resolve: (payload: GeometryPayload) => void
  reject: (error: Error) => void
}

interface Flight {
  key: string
  request: GeometryRequest
  workerId: number
  entries: Map<number, PendingEntry>
}

const sessionFallbackWarningState: FallbackWarningState = { warned: false }

function warnFallbackOnce(
  logger: GeometryLogger,
  state: FallbackWarningState,
): void {
  if (state.warned) return
  state.warned = true
  logger.warn(GEOMETRY_FALLBACK_WARNING)
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

function withId(payload: GeometryPayload, id: number): GeometryPayload {
  return payload.id === id ? payload : { ...payload, id }
}

/** Mirrors protocol.ts' resolved grid: explicit request grid beats the asset default. */
function resolvedGrid(request: GeometryRequest): number | undefined {
  if (request.grid !== undefined) return request.grid
  return request.kind === "creature"
    ? archetypes[request.archetype]?.grid
    : props[request.propId]?.grid
}

function defaultWorkerFactory(): GeometryWorker {
  if (typeof Worker === "undefined") {
    throw new Error("Worker is unavailable in this environment")
  }
  // Vite resolves this module worker URL in dev and production builds.
  const worker = new Worker(new URL("./worker.ts", import.meta.url), {
    type: "module",
  })
  const adapter: GeometryWorker = {
    postMessage(message) {
      worker.postMessage(message)
    },
    terminate() {
      worker.terminate()
    },
    onmessage: null,
    onerror: null,
  }
  worker.onmessage = (event) => {
    adapter.onmessage?.(event.data)
  }
  worker.onerror = (event) => {
    adapter.onerror?.(event)
  }
  return adapter
}

export function createGeometryBroker(
  options: GeometryBrokerOptions = {},
): GeometryBroker {
  const capacity = options.capacity ?? DEFAULT_GEOMETRY_CACHE_CAPACITY
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new Error(
      `invalid geometry cache capacity: ${String(options.capacity)} (expected a positive integer)`,
    )
  }
  const workerFactory = options.workerFactory ?? defaultWorkerFactory
  const logger: GeometryLogger = options.logger ?? console
  const fallbackWarningState =
    options.fallbackWarningState ?? sessionFallbackWarningState

  let worker: GeometryWorker | null = null
  let workerDead = false
  let disposed = false
  const cache = new Map<string, GeometryPayload>()
  const flights = new Map<string, Flight>()
  const flightsByWorkerId = new Map<number, Flight>()
  const pendingById = new Map<number, { flight: Flight; entry: PendingEntry }>()

  function cacheGet(key: string): GeometryPayload | undefined {
    const hit = cache.get(key)
    if (!hit) return undefined
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }

  function cacheSet(key: string, payload: GeometryPayload): void {
    cache.delete(key)
    cache.set(key, payload)
    while (cache.size > capacity) {
      const oldest = cache.keys().next()
      if (oldest.done) break
      cache.delete(oldest.value)
    }
  }

  function retireFlight(flight: Flight): void {
    if (flights.get(flight.key) === flight) flights.delete(flight.key)
    if (flightsByWorkerId.get(flight.workerId) === flight) {
      flightsByWorkerId.delete(flight.workerId)
    }
    for (const id of flight.entries.keys()) pendingById.delete(id)
  }

  function resolveEntries(flight: Flight, payload: GeometryPayload): void {
    for (const entry of flight.entries.values()) {
      entry.resolve(withId(payload, entry.id))
    }
  }

  function rejectEntries(flight: Flight, error: Error): void {
    for (const entry of flight.entries.values()) entry.reject(error)
  }

  function settleFallback(flight: Flight): void {
    try {
      const payload = computeGeometry(flight.request)
      cacheSet(flight.key, payload)
      resolveEntries(flight, payload)
    } catch (error) {
      rejectEntries(flight, toError(error))
    }
  }

  function killWorker(): void {
    const active = worker
    worker = null
    if (!active) return
    active.onmessage = null
    active.onerror = null
    try {
      active.terminate()
    } catch {
      // Terminating an already-crashed worker is best-effort.
    }
  }

  /**
   * Worker failed: constructor unavailable, postMessage throw, runtime error,
   * or malformed response. Permanently switch to synchronous compute, warn
   * once per session, and settle every in-flight flight with the fallback.
   */
  function failWorker(): void {
    workerDead = true
    killWorker()
    warnFallbackOnce(logger, fallbackWarningState)
    const pendingFlights = [...flights.values()]
    flights.clear()
    flightsByWorkerId.clear()
    pendingById.clear()
    for (const flight of pendingFlights) settleFallback(flight)
  }

  function ensureWorker(): GeometryWorker | null {
    if (worker) return worker
    if (workerDead) return null
    let created: GeometryWorker
    try {
      created = workerFactory()
      created.onmessage = (data) => handleWorkerMessage(data)
      created.onerror = () => failWorker()
    } catch {
      workerDead = true
      warnFallbackOnce(logger, fallbackWarningState)
      return null
    }
    worker = created
    return created
  }

  function handleWorkerMessage(data: unknown): void {
    if (disposed) return
    if (!isWorkerResponse(data)) {
      failWorker()
      return
    }
    const flight = flightsByWorkerId.get(data.id)
    if (!flight) return // stale or cancelled reply: ignore
    if (data.ok) {
      const request = flight.request
      const expectedAssetId =
        request.kind === "creature" ? request.archetype : request.propId
      const expectedStage =
        request.kind === "creature" ? (request.stage ?? "baby") : null
      if (
        data.payload.id !== flight.workerId ||
        data.payload.kind !== request.kind ||
        data.payload.assetId !== expectedAssetId ||
        data.payload.seed !== request.seed ||
        data.payload.stage !== expectedStage ||
        data.payload.grid !== resolvedGrid(request)
      ) {
        failWorker()
        return
      }
      retireFlight(flight)
      cacheSet(flight.key, data.payload)
      resolveEntries(flight, data.payload)
      return
    }
    retireFlight(flight)
    rejectEntries(flight, new Error(data.error || "geometry worker error"))
  }

  function request(request: GeometryRequest): Promise<GeometryPayload> {
    try {
      assertGeometryRequest(request)
    } catch (error) {
      return Promise.reject(toError(error))
    }
    if (disposed) {
      return Promise.reject(new Error("geometry broker disposed"))
    }
    if (pendingById.has(request.id)) {
      return Promise.reject(
        new Error(`geometry request id ${request.id} is already in flight`),
      )
    }
    const key = geometryCacheKey(request)
    const cached = cacheGet(key)
    if (cached) return Promise.resolve(withId(cached, request.id))

    const existing = flights.get(key)
    if (existing) {
      return new Promise<GeometryPayload>((resolve, reject) => {
        const entry: PendingEntry = { id: request.id, resolve, reject }
        existing.entries.set(request.id, entry)
        pendingById.set(request.id, { flight: existing, entry })
      })
    }

    const activeWorker = ensureWorker()
    if (!activeWorker) {
      try {
        const payload = computeGeometry(request)
        cacheSet(key, payload)
        return Promise.resolve(payload)
      } catch (error) {
        return Promise.reject(toError(error))
      }
    }

    const flight: Flight = {
      key,
      request,
      workerId: request.id,
      entries: new Map(),
    }
    const promise = new Promise<GeometryPayload>((resolve, reject) => {
      const entry: PendingEntry = { id: request.id, resolve, reject }
      flight.entries.set(request.id, entry)
      pendingById.set(request.id, { flight, entry })
    })
    flights.set(key, flight)
    flightsByWorkerId.set(flight.workerId, flight)
    try {
      activeWorker.postMessage(flight.request)
    } catch {
      failWorker()
    }
    return promise
  }

  function cancel(id: number): boolean {
    const pending = pendingById.get(id)
    if (!pending) return false
    const { flight, entry } = pending
    flight.entries.delete(id)
    pendingById.delete(id)
    entry.reject(new GeometryRequestCancelledError(id))
    if (flight.entries.size === 0) retireFlight(flight)
    return true
  }

  function dispose(): void {
    if (disposed) return
    disposed = true
    workerDead = true
    killWorker()
    const pendingFlights = [...flights.values()]
    flights.clear()
    flightsByWorkerId.clear()
    pendingById.clear()
    const error = new Error("geometry broker disposed")
    for (const flight of pendingFlights) rejectEntries(flight, error)
    cache.clear()
  }

  return { request, cancel, dispose }
}
