/**
 * Pure worker message dispatcher: request in → response + transfer list out.
 * Invalid requests and compute errors reply with a structured error so one
 * bad message never kills the worker; success replies carry the payload's
 * ArrayBuffers for transfer.
 */
import { computeGeometry } from "./compute"
import {
  assertGeometryRequest,
  payloadTransferables,
  type WorkerResponse,
} from "./protocol"

export interface GeometryDispatchResult {
  response: WorkerResponse
  transfer: Transferable[]
}

function responseId(data: unknown): number {
  if (typeof data === "object" && data !== null && "id" in data) {
    const id = data.id
    if (typeof id === "number" && Number.isSafeInteger(id) && id >= 0) {
      return id
    }
  }
  return -1
}

export function handleGeometryMessage(data: unknown): GeometryDispatchResult {
  try {
    assertGeometryRequest(data)
    const payload = computeGeometry(data)
    return {
      response: { id: payload.id, ok: true, payload },
      transfer: payloadTransferables(payload),
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return {
      response: { id: responseId(data), ok: false, error: message },
      transfer: [],
    }
  }
}
