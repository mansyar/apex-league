/**
 * Geometry worker protocol: request/response shapes, validation, cache keys,
 * and structural guards for the plain transferable mesh payload.
 *
 * Everything crossing the worker boundary is plain data. Mesh buffers are
 * typed arrays whose ArrayBuffers are transferred on postMessage.
 */
import {
  archetypes,
  type Dna,
  type Palette,
  type PropDna,
  props,
  type Stage,
} from "@apex/voxel"

export type GeometryKind = "creature" | "prop"

export interface CreatureGeometryRequest {
  id: number
  kind: "creature"
  archetype: string
  seed: number
  stage?: Stage
  grid?: number
}

export interface PropGeometryRequest {
  id: number
  kind: "prop"
  propId: string
  seed: number
  grid?: number
}

export type GeometryRequest = CreatureGeometryRequest | PropGeometryRequest

/** One meshed part: pivot-relative positions, normals, indices, baked colour. */
export interface GeometryPart {
  name: string
  positions: Float32Array
  normals: Float32Array
  indices: Uint32Array
  colors: Float32Array
}

/** Plain mesh data plus assembly metadata mirroring the build contract. */
export interface GeometryPayload {
  id: number
  kind: GeometryKind
  /** Archetype id for creatures, prop id for props. */
  assetId: string
  seed: number
  stage: Stage | null
  grid: number
  voxelSize: number
  dna: Dna | PropDna
  parts: GeometryPart[]
  pivots: Record<string, [number, number, number]>
  parents: Record<string, string>
  colors: Record<string, [number, number, number]>
  palettes?: Record<string, Palette>
}

export interface WorkerSuccessResponse {
  id: number
  ok: true
  payload: GeometryPayload
}

export interface WorkerErrorResponse {
  id: number
  ok: false
  error: string
}

export type WorkerResponse = WorkerSuccessResponse | WorkerErrorResponse

const STAGES: readonly Stage[] = ["baby", "juvenile", "champion"]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0
}

function isSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value)
}

function isStage(value: unknown): value is Stage {
  return (
    typeof value === "string" && (STAGES as readonly string[]).includes(value)
  )
}

/**
 * Validate a geometry request shape and domain values. Throws a descriptive
 * Error so callers reject cleanly before touching a worker or the cache.
 */
export function assertGeometryRequest(
  value: unknown,
): asserts value is GeometryRequest {
  if (!isRecord(value)) throw new Error("geometry request must be an object")
  const id = value.id
  if (!isSafeInteger(id) || id < 0) {
    throw new Error(`invalid geometry request id: ${String(id)}`)
  }
  if (!isSafeInteger(value.seed)) {
    throw new Error(`invalid seed: ${String(value.seed)}`)
  }
  if (value.grid !== undefined && !isPositiveInteger(value.grid)) {
    throw new Error(`invalid grid: ${String(value.grid)}`)
  }
  if (value.kind === "creature") {
    if (!isNonEmptyString(value.archetype)) {
      throw new Error(`invalid archetype: ${String(value.archetype)}`)
    }
    if (value.stage !== undefined && !isStage(value.stage)) {
      throw new Error(`invalid stage: ${String(value.stage)}`)
    }
    return
  }
  if (value.kind === "prop") {
    if (!isNonEmptyString(value.propId)) {
      throw new Error(`invalid prop id: ${String(value.propId)}`)
    }
    if (value.stage !== undefined) {
      throw new Error("prop geometry requests do not accept a stage")
    }
    return
  }
  throw new Error(`invalid geometry kind: ${String(value.kind)}`)
}

/** Effective grid resolution: an explicit grid beats the asset's default. */
function resolvedGrid(request: GeometryRequest): number | string {
  if (request.grid !== undefined) return request.grid
  const fallback =
    request.kind === "creature"
      ? archetypes[request.archetype]?.grid
      : props[request.propId]?.grid
  return fallback ?? "unknown"
}

/** LRU key: asset kind + asset id + seed + stage + grid parameters. */
export function geometryCacheKey(request: GeometryRequest): string {
  if (request.kind === "creature") {
    return JSON.stringify([
      "creature",
      request.archetype,
      request.seed,
      request.stage ?? "baby",
      resolvedGrid(request),
    ])
  }
  return JSON.stringify([
    "prop",
    request.propId,
    request.seed,
    resolvedGrid(request),
  ])
}

function isNumberTriple(value: unknown): value is [number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((n) => typeof n === "number" && Number.isFinite(n))
  )
}

function isNumberTripleRecord(
  value: unknown,
): value is Record<string, [number, number, number]> {
  return isRecord(value) && Object.values(value).every(isNumberTriple)
}

function isPart(value: unknown): value is GeometryPart {
  if (!isRecord(value)) return false
  const positions = value.positions
  const normals = value.normals
  const indices = value.indices
  const colors = value.colors
  if (typeof value.name !== "string" || value.name.length === 0) return false
  if (!(positions instanceof Float32Array)) return false
  if (!(normals instanceof Float32Array)) return false
  if (!(indices instanceof Uint32Array)) return false
  if (!(colors instanceof Float32Array)) return false
  return (
    positions.length % 3 === 0 &&
    normals.length === positions.length &&
    colors.length === positions.length &&
    indices.length % 3 === 0
  )
}

function isPalettes(value: unknown): value is Record<string, Palette> {
  if (!isRecord(value)) return false
  return Object.values(value).every(
    (palette) => Array.isArray(palette) && palette.every(isNumberTriple),
  )
}

export function isGeometryPayload(value: unknown): value is GeometryPayload {
  if (!isRecord(value)) return false
  if (!isSafeInteger(value.id) || value.id < 0) return false
  if (value.kind !== "creature" && value.kind !== "prop") return false
  if (!isNonEmptyString(value.assetId)) return false
  if (!isSafeInteger(value.seed)) return false
  if (value.stage !== null && !isStage(value.stage)) return false
  if (!isPositiveInteger(value.grid)) return false
  if (
    typeof value.voxelSize !== "number" ||
    !Number.isFinite(value.voxelSize)
  ) {
    return false
  }
  if (!isRecord(value.dna)) return false
  if (!Array.isArray(value.parts) || !value.parts.every(isPart)) return false
  if (!isNumberTripleRecord(value.pivots)) return false
  if (!isRecord(value.parents)) return false
  if (!Object.values(value.parents).every((p) => typeof p === "string")) {
    return false
  }
  if (!isNumberTripleRecord(value.colors)) return false
  if (value.palettes !== undefined && !isPalettes(value.palettes)) return false
  return true
}

export function isWorkerResponse(value: unknown): value is WorkerResponse {
  if (!isRecord(value)) return false
  if (!isSafeInteger(value.id)) return false
  if (value.ok === true) return isGeometryPayload(value.payload)
  if (value.ok === false) return typeof value.error === "string"
  return false
}

/** Every ArrayBuffer in a payload, in postMessage transfer-list form. */
export function payloadTransferables(payload: GeometryPayload): Transferable[] {
  const transfer: Transferable[] = []
  for (const part of payload.parts) {
    transfer.push(
      part.positions.buffer,
      part.normals.buffer,
      part.indices.buffer,
      part.colors.buffer,
    )
  }
  return transfer
}
