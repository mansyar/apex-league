/**
 * The Elysia WebSocket route (FR-4, AC-4). Connection logic lives in a
 * transport-agnostic core so fake sockets can drive it with no port, timer or
 * network; `.ws()` is a thin adapter over that same core.
 */

import type { Database } from "bun:sqlite"
import {
  LIVE_ERROR_CODES,
  LIVE_PROTOCOL_VERSION,
  type LiveErrorCode,
  type LiveServerMessage,
  parseMessage,
  type SeatIndex,
} from "@apex/sim"
import { Elysia } from "elysia"
import { liveOriginGuard } from "../cors"
import { claimTrainer, findTrainer } from "../identity/trainer"
import {
  createMatchLoop,
  type LiveClock,
  type MatchLoop,
  type MatchTransport,
} from "./loop"
import { type Authenticate, type Claim, createRoomRegistry } from "./room"
import { dbRosterLoader, type RosterLoader } from "./roster"
import { createRoomTicker, type RoomTicker } from "./ticker"

/** Socket surface the core needs; `ElysiaWS` satisfies it through a bridge. */
export interface LiveSocket {
  send(message: LiveServerMessage): void
  close(): void
}

export interface LiveServerOptions {
  readonly authenticate: Authenticate
  readonly loadFighter: RosterLoader
  readonly clock?: LiveClock
  readonly ticker?: RoomTicker
  readonly maxRooms?: number
}

export interface LiveServer {
  receive(socket: LiveSocket, raw: string): Promise<void>
  disconnect(socket: LiveSocket): void
}

/** Trainer identity from the passphrase store; the claim never leaves. */
export function dbAuthenticate(db: Database): Authenticate {
  return async (claim: Claim) => {
    if (!(await claimTrainer(db, claim.trainerId, claim.passphrase))) {
      return undefined
    }
    const trainer = findTrainer(db, claim.trainerId)
    return trainer ? { trainerId: trainer.id, name: trainer.name } : undefined
  }
}

interface Binding {
  readonly code: string
  readonly trainerId: string
  readonly seat: SeatIndex
}

function errorCodeFor(reason: string): LiveErrorCode {
  switch (reason) {
    case "bad_code":
      return LIVE_ERROR_CODES.badCode
    case "bad_passphrase":
      return LIVE_ERROR_CODES.badPassphrase
    case "room_not_found":
      return LIVE_ERROR_CODES.roomNotFound
    case "room_full":
      return LIVE_ERROR_CODES.roomFull
    case "duplicate_join":
      return LIVE_ERROR_CODES.duplicateJoin
    case "no_save":
      return LIVE_ERROR_CODES.noSave
    case "invalid_save":
      return LIVE_ERROR_CODES.invalidSave
    default:
      return LIVE_ERROR_CODES.malformed
  }
}

