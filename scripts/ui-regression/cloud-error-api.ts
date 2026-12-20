import { API_PATH, CORS, jsonResponse } from "./cloud-error-support"
import { MATURE_FIXTURE_SAVED_AT } from "./fixture"

export type PullMode = "fail" | "hold" | "ok"

export interface FakeCloudApi {
  readonly origin: string
  reset(): void
  setMode(mode: PullMode): void
  pulls(): number
  releaseHeldPull(): void
  stop(): Promise<void>
}

/**
 * Local fake cloud API for the cloud-error scenario. Pulls fail by default,
 * can be held open while a retry is in flight, and succeed once switched to
 * `ok`; the scenario resets these controls for each viewport cell.
 */
export function startFakeCloudApi(fixtureRaw: string): FakeCloudApi {
  let pullMode: PullMode = "fail"
  let pullCount = 0
  const heldPullReleases: Array<() => void> = []
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS })
      }
      const url = new URL(request.url)
      if (request.method === "GET" && url.pathname === API_PATH) {
        pullCount += 1
        if (pullMode === "hold") {
          await new Promise<void>((resolve) => {
            heldPullReleases.push(resolve)
          })
        }
        // A 200 whose body is not JSON takes the api's `rejected` failure
        // path without Chromium logging a failed-resource console error.
        if (pullMode !== "ok") {
          return new Response("upstream unavailable", {
            status: 200,
            headers: { ...CORS, "content-type": "text/plain" },
          })
        }
        return jsonResponse({
          payload: fixtureRaw,
          savedAt: MATURE_FIXTURE_SAVED_AT,
        })
      }
      return jsonResponse({})
    },
  })
  return {
    origin: `http://127.0.0.1:${server.port}`,
    reset() {
      pullMode = "fail"
      pullCount = 0
      heldPullReleases.length = 0
    },
    setMode(mode) {
      pullMode = mode
    },
    pulls() {
      return pullCount
    },
    releaseHeldPull() {
      heldPullReleases.shift()?.()
    },
    async stop() {
      await server.stop(true)
    },
  }
}
