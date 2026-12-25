import type { Database } from "bun:sqlite"
import { Elysia } from "elysia"
import { cors } from "./cors"
import { ghostRoutes } from "./ghost/routes"
import {
  type ClientKeyResolver,
  createRateLimiter,
  rateLimitGuard,
} from "./http/rate-limit"
import { identityRoutes } from "./identity/routes"
import { leaderboardRoutes } from "./leaderboard/routes"
import { liveRoutes } from "./live/route"
import { createRoomTicker, type RoomTicker } from "./live/ticker"
import { schemaVersion } from "./migrate"
import { saveRoutes } from "./saves/routes"

export type AppOptions = {
  db: Database
  /** The one browser origin the API answers, from `ALLOWED_ORIGIN`. Unset
   * means same-origin only - see `cors.ts`. */
  allowedOrigin?: string
  /** Cap on simultaneously open Live rooms, from `LIVE_MAX_ROOMS`. Unset uses
   * the registry default in `live/room.ts`. */
  maxRooms?: number
  /** Injectable room ticker for `/live` matches; defaults to a 20 Hz ticker. */
  liveTicker?: RoomTicker
  /** Per-client request cap from `RATE_LIMIT_MAX`. Unset uses the limiter default. */
  rateLimitMax?: number
  /** Window length in milliseconds from `RATE_LIMIT_WINDOW_MS`. */
  rateLimitWindowMs?: number
  /** Injectable clock and client-key resolver for the rate limiter. */
  rateLimitNow?: () => number
  rateLimitClientKey?: ClientKeyResolver
}

/**
 * The HTTP surface. Building the app from an injected database is what lets
 * every route test run against `:memory:` instead of a real server, so the
 * whole gate needs neither a port nor a network.
 *
 * `/health` is deliberately unauthenticated and read-only: it is the probe a
 * container orchestrator hits, and its only job is to say that the process is
 * up and which migration the database is on.
 */
export function createApp({
  db,
  allowedOrigin,
  maxRooms,
  liveTicker = createRoomTicker(),
  rateLimitMax,
  rateLimitWindowMs,
  rateLimitNow,
  rateLimitClientKey,
}: AppOptions) {
  const limiter = createRateLimiter({
    max: rateLimitMax,
    windowMs: rateLimitWindowMs,
    now: rateLimitNow,
    clientKey: rateLimitClientKey,
  })
  return new Elysia()
    .onStop(() => {
      liveTicker.stopAll()
    })
    .use(cors({ allowedOrigin }))
    .use(rateLimitGuard({ limiter }))
    .use(identityRoutes({ db }))
    .use(saveRoutes({ db }))
    .use(leaderboardRoutes({ db }))
    .use(ghostRoutes({ db }))
    .use(liveRoutes({ db, allowedOrigin, maxRooms, ticker: liveTicker }))
    .get("/health", () => ({
      status: "ok",
      schemaVersion: schemaVersion(db),
    }))
}
