/**
 * WebSocket route integration (FR-4, AC-4). The exact Elysia-facing handlers
 * are driven through fake socket hosts over an in-memory registry and clock:
 * no port, no network, no timers, no background work (NFR-6).
 */

import { describe, expect, test } from "bun:test"
import {
  buildLiveFighter,
  chooseStarter,
  createCreature,
  createInitialState,
  type ErrorMessage,
  type FightStream,
  LIVE_ERROR_CODES,
  LIVE_PROTOCOL_VERSION,
  type LiveServerMessage,
  liveFighterSeed,
  readFrame,
  SAVE_VERSION,
  type SnapshotMessage,
  STREAM_MOVE_IDS,
  type StartMessage,
  type StreamFrame,
  serializeSave,
  type VerdictMessage,
} from "@apex/sim"
import { createApp } from "../app"
import { openDatabase } from "../db"
import { createTrainer, replacePassphrase } from "../identity/trainer"
import { pushSave } from "../saves/store"
import type { LiveClock } from "./loop"
import type { Authenticate } from "./room"
import { dbRosterLoader, type RosterLoader } from "./roster"
import {
  createLiveAdapter,
  createLiveServer,
  dbAuthenticate,
  type LiveAdapter,
  type LiveSocket,
  type LiveSocketHost,
  liveRoutes,
} from "./route"
import { createRoomTicker, type RoomTicker, type TickerTimers } from "./ticker"

const CODE = "PVP123"
const GOOD = "correct horse battery"
const BAD = "not the passphrase"

function fakeAuth(): Authenticate {
  const names: Record<string, string> = {
    host: "Ember",
    guest: "Brook",
    third: "Cinder",
  }
  return (claim) => {
    const name = names[claim.trainerId]
    return claim.passphrase === GOOD && name
      ? { trainerId: claim.trainerId, name }
      : undefined
  }
}

function fakeClock(start = 0): LiveClock & { set(ms: number): void } {
  let now = start
  return { now: () => now, set: (ms: number) => (now = ms) }
}

interface FakeHost extends LiveSocketHost {
  readonly sent: LiveServerMessage[]
  readonly closed: boolean
}

function fakeHost(raw: object = {}): FakeHost {
  const sent: LiveServerMessage[] = []
  let closed = false
  return {
    raw,
    sent,
    get closed() {
      return closed
    },
    send(message) {
      sent.push(message)
    },
    close() {
      closed = true
    },
  }
}

function fakeRoster(): RosterLoader {
  const names: Record<string, string> = {
    host: "Ember",
    guest: "Brook",
    third: "Cinder",
  }
  const speciesByTrainer: Record<
    string,
    "fire_drake" | "water_axolotl" | "plant_ox"
  > = {
    host: "fire_drake",
    guest: "water_axolotl",
    third: "fire_drake",
  }
  return (trainerId, ctx) => {
    const speciesId = speciesByTrainer[trainerId] ?? "fire_drake"
    const creature = {
      ...createCreature(speciesId, 42),
      name: names[trainerId] ?? trainerId,
    }
    return {
      ok: true,
      fighter: buildLiveFighter(
        creature,
        trainerId,
        liveFighterSeed(trainerId, speciesId, ctx.code, ctx.seat),
      ),
    }
  }
}

function fakeTimers(): TickerTimers<number> & {
  tickAll(): void
  readonly activeCount: number
  readonly cleared: number[]
} {
  let nextId = 1
  const callbacks = new Map<number, () => void>()
  const cleared: number[] = []
  return {
    cleared,
    get activeCount() {
      return callbacks.size
    },
    setInterval(callback) {
      const id = nextId++
      callbacks.set(id, callback)
      return id
    },
    clearInterval(id) {
      cleared.push(id)
      callbacks.delete(id)
    },
    tickAll() {
      for (const cb of [...callbacks.values()]) cb()
    },
  }
}

function savePayload(
  speciesId: "fire_drake" | "water_axolotl" | "plant_ox",
  name: string,
  overrides: Partial<
    NonNullable<ReturnType<typeof createInitialState>["creature"]>
  > = {},
): string {
  const state = chooseStarter(createInitialState(), speciesId, 42)
  const creature = state.creature
  if (!creature) throw new Error("Expected starter creature")
  return serializeSave({
    version: SAVE_VERSION,
    savedAt: 1000,
    session: null,
    state: {
      ...state,
      creature: { ...creature, name, ...overrides },
    },
  })
}

