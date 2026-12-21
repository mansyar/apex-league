import type { Database } from "bun:sqlite"
import { describe, expect, test } from "bun:test"
import { SIM_VERSION } from "@apex/sim"
import { createApp } from "../app"
import { openDatabase } from "../db"
import { createTrainer } from "../identity/trainer"
import { MAX_GHOST_BYTES } from "./caps"
import { validGhostBundle, validGhostPreview } from "./fixtures"
import { submitGhost } from "./store"

/**
 * The ghost routes run in-process against the Elysia app, exactly like the
 * leaderboard precedent: no ports, no network, `:memory:` databases. Two
 * trainers on one app double as two devices — what one uploads, the other
 * reads back from the public board and the public single download.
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

function upload(
  app: App,
  id: string,
  passphrase: string,
  ghost: unknown,
  name = "Ada",
) {
  return request(app, "PUT", `/trainers/${id}/ghost`, {
    passphrase,
    name,
    ghost,
  })
}

describe("ghost routes", () => {
  test("an upload lands for a second device to read from the board and the download", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      await unlockedTrainer(app, "Grace", "second-secret")
      const ghost = validGhostBundle()

      const put = await upload(app, ada.id, "first-secret", ghost)
      expect(put.status).toBe(200)
      expect(await put.json()).toEqual({
        stored: true,
        entry: {
          name: "Ada",
          payload: JSON.stringify(ghost),
          updatedAt: expect.any(Number),
        },
      })

      const compact = validGhostPreview()
      const stored = db
        .query("SELECT preview FROM ghost_bests WHERE trainer_id = ?")
        .get(ada.id) as { preview: string | null }
      expect(JSON.parse(stored.preview ?? "null")).toEqual(compact)

      const board = await request(app, "GET", "/ghosts")
      expect(board.status).toBe(200)
      const boardBody = (await board.json()) as {
        total: number
        limit: number
        offset: number
        hasMore: boolean
        entries: Record<string, unknown>[]
      }
      expect(boardBody).toEqual({
        total: 1,
        limit: 100,
        offset: 0,
        hasMore: false,
        entries: [
          {
            rank: 1,
            trainerId: ada.id,
            name: "Ada",
            updatedAt: expect.any(Number),
            ghost: compact,
          },
        ],
      })
      const entry = boardBody.entries[0]
      if (!entry) throw new Error("expected a ghost board entry")
      const preview = entry.ghost as { player: Record<string, unknown> }
      expect(entry).not.toHaveProperty("payload")
      expect(preview).not.toHaveProperty("rival")
      expect(preview).not.toHaveProperty("events")
      expect(preview.player).not.toHaveProperty("stats")

      const single = await request(app, "GET", `/trainers/${ada.id}/ghost`)
      expect(single.status).toBe(200)
      expect(await single.json()).toEqual({
        trainerId: ada.id,
        name: "Ada",
        updatedAt: expect.any(Number),
        ghost,
      })
    } finally {
      db.close()
    }
  })

  test("the latest upload replaces the stored ghost", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      await upload(app, ada.id, "first-secret", validGhostBundle())
      const next = { ...validGhostBundle(), day: 8 }
      await upload(app, ada.id, "first-secret", next, "Ada Lovelace")

      const single = (await (
        await request(app, "GET", `/trainers/${ada.id}/ghost`)
      ).json()) as { name: string; ghost: { day: number } }
      expect(single.name).toBe("Ada Lovelace")
      expect(single.ghost.day).toBe(8)
    } finally {
      db.close()
    }
  })

  test("a foreign bundle is rejected and the last valid ghost stands", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      await upload(app, ada.id, "first-secret", validGhostBundle())

      const foreign = [
        { ...validGhostBundle(), simVersion: -1 },
        { ...validGhostBundle(), events: [] },
        { ...validGhostBundle(), player: { name: "Nobody" } },
        { notAGhost: true },
        "ghost",
        null,
      ]
      for (const ghost of foreign) {
        const rejected = await upload(
          app,
          ada.id,
          "first-secret",
          ghost,
          "Hacker",
        )
        expect(rejected.status).toBe(400)
        expect(await rejected.json()).toEqual({
          error: "invalid_ghost",
          field: "ghost",
        })
      }

      const single = (await (
        await request(app, "GET", `/trainers/${ada.id}/ghost`)
      ).json()) as { name: string }
      expect(single.name).toBe("Ada")
    } finally {
      db.close()
    }
  })

  test("an oversized bundle is rejected with its cap and the best is kept", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      await upload(app, ada.id, "first-secret", validGhostBundle())
      const padded = {
        ...validGhostBundle(),
        events: [
          {
            tick: 1,
            kind: "impact",
            actor: "Ember Drake",
            hpAfter: {},
            line: "x".repeat(MAX_GHOST_BYTES),
          },
        ],
      }

      const rejected = await upload(app, ada.id, "first-secret", padded)
      expect(rejected.status).toBe(413)
      expect(await rejected.json()).toEqual({
        error: "ghost_too_large",
        field: "ghost",
        limitBytes: MAX_GHOST_BYTES,
      })

      const single = (await (
        await request(app, "GET", `/trainers/${ada.id}/ghost`)
      ).json()) as { name: string }
      expect(single.name).toBe("Ada")
    } finally {
      db.close()
    }
  })

  test("a forged current-version ghost is rejected by the replay and the stored best stands", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const original = validGhostBundle()
      await upload(app, ada.id, "first-secret", original, "Ada")

      const player = validGhostBundle().player as Record<string, unknown>
      const stats = player.stats as Record<string, unknown>
      const events = validGhostBundle().events as unknown[]
      const forged = [
        { ...validGhostBundle(), seed: 777 },
        { ...validGhostBundle(), winner: "Somebody Else" },
        { ...validGhostBundle(), events: [...events].reverse() },
        {
          ...validGhostBundle(),
          player: { ...player, kit: ["spark"] },
        },
        {
          ...validGhostBundle(),
          player: { ...player, stats: { ...stats, hp: 999 } },
        },
      ]
      for (const ghost of forged) {
        const rejected = await upload(
          app,
          ada.id,
          "first-secret",
          ghost,
          "Hacker",
        )
        expect(rejected.status).toBe(400)
        expect(await rejected.json()).toEqual({
          error: "invalid_ghost",
          field: "ghost",
        })
      }

      const single = (await (
        await request(app, "GET", `/trainers/${ada.id}/ghost`)
      ).json()) as { name: string; ghost: unknown }
      expect(single.name).toBe("Ada")
      expect(single.ghost).toEqual(original)
    } finally {
      db.close()
    }
  })

  test("a current-version replay that throws is invalid, not a 500", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const player = validGhostBundle().player as Record<string, unknown>
      const broken = {
        ...validGhostBundle(),
        player: { ...player, stats: {} },
      }
      const rejected = await upload(app, ada.id, "first-secret", broken)
      expect(rejected.status).toBe(400)
      expect(await rejected.json()).toEqual({
        error: "invalid_ghost",
        field: "ghost",
      })
      const board = (await (await request(app, "GET", "/ghosts")).json()) as {
        entries: unknown[]
      }
      expect(board.entries).toEqual([])
    } finally {
      db.close()
    }
  })

  test("passphrase auth runs before sim verification, after shape checks", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const forged = { ...validGhostBundle(), seed: 777 }

      const wrong = await upload(app, ada.id, "wrong-secret", forged)
      expect(wrong.status).toBe(401)
      expect(await wrong.json()).toEqual({ error: "wrong_passphrase" })

      const malformed = await upload(app, ada.id, "wrong-secret", {
        notAGhost: true,
      })
      expect(malformed.status).toBe(400)
      expect(await malformed.json()).toEqual({
        error: "invalid_ghost",
        field: "ghost",
      })

      const verified = await upload(app, ada.id, "first-secret", forged)
      expect(verified.status).toBe(400)
      expect(await verified.json()).toEqual({
        error: "invalid_ghost",
        field: "ghost",
      })

      const board = (await (await request(app, "GET", "/ghosts")).json()) as {
        entries: unknown[]
      }
      expect(board.entries).toEqual([])
    } finally {
      db.close()
    }
  })

  test("a future sim version is stored and listed: the reader skips the replay, not the entry", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const future = {
        ...validGhostBundle(),
        simVersion: SIM_VERSION + 1,
        seed: 999,
      }
      const put = await upload(app, ada.id, "first-secret", future)
      expect(put.status).toBe(200)

      const board = (await (await request(app, "GET", "/ghosts")).json()) as {
        entries: { ghost: { simVersion: number; seed: number } }[]
      }
      expect(board.entries).toHaveLength(1)
      expect(board.entries[0]?.ghost.simVersion).toBe(SIM_VERSION + 1)
      expect(board.entries[0]?.ghost.seed).toBe(999)

      const single = (await (
        await request(app, "GET", `/trainers/${ada.id}/ghost`)
      ).json()) as { ghost: { simVersion: number; seed: number } }
      expect(single.ghost.simVersion).toBe(SIM_VERSION + 1)
      expect(single.ghost.seed).toBe(999)
    } finally {
      db.close()
    }
  })

  test("an empty name is rejected", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const put = await upload(
        app,
        ada.id,
        "first-secret",
        validGhostBundle(),
        "   ",
      )
      expect(put.status).toBe(400)
      expect(await put.json()).toEqual({
        error: "invalid_name",
        field: "name",
      })
      const board = (await (await request(app, "GET", "/ghosts")).json()) as {
        entries: unknown[]
      }
      expect(board.entries).toEqual([])
    } finally {
      db.close()
    }
  })

  test("uploads authenticate like save pushes", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      const ghost = validGhostBundle()

      const wrong = await upload(app, ada.id, "wrong-secret", ghost)
      expect(wrong.status).toBe(401)
      expect(await wrong.json()).toEqual({ error: "wrong_passphrase" })

      const missing = await upload(app, ada.id, "", ghost)
      expect(missing.status).toBe(400)

      const unknown = await upload(app, "no-such-trainer", "whatever", ghost)
      expect(unknown.status).toBe(404)

      const board = (await (await request(app, "GET", "/ghosts")).json()) as {
        entries: unknown[]
      }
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
      const put = await upload(
        app,
        created.id,
        "anything",
        validGhostBundle(),
        "Nameless",
      )
      expect(put.status).toBe(409)
      expect(await put.json()).toEqual({
        error: "passphrase_required",
        field: "passphrase",
      })
    } finally {
      db.close()
    }
  })

  test("the board and the single download need no passphrase", async () => {
    const { db, app } = setup()
    try {
      const ada = await unlockedTrainer(app, "Ada", "first-secret")
      await upload(app, ada.id, "first-secret", validGhostBundle())

      const board = await request(app, "GET", "/ghosts")
      expect(board.status).toBe(200)
      const single = await request(app, "GET", `/trainers/${ada.id}/ghost`)
      expect(single.status).toBe(200)

      const missing = await request(
        app,
        "GET",
        "/trainers/no-such-trainer/ghost",
      )
      expect(missing.status).toBe(404)
      expect(await missing.json()).toEqual({ error: "ghost_not_found" })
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
      await upload(app, ada.id, "first-secret", validGhostBundle())
      await request(app, "GET", "/ghosts")
      expect(lines.join("\n")).not.toContain("Ada")
    } finally {
      console.log = original
      db.close()
    }
  })

  test("pages the compact ghost board with metadata and global ranks", async () => {
    const { db, app } = setup()
    try {
      const ids = [
        createTrainer(db).id,
        createTrainer(db).id,
        createTrainer(db).id,
      ] as const
      for (const [index, id] of ids.entries()) {
        submitGhost(
          db,
          id,
          JSON.stringify({ ...validGhostBundle(), seed: 100 + index }),
          `Trainer ${index}`,
          1000 + index,
        )
      }
      const newestFirst = [ids[2], ids[1], ids[0]] as const

      const full = (await (await request(app, "GET", "/ghosts")).json()) as {
        total: number
        limit: number
        offset: number
        hasMore: boolean
        entries: {
          rank: number
          trainerId: string
          name: string
          updatedAt: number
          ghost: Record<string, unknown>
        }[]
      }
      expect(full.total).toBe(3)
      expect(full.limit).toBe(100)
      expect(full.offset).toBe(0)
      expect(full.hasMore).toBe(false)
      expect(
        full.entries.map((entry) => [entry.trainerId, entry.rank]),
      ).toEqual([
        [newestFirst[0], 1],
        [newestFirst[1], 2],
        [newestFirst[2], 3],
      ])

      const middle = (await (
        await request(app, "GET", "/ghosts?limit=1&offset=1")
      ).json()) as typeof full
      expect(middle).toMatchObject({
        total: 3,
        limit: 1,
        offset: 1,
        hasMore: true,
      })
      expect(
        middle.entries.map((entry) => [entry.trainerId, entry.rank]),
      ).toEqual([[newestFirst[1], 2]])
      expect(middle.entries[0]?.ghost).toEqual(validGhostPreview(101))

      const tail = (await (
        await request(app, "GET", "/ghosts?limit=1&offset=2")
      ).json()) as typeof full
      expect(tail.hasMore).toBe(false)
      expect(
        tail.entries.map((entry) => [entry.trainerId, entry.rank]),
      ).toEqual([[newestFirst[2], 3]])

      const beyond = (await (
        await request(app, "GET", "/ghosts?limit=5&offset=5")
      ).json()) as typeof full
      expect(beyond).toMatchObject({
        total: 3,
        limit: 5,
        offset: 5,
        hasMore: false,
        entries: [],
      })
    } finally {
      db.close()
    }
  })

  test("the default ghost board returns the first hundred and reports the full total", async () => {
    const { db, app } = setup()
    try {
      for (let n = 0; n < 102; n += 1) {
        const id = createTrainer(db).id
        submitGhost(
          db,
          id,
          JSON.stringify({ ...validGhostBundle(), seed: n }),
          `Trainer ${n}`,
          1000 + n,
        )
      }
      const body = (await (await request(app, "GET", "/ghosts")).json()) as {
        total: number
        limit: number
        offset: number
        hasMore: boolean
        entries: { rank: number }[]
      }
      expect(body).toMatchObject({
        total: 102,
        limit: 100,
        offset: 0,
        hasMore: true,
      })
      expect(body.entries).toHaveLength(100)
      expect(body.entries[0]?.rank).toBe(1)
      expect(body.entries[99]?.rank).toBe(100)
    } finally {
      db.close()
    }
  })

  test("legacy rows with a null preview still list via the payload fallback", async () => {
    const { db, app } = setup()
    try {
      const id = createTrainer(db).id
      db.run(
        "INSERT INTO ghost_bests (trainer_id, payload, name, updated_at) VALUES (?, ?, ?, ?)",
        [id, JSON.stringify(validGhostBundle()), "Legacy", 500],
      )
      const body = (await (await request(app, "GET", "/ghosts")).json()) as {
        entries: { ghost: Record<string, unknown> }[]
      }
      expect(body.entries[0]?.ghost).toEqual(validGhostPreview())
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
      const response = await request(app, "GET", `/ghosts?${item.query}`)
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({
        error: item.error,
        field: item.field,
      })
    }
  })
})
