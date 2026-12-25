/**
 * The room machine's contract (FR-2, AC-2): rooms are created by code, seat
 * exactly two authenticated trainers, start one match, and tear down cleanly
 * on disconnect with a forfeit when a match is live. No clock, no I/O — the
 * authenticator is injected and every operation is deterministic.
 */

import { describe, expect, test } from "bun:test"
import {
  buildLiveFighter,
  createCreature,
  LIVE_ERROR_CODES,
  liveFighterSeed,
} from "@apex/sim"
import {
  type Claim,
  createRoomRegistry,
  seedForCode,
  type TrainerIdentity,
} from "./room"
import type { RosterLoader } from "./roster"

const GOOD = "correct horse battery"
const HOST: Claim = { trainerId: "host", passphrase: GOOD }
const GUEST: Claim = { trainerId: "guest", passphrase: GOOD }
const NAMES: Readonly<Record<string, string>> = {
  host: "Ember",
  guest: "Brook",
  third: "Cinder",
  fourth: "Dune",
}

function registry(maxRooms?: number) {
  return createRoomRegistry({
    authenticate: async (
      claim: Claim,
    ): Promise<TrainerIdentity | undefined> => {
      if (claim.passphrase !== GOOD) return undefined
      const name = NAMES[claim.trainerId]
      return name ? { trainerId: claim.trainerId, name } : undefined
    },
    maxRooms,
  })
}

/**
 * An authenticator whose completions are released by the test, so two room
 * operations can be held mid-await and their commit order chosen exactly.
 */
function gatedAuth() {
  let paused = false
  const gates: Array<() => void> = []
  const authenticate = (
    claim: Claim,
  ): TrainerIdentity | undefined | Promise<TrainerIdentity | undefined> => {
    if (claim.passphrase !== GOOD) return undefined
    const name = NAMES[claim.trainerId]
    if (!name) return undefined
    const identity: TrainerIdentity = { trainerId: claim.trainerId, name }
    if (!paused) return identity
    return new Promise((resolve) => {
      gates.push(() => resolve(identity))
    })
  }
  return {
    authenticate,
    pause() {
      paused = true
    },
    release(index: number) {
      gates[index]?.()
    },
    releaseAll() {
      for (const gate of gates) gate()
    },
  }
}

/** Yield microtasks until the awaited side effect is observable. */
async function until(check: () => boolean): Promise<void> {
  for (let i = 0; i < 20 && !check(); i++) await Promise.resolve()
  if (!check()) throw new Error("expected condition was not reached")
}

describe("room creation", () => {
  test("creates a waiting room by code with the host seated", async () => {
    const rooms = registry()
    const outcome = await rooms.create("APEX19", HOST)

    expect(outcome.ok).toBe(true)
    if (outcome.ok) {
      expect(outcome.room.code).toBe("APEX19")
      expect(outcome.room.phase).toBe("waiting")
      expect(outcome.room.seats.map((s) => s.trainerId)).toEqual(["host"])
      expect(outcome.room.seats[0]?.seat).toBe(0)
      expect(outcome.room.seats[0]?.ready).toBe(false)
    }
    expect(rooms.get("APEX19")?.code).toBe("APEX19")
    expect(rooms.codes()).toEqual(["APEX19"])
  })

  test("rejects a duplicate code and a malformed one", async () => {
    const rooms = registry()
    await rooms.create("APEX19", HOST)

    const duplicate = await rooms.create("APEX19", GUEST)
    expect(duplicate.ok).toBe(false)
    if (!duplicate.ok) expect(duplicate.reason).toBe("duplicate_code")

    const badCode = await rooms.create("abc", GUEST)
    expect(badCode.ok).toBe(false)
    if (!badCode.ok) expect(badCode.reason).toBe("bad_code")
  })

  test("denies a bad passphrase before the room is created", async () => {
    const rooms = registry()
    const outcome = await rooms.create("APEX19", {
      trainerId: "host",
      passphrase: "wrong passphrase",
    })

    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.reason).toBe("bad_passphrase")
    expect(rooms.get("APEX19")).toBeUndefined()
    expect(rooms.codes()).toEqual([])
  })

  test("the seed is a stable pure function of the code", () => {
    expect(seedForCode("APEX19")).toBe(seedForCode("APEX19"))
    expect(seedForCode("APEX19")).not.toBe(seedForCode("APEX20"))
  })
})

