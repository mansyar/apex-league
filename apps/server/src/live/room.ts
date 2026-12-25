/**
 * The two-seat room state machine (FR-2): a pure registry that creates rooms by
 * code, seats two identity-authenticated trainers, starts one match when both
 * are ready, and tears down on disconnect (forfeiting a live match). Identity
 * verification is injected so nothing here touches a clock, port or database.
 */

import { isValidRoomCode, type LiveFighter, type SeatIndex } from "@apex/sim"
import { DEFAULT_LIVE_MAX_ROOMS } from "../env"
import type { RosterFailureCode, RosterLoader } from "./roster"

/** What the authenticator hands back once a claim checks out. */
export interface TrainerIdentity {
  readonly trainerId: string
  readonly name: string
}

/** An identity claim from the wire — the passphrase never leaves the server. */
export interface Claim {
  readonly trainerId: string
  readonly passphrase: string
}

export type Authenticate = (
  claim: Claim,
) => TrainerIdentity | undefined | Promise<TrainerIdentity | undefined>

export interface RoomSeat extends TrainerIdentity {
  readonly seat: SeatIndex
  readonly ready: boolean
}

export type RoomPhase = "waiting" | "fighting"

export interface Room {
  readonly code: string
  readonly phase: RoomPhase
  readonly seats: readonly RoomSeat[]
}

/** The descriptor an authoritative loop is built from. */
export interface MatchStart {
  readonly code: string
  readonly seed: number
  readonly identities: readonly [TrainerIdentity, TrainerIdentity]
  readonly fighters?: readonly [LiveFighter, LiveFighter]
}

export type CreateOutcome =
  | { readonly ok: true; readonly room: Room }
  | {
      readonly ok: false
      readonly reason:
        | "duplicate_code"
        | "bad_code"
        | "bad_passphrase"
        | "room_full"
        | RosterFailureCode
    }

export type JoinOutcome =
  | { readonly ok: true; readonly room: Room; readonly seat: SeatIndex }
  | {
      readonly ok: false
      readonly reason:
        | "room_not_found"
        | "room_full"
        | "duplicate_join"
        | "bad_passphrase"
        | RosterFailureCode
    }

export type ReadyOutcome =
  | {
      readonly ok: true
      readonly room: Room
      readonly start: MatchStart | null
    }
  | {
      readonly ok: false
      readonly reason:
        | "room_not_found"
        | "not_seated"
        | "already_ready"
        | "not_waiting"
    }

export type DisconnectOutcome =
  | {
      readonly ok: true
      readonly room: Room | null
      readonly forfeitWinner: SeatIndex | null
    }
  | { readonly ok: false; readonly reason: "room_not_found" | "not_seated" }

export interface RoomRegistry {
  create(code: string, claim: Claim): Promise<CreateOutcome>
  join(code: string, claim: Claim): Promise<JoinOutcome>
  ready(code: string, trainerId: string): ReadyOutcome
  disconnect(code: string, trainerId: string): DisconnectOutcome
  get(code: string): Room | undefined
  codes(): readonly string[]
}

export interface RoomRegistryOptions {
  readonly authenticate: Authenticate
  /** Maximum simultaneously open rooms; defaults to the boot default (100). */
  readonly maxRooms?: number
  /** Optional fighter loader snapshotted before a seat is committed. */
  readonly loadFighter?: RosterLoader
}

interface MutableSeat {
  trainerId: string
  name: string
  seat: SeatIndex
  ready: boolean
  fighter?: LiveFighter
}

interface MutableRoom {
  readonly code: string
  phase: RoomPhase
  seats: MutableSeat[]
}

