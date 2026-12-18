import { describe, expect, test } from "bun:test"
import { Elysia } from "elysia"
import { createApp } from "./app"
import {
  CORS_ALLOWED_HEADERS,
  CORS_ALLOWED_METHODS,
  CORS_MAX_AGE_SECONDS,
  configuredOrigin,
  corsHeaders,
  liveOriginAllowed,
  liveOriginGuard,
  preflightHeaders,
} from "./cors"
import { openDatabase } from "./db"
import { PASSPHRASE_HEADER } from "./saves/routes"

/**
 * FR-10's second half: the allowed origin comes from the environment, and the
 * rules are pure functions so they can be pinned without a port. The
 * integration cases below run the same rules through `app.handle`, which is
 * where a mistake in the wiring (a hook that sets headers too late, a
 * preflight Elysia answers itself) would show up.
 */
const CLIENT = "https://apex-league.pages.dev"

function app(allowedOrigin?: string) {
  return createApp({ db: openDatabase(":memory:"), allowedOrigin })
}

type Application = ReturnType<typeof app>

function request(
  application: Application,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  return application.handle(new Request(`http://localhost${path}`, init))
}

function withOrigin(origin: string, init: RequestInit = {}): RequestInit {
  return { ...init, headers: { ...init.headers, origin } }
}

describe("the configured origin", () => {
  test("an unset or blank variable allows nothing", () => {
    // Default deny: a missing variable is not permission to accept the world.
    expect(configuredOrigin(undefined)).toBeNull()
    expect(configuredOrigin("")).toBeNull()
    expect(configuredOrigin("   ")).toBeNull()
    expect(configuredOrigin("/")).toBeNull()
  })

  test("keeps the origin and drops a trailing slash", () => {
    // A browser never sends the trailing slash, so a value copied out of the
    // address bar would otherwise never match.
    expect(configuredOrigin(CLIENT)).toBe(CLIENT)
    expect(configuredOrigin(`${CLIENT}/`)).toBe(CLIENT)
    expect(configuredOrigin(`  ${CLIENT}/  `)).toBe(CLIENT)
  })
})

describe("the response headers", () => {
  test("echoes exactly the configured origin, never a wildcard", () => {
    // Echoing the request's own origin keeps `*` impossible: a wildcard is
    // not a value this function can produce.
    expect(corsHeaders(CLIENT, CLIENT)).toEqual({
      "access-control-allow-origin": CLIENT,
      vary: "Origin",
    })
  })

  test("a lookalike origin does not pass", () => {
    // The failure a `startsWith` or a substring check would let through.
    expect(corsHeaders(CLIENT, `${CLIENT}.evil.test`)).toEqual({})
    expect(corsHeaders(CLIENT, "https://evil.test")).toEqual({})
    expect(corsHeaders(CLIENT, CLIENT.replace("https", "http"))).toEqual({})
    expect(corsHeaders(CLIENT, `${CLIENT}/`)).toEqual({})
  })

  test("no request origin, or no configured origin, means no headers", () => {
    expect(corsHeaders(CLIENT, null)).toEqual({})
    expect(corsHeaders(null, CLIENT)).toEqual({})
    expect(corsHeaders(null, null)).toEqual({})
  })

  test("a configured wildcard is still not a wildcard", () => {
    // `ALLOWED_ORIGIN=*` is a misconfiguration, and the honest reading of it
    // is "allow no browser origin", not "allow every one".
    expect(corsHeaders("*", CLIENT)).toEqual({})
    expect(corsHeaders(CLIENT, "*")).toEqual({})
  })

  test("never asks the browser for credentials", () => {
    // The client sends its passphrase as a header, not a cookie, so the
    // credentials mode is not needed and would only widen a mistake.
    const headers = {
      ...corsHeaders(CLIENT, CLIENT),
      ...preflightHeaders(CLIENT, CLIENT),
    }
    expect(headers).not.toHaveProperty("access-control-allow-credentials")
  })
})

