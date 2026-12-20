import { describe, expect, test } from "bun:test"
import {
  advanceDay,
  type CupSession,
  chooseStarter,
  createInitialState,
  createMemoryAdapter,
  type GameState,
  getSpecies,
  loadSave,
  readRawSave,
  SAVE_KEY,
  SAVE_VERSION,
  type SaveAdapter,
  type SaveData,
  saveGame,
  serializeSave,
} from "@apex/sim"
import { createCloudSave } from "./cloud/cloud-save"
import { readCredentials, writeCredentials } from "./cloud/credentials"
import { readPendingImport } from "./cloud/pending-import"
import { applySaveImport } from "./cloud/save-import"
import {
  importBlocked,
  importSummary,
  importSummaryRows,
  savedOnLabel,
  transferNotice,
} from "./save-transfer"

const save = (overrides: Partial<SaveData["state"]> = {}): SaveData =>
  ({
    version: 19,
    savedAt: 0,
    session: null,
    state: {
      day: 70,
      phase: "day",
      actionPoints: 3,
      creature: {
        speciesId: "water_axolotl",
        name: "Tide Axolotl",
        stage: "champion",
        element: "water",
        archetypeId: "axolotl",
        stats: { hp: 88, atk: 8, def: 10, spd: 8 },
        trained: { hp: 0, atk: 0, def: 0, spd: 0 },
        conditions: { hunger: 80, energy: 80, health: 100, mood: 60, bond: 10 },
        bondedToday: false,
        fedToday: false,
        traits: ["sturdy"],
        parents: [1],
        branch: "legacy",
      },
      settings: {
        reducedMotion: false,
        seenHints: [],
        arenaCamera: "cinematic",
        muted: false,
        musicVolume: 1,
        sfxVolume: 1,
      },
      cupsWon: 2,
      lastCupDay: 60,
      ladder: { tier: "bronze", subTier: 3, points: 0 },
      lineage: {
        generation: 2,
        hallOfFame: [],
        bossDefeats: [],
        legendTitles: 0,
      },
      ...overrides,
    },
  }) as unknown as SaveData

describe("importBlocked", () => {
  test("idle play may import", () => {
    expect(importBlocked(null)).toBe(false)
  })

  test("a live cup session blocks import", () => {
    expect(importBlocked({} as CupSession)).toBe(true)
  })
})

describe("transferNotice", () => {
  test("maps every refusal to calm coach copy", () => {
    expect(transferNotice("busy")).toContain("cup")
    expect(transferNotice("future-version")).toContain("newer version")
    expect(transferNotice("malformed")).toContain("isn't an Apex League save")
    expect(transferNotice("invalid")).toContain("nothing was changed")
  })
})

describe("importSummary", () => {
  test("names the day, partner, generation, and cups", () => {
    expect(importSummary(save())).toBe("Day 70 · Tide Axolotl · Gen 2 · 2 cups")
  })

  test("handles a save with no partner yet", () => {
    expect(importSummary(save({ creature: null, cupsWon: 0 }))).toBe(
      "Day 70 · no partner yet · Gen 2 · 0 cups",
    )
  })
})

describe("import confirmation facts", () => {
  test("reads the imported file's partner, generation, ladder and stamp", () => {
    const species = getSpecies("water_axolotl")?.displayName ?? "water_axolotl"
    const data = save({
      ladder: { tier: "bronze", subTier: "III", points: 0 },
    })
    data.savedAt = 1750000000000
    const iso = new Date(1750000000000).toISOString()
    const rows = importSummaryRows(data)
    expect(rows).toEqual([
      {
        label: "Imported partner",
        value: `Tide Axolotl · ${species}`,
      },
      { label: "Generation", value: "Gen 2 · 2 cups" },
      { label: "Ladder", value: "Bronze III · 0 pts" },
      {
        label: "Saved on",
        value: `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`,
      },
    ])
  })

  test("handles a save with no partner yet and an unknown stamp", () => {
    const rows = importSummaryRows(save({ creature: null, cupsWon: 0 }))
    expect(rows[0]).toEqual({
      label: "Imported partner",
      value: "No partner yet",
    })
    expect(rows[1]?.value).toBe("Gen 2 · 0 cups")
    expect(rows[3]?.value).toBe("Unknown")
  })

  test("formats a valid savedAt as a stable UTC minute", () => {
    const iso = new Date(1750000000000).toISOString()
    expect(savedOnLabel(1750000000000)).toBe(
      `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`,
    )
    expect(savedOnLabel(Number.NaN)).toBe("Unknown")
    expect(savedOnLabel(-1)).toBe("Unknown")
  })
})

