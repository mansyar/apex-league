import type { Database } from "bun:sqlite"
import { describe, expect, test } from "bun:test"
import {
  ALL_SPECIES,
  type Creature,
  chooseStarter,
  createCreature,
  createInitialState,
  type GameState,
  LEGACY_BRANCH,
  type RetiredRecord,
  SAVE_VERSION,
  serializeSave,
} from "@apex/sim"
import { createApp } from "../app"
import { openDatabase } from "../db"
import { createTrainer } from "../identity/trainer"
import { pushSave, readSave } from "../saves/store"
import { MAX_CUP_WINS } from "./categories"
import { submitScore } from "./store"

/**
 * The leaderboard routes run in-process against the Elysia app, exactly like
 * the saves precedent: no ports, no network, `:memory:` databases. Two trainers
 * on one app double as two devices — what one submits, the other reads back
 * from the public board.
 */

function setup(): { db: Database; app: ReturnType<typeof createApp> } {
  const db = openDatabase(":memory:")
  return { db, app: createApp({ db }) }
}

type App = ReturnType<typeof createApp>

async function request(
  app: App,
  method: string,
  path: string,
  body?: unknown,
): Promise<Response> {
  const init: RequestInit = {
    method,
    headers: { "content-type": "application/json" },
  }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.handle(new Request(`http://localhost${path}`, init))
}

async function unlockedTrainer(
  app: App,
  name: string,
  passphrase: string,
): Promise<{ id: string }> {
  const created = (await (await request(app, "POST", "/trainers")).json()) as {
    id: string
  }
  await request(app, "PUT", `/trainers/${created.id}`, { name, passphrase })
  return { id: created.id }
}

function makeRetiredRecord(speciesId: string): RetiredRecord {
  const creature = createCreature(speciesId, 9)
  return {
    name: "Elder",
    speciesId,
    archetypeId: creature.archetypeId,
    element: creature.element,
    affinity: null,
    stats: creature.stats,
    trained: creature.trained,
    cupsWon: 1,
    generation: 0,
    retiredOnDay: 30,
    traits: [],
    parents: [],
    branch: LEGACY_BRANCH.id,
    giftEgg: false,
  }
}

function pushSaveForScores(
  db: Database,
  trainerId: string,
  target: {
    cups?: number
    ladder?: number
    ap?: number
    collection?: number
    creature?: Creature | null
    hallOfFame?: RetiredRecord[]
    stable?: Creature[]
  } = {},
  savedAt = 1000,
): string {
  const base = chooseStarter(createInitialState(), "fire_drake", 42)
  const wantCollection = target.collection
  const stable: Creature[] = target.stable ? [...target.stable] : []
  const hallOfFame: RetiredRecord[] = target.hallOfFame
    ? [...target.hallOfFame]
    : []

  const active = target.creature === undefined ? base.creature : target.creature

  if (wantCollection !== undefined && stable.length === 0) {
    const available = ALL_SPECIES.filter((species) => species.available)
    let remaining = wantCollection - (active ? 1 : 0) - hallOfFame.length
    for (const species of available) {
      if (remaining <= 0) break
      if (active && species.id === active.speciesId && active.stage === "baby")
        continue
      stable.push(createCreature(species.id, remaining + 1))
      remaining -= 1
    }
    for (const stage of ["juvenile", "champion"] as const) {
      for (const species of available) {
        if (remaining <= 0) break
        stable.push({
          ...createCreature(species.id, remaining + 100),
          stage,
          branch: null,
        })
        remaining -= 1
      }
    }
    if (remaining > 0) {
      throw new Error(
        `cannot build collection of ${wantCollection}: ${remaining} short`,
      )
    }
  }

  let nextActive = active
  if (target.ap !== undefined) {
    if (nextActive) {
      nextActive = { ...nextActive, trainingDays: target.ap }
    } else {
      const first = stable[0]
      if (first) stable[0] = { ...first, trainingDays: target.ap }
    }
  }

  const state: GameState = {
    ...base,
    cupsWon: target.cups ?? 0,
    ladder: { ...base.ladder, points: target.ladder ?? 0 },
    creature: nextActive,
    stable,
    lineage: {
      generation: hallOfFame.length,
      hallOfFame,
    },
  }
  const payload = serializeSave({
    version: SAVE_VERSION,
    state,
    savedAt,
    session: null,
  })
  pushSave(db, trainerId, { payload, savedAt })
  return payload
}

