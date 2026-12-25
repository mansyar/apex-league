import { createApp } from "./app"
import { configuredOrigin } from "./cors"
import { openDatabase } from "./db"
import {
  databasePath,
  liveMaxRooms,
  rateLimitMax,
  rateLimitWindowMs,
} from "./env"
import { createShutdownController } from "./lifecycle"
import { createRoomTicker } from "./live/ticker"

/**
 * Boot. Every step that can fail here is allowed to throw: a server whose
 * database is unreachable must die naming the path rather than accept requests
 * whose saves go nowhere. There is no try/catch on purpose.
 */
const path = databasePath(process.env)
const maxRooms = liveMaxRooms(process.env)
const limiterMax = rateLimitMax(process.env)
const limiterWindowMs = rateLimitWindowMs(process.env)
const db = openDatabase(path)
const liveTicker = createRoomTicker()
const app = createApp({
  db,
  allowedOrigin: process.env.ALLOWED_ORIGIN,
  maxRooms,
  liveTicker,
  rateLimitMax: limiterMax,
  rateLimitWindowMs: limiterWindowMs,
})
const port = Number(process.env.PORT ?? 3000)

// `Bun.serve({ fetch })` alone boots HTTP but leaves `/live` unable to upgrade
// in a real browser. `app.listen` carries Elysia's own WebSocket handler.
app.listen(port)
// The origin is named because a silent default deny is the one failure mode a
// browser reports as "network error"; this line is what a Coolify log shows.
console.log(
  `apex server listening on :${port}, database ${path}, allowed origin ${
    configuredOrigin(process.env.ALLOWED_ORIGIN) ?? "none (same-origin only)"
  }`,
)

const shutdown = createShutdownController({
  stopServer: async () => {
    liveTicker.stopAll()
    // `true` closes active connections. The default lets an open Live
    // WebSocket outlive the stop, which would hang shutdown indefinitely
    // and leave the database unclosed until SIGKILL.
    await app.stop(true)
  },
  closeDatabase: () => db.close(),
  log: (message) => console.log(message),
  exit: (code) => process.exit(code),
})

// The container runtime sends SIGTERM; SIGINT is a local Ctrl-C. Both feed the
// one controller so a repeated signal during cleanup is a no-op.
process.on("SIGINT", () => {
  void shutdown.shutdown()
})
process.on("SIGTERM", () => {
  void shutdown.shutdown()
})