describe("joining and readiness", () => {
  async function twoSeatRoom() {
    const rooms = registry()
    await rooms.create("APEX19", HOST)
    await rooms.join("APEX19", GUEST)
    return rooms
  }

  test("joins exactly two authenticated trainers into seats 0 and 1", async () => {
    const rooms = registry()
    await rooms.create("APEX19", HOST)
    const joined = await rooms.join("APEX19", GUEST)

    expect(joined.ok).toBe(true)
    if (joined.ok) {
      expect(joined.seat).toBe(1)
      expect(joined.room.seats.map((s) => s.trainerId)).toEqual([
        "host",
        "guest",
      ])
      expect(joined.room.seats[1]?.name).toBe("Brook")
    }
  })

  test("rejects a third joiner, a duplicate trainer, and a bad passphrase", async () => {
    const rooms = await twoSeatRoom()

    const third = await rooms.join("APEX19", {
      trainerId: "third",
      passphrase: GOOD,
    })
    expect(third.ok).toBe(false)
    if (!third.ok) expect(third.reason).toBe("room_full")

    const duplicate = await rooms.join("APEX19", HOST)
    expect(duplicate.ok).toBe(false)
    if (!duplicate.ok) expect(duplicate.reason).toBe("duplicate_join")

    expect(rooms.get("APEX19")?.seats).toHaveLength(2)

    const open = registry()
    await open.create("OPEN19", HOST)
    const badPass = await open.join("OPEN19", {
      trainerId: "guest",
      passphrase: "nope nope nope",
    })
    expect(badPass.ok).toBe(false)
    if (!badPass.ok) expect(badPass.reason).toBe("bad_passphrase")
    expect(open.get("OPEN19")?.seats).toHaveLength(1)
  })

  test("a join to a missing room is rejected", async () => {
    const outcome = await registry().join("NOPE", GUEST)
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.reason).toBe("room_not_found")
  })

  test("a host disconnect before ready frees seat 0 for the next joiner", async () => {
    const rooms = registry()
    await rooms.create("APEX19", HOST)
    await rooms.join("APEX19", GUEST)
    rooms.disconnect("APEX19", "host")

    const third = await rooms.join("APEX19", {
      trainerId: "third",
      passphrase: GOOD,
    })
    expect(third.ok).toBe(true)
    if (!third.ok) return
    expect(third.seat).toBe(0)

    // The freed seat 0 is appended, so room seats stay in insertion order:
    // guest still holds seat 1, the third trainer was seated into seat 0.
    expect(third.room.seats.map((s) => s.seat)).toEqual([1, 0])
    expect(third.room.seats.map((s) => s.trainerId)).toEqual(["guest", "third"])

    // Both remaining seats keep their own sequence: each can ready and
    // together they start exactly one match. Identities are seat-index order
    // (seat 0 first), never insertion order — sides/intents index by seat.
    expect(rooms.ready("APEX19", "guest").ok).toBe(true)
    const started = rooms.ready("APEX19", "third")
    expect(started.ok).toBe(true)
    if (started.ok) {
      expect(started.start?.identities.map((i) => i.trainerId)).toEqual([
        "third",
        "guest",
      ])
    }
  })

  test("both ready starts exactly one match, with a fixed seed and identities", async () => {
    const rooms = await twoSeatRoom()
    expect(rooms.ready("APEX19", "guest").ok).toBe(true)
    if (rooms.get("APEX19")?.phase !== "waiting") {
      throw new Error("one ready must not start the match")
    }

    const started = rooms.ready("APEX19", "host")
    expect(started.ok).toBe(true)
    if (started.ok) {
      expect(started.room.phase).toBe("fighting")
      expect(started.start?.code).toBe("APEX19")
      expect(started.start?.seed).toBe(seedForCode("APEX19"))
      expect(started.start?.identities.map((i) => i.name)).toEqual([
        "Ember",
        "Brook",
      ])
    }
  })

  test("duplicate and post-start ready calls cannot restart the match", async () => {
    const rooms = await twoSeatRoom()
    rooms.ready("APEX19", "host")
    const duplicate = rooms.ready("APEX19", "host")
    expect(duplicate.ok).toBe(false)
    if (!duplicate.ok) expect(duplicate.reason).toBe("already_ready")

    const started = rooms.ready("APEX19", "guest")
    expect(started.ok).toBe(true)
    if (started.ok) expect(started.start).not.toBeNull()

    const afterStart = rooms.ready("APEX19", "host")
    expect(afterStart.ok).toBe(false)
    if (!afterStart.ok) expect(afterStart.reason).toBe("not_waiting")
  })

  test("only seated trainers can ready", async () => {
    const rooms = registry()
    await rooms.create("APEX19", HOST)
    const outcome = rooms.ready("APEX19", "third")
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.reason).toBe("not_seated")
  })
})

