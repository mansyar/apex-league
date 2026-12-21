import type { Database } from "bun:sqlite"
import { describe, expect, spyOn, test } from "bun:test"
import { createApp } from "../app"
import { openDatabase } from "../db"
import { validGhostBundle } from "../ghost/fixtures"

type App = ReturnType<typeof createApp>

const COVERED = [
  "POST /trainers",
  "PUT /trainers/:id",
  "POST /trainers/:id/claim",
  "PUT /trainers/:id/save",
  "GET /trainers/:id/save",
  "GET /trainers/:id/save/displaced",
  "POST /trainers/:id/scores",
  "PUT /trainers/:id/ghost",
] as const

const IP = "198.51.100.20"
const PASSPHRASE = "TOP-SECRET-PASSPHRASE"

function setup(options: {
  max?: number
  windowMs?: number
  now?: () => number
  defaultResolver?: boolean
  allowedOrigin?: string
}) {
  const db = openDatabase(":memory:")
  const app = createApp({
    db,
    allowedOrigin: options.allowedOrigin,
    rateLimitMax: options.max,
    rateLimitWindowMs: options.windowMs,
    rateLimitNow: options.now ?? (() => 0),
    ...(options.defaultResolver
      ? {}
      : {
          rateLimitClientKey: (req) =>
            req.headers.get("x-forwarded-for") ?? "local",
        }),
  })
  return { db, app }
}

async function send(
  app: App,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<Response> {
  const init: RequestInit = {
    method,
    headers:
      body === undefined
        ? headers
        : { ...headers, "content-type": "application/json" },
  }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.handle(new Request(`http://localhost${path}`, init))
}

function sendRaw(
  app: App,
  method: string,
  path: string,
  body: string,
  headers: Record<string, string> = {},
): Promise<Response> {
  return app.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: { ...headers, "content-type": "application/json" },
      body,
    }),
  )
}

function count(db: Database, table: string): number {
  return (db.query(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number })
    .n
}

