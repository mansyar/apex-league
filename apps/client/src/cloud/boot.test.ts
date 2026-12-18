/**
 * Corrupt-boot cloud isolation (FR-1, NFR-2, NFR-3, AC-1): the boot gate is
 * deterministic with injected storage, fetch and clock seams. A corrupt boot
 * must construct nothing, start nothing, pull nothing, adopt nothing, and
 * write nothing; a clean boot still takes the normal pull path.
 */
import { describe, expect, test } from "bun:test"
import {
  advanceDay,
  chooseStarter,
  createInitialState,
  createMemoryAdapter,
  type GameState,
  loadBoot,
  readRawSave,
  SAVE_KEY,
  SAVE_VERSION,
  type SaveAdapter,
  saveGame,
  serializeSave,
} from "@apex/sim"
import { createGameStore } from "../store"
import type { FetchLike } from "./api"
import { bootCloud, isCorruptBoot } from "./boot"
import { createCloudSave } from "./cloud-save"
import { writeCredentials } from "./credentials"

const TRAINER = { id: "trn_abc", name: "Ana", passphrase: "kestrel-42" }
const CORRUPT_RAW = '{"version":7,"state":{"day":3},"broken":'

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

function clock() {
  let at = 0
  let nextId = 1
  const timers = new Map<number, { due: number; fn: () => void }>()
  return {
    now: () => at,
    schedule: (fn: () => void, ms: number): number => {
      const id = nextId++
      timers.set(id, { due: at + ms, fn })
      return id
    },
    cancel: (handle: unknown): void => {
      timers.delete(handle as number)
    },
    advance(ms: number): void {
      at += ms
      for (const [id, timer] of [...timers]) {
        if (timer.due > at) continue
        timers.delete(id)
        timer.fn()
      }
    },
  }
}

interface Request {
  method: string
  url: string
  body: string
}

function fakeFetch(answer: (request: Request) => Promise<Response>): {
  fetch: FetchLike
  requests: Request[]
} {
  const requests: Request[] = []
  return {
    requests,
    fetch: async (url, init) => {
      const request: Request = {
        method: init?.method ?? "GET",
        url,
        body: String(init?.body ?? ""),
      }
      requests.push(request)
      return answer(request)
    },
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

/** Wrap an adapter so every set/remove is observable, byte for byte. */
function traced(storage: SaveAdapter): {
  adapter: SaveAdapter
  writes: string[]
} {
  const writes: string[] = []
  return {
    writes,
    adapter: {
      getItem: (key) => storage.getItem(key),
      setItem: (key, value) => {
        writes.push(`set:${key}`)
        storage.setItem(key, value)
      },
      removeItem: (key) => {
        writes.push(`remove:${key}`)
        storage.removeItem(key)
      },
    },
  }
}

describe("boot cloud gate", () => {
  test("recognises only a corrupt boot payload", () => {
    expect(isCorruptBoot({ corrupt: true })).toBe(true)
    expect(isCorruptBoot(null)).toBe(false)
    expect(isCorruptBoot({ state: stateOn(1), session: null })).toBe(false)
  })

  test("corrupt boot starts no cloud, pull, adoption, or save write", async () => {
    const base = createMemoryAdapter()
    base.setItem(SAVE_KEY, CORRUPT_RAW)
    writeCredentials(base, TRAINER)
    const { adapter, writes } = traced(base)
    const boot = loadBoot(adapter)
    expect(boot).toEqual({ corrupt: true })

    // If the gate leaked, this response would be a newer, adoptable save.
    const { fetch, requests } = fakeFetch(async () =>
      json(200, {
        payload: rawOf(stateOn(5), 500),
        savedAt: 500,
      }),
    )
    const clockRef = clock()
    let created = 0
    const cloud = bootCloud({
      boot,
      create: () => {
        created += 1
        return createCloudSave({
          origin: "https://api.example.test",
          local: adapter,
          now: clockRef.now,
          schedule: clockRef.schedule,
          cancel: clockRef.cancel,
          fetch,
          signal: () => undefined,
        })
      },
    })

    const adopted: number[] = []
    cloud?.sync.adoptWith((data) => adopted.push(data.state.day))
    const started = cloud?.sync.start()
    const store = createGameStore(
      createInitialState(),
      cloud?.adapter ?? adapter,
    )
    await started

    expect(cloud).toBeNull()
    expect(created).toBe(0)
    expect(requests).toEqual([])
    expect(adopted).toEqual([])
    expect(writes).toEqual([])
    expect(store.get().day).toBe(createInitialState().day)
    expect(readRawSave(adapter)).toBe(CORRUPT_RAW)
    expect(loadBoot(adapter)).toEqual({ corrupt: true })
  })

  test("a clean boot opens the gate and runs the normal pull", async () => {
    const base = createMemoryAdapter()
    saveGame(base, stateOn(1), 100, null)
    writeCredentials(base, TRAINER)
    const { adapter, writes } = traced(base)
    const boot = loadBoot(adapter)
    expect(isCorruptBoot(boot)).toBe(false)

    const { fetch, requests } = fakeFetch(async () =>
      json(200, {
        payload: rawOf(stateOn(3), 300),
        savedAt: 300,
      }),
    )
    const clockRef = clock()
    const cloud = bootCloud({
      boot,
      create: () =>
        createCloudSave({
          origin: "https://api.example.test",
          local: adapter,
          now: clockRef.now,
          schedule: clockRef.schedule,
          cancel: clockRef.cancel,
          fetch,
          signal: () => undefined,
        }),
    })
    expect(cloud).not.toBeNull()

    const adopted: number[] = []
    cloud?.sync.adoptWith((data) => adopted.push(data.state.day))
    await cloud?.sync.start()

    expect(requests).toHaveLength(1)
    expect(requests[0]?.method).toBe("GET")
    expect(requests[0]?.url).toContain("/save")
    expect(adopted).toEqual([3])
    expect(writes).toEqual([])
  })
})
