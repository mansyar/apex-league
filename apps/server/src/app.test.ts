import { describe, expect, test } from "bun:test"
import { createApp } from "./app"
import { openDatabase } from "./db"

/**
 * Route tests drive the app through `app.handle(new Request(...))`, which
 * dispatches in-process and returns a Response. Nothing binds a port and
 * nothing touches the network, which is what NFR-4 asks for.
 */
function testApp() {
  return createApp({ db: openDatabase(":memory:") })
}

async function get(app: ReturnType<typeof testApp>, path: string) {
  return app.handle(new Request(`http://localhost${path}`))
}

describe("GET /health", () => {
  test("reports ok with the applied schema version", async () => {
    const app = testApp()
    const response = await get(app, "/health")

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("application/json")
    expect(await response.json()).toEqual({
      status: "ok",
      schemaVersion: "0004_ghost_preview.sql",
    })
  })

  test("answers repeatedly without writing anything", async () => {
    const app = testApp()
    const first = await (await get(app, "/health")).json()
    const second = await (await get(app, "/health")).json()

    expect(second).toEqual(first)
  })

  test("is the only thing exposed, and leaks no configuration", async () => {
    const app = testApp()
    const body = await (await get(app, "/health")).text()

    expect(body).not.toContain("DATABASE_PATH")
    expect(body).not.toContain("apex.sqlite")
    expect((await get(app, "/saves")).status).toBe(404)
  })

  test("rejects a /live upgrade without an Origin header before upgrade", async () => {
    const app = testApp()
    const response = await app.handle(
      new Request("http://localhost/live", {
        headers: { upgrade: "websocket", connection: "Upgrade" },
      }),
    )

    expect(response.status).toBe(403)
  })

  test("rejects a /live/ upgrade without an Origin header before upgrade", async () => {
    // Elysia's `.ws("/live")` also matches the trailing-slash path; the guard
    // must cover it too or the Origin check is bypassable by one character.
    const app = testApp()
    const response = await app.handle(
      new Request("http://localhost/live/", {
        headers: { upgrade: "websocket", connection: "Upgrade" },
      }),
    )

    expect(response.status).toBe(403)
  })

  test("accepts the configured origin and room cap options", async () => {
    const app = createApp({
      db: openDatabase(":memory:"),
      allowedOrigin: "https://game.example",
      maxRooms: 2,
    })
    const response = await app.handle(new Request("http://localhost/health"))

    expect(response.status).toBe(200)
  })

  test("registers an onStop hook that calls liveTicker.stopAll()", async () => {
    let stopped = 0
    const app = createApp({
      db: openDatabase(":memory:"),
      liveTicker: {
        start: () => {},
        stop: () => {},
        stopAll: () => {
          stopped++
        },
        activeCount: 0,
      },
    })

    const hooks = app.event.stop ?? []
    expect(hooks.length).toBeGreaterThan(0)
    for (const hook of hooks) {
      await hook.fn(app)
    }
    expect(stopped).toBe(1)
  })
})