describe("the preflight", () => {
  test("names the methods the save routes use", () => {
    const headers = preflightHeaders(CLIENT, CLIENT)
    expect(headers["access-control-allow-methods"]).toBe(CORS_ALLOWED_METHODS)
    for (const method of ["GET", "POST", "PUT", "OPTIONS"]) {
      expect(CORS_ALLOWED_METHODS).toContain(method)
    }
    expect(headers["access-control-max-age"]).toBe(String(CORS_MAX_AGE_SECONDS))
    expect(Number(headers["access-control-max-age"])).toBeGreaterThan(0)
  })

  test("allows the passphrase header a pull sends", () => {
    // The client sets `x-trainer-passphrase` on GETs, which is not a simple
    // header, so without it every pull is blocked before it is sent.
    const allowed = CORS_ALLOWED_HEADERS.split(",").map((name) => name.trim())
    expect(allowed).toContain(PASSPHRASE_HEADER)
    expect(allowed).toContain("content-type")
    expect(preflightHeaders(CLIENT, CLIENT)).toMatchObject({
      "access-control-allow-headers": CORS_ALLOWED_HEADERS,
    })
  })

  test("a foreign origin gets an empty preflight", () => {
    expect(preflightHeaders(CLIENT, "https://evil.test")).toEqual({})
    expect(preflightHeaders(null, CLIENT)).toEqual({})
  })
})

describe("the app", () => {
  test("echoes the configured origin on a real response", async () => {
    const response = await request(app(CLIENT), "/health", withOrigin(CLIENT))

    expect(response.status).toBe(200)
    expect(response.headers.get("access-control-allow-origin")).toBe(CLIENT)
    // Vary is what stops a cache handing one origin's response to another.
    expect(response.headers.get("vary")).toContain("Origin")
    expect(response.headers.get("access-control-allow-credentials")).toBeNull()
  })

  test("a foreign origin gets no cors header at all", async () => {
    const response = await request(
      app(CLIENT),
      "/health",
      withOrigin("https://apex-league.pages.dev.evil.test"),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("access-control-allow-origin")).toBeNull()
  })

  test("an unset allowed origin denies every request", async () => {
    // The default the brief calls for: no variable means no CORS headers,
    // not `*`. This is the state a container is in when Coolify has not been
    // given ALLOWED_ORIGIN yet.
    for (const allowed of [undefined, "", "  "]) {
      const response = await request(
        app(allowed),
        "/health",
        withOrigin(CLIENT),
      )
      expect(response.headers.get("access-control-allow-origin")).toBeNull()
      expect(response.headers.get("vary")).toBeNull()
    }
  })

  test("answers a preflight with 204 and the passphrase header", async () => {
    const response = await request(
      app(CLIENT),
      "/trainers/trn_demo/save",
      withOrigin(CLIENT, {
        method: "OPTIONS",
        headers: {
          "access-control-request-method": "GET",
          "access-control-request-headers": PASSPHRASE_HEADER,
        },
      }),
    )

    expect(response.status).toBe(204)
    expect(response.headers.get("access-control-allow-origin")).toBe(CLIENT)
    expect(response.headers.get("access-control-allow-methods")).toContain(
      "PUT",
    )
    expect(response.headers.get("access-control-allow-headers")).toContain(
      PASSPHRASE_HEADER,
    )
    expect(
      Number(response.headers.get("access-control-max-age")),
    ).toBeGreaterThan(0)
    expect(response.headers.get("access-control-allow-credentials")).toBeNull()
  })

  test("a preflight from a foreign origin is denied", async () => {
    const response = await request(
      app(CLIENT),
      "/trainers/trn_demo/save",
      withOrigin("https://evil.test", { method: "OPTIONS" }),
    )

    expect(response.headers.get("access-control-allow-origin")).toBeNull()
  })

  test("cors headers ride on an error response too", async () => {
    // A 404 without the header is indistinguishable from a network failure in
    // the browser, and the client's "the cloud is behind" status would hide a
    // real bug behind a CORS block.
    const response = await request(
      app(CLIENT),
      "/trainers/trn_missing",
      withOrigin(CLIENT),
    )

    expect(response.status).toBe(404)
    expect(response.headers.get("access-control-allow-origin")).toBe(CLIENT)
  })
})

function upgradeRequest(
  options: { origin?: string | null; host?: string } = {},
): Request {
  const host = options.host ?? "api.test"
  const headers = new Headers({
    host,
    upgrade: "websocket",
    connection: "Upgrade",
    "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==",
    "sec-websocket-version": "13",
  })
  if (options.origin != null) headers.set("origin", options.origin)
  return new Request(`http://${host}/live`, { headers })
}