/** One registry, one loop per room, one binding and audience per socket. */
export function createLiveServer(options: LiveServerOptions): LiveServer {
  const clock = options.clock ?? { now: () => Date.now() }
  const ticker = options.ticker
  const rooms = createRoomRegistry({
    authenticate: options.authenticate,
    loadFighter: options.loadFighter,
    maxRooms: options.maxRooms,
  })
  const loops = new Map<string, MatchLoop>()
  const bindings = new WeakMap<LiveSocket, Binding>()
  // Closed/pending sets prevent a socket that dropped during auth from binding
  // a room forever; see disconnect cleanup in create/join.
  const closedSockets = new WeakSet<LiveSocket>()
  const pendingSockets = new WeakSet<LiveSocket>()
  const audience = new Map<string, Set<LiveSocket>>()

  function fail(socket: LiveSocket, code: LiveErrorCode, detail: string): void {
    socket.send({ v: LIVE_PROTOCOL_VERSION, kind: "error", code, detail })
  }

  function broadcast(code: string, message: LiveServerMessage): void {
    for (const peer of audience.get(code) ?? []) peer.send(message)
  }

  function transportFor(code: string): MatchTransport {
    return { send: (message) => broadcast(code, message) }
  }

  function subscribe(code: string, socket: LiveSocket): void {
    let peers = audience.get(code)
    if (!peers) {
      peers = new Set()
      audience.set(code, peers)
    }
    peers.add(socket)
  }

  function pump(code: string): void {
    const loop = loops.get(code)
    if (!loop) return
    loop.pump()
    if (loop.finished) {
      loops.delete(code)
      ticker?.stop(code)
    }
  }

  return {
    async receive(socket, raw) {
      const parsed = parseMessage(raw)
      if (!parsed.ok) {
        fail(socket, parsed.error, "message rejected")
        return
      }
      const message = parsed.message
      switch (message.kind) {
        case "create": {
          if (bindings.has(socket) || pendingSockets.has(socket)) {
            fail(socket, LIVE_ERROR_CODES.malformed, "already seated")
            return
          }
          pendingSockets.add(socket)
          try {
            const claim: Claim = {
              trainerId: message.trainerId,
              passphrase: message.passphrase,
            }
            const outcome = await rooms.create(message.code, claim)
            if (!outcome.ok) {
              fail(socket, errorCodeFor(outcome.reason), "room not opened")
              return
            }
            if (closedSockets.has(socket)) {
              rooms.disconnect(message.code, message.trainerId)
              return
            }
            bindings.set(socket, {
              code: message.code,
              trainerId: message.trainerId,
              seat: 0,
            })
            subscribe(message.code, socket)
          } finally {
            pendingSockets.delete(socket)
          }
          return
        }
        case "join": {
          if (bindings.has(socket) || pendingSockets.has(socket)) {
            fail(socket, LIVE_ERROR_CODES.malformed, "already seated")
            return
          }
          pendingSockets.add(socket)
          try {
            const claim: Claim = {
              trainerId: message.trainerId,
              passphrase: message.passphrase,
            }
            const outcome = await rooms.join(message.code, claim)
            if (!outcome.ok) {
              fail(socket, errorCodeFor(outcome.reason), "seat not assigned")
              return
            }
            if (closedSockets.has(socket)) {
              rooms.disconnect(message.code, message.trainerId)
              return
            }
            bindings.set(socket, {
              code: message.code,
              trainerId: message.trainerId,
              seat: outcome.seat,
            })
            subscribe(message.code, socket)
          } finally {
            pendingSockets.delete(socket)
          }
          return
        }
        case "ready": {
          const binding = bindings.get(socket)
          if (
            !binding ||
            binding.code !== message.code ||
            binding.trainerId !== message.trainerId
          ) {
            fail(socket, LIVE_ERROR_CODES.notReady, "not seated")
            return
          }
          const outcome = rooms.ready(message.code, message.trainerId)
          if (!outcome.ok) {
            fail(socket, LIVE_ERROR_CODES.notReady, "not ready")
            return
          }
          if (outcome.start) {
            const fighters = outcome.start.fighters
            if (!fighters) {
              broadcast(message.code, {
                v: LIVE_PROTOCOL_VERSION,
                kind: "error",
                code: LIVE_ERROR_CODES.invalidSave,
                detail: "roster unavailable",
              })
              ticker?.stop(message.code)
              loops.delete(message.code)
              for (const peer of audience.get(message.code) ?? []) {
                bindings.delete(peer)
              }
              audience.delete(message.code)
              for (const id of outcome.start.identities) {
                rooms.disconnect(message.code, id.trainerId)
              }
              return
            }
            broadcast(message.code, {
              v: LIVE_PROTOCOL_VERSION,
              kind: "start",
              code: outcome.start.code,
              seed: outcome.start.seed,
              fighters: [fighters[0].cast, fighters[1].cast],
            })
            loops.set(
              message.code,
              createMatchLoop({
                code: outcome.start.code,
                seed: outcome.start.seed,
                sides: [fighters[0].side, fighters[1].side],
                identities: outcome.start.identities,
                clock,
                transport: transportFor(message.code),
              }),
            )
            ticker?.start(message.code, () => pump(message.code))
          }
          pump(message.code)
          return
        }
        case "intent": {
          const binding = bindings.get(socket)
          if (!binding) {
            fail(socket, LIVE_ERROR_CODES.notReady, "not seated")
            return
          }
          const loop = loops.get(binding.code)
          if (!loop) {
            fail(socket, LIVE_ERROR_CODES.matchOver, "no live match")
            return
          }
          if (!loop.intent(binding.seat, message.seq, message.intent)) {
            if (!loop.finished) {
              fail(socket, LIVE_ERROR_CODES.staleIntent, "order ignored")
            }
          }
          pump(binding.code)
          return
        }
        default:
          fail(socket, LIVE_ERROR_CODES.malformed, "unexpected message")
      }
    },

    disconnect(socket) {
      closedSockets.add(socket)
      const binding = bindings.get(socket)
      if (!binding) return
      bindings.delete(socket)
      audience.get(binding.code)?.delete(socket)
      const loop = loops.get(binding.code)
      const outcome = rooms.disconnect(binding.code, binding.trainerId)
      if (!outcome.ok) return
      if (outcome.room === null) {
        ticker?.stop(binding.code)
        if (outcome.forfeitWinner !== null) loop?.forfeit(binding.seat)
        loops.delete(binding.code)
        audience.delete(binding.code)
      }
    },
  }
}