describe("leaderboard routes", () => {
  test("a submit lands on the board for a second device to read", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      await unlockedTrainer(app, "Grace", "second-secret")
      pushSaveForScores(db, ada.id, { cups: 3 })

      const submit = await request(app, "POST", `/trainers/${ada.id}/scores`, {
        passphrase: "first-secret",
        category: "cups",
        value: 3,
        name: "Ada",
      })
      expect(submit.status).toBe(200)
      expect(await submit.json()).toEqual({
        updated: true,
        entry: {
          category: "cups",
          value: 3,
          name: "Ada",
          updatedAt: expect.any(Number),
        },
      })

      const board = await request(app, "GET", "/leaderboard/cups")
      expect(board.status).toBe(200)
      expect(await board.json()).toEqual({
        category: "cups",
        total: 1,
        limit: 100,
        offset: 0,
        hasMore: false,
        entries: [
          {
            rank: 1,
            trainerId: ada.id,
            name: "Ada",
            value: 3,
          },
        ],
      })
    } finally {
      db.close()
    }
  })

  test("a lesser submit keeps the best but carries the newest name", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      pushSaveForScores(db, ada.id, { ladder: 15 })
      const submit = (value: number, name: string) =>
        request(app, "POST", `/trainers/${ada.id}/scores`, {
          passphrase: "first-secret",
          category: "ladder",
          value,
          name,
        })

      const first = (await (await submit(15, "Ada")).json()) as {
        updated: boolean
      }
      expect(first.updated).toBe(true)
      const kept = await submit(12, "Ada Lovelace")
      expect(kept.status).toBe(200)
      expect(await kept.json()).toEqual({
        updated: false,
        entry: {
          category: "ladder",
          value: 15,
          name: "Ada Lovelace",
          updatedAt: expect.any(Number),
        },
      })

      const board = (await (
        await request(app, "GET", "/leaderboard/ladder")
      ).json()) as {
        entries: {
          rank: number
          trainerId: string
          name: string
          value: number
        }[]
      }
      expect(board.entries).toEqual([
        { rank: 1, trainerId: ada.id, name: "Ada Lovelace", value: 15 },
      ])
    } finally {
      db.close()
    }
  })

  test("an implausible submit is rejected and the last valid entry stands", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      pushSaveForScores(db, ada.id, { cups: 3 })
      await request(app, "POST", `/trainers/${ada.id}/scores`, {
        passphrase: "first-secret",
        category: "cups",
        value: 3,
        name: "Ada",
      })

      for (const value of [-1, 1.5, MAX_CUP_WINS + 1, "many", null]) {
        const rejected = await request(
          app,
          "POST",
          `/trainers/${ada.id}/scores`,
          {
            passphrase: "first-secret",
            category: "cups",
            value,
            name: "Hacker",
          },
        )
        expect(rejected.status).toBe(400)
        expect(await rejected.json()).toEqual({
          error: "invalid_value",
          field: "value",
        })
      }

      const board = (await (
        await request(app, "GET", "/leaderboard/cups")
      ).json()) as { entries: { name: string; value: number }[] }
      expect(board.entries).toHaveLength(1)
      expect(board.entries[0]).toMatchObject({ name: "Ada", value: 3 })
    } finally {
      db.close()
    }
  })

  test("unknown categories are rejected on both routes", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const submit = await request(app, "POST", `/trainers/${ada.id}/scores`, {
        passphrase: "first-secret",
        category: "wins",
        value: 3,
        name: "Ada",
      })
      expect(submit.status).toBe(400)
      expect(await submit.json()).toEqual({
        error: "invalid_category",
        field: "category",
      })

      const board = await request(app, "GET", "/leaderboard/wins")
      expect(board.status).toBe(400)
      expect(await board.json()).toEqual({
        error: "invalid_category",
        field: "category",
      })
    } finally {
      db.close()
    }
  })

  test("an empty name is rejected", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const submit = await request(app, "POST", `/trainers/${ada.id}/scores`, {
        passphrase: "first-secret",
        category: "ap",
        value: 100,
        name: "   ",
      })
      expect(submit.status).toBe(400)
      expect(await submit.json()).toEqual({
        error: "invalid_name",
        field: "name",
      })
      const board = (await (
        await request(app, "GET", "/leaderboard/ap")
      ).json()) as { entries: unknown[] }
      expect(board.entries).toEqual([])
    } finally {
      db.close()
    }
  })

  test("submits authenticate like save pushes", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const payload = {
        category: "cups",
        value: 3,
        name: "Ada",
      }

      const wrong = await request(app, "POST", `/trainers/${ada.id}/scores`, {
        ...payload,
        passphrase: "wrong-secret",
      })
      expect(wrong.status).toBe(401)
      expect(await wrong.json()).toEqual({ error: "wrong_passphrase" })

      const missing = await request(app, "POST", `/trainers/${ada.id}/scores`, {
        ...payload,
        passphrase: "",
      })
      expect(missing.status).toBe(400)

      const unknown = await request(
        app,
        "POST",
        "/trainers/no-such-trainer/scores",
        { ...payload, passphrase: "whatever" },
      )
      expect(unknown.status).toBe(404)

      const board = (await (
        await request(app, "GET", "/leaderboard/cups")
      ).json()) as { entries: unknown[] }
      expect(board.entries).toEqual([])
    } finally {
      db.close()
    }
  })

  test("a trainer with no passphrase gets a 409, like saves", async () => {
    const { db, app } = setup()
    try {
      const created = (await (
        await request(app, "POST", "/trainers")
      ).json()) as { id: string }
      const submit = await request(
        app,
        "POST",
        `/trainers/${created.id}/scores`,
        {
          passphrase: "anything",
          category: "cups",
          value: 1,
          name: "Nameless",
        },
      )
      expect(submit.status).toBe(409)
      expect(await submit.json()).toEqual({ error: "passphrase_required" })
    } finally {
      db.close()
    }
  })

  test("the board needs no passphrase but pins the category", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const bea = await unlockedTrainer(app, "Bea", "second-secret")
      pushSaveForScores(db, ada.id, { collection: 4 })
      pushSaveForScores(db, bea.id, { collection: 4 })
      await request(app, "POST", `/trainers/${ada.id}/scores`, {
        passphrase: "first-secret",
        category: "collection",
        value: 4,
        name: "Ada",
      })
      await request(app, "POST", `/trainers/${bea.id}/scores`, {
        passphrase: "second-secret",
        category: "collection",
        value: 4,
        name: "Bea",
      })

      const board = await request(app, "GET", "/leaderboard/collection")
      expect(board.status).toBe(200)
      const body = (await board.json()) as {
        category: string
        entries: { rank: number; name: string; value: number }[]
      }
      expect(body.category).toBe("collection")
      expect(body.entries).toHaveLength(2)
      // Tied values share a rank in a deterministic order that repeats.
      expect(body.entries.map((entry) => entry.rank)).toEqual([1, 1])
      const again = (await (
        await request(app, "GET", "/leaderboard/collection")
      ).json()) as typeof body
      expect(again.entries).toEqual(body.entries)
    } finally {
      db.close()
    }
  })

  test("console stays silent: no trainer data in logs", async () => {
    const { db, app } = setup()
    const lines: string[] = []
    const original = console.log
    console.log = (...args: unknown[]) => {
      lines.push(args.map(String).join(" "))
    }
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      pushSaveForScores(db, ada.id, { cups: 3 })
      await request(app, "POST", `/trainers/${ada.id}/scores`, {
        passphrase: "first-secret",
        category: "cups",
        value: 3,
        name: "Ada",
      })
      await request(app, "GET", "/leaderboard/cups")
      expect(lines.join("\n")).not.toContain("Ada")
    } finally {
      console.log = original
      db.close()
    }
  })

  test("pages with metadata and keeps global ranks across page boundaries", async () => {
    const { db, app } = setup()
    try {
      const early = createTrainer(db).id
      const late = createTrainer(db).id
      const mid = createTrainer(db).id
      const low = createTrainer(db).id
      submitScore(db, early, "cups", 5, "Early", 1000)
      submitScore(db, late, "cups", 5, "Late", 2000)
      submitScore(db, mid, "cups", 3, "Mid", 1500)
      submitScore(db, low, "cups", 1, "Low", 500)

      const full = (await (
        await request(app, "GET", "/leaderboard/cups")
      ).json()) as {
        category: string
        total: number
        limit: number
        offset: number
        hasMore: boolean
        entries: { name: string; rank: number }[]
      }
      expect(full.total).toBe(4)
      expect(full.limit).toBe(100)
      expect(full.offset).toBe(0)
      expect(full.hasMore).toBe(false)
      expect(full.entries.map((entry) => [entry.name, entry.rank])).toEqual([
        ["Early", 1],
        ["Late", 1],
        ["Mid", 3],
        ["Low", 4],
      ])

      const first = (await (
        await request(app, "GET", "/leaderboard/cups?limit=1&offset=0")
      ).json()) as typeof full
      expect(first).toMatchObject({
        category: "cups",
        total: 4,
        limit: 1,
        offset: 0,
        hasMore: true,
      })
      expect(first.entries.map((entry) => [entry.name, entry.rank])).toEqual([
        ["Early", 1],
      ])

      const tied = (await (
        await request(app, "GET", "/leaderboard/cups?limit=1&offset=1")
      ).json()) as typeof full
      expect(tied.hasMore).toBe(true)
      expect(tied.entries.map((entry) => [entry.name, entry.rank])).toEqual([
        ["Late", 1],
      ])

      const tail = (await (
        await request(app, "GET", "/leaderboard/cups?limit=2&offset=2")
      ).json()) as typeof full
      expect(tail.hasMore).toBe(false)
      expect(tail.entries.map((entry) => [entry.name, entry.rank])).toEqual([
        ["Mid", 3],
        ["Low", 4],
      ])

      const beyond = (await (
        await request(app, "GET", "/leaderboard/cups?limit=10&offset=10")
      ).json()) as typeof full
      expect(beyond).toMatchObject({
        total: 4,
        limit: 10,
        offset: 10,
        hasMore: false,
        entries: [],
      })

      const max = await request(app, "GET", "/leaderboard/cups?limit=100")
      expect(max.status).toBe(200)
    } finally {
      db.close()
    }
  })

  test("invalid pagination returns 400 without touching the database", async () => {
    const { db, app } = setup()
    db.close()
    const cases: { query: string; error: string; field: string }[] = [
      { query: "limit=0", error: "invalid_limit", field: "limit" },
      { query: "limit=101", error: "invalid_limit", field: "limit" },
      { query: "limit=abc", error: "invalid_limit", field: "limit" },
      { query: "limit=", error: "invalid_limit", field: "limit" },
      { query: "limit=1.5", error: "invalid_limit", field: "limit" },
      { query: "offset=-1", error: "invalid_offset", field: "offset" },
      { query: "offset=1.5", error: "invalid_offset", field: "offset" },
      { query: "offset=abc", error: "invalid_offset", field: "offset" },
      { query: "offset=", error: "invalid_offset", field: "offset" },
      {
        query: "offset=999999999999999999999",
        error: "invalid_offset",
        field: "offset",
      },
    ]
    for (const item of cases) {
      const response = await request(
        app,
        "GET",
        `/leaderboard/cups?${item.query}`,
      )
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({
        error: item.error,
        field: item.field,
      })
    }
  })

  test("rejects submits with 409 no_save when trainer has no cloud save", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const res = await request(app, "POST", `/trainers/${ada.id}/scores`, {
        passphrase: "first-secret",
        category: "cups",
        value: 0,
        name: "Ada",
      })
      expect(res.status).toBe(409)
      expect(await res.json()).toEqual({ error: "no_save", field: "save" })

      const board = (await (
        await request(app, "GET", "/leaderboard/cups")
      ).json()) as { entries: unknown[] }
      expect(board.entries).toEqual([])
    } finally {
      db.close()
    }
  })

  test("rejects corrupt JSON, invalid state shape, and future SAVE_VERSION with 409 invalid_save", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const payloads = [
        "{not-json",
        JSON.stringify({
          version: SAVE_VERSION,
          savedAt: 1,
          session: null,
          state: { day: 0 },
        }),
        JSON.stringify({
          version: SAVE_VERSION + 1,
          savedAt: 1,
          session: null,
          state: createInitialState(),
        }),
      ]
      for (const [index, payload] of payloads.entries()) {
        pushSave(db, ada.id, { payload, savedAt: 100 + index })
        const res = await request(app, "POST", `/trainers/${ada.id}/scores`, {
          passphrase: "first-secret",
          category: "cups",
          value: 0,
          name: "Ada",
        })
        expect(res.status).toBe(409)
        expect(await res.json()).toEqual({
          error: "invalid_save",
          field: "save",
        })
      }

      const board = (await (
        await request(app, "GET", "/leaderboard/cups")
      ).json()) as { entries: unknown[] }
      expect(board.entries).toEqual([])
    } finally {
      db.close()
    }
  })

  test("rejects inflated claims with 400 score_mismatch and preserves last valid entry", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      pushSaveForScores(db, ada.id, { cups: 3 })

      const accepted = await request(
        app,
        "POST",
        `/trainers/${ada.id}/scores`,
        {
          passphrase: "first-secret",
          category: "cups",
          value: 3,
          name: "Ada",
        },
      )
      expect(accepted.status).toBe(200)

      const rejected = await request(
        app,
        "POST",
        `/trainers/${ada.id}/scores`,
        {
          passphrase: "first-secret",
          category: "cups",
          value: 4,
          name: "Cheater",
        },
      )
      expect(rejected.status).toBe(400)
      expect(await rejected.json()).toEqual({
        error: "score_mismatch",
        field: "value",
      })

      const board = (await (
        await request(app, "GET", "/leaderboard/cups")
      ).json()) as { entries: { name: string; value: number }[] }
      expect(board.entries).toHaveLength(1)
      expect(board.entries[0]).toMatchObject({ name: "Ada", value: 3 })
    } finally {
      db.close()
    }
  })

  test("accepts exact matches and rejects +1 across all four categories", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const expected = { cups: 2, ladder: 9, ap: 11, collection: 4 } as const
      pushSaveForScores(db, ada.id, expected)

      for (const [category, value] of Object.entries(expected)) {
        const ok = await request(app, "POST", `/trainers/${ada.id}/scores`, {
          passphrase: "first-secret",
          category,
          value,
          name: "Ada",
        })
        expect(ok.status).toBe(200)

        const over = await request(app, "POST", `/trainers/${ada.id}/scores`, {
          passphrase: "first-secret",
          category,
          value: value + 1,
          name: "Ada",
        })
        expect(over.status).toBe(400)
        expect(await over.json()).toEqual({
          error: "score_mismatch",
          field: "value",
        })
      }
    } finally {
      db.close()
    }
  })

  test("migrates older save version in memory without mutating the stored DB row", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const base = chooseStarter(createInitialState(), "water_axolotl", 99)
      if (!base.creature) throw new Error("expected starter creature")
      const legacyPayload = JSON.stringify({
        version: 25,
        savedAt: 500,
        session: null,
        state: {
          ...base,
          cupsWon: 4,
          ladder: { ...base.ladder, points: 12 },
          creature: {
            ...base.creature,
            stats: { ...base.creature.stats, hp: 40 },
            trained: { ...base.creature.trained, hp: 2 },
          },
        },
      })
      pushSave(db, ada.id, { payload: legacyPayload, savedAt: 500 })

      const cups = await request(app, "POST", `/trainers/${ada.id}/scores`, {
        passphrase: "first-secret",
        category: "cups",
        value: 4,
        name: "Ada",
      })
      expect(cups.status).toBe(200)

      const ladder = await request(app, "POST", `/trainers/${ada.id}/scores`, {
        passphrase: "first-secret",
        category: "ladder",
        value: 12,
        name: "Ada",
      })
      expect(ladder.status).toBe(200)

      // Stored payload stays byte-for-byte identical.
      expect(readSave(db, ada.id)?.payload).toBe(legacyPayload)
    } finally {
      db.close()
    }
  })

  test("verifies saves with creature: null using stable and Hall of Fame totals", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      pushSaveForScores(db, ada.id, {
        creature: null,
        cups: 2,
        ladder: 5,
        stable: [{ ...createCreature("plant_ox", 7), trainingDays: 6 }],
        hallOfFame: [makeRetiredRecord("water_axolotl")],
      })

      for (const [category, value] of [
        ["cups", 2],
        ["ladder", 5],
        ["ap", 6],
        ["collection", 2],
      ] as const) {
        const res = await request(app, "POST", `/trainers/${ada.id}/scores`, {
          passphrase: "first-secret",
          category,
          value,
          name: "Ada",
        })
        expect(res.status).toBe(200)
      }

      const over = await request(app, "POST", `/trainers/${ada.id}/scores`, {
        passphrase: "first-secret",
        category: "collection",
        value: 3,
        name: "Ada",
      })
      expect(over.status).toBe(400)
      expect(await over.json()).toEqual({
        error: "score_mismatch",
        field: "value",
      })
    } finally {
      db.close()
    }
  })

  test("pre-auth 400 validation runs without a save or passphrase check", async () => {
    const { db, app } = setup()
    try {
      const created = (await (
        await request(app, "POST", "/trainers")
      ).json()) as { id: string }

      const cases = [
        {
          id: created.id,
          body: { passphrase: "", category: "cups", value: 1, name: "Ada" },
          expected: { error: "invalid_passphrase", field: "passphrase" },
        },
        {
          id: created.id,
          body: { passphrase: "any", category: "nope", value: 1, name: "Ada" },
          expected: { error: "invalid_category", field: "category" },
        },
        {
          id: created.id,
          body: { passphrase: "any", category: "cups", value: -1, name: "Ada" },
          expected: { error: "invalid_value", field: "value" },
        },
        {
          id: "unknown-trainer",
          body: { passphrase: "any", category: "cups", value: 1, name: "   " },
          expected: { error: "invalid_name", field: "name" },
        },
      ]
      for (const item of cases) {
        const res = await request(
          app,
          "POST",
          `/trainers/${item.id}/scores`,
          item.body,
        )
        expect(res.status).toBe(400)
        expect(await res.json()).toEqual(item.expected)
      }
    } finally {
      db.close()
    }
  })
})
