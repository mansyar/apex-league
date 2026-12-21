import { isIP } from "node:net"
import { Elysia } from "elysia"
import { DEFAULT_RATE_LIMIT_MAX, DEFAULT_RATE_LIMIT_WINDOW_MS } from "../env"

/** Minimal server shape needed to read the socket remote address. */
export type ServerLike =
  | { requestIP(request: Request): { address: string } | null }
  | null
  | undefined

export type ClientKeyResolver = (request: Request, server: ServerLike) => string

export type RateLimitDecision =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number }

export type RateLimiter = {
  /** Records one request for the caller's key and says whether it may run. */
  consume(request: Request, server: ServerLike): RateLimitDecision
}

export type RateLimiterOptions = {
  max?: number
  windowMs?: number
  now?: () => number
  clientKey?: ClientKeyResolver
  /** Cap on tracked keys; expired buckets are pruned when the map is full. */
  maxEntries?: number
}

const DEFAULT_MAX_ENTRIES = 10_000

type Bucket = { count: number; resetAt: number }

/**
 * The first valid `X-Forwarded-For` address, else the socket's remote address.
 * A malformed header is ignored rather than trusted or rejected, so a proxy
 * that appends garbage cannot collapse every client into one bucket. The
 * fallback key is a constant shared bucket: no address is ever logged.
 */
export function resolveClientKey(request: Request, server: ServerLike): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) {
    for (const hop of forwarded.split(",")) {
      const candidate = hop.trim()
      if (candidate && isIP(candidate) !== 0) return candidate
    }
  }
  const remote = server?.requestIP(request)?.address
  return remote && remote.length > 0 ? remote : "unknown"
}

/**
 * An in-memory fixed-window limiter. All covered routes share one instance so
 * a caller cannot reset its window by switching endpoints, and the clock and
 * key resolver are injectable so tests never rely on wall time or a socket.
 */
export function createRateLimiter({
  max = DEFAULT_RATE_LIMIT_MAX,
  windowMs = DEFAULT_RATE_LIMIT_WINDOW_MS,
  now = Date.now,
  clientKey = resolveClientKey,
  maxEntries = DEFAULT_MAX_ENTRIES,
}: RateLimiterOptions = {}): RateLimiter {
  const buckets = new Map<string, Bucket>()

  function prune(nowMs: number) {
    for (const [key, bucket] of buckets) {
      if (nowMs >= bucket.resetAt) buckets.delete(key)
    }
  }

  return {
    consume(request, server) {
      const nowMs = now()
      const key = clientKey(request, server)
      let bucket = buckets.get(key)
      if (!bucket || nowMs >= bucket.resetAt) {
        // Renewing an expired key must move it to the Map's newest position,
        // otherwise eviction under `maxEntries` treats it as the oldest.
        if (bucket) buckets.delete(key)
        if (!bucket && buckets.size >= maxEntries) {
          prune(nowMs)
          if (buckets.size >= maxEntries) {
            // Map iterates in insertion order, so the first key is oldest.
            const oldest = buckets.keys().next().value
            if (oldest !== undefined) buckets.delete(oldest)
          }
        }
        bucket = { count: 0, resetAt: nowMs + windowMs }
        buckets.set(key, bucket)
      }
      if (bucket.count >= max) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(
            1,
            Math.ceil((bucket.resetAt - nowMs) / 1000),
          ),
        }
      }
      bucket.count += 1
      return { allowed: true }
    },
  }
}

/**
 * Whether a request targets one of the eight rate-limited routes. Matching is
 * on method plus the trailing-slash-normalized URL pathname, with `:id` bound
 * to one non-empty segment, so it can run in `onRequest` before Elysia parses
 * the body.
 */
export function isRateLimitedRoute(method: string, pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "")
  if (method === "POST") {
    return (
      path === "/trainers" || /^\/trainers\/[^/]+\/(?:claim|scores)$/.test(path)
    )
  }
  if (method === "PUT") {
    return (
      /^\/trainers\/[^/]+$/.test(path) ||
      /^\/trainers\/[^/]+\/(?:save|ghost)$/.test(path)
    )
  }
  // HEAD falls through to the GET handler in Elysia's BunAdapter, so both
  // methods must share the limiter or HEAD would bypass the save pull limit.
  if (method === "GET" || method === "HEAD") {
    return /^\/trainers\/[^/]+\/save(?:\/displaced)?$/.test(path)
  }
  return false
}

export type RateLimitSet = {
  status?: number | string
  headers: Record<string, string | number>
}

export type RateLimitRefusal = { error: "rate_limited" }

/**
 * Runs the limiter before any handler or database work and returns the 429
 * refusal, or `undefined` when the request may proceed.
 */
export function enforceRateLimit(
  limiter: RateLimiter,
  request: Request,
  server: ServerLike,
  set: RateLimitSet,
): RateLimitRefusal | undefined {
  const decision = limiter.consume(request, server)
  if (decision.allowed) return undefined
  set.status = 429
  set.headers["retry-after"] = String(decision.retryAfterSeconds)
  return { error: "rate_limited" }
}

/**
 * Pre-parse guard: `onRequest` runs before Elysia's JSON body parser, so a
 * malformed or over-limit body still consumes the shared bucket and an
 * already-limited client gets 429 instead of 400. Mounted immediately after
 * `cors` so the CORS headers already attached to `set` ride on the refusal.
 */
export function rateLimitGuard({ limiter }: { limiter: RateLimiter }) {
  return new Elysia({ name: "rate-limit" }).onRequest(
    ({ request, server, set }) => {
      if (!isRateLimitedRoute(request.method, new URL(request.url).pathname)) {
        return
      }
      const limited = enforceRateLimit(limiter, request, server, set)
      if (limited) return limited
    },
  )
}