describe("concurrency under delayed authentication", () => {
  test("concurrent creates for one free code have exactly one winner", async () => {
    const auth = gatedAuth()
    const rooms = createRoomRegistry({ authenticate: auth.authenticate })
    auth.pause()
    const first = rooms.create("APEX19", HOST)
    const second = rooms.create("APEX19", GUEST)
    auth.release(0)
    await until(() => rooms.get("APEX19")?.seats[0]?.trainerId === "host")
    auth.release(1)

    const [a, b] = await Promise.all([first, second])
    expect(a.ok).toBe(true)
    expect(b.ok).toBe(false)
    if (!b.ok) expect(b.reason).toBe("duplicate_code")
    expect(rooms.get("APEX19")?.seats.map((s) => s.trainerId)).toEqual(["host"])
    expect(rooms.codes()).toEqual(["APEX19"])
  })

  test("a late create never overwrites the room that already won the code", async () => {
    const auth = gatedAuth()
    const rooms = createRoomRegistry({ authenticate: auth.authenticate })
    auth.pause()
    const late = rooms.create("APEX19", HOST)
    const winner = rooms.create("APEX19", GUEST)
    // Release the second create first so its room is stored while the first is
    // still authenticating; the first must then lose rather than replace it.
    auth.release(1)
    await until(() => rooms.get("APEX19")?.seats[0]?.trainerId === "guest")
    auth.release(0)

    const [lateOutcome, winOutcome] = await Promise.all([late, winner])
    expect(winOutcome.ok).toBe(true)
    expect(lateOutcome.ok).toBe(false)
    if (!lateOutcome.ok) expect(lateOutcome.reason).toBe("duplicate_code")
    // The first room is intact: the loser did not replace its seat.
    expect(rooms.get("APEX19")?.seats.map((s) => s.trainerId)).toEqual([
      "guest",
    ])
    expect(rooms.codes()).toEqual(["APEX19"])
  })

  test("concurrent joins over two seats admit exactly one guest", async () => {
    const auth = gatedAuth()
    const rooms = createRoomRegistry({ authenticate: auth.authenticate })
    await rooms.create("APEX19", HOST)
    auth.pause()
    const joins = [
      rooms.join("APEX19", GUEST),
      rooms.join("APEX19", { trainerId: "third", passphrase: GOOD }),
      rooms.join("APEX19", { trainerId: "fourth", passphrase: GOOD }),
    ]
    auth.releaseAll()

    const outcomes = await Promise.all(joins)
    const winners = outcomes.filter((outcome) => outcome.ok)
    const rejected = outcomes.filter((outcome) => !outcome.ok)
    expect(winners).toHaveLength(1)
    expect(winners[0]?.seat).toBe(1)
    expect(rejected).toHaveLength(2)
    for (const outcome of rejected) {
      if (!outcome.ok) expect(outcome.reason).toBe("room_full")
    }
    expect(rooms.get("APEX19")?.seats).toHaveLength(2)
  })

  test("the same trainer joining twice concurrently takes only one seat", async () => {
    const auth = gatedAuth()
    const rooms = createRoomRegistry({ authenticate: auth.authenticate })
    await rooms.create("APEX19", HOST)
    auth.pause()
    const first = rooms.join("APEX19", GUEST)
    const second = rooms.join("APEX19", GUEST)
    auth.releaseAll()

    const [a, b] = await Promise.all([first, second])
    const winners = [a, b].filter((outcome) => outcome.ok)
    const rejected = [a, b].filter((outcome) => !outcome.ok)
    expect(winners).toHaveLength(1)
    expect(rejected).toHaveLength(1)
    if (!rejected[0]?.ok) {
      expect(rejected[0]?.reason).toBe("duplicate_join")
    }
    expect(rooms.get("APEX19")?.seats.map((s) => s.trainerId)).toEqual([
      "host",
      "guest",
    ])
  })

  test("a trainer cannot take a second seat by racing create and join", async () => {
    const auth = gatedAuth()
    const rooms = createRoomRegistry({ authenticate: auth.authenticate })
    auth.pause()
    const created = rooms.create("APEX19", HOST)
    const joined = rooms.join("APEX19", HOST)
    auth.releaseAll()

    const [createOutcome, joinOutcome] = await Promise.all([created, joined])
    expect(createOutcome.ok).toBe(true)
    expect(joinOutcome.ok).toBe(false)
    if (!joinOutcome.ok) expect(joinOutcome.reason).toBe("room_not_found")
    expect(rooms.get("APEX19")?.seats.map((s) => s.trainerId)).toEqual(["host"])
  })

  test("a join awaiting auth fails cleanly if the room disappears", async () => {
    const auth = gatedAuth()
    const rooms = createRoomRegistry({ authenticate: auth.authenticate })
    await rooms.create("APEX19", HOST)
    auth.pause()
    const pending = rooms.join("APEX19", GUEST)
    rooms.disconnect("APEX19", "host")
    auth.releaseAll()

    const outcome = await pending
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.reason).toBe("room_not_found")
    expect(rooms.get("APEX19")).toBeUndefined()
  })
})