describe("the live origin predicate", () => {
  test("a configured origin must match exactly after normalization", () => {
    expect(liveOriginAllowed(`${CLIENT}/`, CLIENT, "internal:3000")).toBe(true)
    expect(liveOriginAllowed(CLIENT, `${CLIENT}.evil.test`, "x")).toBe(false)
    expect(
      liveOriginAllowed(CLIENT, CLIENT.replace("https", "http"), "x"),
    ).toBe(false)
    expect(liveOriginAllowed(CLIENT, null, "x")).toBe(false)
    expect(liveOriginAllowed(CLIENT, "", "x")).toBe(false)
  })

  test("an unset or blank configuration falls back to same-origin", () => {
    for (const configured of [undefined, "", "   ", "*"]) {
      expect(
        liveOriginAllowed(
          configured,
          "http://localhost:3000",
          "localhost:3000",
        ),
      ).toBe(true)
      // The scheme is irrelevant; the hosts must agree.
      expect(
        liveOriginAllowed(configured, "https://game.example", "game.example"),
      ).toBe(true)
      expect(
        liveOriginAllowed(configured, "https://evil.test", "game.example"),
      ).toBe(false)
      expect(
        liveOriginAllowed(
          configured,
          "http://localhost:3001",
          "localhost:3000",
        ),
      ).toBe(false)
    }
  })

  test("a missing, opaque, or malformed origin is rejected", () => {
    expect(liveOriginAllowed(undefined, null, "game.example")).toBe(false)
    expect(liveOriginAllowed(undefined, "", "game.example")).toBe(false)
    expect(liveOriginAllowed(undefined, "null", "game.example")).toBe(false)
    expect(liveOriginAllowed(undefined, "not a url", "game.example")).toBe(
      false,
    )
    expect(liveOriginAllowed(undefined, "https://game.example", "")).toBe(false)
    expect(liveOriginAllowed(undefined, "https://game.example", null)).toBe(
      false,
    )
  })

  test("a same-host origin that is not a bare http(s) origin is rejected", () => {
    // A browser Origin header is exactly `<scheme>://<host>[:<port>]` with an
    // http or https scheme - anything richer is not a browser page origin.
    for (const origin of [
      "ftp://game.example",
      "ws://game.example",
      "http://game.example/path",
      "http://game.example/?query=1",
      "http://evil@game.example",
    ]) {
      expect(liveOriginAllowed(undefined, origin, "game.example")).toBe(false)
    }
  })
})

describe("the live upgrade origin guard", () => {
  test("a mismatched origin is rejected with 403 before upgrade", async () => {
    const response = await app(CLIENT).handle(
      upgradeRequest({ origin: "https://evil.test" }),
    )

    expect(response.status).toBe(403)
  })

  test("the exact configured origin passes the guard, including a trailing slash", async () => {
    for (const configured of [CLIENT, `${CLIENT}/`]) {
      const response = await app(configured).handle(
        upgradeRequest({ origin: CLIENT }),
      )

      expect(response.status).not.toBe(403)
      // Reaching the WebSocket handler without a listening server is Elysia's
      // plain "Expected a websocket connection" rejection, not our 403.
      expect(response.status).toBe(400)
    }
  })

  test("unset configuration accepts a same-origin upgrade", async () => {
    const response = await app().handle(
      upgradeRequest({ origin: "http://api.test", host: "api.test" }),
    )

    expect(response.status).toBe(400)
  })

  test("missing or foreign origin is rejected when configuration is unset", async () => {
    const missing = await app().handle(upgradeRequest({}))
    expect(missing.status).toBe(403)

    const foreign = await app().handle(
      upgradeRequest({ origin: "https://evil.test", host: "api.test" }),
    )
    expect(foreign.status).toBe(403)
  })

  test("configured origin rejects a missing origin", async () => {
    const response = await app(CLIENT).handle(upgradeRequest({}))
    expect(response.status).toBe(403)
  })

  test("non-upgrade requests to /live and other routes are unaffected", async () => {
    const live = await request(
      app(CLIENT),
      "/live",
      withOrigin("https://evil.test"),
    )
    expect(live.status).not.toBe(403)

    const health = await request(app(CLIENT), "/health")
    expect(health.status).toBe(200)
  })

  test("a rejected upgrade never reaches the live handler", async () => {
    let authenticateCalls = 0
    const fakeAuthenticate = () => {
      authenticateCalls++
      return undefined
    }
    const guarded = new Elysia()
      .use(liveOriginGuard({ allowedOrigin: CLIENT }))
      .get("/live", () => {
        fakeAuthenticate()
        return "reached"
      })

    const rejected = await guarded.handle(
      upgradeRequest({ origin: "https://evil.test", host: "api.test" }),
    )
    expect(rejected.status).toBe(403)
    expect(authenticateCalls).toBe(0)

    const allowed = await guarded.handle(
      upgradeRequest({ origin: CLIENT, host: "api.test" }),
    )
    expect(allowed.status).toBe(200)
    expect(authenticateCalls).toBe(1)
  })
})
