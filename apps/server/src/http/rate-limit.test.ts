import { describe, expect, test } from "bun:test"
import { field, hasField, isRecord } from "./body"
import {
  createRateLimiter,
  enforceRateLimit,
  isRateLimitedRoute,
  type RateLimitSet,
  resolveClientKey,
  type ServerLike,
} from "./rate-limit"

const request = (headers: Record<string, string> = {}) =>
  new Request("http://localhost/trainers", { headers })

function fakeServer(address: string | null): ServerLike {
  return {
    requestIP: () => (address === null ? null : { address }),
  }
}

describe("shared body helpers", () => {
  test("isRecord accepts plain objects and rejects arrays, null and primitives", () => {
    expect(isRecord({})).toBe(true)
    expect(isRecord({ a: 1 })).toBe(true)
    for (const value of [null, undefined, [], "text", 1, true]) {
      expect(isRecord(value)).toBe(false)
    }
  })

  test("field and hasField only see own properties", () => {
    const inherited = Object.create({ inherited: "yes" })
    expect(field({ name: "Ada" }, "name")).toBe("Ada")
    expect(field("not-an-object", "name")).toBeUndefined()
    expect(field(inherited, "inherited")).toBeUndefined()
    expect(field(null, "name")).toBeUndefined()
    expect(hasField({ name: undefined }, "name")).toBe(true)
    expect(hasField(inherited, "inherited")).toBe(false)
    expect(hasField([], "length")).toBe(false)
  })
})

describe("resolveClientKey", () => {
  test("uses the first valid X-Forwarded-For address, ignoring malformed hops", () => {
    expect(
      resolveClientKey(
        request({ "x-forwarded-for": " 203.0.113.9 , 10.0.0.1" }),
        fakeServer("192.0.2.1"),
      ),
    ).toBe("203.0.113.9")
    expect(
      resolveClientKey(
        request({ "x-forwarded-for": "garbage, , 198.51.100.4, 10.0.0.1" }),
        fakeServer("192.0.2.1"),
      ),
    ).toBe("198.51.100.4")
    expect(
      resolveClientKey(
        request({ "x-forwarded-for": "2001:db8::1" }),
        fakeServer("192.0.2.1"),
      ),
    ).toBe("2001:db8::1")
  })

  test("falls back to the socket address when the header is absent or malformed", () => {
    expect(resolveClientKey(request(), fakeServer("192.0.2.7"))).toBe(
      "192.0.2.7",
    )
    expect(
      resolveClientKey(
        request({ "x-forwarded-for": "not-an-ip, also-bad" }),
        fakeServer("192.0.2.7"),
      ),
    ).toBe("192.0.2.7")
    expect(resolveClientKey(request(), fakeServer("192.0.2.7"))).toBe(
      resolveClientKey(
        request({ "x-forwarded-for": "" }),
        fakeServer("192.0.2.7"),
      ),
    )
  })

  test("uses one constant shared key when no address is available", () => {
    expect(resolveClientKey(request(), null)).toBe("unknown")
    expect(resolveClientKey(request(), fakeServer(null))).toBe("unknown")
  })
})

describe("createRateLimiter", () => {
  test("defaults to 60 requests per 60 second window", () => {
    let now = 0
    const limiter = createRateLimiter({
      now: () => now,
      clientKey: () => "198.51.100.1",
    })
    for (let i = 0; i < 60; i += 1) {
      expect(limiter.consume(request(), null).allowed).toBe(true)
    }
    const denied = limiter.consume(request(), null)
    expect(denied).toEqual({ allowed: false, retryAfterSeconds: 60 })
    now = 59_999
    expect(limiter.consume(request(), null)).toEqual({
      allowed: false,
      retryAfterSeconds: 1,
    })
    now = 60_000
    expect(limiter.consume(request(), null).allowed).toBe(true)
  })

  test("allows the boundary request and denies the next with an integer Retry-After", () => {
    let now = 1_000
    const limiter = createRateLimiter({
      max: 2,
      windowMs: 10_000,
      now: () => now,
      clientKey: () => "198.51.100.2",
    })
    expect(limiter.consume(request(), null).allowed).toBe(true)
    expect(limiter.consume(request(), null).allowed).toBe(true)
    const denied = limiter.consume(request(), null)
    expect(denied).toEqual({ allowed: false, retryAfterSeconds: 10 })

    now = 10_999
    expect(limiter.consume(request(), null)).toEqual({
      allowed: false,
      retryAfterSeconds: 1,
    })

    now = 11_000
    expect(limiter.consume(request(), null).allowed).toBe(true)
    expect(limiter.consume(request(), null).allowed).toBe(true)
    expect(limiter.consume(request(), null).allowed).toBe(false)
  })

  test("keeps independent windows for independent client keys", () => {
    const limiter = createRateLimiter({
      max: 1,
      now: () => 0,
      clientKey: (req) => req.headers.get("x-client") ?? "missing",
    })
    const a = request({ "x-client": "a" })
    const b = request({ "x-client": "b" })
    expect(limiter.consume(a, null).allowed).toBe(true)
    expect(limiter.consume(a, null).allowed).toBe(false)
    expect(limiter.consume(b, null).allowed).toBe(true)
  })

  test("bounds the bucket map by pruning expired entries and evicting the oldest", () => {
    let now = 0
    const limiter = createRateLimiter({
      max: 1,
      windowMs: 1_000,
      maxEntries: 2,
      now: () => now,
      clientKey: (req) => req.headers.get("x-client") ?? "missing",
    })
    const hit = (key: string) =>
      limiter.consume(request({ "x-client": key }), null).allowed
    expect(hit("a")).toBe(true)
    expect(hit("b")).toBe(true)
    expect(hit("c")).toBe(true)
    // "a" was evicted, so it starts a fresh bucket instead of staying denied.
    expect(hit("a")).toBe(true)

    now = 1_000
    expect(hit("d")).toBe(true)
  })

  test("renews an expired bucket at the newest Map position under eviction", () => {
    let now = 0
    const limiter = createRateLimiter({
      max: 1,
      windowMs: 1_000,
      maxEntries: 2,
      now: () => now,
      clientKey: (req) => req.headers.get("x-client") ?? "missing",
    })
    const hit = (key: string) =>
      limiter.consume(request({ "x-client": key }), null)

    expect(hit("a")).toEqual({ allowed: true })
    now = 500
    expect(hit("b")).toEqual({ allowed: true })
    now = 1_000
    expect(hit("a")).toEqual({ allowed: true })
    now = 1_001
    // c takes the second slot and evicts b, not the freshly renewed a.
    expect(hit("c")).toEqual({ allowed: true })
    expect(hit("c")).toEqual({ allowed: false, retryAfterSeconds: 1 })
    expect(hit("a")).toEqual({ allowed: false, retryAfterSeconds: 1 })
    now = 1_999
    expect(hit("a")).toEqual({ allowed: false, retryAfterSeconds: 1 })
    now = 2_000
    expect(hit("a")).toEqual({ allowed: true })
  })
})