type Setup = { adapter: LiveAdapter; clock: ReturnType<typeof fakeClock> }

function setup(): Setup {
  const clock = fakeClock()
  const adapter = createLiveAdapter({
    authenticate: fakeAuth(),
    loadFighter: fakeRoster(),
    clock,
  })
  return { adapter, clock }
}

async function send(
  adapter: LiveAdapter,
  host: LiveSocketHost,
  payload: unknown,
): Promise<void> {
  await adapter.message(host, JSON.stringify(payload))
}

function createMsg(trainerId: string, code = CODE, passphrase = GOOD) {
  return {
    v: LIVE_PROTOCOL_VERSION,
    kind: "create",
    code,
    trainerId,
    passphrase,
  }
}

function joinMsg(trainerId: string, code = CODE, passphrase = GOOD) {
  return {
    v: LIVE_PROTOCOL_VERSION,
    kind: "join",
    code,
    trainerId,
    passphrase,
  }
}

function readyMsg(trainerId: string, code = CODE) {
  return { v: LIVE_PROTOCOL_VERSION, kind: "ready", code, trainerId }
}

function intentMsg(seq: number) {
  return {
    v: LIVE_PROTOCOL_VERSION,
    kind: "intent",
    seq,
    intent: { doctrine: null, triggers: [] },
  }
}

function errors(host: FakeHost): ErrorMessage[] {
  return host.sent.filter((m): m is ErrorMessage => m.kind === "error")
}

function starts(host: FakeHost): StartMessage[] {
  return host.sent.filter((m): m is StartMessage => m.kind === "start")
}

function snapshots(host: FakeHost): SnapshotMessage[] {
  return host.sent.filter((m): m is SnapshotMessage => m.kind === "snapshot")
}

function verdicts(host: FakeHost): VerdictMessage[] {
  return host.sent.filter((m): m is VerdictMessage => m.kind === "verdict")
}

async function seated(
  adapter: LiveAdapter,
  code = CODE,
): Promise<{ host: FakeHost; guest: FakeHost }> {
  const host = fakeHost()
  const guest = fakeHost()
  await send(adapter, host, createMsg("host", code))
  await send(adapter, guest, joinMsg("guest", code))
  await send(adapter, host, readyMsg("host", code))
  await send(adapter, guest, readyMsg("guest", code))
  return { host, guest }
}