describe("rate limit on covered routes", () => {
  test("enforces the limit boundary and resets after the window", async () => {
    let now = 1_000
    const { db, app } = setup({ max: 3, windowMs: 10_000, now: () => now })
    try {
      const headers = { "x-forwarded-for": "203.0.113.1" }
      for (let i = 0; i < 3; i += 1) {
        const response = await send(
          app,
          "POST",
          "/trainers",
          undefined,
          headers,
        )
        expect(response.status).toBe(201)
      }

      const denied = await send(app, "POST", "/trainers", undefined, headers)
      expect(denied.status).toBe(429)
      expect(await denied.json()).toEqual({ error: "rate_limited" })
      expect(denied.headers.get("retry-after")).toBe("10")

      now = 10_999
      const nearReset = await send(
        app,
        "GET",
        "/trainers/x/save",
        undefined,
        headers,
      )
      expect(nearReset.status).toBe(429)
      expect(nearReset.headers.get("retry-after")).toBe("1")

      now = 11_000
      const reset = await send(app, "POST", "/trainers", undefined, headers)
      expect(reset.status).toBe(201)
    } finally {
      db.close()
    }
  })

  test("shares one bucket across all eight covered routes", async () => {
    const { db, app } = setup({ max: 1, windowMs: 5_000 })
    try {
      const headers = { "x-forwarded-for": "203.0.113.2" }
      const prime = await send(app, "POST", "/trainers", undefined, headers)
      expect(prime.status).toBe(201)
      const { id } = (await prime.json()) as { id: string }

      const ghost = validGhostBundle()
      const targets: Array<{
        route: (typeof COVERED)[number]
        run: () => Promise<Response>
      }> = [
        {
          route: "POST /trainers",
          run: () => send(app, "POST", "/trainers", {}, headers),
        },
        {
          route: "PUT /trainers/:id",
          run: () =>
            send(app, "PUT", `/trainers/${id}`, { name: "Ada" }, headers),
        },
        {
          route: "POST /trainers/:id/claim",
          run: () =>
            send(
              app,
              "POST",
              `/trainers/${id}/claim`,
              { passphrase: PASSPHRASE },
              headers,
            ),
        },
        {
          route: "PUT /trainers/:id/save",
          run: () =>
            send(
              app,
              "PUT",
              `/trainers/${id}/save`,
              { passphrase: PASSPHRASE, payload: "{}", savedAt: 1 },
              headers,
            ),
        },
        {
          route: "GET /trainers/:id/save",
          run: () =>
            send(app, "GET", `/trainers/${id}/save`, undefined, {
              ...headers,
              "x-trainer-passphrase": PASSPHRASE,
            }),
        },
        {
          route: "GET /trainers/:id/save/displaced",
          run: () =>
            send(app, "GET", `/trainers/${id}/save/displaced`, undefined, {
              ...headers,
              "x-trainer-passphrase": PASSPHRASE,
            }),
        },
        {
          route: "POST /trainers/:id/scores",
          run: () =>
            send(
              app,
              "POST",
              `/trainers/${id}/scores`,
              { passphrase: PASSPHRASE, category: "cups", value: 1, name: "A" },
              headers,
            ),
        },
        {
          route: "PUT /trainers/:id/ghost",
          run: () =>
            send(
              app,
              "PUT",
              `/trainers/${id}/ghost`,
              { passphrase: PASSPHRASE, ghost, name: "A" },
              headers,
            ),
        },
      ]
      expect(targets.map((target) => target.route)).toEqual([...COVERED])

      for (const target of targets) {
        const response = await target.run()
        expect(response.status).toBe(429)
        expect(await response.json()).toEqual({ error: "rate_limited" })
        const retryAfter = response.headers.get("retry-after")
        expect(retryAfter).toMatch(/^\d+$/)
        expect(Number(retryAfter)).toBeGreaterThanOrEqual(1)
      }
    } finally {
      db.close()
    }
  })

  test("runs before handler, database and logging work on every covered route", async () => {
    const ghost = validGhostBundle()
    const cases: Array<{
      route: (typeof COVERED)[number]
      run: (app: App, id: string) => Promise<Response>
    }> = [
      {
        route: "POST /trainers",
        run: (app) =>
          send(
            app,
            "POST",
            "/trainers",
            { name: "Nope" },
            {
              "x-forwarded-for": IP,
            },
          ),
      },
      {
        route: "PUT /trainers/:id",
        run: (app, id) =>
          send(
            app,
            "PUT",
            `/trainers/${id}`,
            { name: "HACKED", passphrase: PASSPHRASE },
            { "x-forwarded-for": IP },
          ),
      },
      {
        route: "POST /trainers/:id/claim",
        run: (app, id) =>
          send(
            app,
            "POST",
            `/trainers/${id}/claim`,
            { passphrase: PASSPHRASE },
            { "x-forwarded-for": IP },
          ),
      },
      {
        route: "PUT /trainers/:id/save",
        run: (app, id) =>
          send(
            app,
            "PUT",
            `/trainers/${id}/save`,
            {
              passphrase: PASSPHRASE,
              payload: "PAYLOAD-SENTINEL",
              savedAt: 1,
            },
            { "x-forwarded-for": IP },
          ),
      },
      {
        route: "GET /trainers/:id/save",
        run: (app, id) =>
          send(app, "GET", `/trainers/${id}/save`, undefined, {
            "x-forwarded-for": IP,
            "x-trainer-passphrase": PASSPHRASE,
          }),
      },
      {
        route: "GET /trainers/:id/save/displaced",
        run: (app, id) =>
          send(app, "GET", `/trainers/${id}/save/displaced`, undefined, {
            "x-forwarded-for": IP,
            "x-trainer-passphrase": PASSPHRASE,
          }),
      },
      {
        route: "POST /trainers/:id/scores",
        run: (app, id) =>
          send(
            app,
            "POST",
            `/trainers/${id}/scores`,
            {
              passphrase: PASSPHRASE,
              category: "cups",
              value: 999,
              name: "Ada",
            },
            { "x-forwarded-for": IP },
          ),
      },
      {
        route: "PUT /trainers/:id/ghost",
        run: (app, id) =>
          send(
            app,
            "PUT",
            `/trainers/${id}/ghost`,
            { passphrase: PASSPHRASE, ghost, name: "Ada" },
            { "x-forwarded-for": IP },
          ),
      },
    ]
    expect(cases.map((item) => item.route)).toEqual([...COVERED])

    for (const item of cases) {
      const { db, app } = setup({ max: 1, windowMs: 60_000 })
      const headers = { "x-forwarded-for": IP }
      const log = spyOn(console, "log").mockImplementation(() => {})
      const warn = spyOn(console, "warn").mockImplementation(() => {})
      const error = spyOn(console, "error").mockImplementation(() => {})
      try {
        const prime = await send(app, "POST", "/trainers", undefined, headers)
        expect(prime.status).toBe(201)
        const { id } = (await prime.json()) as { id: string }
        const before = db
          .query("SELECT name, passphrase_hash FROM trainers WHERE id = ?")
          .get(id) as { name: string; passphrase_hash: string }

        const response = await item.run(app, id)
        expect(response.status).toBe(429)
        const text = await response.text()
        expect(JSON.parse(text)).toEqual({ error: "rate_limited" })
        expect(text).not.toContain(PASSPHRASE)
        expect(text).not.toContain(IP)
        expect(text).not.toContain("PAYLOAD-SENTINEL")
        const retryAfter = response.headers.get("retry-after")
        expect(retryAfter).toMatch(/^\d+$/)
        expect(Number(retryAfter)).toBeGreaterThanOrEqual(1)

        expect(count(db, "trainers")).toBe(1)
        expect(count(db, "saves")).toBe(0)
        expect(count(db, "displaced_saves")).toBe(0)
        expect(count(db, "leaderboard_scores")).toBe(0)
        expect(count(db, "ghost_bests")).toBe(0)
        const after = db
          .query("SELECT name, passphrase_hash FROM trainers WHERE id = ?")
          .get(id)
        expect(after).toEqual(before)
        expect(log).not.toHaveBeenCalled()
        expect(warn).not.toHaveBeenCalled()
        expect(error).not.toHaveBeenCalled()
      } finally {
        log.mockRestore()
        warn.mockRestore()
        error.mockRestore()
        db.close()
      }
    }
  })

  test("uses the forwarded header and keeps independent IP buckets by default", async () => {
    let now = 0
    const { db, app } = setup({
      max: 1,
      windowMs: 60_000,
      now: () => now,
      defaultResolver: true,
    })
    try {
      const first = await send(app, "POST", "/trainers", undefined, {
        "x-forwarded-for": "203.0.113.10, 10.0.0.1",
      })
      expect(first.status).toBe(201)

      const sameFirstHop = await send(app, "POST", "/trainers", undefined, {
        "x-forwarded-for": "203.0.113.10, 198.51.100.99",
      })
      expect(sameFirstHop.status).toBe(429)

      const otherIp = await send(app, "POST", "/trainers", undefined, {
        "x-forwarded-for": "bogus, 203.0.113.11, 10.0.0.1",
      })
      expect(otherIp.status).toBe(201)

      const socketFallback = await send(app, "POST", "/trainers")
      expect(socketFallback.status).toBe(201)
      const malformedFallback = await send(
        app,
        "POST",
        "/trainers",
        undefined,
        {
          "x-forwarded-for": "not-an-ip",
        },
      )
      expect(malformedFallback.status).toBe(429)

      now = 60_000
      const afterReset = await send(app, "POST", "/trainers")
      expect(afterReset.status).toBe(201)
    } finally {
      db.close()
    }
  })

  test("malformed JSON consumes the bucket before parsing and returns 429 over limit", async () => {
    const { db, app } = setup({ max: 2, windowMs: 60_000 })
    try {
      const headers = { "x-forwarded-for": "203.0.113.40" }
      const first = await sendRaw(app, "PUT", "/trainers/x", "{bad", headers)
      expect(first.status).toBe(400)
      const second = await sendRaw(app, "PUT", "/trainers/x", "{bad", headers)
      expect(second.status).toBe(400)

      const denied = await sendRaw(app, "PUT", "/trainers/x", "{bad", headers)
      expect(denied.status).toBe(429)
      expect(await denied.json()).toEqual({ error: "rate_limited" })
      const retryAfter = denied.headers.get("retry-after")
      expect(retryAfter).toMatch(/^\d+$/)
      expect(Number(retryAfter)).toBeGreaterThanOrEqual(1)
      expect(count(db, "trainers")).toBe(0)
    } finally {
      db.close()
    }
  })

  test("semantically invalid JSON consumes the bucket and returns 429 over limit", async () => {
    const { db, app } = setup({ max: 2, windowMs: 60_000 })
    try {
      const headers = { "x-forwarded-for": "203.0.113.41" }
      const created = await send(app, "POST", "/trainers", undefined, headers)
      expect(created.status).toBe(201)
      const { id } = (await created.json()) as { id: string }

      const invalid = await send(app, "PUT", `/trainers/${id}`, {}, headers)
      expect(invalid.status).toBe(400)
      expect(await invalid.json()).toEqual({ error: "nothing_to_update" })

      const denied = await send(app, "PUT", `/trainers/${id}`, {}, headers)
      expect(denied.status).toBe(429)
      expect(await denied.json()).toEqual({ error: "rate_limited" })
      const retryAfter = denied.headers.get("retry-after")
      expect(retryAfter).toMatch(/^\d+$/)
      expect(Number(retryAfter)).toBeGreaterThanOrEqual(1)
      expect(count(db, "trainers")).toBe(1)
    } finally {
      db.close()
    }
  })

  test("preserves CORS headers on 429 and lets OPTIONS preflight through", async () => {
    const origin = "https://apex-league.pages.dev"
    const { db, app } = setup({
      max: 1,
      windowMs: 60_000,
      allowedOrigin: origin,
    })
    try {
      const headers = { "x-forwarded-for": "203.0.113.50", origin }
      const prime = await send(app, "POST", "/trainers", undefined, headers)
      expect(prime.status).toBe(201)
      expect(prime.headers.get("access-control-allow-origin")).toBe(origin)

      const denied = await send(
        app,
        "PUT",
        "/trainers/x",
        { name: "Ada" },
        headers,
      )
      expect(denied.status).toBe(429)
      expect(denied.headers.get("access-control-allow-origin")).toBe(origin)
      expect(denied.headers.get("vary")).toContain("Origin")
      expect(await denied.json()).toEqual({ error: "rate_limited" })
      const retryAfter = denied.headers.get("retry-after")
      expect(retryAfter).toMatch(/^\d+$/)
      expect(Number(retryAfter)).toBeGreaterThanOrEqual(1)

      const preflight = await app.handle(
        new Request("http://localhost/trainers/x/save", {
          method: "OPTIONS",
          headers: { origin, "access-control-request-method": "PUT" },
        }),
      )
      expect(preflight.status).toBe(204)
      expect(preflight.headers.get("access-control-allow-origin")).toBe(origin)
    } finally {
      db.close()
    }
  })

  test("rate-limits HEAD fallback on save pull routes without handler or DB work", async () => {
    const { db, app } = setup({ max: 1, windowMs: 60_000 })
    const headers = { "x-forwarded-for": "203.0.113.60" }
    const log = spyOn(console, "log").mockImplementation(() => {})
    const warn = spyOn(console, "warn").mockImplementation(() => {})
    const error = spyOn(console, "error").mockImplementation(() => {})
    try {
      const prime = await send(app, "POST", "/trainers", undefined, headers)
      expect(prime.status).toBe(201)
      const { id } = (await prime.json()) as { id: string }
      const before = db
        .query("SELECT name, passphrase_hash FROM trainers WHERE id = ?")
        .get(id)

      const paths = [
        `/trainers/${id}/save`,
        `/trainers/${id}/save/`,
        `/trainers/${id}/save/displaced`,
        `/trainers/${id}/save/displaced/`,
      ]
      for (const path of paths) {
        const response = await send(app, "HEAD", path, undefined, {
          ...headers,
          "x-trainer-passphrase": PASSPHRASE,
        })
        expect(response.status).toBe(429)
        const retryAfter = response.headers.get("retry-after")
        expect(retryAfter).toMatch(/^\d+$/)
        expect(Number(retryAfter)).toBeGreaterThanOrEqual(1)
        const text = await response.text()
        if (text.length > 0) {
          expect(JSON.parse(text)).toEqual({ error: "rate_limited" })
        }
      }

      const after = db
        .query("SELECT name, passphrase_hash FROM trainers WHERE id = ?")
        .get(id)
      expect(after).toEqual(before)
      expect(count(db, "saves")).toBe(0)
      expect(count(db, "displaced_saves")).toBe(0)
      expect(log).not.toHaveBeenCalled()
      expect(warn).not.toHaveBeenCalled()
      expect(error).not.toHaveBeenCalled()
    } finally {
      log.mockRestore()
      warn.mockRestore()
      error.mockRestore()
      db.close()
    }
  })

  test("HEAD save pulls consume the shared bucket with GET pulls in both directions", async () => {
    const { db, app } = setup({ max: 2, windowMs: 60_000 })
    try {
      const created = await send(app, "POST", "/trainers", undefined, {
        "x-forwarded-for": "203.0.113.61",
      })
      expect(created.status).toBe(201)
      const { id } = (await created.json()) as { id: string }
      const claimed = await send(
        app,
        "PUT",
        `/trainers/${id}`,
        { passphrase: PASSPHRASE },
        { "x-forwarded-for": "203.0.113.64" },
      )
      expect(claimed.status).toBe(200)

      // Two limits per IP: use separate IPs so each direction starts fresh.
      const getThenHead = { "x-forwarded-for": "203.0.113.62" }
      const firstGet = await send(
        app,
        "GET",
        `/trainers/${id}/save`,
        undefined,
        getThenHead,
      )
      expect(firstGet.status).toBe(401)
      const secondGet = await send(
        app,
        "GET",
        `/trainers/${id}/save/displaced`,
        undefined,
        getThenHead,
      )
      expect(secondGet.status).toBe(401)
      const deniedHead = await send(
        app,
        "HEAD",
        `/trainers/${id}/save`,
        undefined,
        getThenHead,
      )
      expect(deniedHead.status).toBe(429)
      expect(deniedHead.headers.get("retry-after")).toMatch(/^\d+$/)

      const headThenGet = { "x-forwarded-for": "203.0.113.63" }
      const firstHead = await send(
        app,
        "HEAD",
        `/trainers/${id}/save`,
        undefined,
        headThenGet,
      )
      expect(firstHead.status).toBe(401)
      const secondHead = await send(
        app,
        "HEAD",
        `/trainers/${id}/save/displaced`,
        undefined,
        headThenGet,
      )
      expect(secondHead.status).toBe(401)
      const deniedGet = await send(
        app,
        "GET",
        `/trainers/${id}/save`,
        undefined,
        headThenGet,
      )
      expect(deniedGet.status).toBe(429)
      const retryAfter = deniedGet.headers.get("retry-after")
      expect(retryAfter).toMatch(/^\d+$/)
      expect(Number(retryAfter)).toBeGreaterThanOrEqual(1)
      expect(await deniedGet.json()).toEqual({ error: "rate_limited" })
    } finally {
      db.close()
    }
  })

  test("exempts public reads, health and live from the limit", async () => {
    const { db, app } = setup({ max: 2, windowMs: 60_000 })
    try {
      const headers = { "x-forwarded-for": "203.0.113.30" }
      const created = await send(app, "POST", "/trainers", undefined, headers)
      expect(created.status).toBe(201)
      const { id } = (await created.json()) as { id: string }

      const exempt: Array<{ path: string; method?: string; status: number }> = [
        { path: "/health", status: 200 },
        { path: `/trainers/${id}`, status: 200 },
        { path: "/ghosts", status: 200 },
        { path: `/trainers/${id}/ghost`, status: 404 },
        { path: "/leaderboard/cups", status: 200 },
      ]
      for (let round = 0; round < 5; round += 1) {
        for (const item of exempt) {
          const response = await send(
            app,
            item.method ?? "GET",
            item.path,
            undefined,
            headers,
          )
          expect(response.status).toBe(item.status)
        }
      }
      const live = await send(app, "GET", "/live", undefined, {
        ...headers,
        upgrade: "websocket",
        connection: "Upgrade",
      })
      expect(live.status).toBe(403)

      const secondCovered = await send(
        app,
        "PUT",
        `/trainers/${id}`,
        {
          name: "Ada",
        },
        headers,
      )
      expect(secondCovered.status).toBe(200)
      const thirdCovered = await send(
        app,
        "PUT",
        `/trainers/${id}`,
        {
          name: "Grace",
        },
        headers,
      )
      expect(thirdCovered.status).toBe(429)
    } finally {
      db.close()
    }
  })
})