describe("isRateLimitedRoute", () => {
  test("matches the eight covered routes with trailing-slash normalization", () => {
    const covered = [
      ["POST", "/trainers"],
      ["PUT", "/trainers/trn_1"],
      ["POST", "/trainers/trn_1/claim"],
      ["PUT", "/trainers/trn_1/save"],
      ["GET", "/trainers/trn_1/save"],
      ["GET", "/trainers/trn_1/save/displaced"],
      ["POST", "/trainers/trn_1/scores"],
      ["PUT", "/trainers/trn_1/ghost"],
    ] as const
    for (const [method, path] of covered) {
      expect(isRateLimitedRoute(method, path)).toBe(true)
      expect(isRateLimitedRoute(method, `${path}/`)).toBe(true)
    }
    expect(isRateLimitedRoute("GET", "/health")).toBe(false)
    expect(isRateLimitedRoute("GET", "/live")).toBe(false)
    expect(isRateLimitedRoute("GET", "/trainers/trn_1")).toBe(false)
    expect(isRateLimitedRoute("GET", "/ghosts")).toBe(false)
    expect(isRateLimitedRoute("GET", "/leaderboard/cups")).toBe(false)
    expect(isRateLimitedRoute("GET", "/trainers/trn_1/ghost")).toBe(false)
    expect(isRateLimitedRoute("OPTIONS", "/trainers")).toBe(false)
    expect(isRateLimitedRoute("POST", "/trainers/trn_1/save")).toBe(false)
    expect(isRateLimitedRoute("PUT", "/trainers/trn_1/claim")).toBe(false)
    expect(isRateLimitedRoute("GET", "/trainers//save")).toBe(false)
  })

  test("matches HEAD fallback on save pull routes and rejects unrelated HEAD requests", () => {
    const covered = [
      "/trainers/trn_1/save",
      "/trainers/trn_1/save/",
      "/trainers/trn_1/save/displaced",
      "/trainers/trn_1/save/displaced/",
    ] as const
    for (const path of covered) {
      expect(isRateLimitedRoute("HEAD", path)).toBe(true)
    }
    expect(isRateLimitedRoute("HEAD", "/trainers/trn_1")).toBe(false)
    expect(isRateLimitedRoute("HEAD", "/ghosts")).toBe(false)
    expect(isRateLimitedRoute("HEAD", "/trainers/trn_1/ghost")).toBe(false)
  })
})

describe("enforceRateLimit", () => {
  test("does nothing when allowed and emits the 429 contract when limited", () => {
    const limiter = createRateLimiter({
      max: 1,
      windowMs: 60_000,
      now: () => 0,
      clientKey: () => "198.51.100.3",
    })
    const set: RateLimitSet = { headers: {} }
    expect(enforceRateLimit(limiter, request(), null, set)).toBeUndefined()
    expect(set.status).toBeUndefined()
    expect(set.headers["retry-after"]).toBeUndefined()

    expect(enforceRateLimit(limiter, request(), null, set)).toEqual({
      error: "rate_limited",
    })
    expect(set.status).toBe(429)
    expect(set.headers["retry-after"]).toBe("60")
  })
})