describe("open-room cap", () => {
  test("creates at capacity are rejected as room_full without storing a room", async () => {
    const rooms = registry(1)
    await rooms.create("APEX19", HOST)

    const blocked = await rooms.create("APEX20", GUEST)
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) expect(blocked.reason).toBe("room_full")
    expect(rooms.get("APEX20")).toBeUndefined()
    expect(rooms.codes()).toEqual(["APEX19"])
  })

  test("joins to an existing room still work at capacity", async () => {
    const rooms = registry(1)
    await rooms.create("APEX19", HOST)

    const joined = await rooms.join("APEX19", GUEST)
    expect(joined.ok).toBe(true)
    expect(rooms.get("APEX19")?.seats).toHaveLength(2)
  })

  test("disconnecting the last seat frees a slot for a new room", async () => {
    const rooms = registry(1)
    await rooms.create("APEX19", HOST)
    expect((await rooms.create("APEX20", GUEST)).ok).toBe(false)

    rooms.disconnect("APEX19", "host")
    const reopened = await rooms.create("APEX20", GUEST)
    expect(reopened.ok).toBe(true)
    expect(rooms.codes()).toEqual(["APEX20"])
  })

  test("the default cap is 100 open rooms", async () => {
    const rooms = registry()
    for (let i = 0; i < 100; i++) {
      const created = await rooms.create(`ROOM${i}`, HOST)
      expect(created.ok).toBe(true)
    }
    const over = await rooms.create("ROOM100", HOST)
    expect(over.ok).toBe(false)
    if (!over.ok) expect(over.reason).toBe("room_full")
    expect(rooms.codes()).toHaveLength(100)
  })

  test("concurrent creates cannot overshoot the cap", async () => {
    const auth = gatedAuth()
    const rooms = createRoomRegistry({
      authenticate: auth.authenticate,
      maxRooms: 1,
    })
    auth.pause()
    const first = rooms.create("APEX19", HOST)
    const second = rooms.create("APEX20", GUEST)
    auth.releaseAll()

    const outcomes = await Promise.all([first, second])
    expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(1)
    expect(outcomes.filter((outcome) => !outcome.ok)).toHaveLength(1)
    expect(rooms.codes()).toHaveLength(1)
  })
})

describe("disconnect and teardown", () => {
  test("before both ready, a disconnect removes the seat but keeps the room", async () => {
    const rooms = registry()
    await rooms.create("APEX19", HOST)
    await rooms.join("APEX19", GUEST)

    const outcome = rooms.disconnect("APEX19", "guest")
    expect(outcome.ok).toBe(true)
    if (outcome.ok) {
      expect(outcome.forfeitWinner).toBeNull()
      expect(outcome.room?.seats.map((s) => s.trainerId)).toEqual(["host"])
    }
    expect(rooms.get("APEX19")?.code).toBe("APEX19")
  })

  test("the last seat leaving deletes the room and releases its code", async () => {
    const rooms = registry()
    await rooms.create("APEX19", HOST)

    const outcome = rooms.disconnect("APEX19", "host")
    expect(outcome.ok).toBe(true)
    if (outcome.ok) expect(outcome.room).toBeNull()
    expect(rooms.get("APEX19")).toBeUndefined()
    expect(rooms.codes()).toEqual([])

    const recreated = await rooms.create("APEX19", GUEST)
    expect(recreated.ok).toBe(true)
  })

  test("mid-match disconnect forfeits to the opponent and tears down", async () => {
    const rooms = registry()
    await rooms.create("APEX19", HOST)
    await rooms.join("APEX19", GUEST)
    rooms.ready("APEX19", "host")
    rooms.ready("APEX19", "guest")

    const outcome = rooms.disconnect("APEX19", "guest")
    expect(outcome.ok).toBe(true)
    if (outcome.ok) {
      expect(outcome.forfeitWinner).toBe(0)
      expect(outcome.room).toBeNull()
    }
    expect(rooms.get("APEX19")).toBeUndefined()
    expect(rooms.codes()).toEqual([])
  })

  test("disconnecting a non-seat or missing room is rejected without a forfeit", async () => {
    const rooms = registry()
    await rooms.create("APEX19", HOST)

    const stranger = rooms.disconnect("APEX19", "third")
    expect(stranger.ok).toBe(false)
    if (!stranger.ok) expect(stranger.reason).toBe("not_seated")

    const missing = rooms.disconnect("NOPE", "host")
    expect(missing.ok).toBe(false)
    if (!missing.ok) expect(missing.reason).toBe("room_not_found")
  })
})