/** Minimal ElysiaWS surface the adapter bridges onto the core. */
export interface LiveSocketHost {
  readonly raw: object
  send(message: LiveServerMessage): void
  close(): void
}

export interface LiveAdapter {
  message(ws: LiveSocketHost, raw: unknown): Promise<void>
  close(ws: LiveSocketHost): void
}

/**
 * The Elysia-facing handler functions. One stable socket bridge per connection,
 * so per-client state survives across the wrapper Elysia builds for each event.
 * Tests drive these exact functions with fake hosts — no port or network.
 */
export function createLiveAdapter(options: LiveServerOptions): LiveAdapter {
  const server = createLiveServer(options)
  const bridges = new WeakMap<object, LiveSocket>()

  function bridgeOf(ws: LiveSocketHost): LiveSocket {
    let socket = bridges.get(ws.raw)
    if (!socket) {
      socket = { send: (message) => ws.send(message), close: () => ws.close() }
      bridges.set(ws.raw, socket)
    }
    return socket
  }

  return {
    message(ws, raw) {
      return server.receive(
        bridgeOf(ws),
        typeof raw === "string" ? raw : JSON.stringify(raw),
      )
    },
    close(ws) {
      server.disconnect(bridgeOf(ws))
    },
  }
}

/** The Elysia transport: `.ws()` is a thin delegate over the tested adapter. */
export function liveRoutes(options: {
  readonly db: Database
  readonly clock?: LiveClock
  readonly loadFighter?: RosterLoader
  readonly ticker?: RoomTicker
  readonly maxRooms?: number
  readonly allowedOrigin?: string
}) {
  const ticker = options.ticker ?? createRoomTicker()
  const adapter = createLiveAdapter({
    authenticate: dbAuthenticate(options.db),
    loadFighter: options.loadFighter ?? dbRosterLoader(options.db),
    clock: options.clock,
    ticker,
    maxRooms: options.maxRooms,
  })
  return new Elysia()
    .use(liveOriginGuard({ allowedOrigin: options.allowedOrigin }))
    .onStop(() => {
      ticker.stopAll()
    })
    .ws("/live", {
      message(ws, raw) {
        return adapter.message(ws, raw)
      },
      close(ws) {
        adapter.close(ws)
      },
    })
}
