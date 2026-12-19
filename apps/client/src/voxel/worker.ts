/**
 * Module Web Worker entry: runs the pure geometry compute off the main
 * thread and transfers mesh buffers back. Vite bundles this module through
 * `new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })`.
 */
import { handleGeometryMessage } from "./worker-handler"

/**
 * Dedicated-worker global surface. The client tsconfig ships DOM libs only,
 * so the scope is described locally rather than via WebWorker lib.
 */
interface GeometryWorkerScope {
  onmessage: ((event: MessageEvent) => void) | null
  postMessage(message: unknown, transfer?: Transferable[]): void
}

const scope = globalThis as unknown as GeometryWorkerScope

scope.onmessage = (event: MessageEvent) => {
  const { response, transfer } = handleGeometryMessage(event.data)
  scope.postMessage(response, transfer)
}