describe("roster snapshotting", () => {
  test("rejects no_save and invalid_save before creating or joining a room", async () => {
    const loadFighter: RosterLoader = (trainerId, ctx) => {
      if (trainerId === "host")
        return { ok: false, code: LIVE_ERROR_CODES.noSave }
      if (trainerId === "guest") {
        return { ok: false, code: LIVE_ERROR_CODES.invalidSave }
      }
      const creature = { ...createCreature("fire_drake", 7), name: "Cinder" }
      return {
        ok: true,
        fighter: buildLiveFighter(
          creature,
          trainerId,
          liveFighterSeed(trainerId, creature.speciesId, ctx.code, ctx.seat),
        ),
      }
    }
    const rooms = createRoomRegistry({
      authenticate: (claim) =>
        claim.passphrase === GOOD && NAMES[claim.trainerId]
          ? { trainerId: claim.trainerId, name: NAMES[claim.trainerId] ?? "" }
          : undefined,
      maxRooms: 1,
      loadFighter,
    })

    const noSave = await rooms.create("APEX19", HOST)
    expect(noSave).toEqual({ ok: false, reason: LIVE_ERROR_CODES.noSave })
    expect(rooms.codes()).toEqual([])

    const opened = await rooms.create("APEX19", {
      trainerId: "third",
      passphrase: GOOD,
    })
    expect(opened.ok).toBe(true)

    const invalid = await rooms.join("APEX19", GUEST)
    expect(invalid).toEqual({ ok: false, reason: LIVE_ERROR_CODES.invalidSave })
    expect(rooms.get("APEX19")?.seats.map((s) => s.trainerId)).toEqual([
      "third",
    ])
  })

  test("snapshots fighters at seat claim in seat-index order so later roster changes cannot drift", async () => {
    let hostSpecies: "fire_drake" | "water_axolotl" = "fire_drake"
    const loadFighter: RosterLoader = (trainerId, ctx) => {
      const speciesId =
        trainerId === "host"
          ? hostSpecies
          : trainerId === "third"
            ? "plant_ox"
            : "water_axolotl"
      const creature = {
        ...createCreature(speciesId, 42),
        name: NAMES[trainerId] ?? trainerId,
      }
      return {
        ok: true,
        fighter: buildLiveFighter(
          creature,
          trainerId,
          liveFighterSeed(trainerId, creature.speciesId, ctx.code, ctx.seat),
        ),
      }
    }
    const rooms = createRoomRegistry({
      authenticate: (claim) =>
        claim.passphrase === GOOD && NAMES[claim.trainerId]
          ? { trainerId: claim.trainerId, name: NAMES[claim.trainerId] ?? "" }
          : undefined,
      loadFighter,
    })

    await rooms.create("APEX19", HOST)
    // Simulate a concurrent save push before the match starts.
    hostSpecies = "water_axolotl"
    await rooms.join("APEX19", GUEST)
    // Host leaves, freeing seat 0; third takes seat 0 after guest (seat 1).
    rooms.disconnect("APEX19", "host")
    await rooms.join("APEX19", { trainerId: "third", passphrase: GOOD })

    rooms.ready("APEX19", "guest")
    const started = rooms.ready("APEX19", "third")
    expect(started.ok).toBe(true)
    if (!started.ok || !started.start) return
    expect(started.start.fighters?.map((f) => f.cast.trainerId)).toEqual([
      "third",
      "guest",
    ])
    expect(started.start.fighters?.map((f) => f.cast.speciesId)).toEqual([
      "plant_ox",
      "water_axolotl",
    ])

    // Fresh room checks the host snapshot stays pinned to fire_drake.
    await rooms.create("APEX20", GUEST)
    hostSpecies = "fire_drake"
    await rooms.join("APEX20", HOST)
    hostSpecies = "water_axolotl"
    rooms.ready("APEX20", "guest")
    const started2 = rooms.ready("APEX20", "host")
    expect(started2.ok).toBe(true)
    if (!started2.ok || !started2.start) return
    expect(started2.start.fighters?.[1].cast.speciesId).toBe("fire_drake")
  })
})