/** FNV-1a over the code: small, stable, and reproducible on every client. */
export function seedForCode(code: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

function snapshot(room: MutableRoom): Room {
  return {
    code: room.code,
    phase: room.phase,
    seats: room.seats.map(({ trainerId, name, seat, ready }) => ({
      trainerId,
      name,
      seat,
      ready,
    })),
  }
}

/** Build an isolated registry. Each call owns its rooms; no global state. */
export function createRoomRegistry(options: RoomRegistryOptions): RoomRegistry {
  const rooms = new Map<string, MutableRoom>()
  const maxRooms = options.maxRooms ?? DEFAULT_LIVE_MAX_ROOMS
  const loadFighter = options.loadFighter

  async function identity(claim: Claim): Promise<TrainerIdentity | undefined> {
    return await options.authenticate(claim)
  }

  return {
    async create(code: string, claim: Claim): Promise<CreateOutcome> {
      if (!isValidRoomCode(code)) return { ok: false, reason: "bad_code" }
      if (rooms.has(code)) return { ok: false, reason: "duplicate_code" }
      if (rooms.size >= maxRooms) return { ok: false, reason: "room_full" }
      const trainer = await identity(claim)
      if (!trainer) return { ok: false, reason: "bad_passphrase" }
      // Authentication yielded to other requests: re-check before the
      // synchronous commit so two creates cannot both win the same code or
      // overshoot the cap, and a loser never overwrites an existing room.
      if (rooms.has(code)) return { ok: false, reason: "duplicate_code" }
      if (rooms.size >= maxRooms) return { ok: false, reason: "room_full" }
      const roster = loadFighter?.(trainer.trainerId, { code, seat: 0 })
      if (roster && !roster.ok) return { ok: false, reason: roster.code }
      const room: MutableRoom = {
        code,
        phase: "waiting",
        seats: [
          { ...trainer, seat: 0, ready: false, fighter: roster?.fighter },
        ],
      }
      rooms.set(code, room)
      return { ok: true, room: snapshot(room) }
    },

    async join(code: string, claim: Claim): Promise<JoinOutcome> {
      const room = rooms.get(code)
      if (!room) return { ok: false, reason: "room_not_found" }
      if (room.seats.some((seat) => seat.trainerId === claim.trainerId)) {
        return { ok: false, reason: "duplicate_join" }
      }
      if (room.phase !== "waiting" || room.seats.length >= 2) {
        return { ok: false, reason: "room_full" }
      }
      const trainer = await identity(claim)
      if (!trainer) return { ok: false, reason: "bad_passphrase" }
      // Revalidate the same conditions after auth, then commit with no await
      // in between: a room that filled, started, vanished, or already seated
      // this trainer must reject rather than gain a third/duplicate seat.
      const current = rooms.get(code)
      if (!current) return { ok: false, reason: "room_not_found" }
      if (current.seats.some((seat) => seat.trainerId === claim.trainerId)) {
        return { ok: false, reason: "duplicate_join" }
      }
      if (current.phase !== "waiting" || current.seats.length >= 2) {
        return { ok: false, reason: "room_full" }
      }
      const seat: SeatIndex = current.seats.some((s) => s.seat === 0) ? 1 : 0
      const roster = loadFighter?.(trainer.trainerId, { code, seat })
      if (roster && !roster.ok) return { ok: false, reason: roster.code }
      current.seats.push({
        ...trainer,
        seat,
        ready: false,
        fighter: roster?.fighter,
      })
      return { ok: true, room: snapshot(current), seat }
    },

    ready(code: string, trainerId: string): ReadyOutcome {
      const room = rooms.get(code)
      if (!room) return { ok: false, reason: "room_not_found" }
      if (room.phase !== "waiting") return { ok: false, reason: "not_waiting" }
      const seat = room.seats.find((entry) => entry.trainerId === trainerId)
      if (!seat) return { ok: false, reason: "not_seated" }
      if (seat.ready) return { ok: false, reason: "already_ready" }
      seat.ready = true

      if (room.seats.length === 2 && room.seats.every((entry) => entry.ready)) {
        room.phase = "fighting"
        // A reused seat is appended, so insertion order is not seat order.
        // Side/intent/forfeit indices are all room-seat based: identities[i]
        // and fighters[i] must always be the trainer holding seat i.
        const ordered = [...room.seats].sort((a, b) => a.seat - b.seat)
        const identities = ordered.map(
          ({ trainerId: id, name }): TrainerIdentity => ({
            trainerId: id,
            name,
          }),
        ) as [TrainerIdentity, TrainerIdentity]
        const first = ordered[0]?.fighter
        const second = ordered[1]?.fighter
        const fighters =
          first && second ? ([first, second] as const) : undefined
        return {
          ok: true,
          room: snapshot(room),
          start: {
            code,
            seed: seedForCode(code),
            identities,
            ...(fighters ? { fighters } : {}),
          },
        }
      }
      return { ok: true, room: snapshot(room), start: null }
    },

    disconnect(code: string, trainerId: string): DisconnectOutcome {
      const room = rooms.get(code)
      if (!room) return { ok: false, reason: "room_not_found" }
      const seatIndex = room.seats.findIndex(
        (seat) => seat.trainerId === trainerId,
      )
      if (seatIndex < 0) return { ok: false, reason: "not_seated" }

      const fighting = room.phase === "fighting"
      const other = room.seats[seatIndex === 0 ? 1 : 0]
      room.seats.splice(seatIndex, 1)

      if (fighting) {
        rooms.delete(code)
        const forfeitWinner: SeatIndex = other?.seat === 0 ? 0 : 1
        return { ok: true, room: null, forfeitWinner }
      }
      if (room.seats.length === 0) {
        rooms.delete(code)
        return { ok: true, room: null, forfeitWinner: null }
      }
      return { ok: true, room: snapshot(room), forfeitWinner: null }
    },

    get(code: string): Room | undefined {
      const room = rooms.get(code)
      return room ? snapshot(room) : undefined
    },

    codes(): readonly string[] {
      return [...rooms.keys()]
    },
  }
}