const TRAINER = { id: "trn_abc", name: "Ana", passphrase: "kestrel-42" }

/** A real, valid ranch state at `day` for round-trip save tests. */
function stateOn(day: number): GameState {
  let state = chooseStarter(createInitialState(), "fire_drake", 42)
  while (state.day < day) state = advanceDay(state)
  return state
}

function rawOf(state: GameState, savedAt: number): string {
  return serializeSave({
    version: SAVE_VERSION,
    state,
    savedAt,
    session: null,
  })
}

/** An imported file with a historical stamp that the import must replace. */
function importedData(state: GameState): SaveData {
  return { version: SAVE_VERSION, state, savedAt: 5, session: null }
}

interface RecordedRequest {
  method: string
  url: string
  body: string
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

describe("import write-through and authority (FR-2, FR-3, AC-2, AC-3)", () => {
  test("stamps the injected clock and writes locally without a cloud", () => {
    const storage = createMemoryAdapter()
    saveGame(storage, stateOn(2), 100, null)
    const events: string[] = []
    const ok = applySaveImport(importedData(stateOn(7)), {
      storage,
      cloud: null,
      now: () => 4242,
      onImported: () => events.push("imported"),
      onFailed: () => events.push("failed"),
    })
    expect(ok).toBe(true)
    expect(events).toEqual(["imported"])
    const parsed = JSON.parse(readRawSave(storage) ?? "null") as SaveData
    expect(parsed.savedAt).toBe(4242)
    expect(parsed.state.day).toBe(7)
    expect(parsed.version).toBe(SAVE_VERSION)
    expect(readPendingImport(storage)).toBeNull()
  })

  test("a signed-in import writes through the cloud adapter and marks authority", () => {
    const storage = createMemoryAdapter()
    saveGame(storage, stateOn(2), 100, null)
    writeCredentials(storage, TRAINER)
    const writes: string[] = []
    const adapter: SaveAdapter = {
      getItem: (key) => storage.getItem(key),
      setItem: (key, value) => {
        writes.push(key)
        storage.setItem(key, value)
      },
      removeItem: (key) => storage.removeItem(key),
    }
    let imported = 0
    const ok = applySaveImport(importedData(stateOn(7)), {
      storage,
      cloud: { adapter },
      now: () => 4242,
      onImported: () => {
        imported += 1
      },
      onFailed: () => {},
    })
    expect(ok).toBe(true)
    expect(imported).toBe(1)
    expect(writes).toEqual([SAVE_KEY])
    const parsed = JSON.parse(readRawSave(storage) ?? "null") as SaveData
    expect(parsed.savedAt).toBe(4242)
    expect(parsed.state.day).toBe(7)
    expect(readPendingImport(storage)).toEqual({ savedAt: 4242 })
    expect(readCredentials(storage)).toEqual(TRAINER)
  })

  test("a failed cloud-adapter write preserves the prior save and reports it", () => {
    const storage = createMemoryAdapter()
    saveGame(storage, stateOn(2), 100, null)
    writeCredentials(storage, TRAINER)
    const before = readRawSave(storage)
    const failing: SaveAdapter = {
      getItem: (key) => storage.getItem(key),
      setItem: () => {
        throw new Error("quota")
      },
      removeItem: (key) => storage.removeItem(key),
    }
    const events: string[] = []
    const ok = applySaveImport(importedData(stateOn(7)), {
      storage,
      cloud: { adapter: failing },
      now: () => 4242,
      onImported: () => events.push("imported"),
      onFailed: () => events.push("failed"),
    })
    expect(ok).toBe(false)
    expect(events).toEqual(["failed"])
    expect(readRawSave(storage)).toBe(before)
    expect(readPendingImport(storage)).toBeNull()
  })

  test("a failed local write preserves the prior save and reports it", () => {
    const base = createMemoryAdapter()
    saveGame(base, stateOn(2), 100, null)
    const before = readRawSave(base)
    const failing: SaveAdapter = {
      getItem: (key) => base.getItem(key),
      setItem: () => {
        throw new Error("quota")
      },
      removeItem: (key) => base.removeItem(key),
    }
    const events: string[] = []
    const ok = applySaveImport(importedData(stateOn(7)), {
      storage: failing,
      cloud: null,
      now: () => 4242,
      onImported: () => events.push("imported"),
      onFailed: () => events.push("failed"),
    })
    expect(ok).toBe(false)
    expect(events).toEqual(["failed"])
    expect(readRawSave(base)).toBe(before)
    expect(readPendingImport(base)).toBeNull()
  })

  test("an imported ranch survives reload over a newer cloud copy and uploads above it", async () => {
    const storage = createMemoryAdapter()
    saveGame(storage, stateOn(2), 100, null)
    writeCredentials(storage, TRAINER)
    const live = createCloudSave({
      origin: "https://api.example.test",
      local: storage,
      now: () => 2000,
      schedule: () => 0,
      cancel: () => {},
      fetch: async () => json(404, { error: "save_not_found" }),
      signal: () => undefined,
    })
    expect(live).not.toBeNull()
    applySaveImport(importedData(stateOn(7)), {
      storage,
      cloud: live,
      now: () => 4242,
      onImported: () => {},
      onFailed: () => {},
    })
    expect(readPendingImport(storage)).toEqual({ savedAt: 4242 })
    expect(loadSave(storage)?.state.day).toBe(7)

    // Reload: a fresh cloud seam on the same storage with a newer cloud copy.
    const requests: RecordedRequest[] = []
    const reloaded = createCloudSave({
      origin: "https://api.example.test",
      local: storage,
      now: () => 5000,
      schedule: () => 0,
      cancel: () => {},
      fetch: async (url, init) => {
        const method = init?.method ?? "GET"
        const body = String(init?.body ?? "")
        requests.push({ method, url, body })
        if (method === "GET") {
          return json(200, {
            payload: rawOf(stateOn(4), 9000),
            savedAt: 9000,
          })
        }
        return json(200, { stored: true, winner: "incoming" })
      },
      signal: () => undefined,
    })
    const adopted: SaveData[] = []
    reloaded?.sync.adoptWith((data) => adopted.push(data))
    await reloaded?.sync.start()

    expect(adopted).toEqual([])
    const puts = requests.filter((request) => request.method === "PUT")
    expect(puts).toHaveLength(1)
    const pushed = JSON.parse(puts[0]?.body ?? "null") as {
      payload: string
      savedAt: number
    }
    expect(pushed.savedAt).toBe(9001)
    const uploaded = JSON.parse(pushed.payload) as SaveData
    expect(uploaded.savedAt).toBe(9001)
    expect(uploaded.state.day).toBe(7)
    expect(readPendingImport(storage)).toBeNull()
    expect(loadSave(storage)?.state.day).toBe(7)
  })

  test("without a cloud an imported ranch stays local and reloads", () => {
    const storage = createMemoryAdapter()
    saveGame(storage, stateOn(2), 100, null)
    // A local-only build has no cloud seam even if credentials linger.
    writeCredentials(storage, TRAINER)
    applySaveImport(importedData(stateOn(7)), {
      storage,
      cloud: null,
      now: () => 4242,
      onImported: () => {},
      onFailed: () => {},
    })
    expect(readPendingImport(storage)).toBeNull()
    expect(loadSave(storage)?.state.day).toBe(7)
    const parsed = JSON.parse(readRawSave(storage) ?? "null") as SaveData
    expect(parsed.savedAt).toBe(4242)
  })
})
