import { describe, expect, test } from "bun:test"
import {
  advanceDay,
  chooseStarter,
  clearSave,
  createInitialState,
  createMemoryAdapter,
  type GameState,
  loadBoot,
  readRawSave,
  SAVE_KEY,
  SAVE_VERSION,
  type SaveAdapter,
  serializeSave,
} from "@apex/sim"
import { bootCloud } from "./cloud/boot"
import { createCloudSave } from "./cloud/cloud-save"
import { writeCredentials } from "./cloud/credentials"
import { recoveryCopy, recoveryFileName } from "./recovery"
import { createGameStore } from "./store"

describe("recoveryCopy", () => {
  test("the offer explains download-then-start-over", () => {
    const copy = recoveryCopy("offer")
    expect(copy.title).toBe("That save wouldn't open")
    expect(copy.text).toContain("Download")
    expect(copy.confirm).toBe("Start over")
  })

  test("the confirm states the file will be cleared", () => {
    const copy = recoveryCopy("confirm")
    expect(copy.title).toContain("fresh ranch")
    expect(copy.text).toContain("cleared")
    expect(copy.confirm).toContain("Clear")
  })
})

describe("recoveryFileName", () => {
  test("is dated and stable", () => {
    expect(recoveryFileName(new Date(2026, 9, 18))).toBe(
      "apex-league-broken-save-2026-10-18.json",
    )
  })
})

const TRAINER = { id: "trn_abc", name: "Ana", passphrase: "kestrel-42" }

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

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

describe("corrupt-boot recovery and cloud boot (FR-1, NFR-2, AC-1)", () => {
  test("download keeps exact raw bytes, then reset + reload resumes cloud boot", async () => {
    const raw = '  {"version":8,\n"state":{"day":2},"broken": '
    const base = createMemoryAdapter()
    base.setItem(SAVE_KEY, raw)
    writeCredentials(base, TRAINER)
    const writes: string[] = []
    const adapter: SaveAdapter = {
      getItem: (key) => base.getItem(key),
      setItem: (key, value) => {
        writes.push(`set:${key}`)
        base.setItem(key, value)
      },
      removeItem: (key) => {
        writes.push(`remove:${key}`)
        base.removeItem(key)
      },
    }

    const firstBoot = loadBoot(adapter)
    expect(firstBoot).toEqual({ corrupt: true })
    const requests: { method: string; url: string }[] = []
    const serverRaw = rawOf(stateOn(4), 400)
    const fetch = async (url: string, init?: RequestInit) => {
      requests.push({ method: init?.method ?? "GET", url })
      return json(200, { payload: serverRaw, savedAt: 400 })
    }
    const cloudOn = () =>
      createCloudSave({
        origin: "https://api.example.test",
        local: adapter,
        now: () => 400,
        schedule: () => 0,
        cancel: () => {},
        fetch,
        signal: () => undefined,
      })

    // Corrupt boot: the gate yields no cloud at all, so no request can run.
    const adopted: number[] = []
    const blocked = bootCloud({ boot: firstBoot, create: cloudOn })
    blocked?.sync.adoptWith((data) => {
      adopted.push(data.state.day)
    })
    await blocked?.sync.start()
    expect(blocked).toBeNull()
    expect(requests).toEqual([])
    expect(adopted).toEqual([])
    expect(writes).toEqual([])

    // The recovery download still reads the exact untrimmed, broken bytes.
    expect(readRawSave(adapter)).toBe(raw)
    expect(new TextEncoder().encode(readRawSave(adapter) ?? "")).toEqual(
      new TextEncoder().encode(raw),
    )

    // Explicit Reset clears the save and reloads; nothing wrote before this.
    clearSave(adapter)
    expect(writes).toEqual([`remove:${SAVE_KEY}`])
    expect(readRawSave(adapter)).toBeNull()

    // Reload: boot is clean, so the cloud is constructed, pulls, adopts, and
    // the store writes the adopted copy through the cloud adapter.
    const reloaded = loadBoot(adapter)
    expect(reloaded).toBeNull()
    const cloud = bootCloud({ boot: reloaded, create: cloudOn })
    expect(cloud).not.toBeNull()
    const store = createGameStore(
      createInitialState(),
      cloud?.adapter ?? adapter,
      { now: () => 400 },
    )
    cloud?.sync.adoptWith((data) => {
      adopted.push(data.state.day)
      store.replaceState(data.state, data.session)
    })
    await cloud?.sync.start()

    expect(adopted).toEqual([4])
    expect(store.get().day).toBe(4)
    expect(requests).toHaveLength(1)
    expect(requests[0]?.method).toBe("GET")
    expect(requests[0]?.url).toContain("/save")
    expect(writes).toContain(`set:${SAVE_KEY}`)
    expect(readRawSave(adapter)).toBe(serverRaw)
  })
})