describe("live WebSocket route", () => {
  test("create opens a room; bad claims do not echo the secret", async () => {
    const { adapter } = setup()
    const host = fakeHost()

    await send(adapter, host, createMsg("host", CODE, BAD))
    expect(errors(host).map((e) => e.code)).toEqual([
      LIVE_ERROR_CODES.badPassphrase,
    ])

    await send(adapter, host, createMsg("host"))
    expect(errors(host)).toHaveLength(1)
    expect(JSON.stringify(host.sent)).not.toContain(GOOD)
    expect(JSON.stringify(host.sent)).not.toContain(BAD)
  })

  test("join seats one guest; third and bad claims are rejected", async () => {
    const { adapter } = setup()
    const host = fakeHost()
    const guest = fakeHost()
    const third = fakeHost()
    await send(adapter, host, createMsg("host"))

    await send(adapter, guest, joinMsg("guest", CODE, BAD))
    expect(errors(guest).map((e) => e.code)).toEqual([
      LIVE_ERROR_CODES.badPassphrase,
    ])

    await send(adapter, guest, joinMsg("guest"))
    expect(errors(guest)).toHaveLength(1)

    await send(adapter, third, joinMsg("third"))
    expect(errors(third).map((e) => e.code)).toEqual([
      LIVE_ERROR_CODES.roomFull,
    ])
  })

  test("ready needs both seats, then streams dense snapshots", async () => {
    const { adapter, clock } = setup()
    const host = fakeHost()
    const guest = fakeHost()
    await send(adapter, host, createMsg("host"))
    await send(adapter, guest, joinMsg("guest"))

    await send(adapter, host, readyMsg("host"))
    expect(snapshots(host)).toHaveLength(0)
    expect(verdicts(host)).toHaveLength(0)

    await send(adapter, guest, readyMsg("guest"))
    expect(errors(host)).toEqual([])
    // Exactly one `start` frame precedes the step-0 bootstrap snapshot.
    expect(starts(host)).toHaveLength(1)
    expect(starts(guest)).toEqual(starts(host))
    expect(host.sent[0]?.kind).toBe("start")
    expect(host.sent[1]?.kind).toBe("snapshot")
    expect(starts(host)[0]?.v).toBe(LIVE_PROTOCOL_VERSION)
    expect(starts(host)[0]?.code).toBe(CODE)
    expect(starts(host)[0]?.fighters.map((f) => f.trainerId)).toEqual([
      "host",
      "guest",
    ])
    // Match start emits the step-0 bootstrap frame on its own; without it the
    // browser client never starts its intent timer.
    expect(snapshots(host)).toHaveLength(1)
    expect(snapshots(host)[0]?.step).toBe(0)

    clock.set(50)
    await send(adapter, host, intentMsg(0))
    expect(snapshots(host)).toHaveLength(2)
    expect(snapshots(guest)).toEqual(snapshots(host))
    expect(snapshots(host)[0]?.code).toBe(CODE)

    await send(adapter, host, readyMsg("host"))
    expect(errors(host).map((e) => e.code)).toEqual([LIVE_ERROR_CODES.notReady])
  })

  test("one dense stream ends in exactly one verdict", async () => {
    const { adapter, clock } = setup()
    const { host, guest } = await seated(adapter)

    clock.set(40000)
    await send(adapter, host, intentMsg(0))

    expect(snapshots(host).length).toBeGreaterThan(0)
    expect(verdicts(host)).toHaveLength(1)
    expect(verdicts(guest)).toEqual(verdicts(host))
    const reason = verdicts(host)[0]?.reason
    expect(reason).toBeDefined()
    if (reason === undefined) return
    expect(["ko", "double_ko", "time"]).toContain(reason)
    expect(verdicts(host)[0]?.code).toBe(CODE)

    await send(adapter, guest, intentMsg(0))
    expect(errors(guest).map((e) => e.code)).toEqual([
      LIVE_ERROR_CODES.matchOver,
    ])
    expect(verdicts(host)).toHaveLength(1)
  })

  test("a stale order is rejected and advances nothing", async () => {
    const { adapter, clock } = setup()
    const { host } = await seated(adapter)

    clock.set(50)
    await send(adapter, host, intentMsg(0))
    expect(snapshots(host)).toHaveLength(2)

    clock.set(100)
    await send(adapter, host, intentMsg(0))
    expect(errors(host).map((e) => e.code)).toEqual([
      LIVE_ERROR_CODES.staleIntent,
    ])
    expect(snapshots(host)).toHaveLength(3)
    expect(verdicts(host)).toHaveLength(0)
  })

  test("disconnect before ready frees the room code", async () => {
    const { adapter } = setup()
    const host = fakeHost()
    await send(adapter, host, createMsg("host"))

    adapter.close(host)
    expect(errors(host)).toEqual([])

    const again = fakeHost()
    await send(adapter, again, createMsg("host"))
    expect(errors(again)).toEqual([])
  })

  test("mid-match disconnect forfeits once, to the opponent", async () => {
    const { adapter, clock } = setup()
    const { host, guest } = await seated(adapter)
    clock.set(50)
    await send(adapter, host, intentMsg(0))
    expect(snapshots(guest)).toHaveLength(2)

    adapter.close(guest)

    expect(verdicts(host)).toHaveLength(1)
    expect(verdicts(host)[0]?.reason).toBe("forfeit")
    expect(verdicts(host)[0]?.winnerSeat).toBe(0)
    expect(verdicts(guest)).toHaveLength(0)

    await send(adapter, host, intentMsg(1))
    expect(errors(host).map((e) => e.code)).toEqual([
      LIVE_ERROR_CODES.matchOver,
    ])

    const again = fakeHost()
    await send(adapter, again, createMsg("third"))
    expect(errors(again)).toEqual([])
  })

  test("hostile frames get typed errors, never crash", async () => {
    const { adapter } = setup()
    const host = fakeHost()

    await adapter.message(host, "{")
    expect(errors(host).at(-1)?.code).toBe(LIVE_ERROR_CODES.malformed)

    await send(adapter, host, { v: LIVE_PROTOCOL_VERSION, kind: "nope" })
    expect(errors(host).at(-1)?.code).toBe(LIVE_ERROR_CODES.unknownKind)

    await send(adapter, host, { v: 99, kind: "create" })
    expect(errors(host).at(-1)?.code).toBe(LIVE_ERROR_CODES.badVersion)

    await adapter.message(host, "x".repeat(17 * 1024))
    expect(errors(host).at(-1)?.code).toBe(LIVE_ERROR_CODES.oversized)

    await send(adapter, host, {
      v: LIVE_PROTOCOL_VERSION,
      kind: "intent",
      seq: 0,
      intent: { doctrine: "not-a-doctrine", triggers: [] },
    })
    expect(errors(host).at(-1)?.code).toBe(LIVE_ERROR_CODES.badIntent)

    // A server-kind frame echoed by a client is syntactically valid, but not a
    // client message: it is rejected by the route rather than changing state.
    await send(adapter, host, {
      v: LIVE_PROTOCOL_VERSION,
      kind: "snapshot",
      code: CODE,
      step: 0,
      elapsedMs: 0,
      stream: {
        steps: 0,
        stepMs: 20,
        bounds: {},
        keys: ["a", "b"],
        data: { length: 0 },
      },
    })
    expect(errors(host).at(-1)?.code).toBe(LIVE_ERROR_CODES.malformed)

    // A decoded object takes the same path as a wire string, and the server is
    // still usable after all the rejections.
    const before = errors(host).length
    await adapter.message(host, createMsg("host"))
    expect(errors(host)).toHaveLength(before)
    expect(snapshots(host)).toHaveLength(0)
  })

  test("real passphrases authenticate without leaking", async () => {
    const db = openDatabase(":memory:")
    const hostTrainer = createTrainer(db)
    const guestTrainer = createTrainer(db)
    await replacePassphrase(db, hostTrainer.id, GOOD)
    await replacePassphrase(db, guestTrainer.id, GOOD)
    pushSave(db, hostTrainer.id, {
      payload: savePayload("fire_drake", "Ember"),
      savedAt: 1000,
    })
    pushSave(db, guestTrainer.id, {
      payload: savePayload("water_axolotl", "Brook"),
      savedAt: 1000,
    })

    const adapter = createLiveAdapter({
      authenticate: dbAuthenticate(db),
      loadFighter: dbRosterLoader(db),
    })
    const host = fakeHost()
    const guest = fakeHost()

    await send(adapter, host, createMsg(hostTrainer.id, CODE, BAD))
    expect(errors(host).map((e) => e.code)).toEqual([
      LIVE_ERROR_CODES.badPassphrase,
    ])

    await send(adapter, host, createMsg(hostTrainer.id))
    await send(adapter, guest, joinMsg(guestTrainer.id))
    expect(errors(host)).toHaveLength(1)
    expect(errors(guest)).toEqual([])
    expect(JSON.stringify([...host.sent, ...guest.sent])).not.toContain(GOOD)
  })

  test("same code and clock give identical streams", async () => {
    const a = setup()
    const b = setup()
    const pairA = await seated(a.adapter)
    const pairB = await seated(b.adapter)

    a.clock.set(50)
    b.clock.set(50)
    await send(a.adapter, pairA.host, intentMsg(0))
    await send(b.adapter, pairB.host, intentMsg(0))

    expect(snapshots(pairA.host)).toEqual(snapshots(pairB.host))
    expect(verdicts(pairA.host)).toEqual(verdicts(pairB.host))
  })

  test("vacated seat keeps intent and forfeit sides aligned to their owners", async () => {
    const clock = fakeClock()
    const server = createLiveServer({
      authenticate: fakeAuth(),
      loadFighter: fakeRoster(),
      clock,
    })
    const peer = () => {
      const sent: LiveServerMessage[] = []
      const socket: LiveSocket = {
        send: (message) => sent.push(message),
        close: () => {},
      }
      return { socket, sent }
    }
    const host = peer()
    const guest = peer()
    const third = peer()
    type Peer = ReturnType<typeof peer>
    const wire = async (p: Peer, payload: unknown): Promise<void> => {
      await server.receive(p.socket, JSON.stringify(payload))
    }
    const frames = (p: Peer): SnapshotMessage[] =>
      p.sent.filter((m): m is SnapshotMessage => m.kind === "snapshot")
    const verdictsFor = (p: Peer): VerdictMessage[] =>
      p.sent.filter((m): m is VerdictMessage => m.kind === "verdict")

    // create -> join -> host disconnect frees seat 0 -> third join takes seat 0.
    await wire(host, createMsg("host"))
    await wire(guest, joinMsg("guest"))
    server.disconnect(host.socket)
    await wire(third, joinMsg("third"))
    await wire(guest, readyMsg("guest"))
    await wire(third, readyMsg("third"))

    // Side 0 is the third trainer (seat 0); side 1 is the guest (seat 1).
    expect(frames(guest)[0]?.stream.keys).toEqual(["third", "guest"])

    const trigger = (id: string, seq = 0) => ({
      ...intentMsg(seq),
      intent: { doctrine: null, triggers: [id] },
    })
    // Record both distinct orders while the clock is still at 0, so the next
    // pump steps the sim once with both intents already applied.
    await wire(guest, trigger("bubble"))
    await wire(third, trigger("flare_dart"))
    clock.set(50)
    await wire(guest, trigger("bubble", 1))

    const stream: FightStream | undefined = frames(guest).at(-1)?.stream
    expect(stream).toBeDefined()
    if (!stream) return
    const frameAt = (side: 0 | 1): StreamFrame =>
      readFrame(stream, 0, side, {
        x: 0,
        z: 0,
        facingX: 0,
        facingZ: 0,
        phase: 0,
        phaseT: 0,
        hp: 0,
        hitstunMs: 0,
        pinned: false,
      })
    // The guest's trigger shows up on side 1 (the guest's own fighter) and the
    // third trainer's on side 0 — intents follow the trainer, not join order.
    expect(frameAt(1).moveIdx).toBe(STREAM_MOVE_IDS.indexOf("bubble") + 1)
    expect(frameAt(0).moveIdx).toBe(STREAM_MOVE_IDS.indexOf("flare_dart") + 1)

    // Guest (seat 1) forfeits: the remaining third trainer (side 0) wins.
    server.disconnect(guest.socket)
    expect(verdictsFor(third)).toHaveLength(1)
    expect(verdictsFor(third)[0]?.reason).toBe("forfeit")
    expect(verdictsFor(third)[0]?.winnerSeat).toBe(0)
    expect(verdictsFor(guest)).toHaveLength(0)
  })

  test("injectable app registers /live, keeps /health", async () => {
    const app = createApp({ db: openDatabase(":memory:") })
    const wsRoute = app.routes.find(
      (route) => route.path === "/live" && route.method === "WS",
    )

    expect(wsRoute).toBeDefined()
    expect(typeof wsRoute?.handler).toBe("function")

    const response = await app.handle(new Request("http://localhost/health"))
    expect(response.status).toBe(200)
  })

  test("a full registry rejects creates with room_full while joins still work", async () => {
    const clock = fakeClock()
    const adapter = createLiveAdapter({
      authenticate: fakeAuth(),
      loadFighter: fakeRoster(),
      clock,
      maxRooms: 1,
    })
    const host = fakeHost()
    await send(adapter, host, createMsg("host"))
    expect(errors(host)).toEqual([])

    const secondHost = fakeHost()
    await send(adapter, secondHost, createMsg("host", "APEX20"))
    expect(errors(secondHost).map((e) => e.code)).toEqual([
      LIVE_ERROR_CODES.roomFull,
    ])

    const guest = fakeHost()
    await send(adapter, guest, joinMsg("guest"))
    expect(errors(guest)).toEqual([])

    // Freeing the only room reopens capacity for a new create.
    adapter.close(host)
    adapter.close(guest)
    const reopened = fakeHost()
    await send(adapter, reopened, createMsg("host", "APEX20"))
    expect(errors(reopened)).toEqual([])
  })

  test("a socket that closes during auth does not leak its room", async () => {
    const clock = fakeClock()
    let releaseAuth: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      releaseAuth = resolve
    })
    const authenticate: Authenticate = async (claim) => {
      await gate
      return claim.passphrase === GOOD && claim.trainerId === "host"
        ? { trainerId: claim.trainerId, name: "Ember" }
        : undefined
    }
    const server = createLiveServer({
      authenticate,
      loadFighter: fakeRoster(),
      clock,
      maxRooms: 1,
    })

    const sent: LiveServerMessage[] = []
    const socket: LiveSocket = {
      send: (message) => sent.push(message),
      close: () => {},
    }
    const pending = server.receive(socket, JSON.stringify(createMsg("host")))
    server.disconnect(socket)
    releaseAuth()
    await pending

    // The room opened for the dead socket was released, not bound: with a
    // cap of one, a fresh socket can still open the only room.
    expect(sent).toEqual([])
    const secondSent: LiveServerMessage[] = []
    const second: LiveSocket = {
      send: (message) => secondSent.push(message),
      close: () => {},
    }
    await server.receive(second, JSON.stringify(createMsg("host", "APEX20")))
    expect(secondSent.filter((m) => m.kind === "error")).toEqual([])
  })

  test("a seated socket cannot open a second room over its first", async () => {
    const clock = fakeClock()
    const server = createLiveServer({
      authenticate: fakeAuth(),
      loadFighter: fakeRoster(),
      clock,
      maxRooms: 1,
    })
    const sent: LiveServerMessage[] = []
    const socket: LiveSocket = {
      send: (message) => sent.push(message),
      close: () => {},
    }

    await server.receive(socket, JSON.stringify(createMsg("host")))
    await server.receive(socket, JSON.stringify(createMsg("host", "APEX20")))

    const errs = sent.filter((m): m is ErrorMessage => m.kind === "error")
    expect(errs.map((e) => e.code)).toEqual([LIVE_ERROR_CODES.malformed])

    // The first room stayed the socket's: disconnecting frees the only slot.
    server.disconnect(socket)
    const secondSent: LiveServerMessage[] = []
    const second: LiveSocket = {
      send: (message) => secondSent.push(message),
      close: () => {},
    }
    await server.receive(second, JSON.stringify(createMsg("host", "APEX20")))
    expect(secondSent.filter((m) => m.kind === "error")).toEqual([])
  })

  test("cloud-saved stats and elements drive real outcomes and start frames without leaking passphrases", async () => {
    const db = openDatabase(":memory:")
    const clock = fakeClock()
    const hostTrainer = createTrainer(db)
    const guestTrainer = createTrainer(db)
    await replacePassphrase(db, hostTrainer.id, GOOD)
    await replacePassphrase(db, guestTrainer.id, GOOD)

    // Host has a heavily trained plant_ox; guest has a fragile baby water_axolotl.
    pushSave(db, hostTrainer.id, {
      payload: savePayload("plant_ox", "Moss", {
        stats: { hp: 320, atk: 45, def: 30, spd: 20 },
        trained: { hp: 13, atk: 6, def: 6, spd: 6 },
        stage: "champion",
        trainingDays: 6,
      }),
      savedAt: 1000,
    })
    pushSave(db, guestTrainer.id, {
      payload: savePayload("water_axolotl", "Droplet", {
        stats: { hp: 45, atk: 4, def: 2, spd: 5 },
        trained: { hp: 0, atk: 0, def: 0, spd: 0 },
        stage: "baby",
        trainingDays: 0,
      }),
      savedAt: 1000,
    })

    const adapter = createLiveAdapter({
      authenticate: dbAuthenticate(db),
      loadFighter: dbRosterLoader(db),
      clock,
    })
    const host = fakeHost()
    const guest = fakeHost()
    await send(adapter, host, createMsg(hostTrainer.id))
    // Overwrite host's save after seat creation; snapshot must stay pinned.
    pushSave(db, hostTrainer.id, {
      payload: savePayload("fire_drake", "Replaced"),
      savedAt: 2000,
    })
    await send(adapter, guest, joinMsg(guestTrainer.id))
    await send(adapter, host, readyMsg(hostTrainer.id))
    await send(adapter, guest, readyMsg(guestTrainer.id))

    expect(host.sent[0]?.kind).toBe("start")
    expect(host.sent[1]?.kind).toBe("snapshot")
    expect(starts(host)).toHaveLength(1)
    expect(starts(guest)).toEqual(starts(host))
    expect(starts(host)[0]?.fighters.map((f) => f.speciesId)).toEqual([
      "plant_ox",
      "water_axolotl",
    ])
    expect(starts(host)[0]?.fighters.map((f) => f.name)).toEqual([
      "Moss",
      "Droplet",
    ])
    expect(starts(host)[0]?.fighters[0].stage).toBe("champion")

    clock.set(40_000)
    await send(adapter, host, intentMsg(0))

    expect(verdicts(host)).toHaveLength(1)
    expect(verdicts(host)[0]?.winnerSeat).toBe(0)
    expect(JSON.stringify([...host.sent, ...guest.sent])).not.toContain(GOOD)
  })

  test("no_save and invalid_save reject before seating and leak no room or ticker", async () => {
    const db = openDatabase(":memory:")
    const timers = fakeTimers()
    const ticker = createRoomTicker({ timers })
    const noSave = createTrainer(db)
    const corrupt = createTrainer(db)
    const valid = createTrainer(db)
    await replacePassphrase(db, noSave.id, GOOD)
    await replacePassphrase(db, corrupt.id, GOOD)
    await replacePassphrase(db, valid.id, GOOD)
    pushSave(db, corrupt.id, { payload: "{broken", savedAt: 1 })
    pushSave(db, valid.id, {
      payload: savePayload("fire_drake", "Sparky"),
      savedAt: 1,
    })

    const adapter = createLiveAdapter({
      authenticate: dbAuthenticate(db),
      loadFighter: dbRosterLoader(db),
      ticker,
      maxRooms: 1,
    })

    const s1 = fakeHost()
    await send(adapter, s1, createMsg(noSave.id))
    expect(errors(s1).map((e) => e.code)).toEqual([LIVE_ERROR_CODES.noSave])
    expect(ticker.activeCount).toBe(0)

    const s2 = fakeHost()
    await send(adapter, s2, createMsg(corrupt.id))
    expect(errors(s2).map((e) => e.code)).toEqual([
      LIVE_ERROR_CODES.invalidSave,
    ])
    expect(ticker.activeCount).toBe(0)

    // With cap 1, the room code and slot are still completely free.
    const s3 = fakeHost()
    await send(adapter, s3, createMsg(valid.id))
    expect(errors(s3)).toEqual([])
    expect(ticker.activeCount).toBe(0)
  })

  test("ticker advances a zero-intent match to one verdict and stops on verdict, disconnect, and stopAll", async () => {
    const clock = fakeClock()
    const timers = fakeTimers()
    const ticker = createRoomTicker({ timers })
    const adapter = createLiveAdapter({
      authenticate: fakeAuth(),
      loadFighter: fakeRoster(),
      clock,
      ticker,
    })
    const { host, guest } = await seated(adapter)
    expect(ticker.activeCount).toBe(1)

    clock.set(50)
    timers.tickAll()
    expect(snapshots(host).length).toBe(2)
    expect(snapshots(guest).length).toBe(2)

    clock.set(40_000)
    timers.tickAll()
    expect(verdicts(host)).toHaveLength(1)
    expect(verdicts(guest)).toEqual(verdicts(host))
    expect(ticker.activeCount).toBe(0)

    // A second match cancelled by disconnect stops its ticker immediately.
    const pair2 = await seated(adapter, "PVP234")
    expect(ticker.activeCount).toBe(1)
    adapter.close(pair2.guest)
    expect(verdicts(pair2.host)[0]?.reason).toBe("forfeit")
    expect(ticker.activeCount).toBe(0)

    // A third match stopped by shutdown clears via stopAll().
    await seated(adapter, "PVP345")
    expect(ticker.activeCount).toBe(1)
    ticker.stopAll()
    expect(ticker.activeCount).toBe(0)
  })

  test("liveRoutes registers onStop to stop its ticker", async () => {
    const db = openDatabase(":memory:")
    let stopped = 0
    const base = createRoomTicker({ timers: fakeTimers() })
    const ticker: RoomTicker = {
      start: (code, onTick) => base.start(code, onTick),
      stop: (code) => base.stop(code),
      stopAll: () => {
        stopped += 1
        base.stopAll()
      },
      get activeCount() {
        return base.activeCount
      },
    }
    const app = liveRoutes({ db, ticker })
    const hooks = app.event.stop ?? []
    expect(hooks.length).toBeGreaterThan(0)
    for (const hook of hooks) {
      await hook.fn(app)
    }
    expect(stopped).toBe(1)
  })
})
