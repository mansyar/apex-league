/**
 * The sync coordinator (FR-4, FR-5, FR-7, FR-8, AC-4, AC-7, AC-8): boot
 * pulls once, adoption is guarded, the first sign-in uploads only when the
 * trainer has no cloud save, and a failure is a quiet status rather than an
 * error state. The api, clock and scheduler are all injected.
 */
import { describe, expect, test } from "bun:test"
import {
  advanceDay,
  chooseStarter,
  createInitialState,
  createMemoryAdapter,
  type GameState,
  SAVE_KEY,
  SAVE_VERSION,
  type SaveAdapter,
  type SaveData,
  saveGame,
  serializeSave,
} from "@apex/sim"
import type { CloudApi, SaveRecord, ScoreSubmission } from "./api"
import { readCredentials, TRAINER_KEY, writeCredentials } from "./credentials"
import { readPendingImport, writePendingImport } from "./pending-import"
import { type CloudStatus, createCloudSync } from "./sync"
import { createUploader } from "./sync-upload"

const TRAINER = { id: "trn_abc", name: "Ana", passphrase: "kestrel-42" }

/** A ranch that has lived a few days, so an adopted day is unmistakable. */
function stateOn(day: number): GameState {
  let state = chooseStarter(createInitialState(), "fire_drake", 42)
  while (state.day < day) state = advanceDay(state)
  return state
}

function saveOf(state: GameState, savedAt: number): SaveData {
  return { version: SAVE_VERSION, state, savedAt, session: null }
}

function rawOf(state: GameState, savedAt: number): string {
  return serializeSave(saveOf(state, savedAt))
}

/** A clock and the timers scheduled against it — no real waiting. */
function manualClock() {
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

interface PushCall {
  id: string
  payload: string
  savedAt: number
}

interface FakeApi extends CloudApi {
  calls: string[]
  pushes: PushCall[]
  submits: ScoreSubmission[]
}

/** The api as the sync sees it: scripted answers, recorded calls. */
function fakeApi(overrides: Partial<CloudApi> = {}): FakeApi {
  const calls: string[] = []
  const pushes: PushCall[] = []
  const submits: ScoreSubmission[] = []
  const api: FakeApi = {
    calls,
    pushes,
    submits,
    createTrainer: async () => {
      calls.push("createTrainer")
      return { ok: true, value: { id: "trn_new" } }
    },
    getTrainer: async (id) => {
      calls.push(`getTrainer:${id}`)
      return {
        ok: true,
        value: { id, name: "Ana", hasPassphrase: true },
      }
    },
    updateTrainer: async (id, body) => {
      calls.push(`updateTrainer:${id}:${JSON.stringify(body)}`)
      return {
        ok: true,
        value: { id, name: body.name ?? "", hasPassphrase: true },
      }
    },
    pull: async (id) => {
      calls.push(`pull:${id}`)
      return { ok: false, reason: "not-found", error: "save_not_found" }
    },
    push: async (id, _passphrase, payload, savedAt) => {
      calls.push(`push:${id}`)
      pushes.push({ id, payload, savedAt })
      return { ok: true, value: { stored: true, winner: "incoming" } }
    },
    submitScore: async (id, _passphrase, submission) => {
      calls.push(`submitScore:${id}:${submission.category}:${submission.value}`)
      submits.push(submission)
      return {
        ok: true,
        value: {
          updated: true,
          entry: { ...submission, updatedAt: 1 },
        },
      }
    },
    readBoard: async () => ({ ok: false, reason: "offline" }),
    submitGhost: async () => ({
      ok: true,
      value: {
        stored: true,
        entry: { name: "Ana", payload: "{}", updatedAt: 1 },
      },
    }),
    readGhost: async () => ({ ok: false, reason: "not-found" }),
    readGhosts: async () => ({ ok: false, reason: "offline" }),
  }
  return Object.assign(api, overrides)
}

function harness(options: {
  api: FakeApi
  local?: { state: GameState; savedAt: number } | null
  signedIn?: boolean
  pending?: number
}) {
  const storage: SaveAdapter = createMemoryAdapter()
  if (options.local) {
    saveGame(storage, options.local.state, options.local.savedAt, null)
  }
  if (options.signedIn) writeCredentials(storage, TRAINER)
  if (options.pending !== undefined) {
    writePendingImport(storage, { savedAt: options.pending })
  }
  const clock = manualClock()
  const adopted: SaveData[] = []
  const statuses: CloudStatus[] = []
  const sync = createCloudSync({
    api: options.api,
    storage,
    now: clock.now,
    schedule: clock.schedule,
    cancel: clock.cancel,
    debounceMs: 2000,
    capMs: 10_000,
  })
  sync.adoptWith((data) => {
    adopted.push(data)
  })
  sync.subscribe((status) => {
    statuses.push(status)
  })
  const last = () => statuses[statuses.length - 1]
  return { storage, clock, sync, adopted, statuses, last }
}

const cloudSave = (savedAt: number, day: number): SaveRecord => ({
  payload: rawOf(stateOn(day), savedAt),
  savedAt,
})

/** Let the api's promises drain: a push reports its status a tick later. */
async function settle(): Promise<void> {
  for (let hop = 0; hop < 5; hop++) await Promise.resolve()
}

describe("cloud sync — boot pull", () => {
  test("a newer cloud save is adopted at boot (AC-4)", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(200, 4) }),
    })
    const h = harness({
      api,
      local: { state: stateOn(1), savedAt: 100 },
      signedIn: true,
    })
    await h.sync.start()
    expect(h.adopted).toHaveLength(1)
    expect(h.adopted[0]?.state.day).toBe(4)
    expect(h.last()?.kind).toBe("synced")
  })

  test("an older cloud save never replaces the local one", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(200, 4) }),
    })
    const h = harness({
      api,
      local: { state: stateOn(6), savedAt: 300 },
      signedIn: true,
    })
    await h.sync.start()
    expect(h.adopted).toHaveLength(0)
    expect(api.pushes).toHaveLength(0)
  })

  test("a cloud save with no local save is adopted", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(200, 3) }),
    })
    const h = harness({ api, local: null, signedIn: true })
    await h.sync.start()
    expect(h.adopted[0]?.state.day).toBe(3)
  })

  test("a corrupt cloud payload is refused and the local save stands", async () => {
    const api = fakeApi({
      pull: async () => ({
        ok: true,
        value: { payload: "{oops", savedAt: 900 },
      }),
    })
    const h = harness({
      api,
      local: { state: stateOn(2), savedAt: 100 },
      signedIn: true,
    })
    await h.sync.start()
    expect(h.adopted).toHaveLength(0)
    expect(h.storage.getItem(SAVE_KEY)).toBe(rawOf(stateOn(2), 100))
  })

  test("a future-version cloud payload is refused, never downgraded", async () => {
    const future = JSON.stringify({
      version: SAVE_VERSION + 1,
      state: stateOn(9),
      savedAt: 900,
      session: null,
    })
    const api = fakeApi({
      pull: async () => ({
        ok: true,
        value: { payload: future, savedAt: 900 },
      }),
    })
    const h = harness({
      api,
      local: { state: stateOn(2), savedAt: 100 },
      signedIn: true,
    })
    await h.sync.start()
    expect(h.adopted).toHaveLength(0)
    expect(h.last()?.kind).toBe("ahead")
  })

  test("an unreachable api at boot is a quiet status, not a throw (AC-8)", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: false, reason: "offline" }),
    })
    const h = harness({ api, local: null, signedIn: true })
    await h.sync.start()
    expect(h.adopted).toHaveLength(0)
    expect(h.last()?.kind).toBe("offline")
  })

  test("signed out, boot makes no request at all", async () => {
    const api = fakeApi()
    const h = harness({ api, local: { state: stateOn(1), savedAt: 100 } })
    await h.sync.start()
    expect(api.calls).toEqual([])
    expect(h.last()?.kind).toBe("signed-out")
  })
})

describe("cloud sync — sign in and first upload (FR-7, AC-7)", () => {
  test("a trainer with no cloud save receives the local ranch", async () => {
    const api = fakeApi()
    const local = { state: stateOn(3), savedAt: 300 }
    const h = harness({ api, local })
    const result = await h.sync.signIn(TRAINER.id, TRAINER.passphrase)
    expect(result).toEqual({ ok: true })
    expect(api.pushes).toHaveLength(1)
    expect(api.pushes[0]?.payload).toBe(rawOf(local.state, local.savedAt))
    expect(api.pushes[0]?.savedAt).toBe(300)
    expect(readCredentials(h.storage)).toEqual(TRAINER)
    // The first upload reports the payload's own clock (F1): the wire's
    // `winner` is "incoming" | "stored", never a timestamp.
    expect(h.sync.status()).toEqual({ kind: "synced", at: 300 })
  })

  test("a trainer with no local save yet signs in settled, not stuck syncing", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: false, reason: "not-found" }),
    })
    const h = harness({ api, local: null })
    const result = await h.sync.signIn(TRAINER.id, TRAINER.passphrase)
    expect(result).toEqual({ ok: true })
    expect(api.pushes).toHaveLength(0)
    expect(readCredentials(h.storage)).toEqual(TRAINER)
    expect(h.sync.status()).toEqual({ kind: "synced", at: 0 })
  })

  test("a failed first upload keeps its failure status, never 'synced' (F1)", async () => {
    let attempts = 0
    const api = fakeApi({
      pull: async () => ({ ok: false, reason: "not-found" }),
      push: async () => {
        attempts += 1
        return { ok: false, reason: "offline" }
      },
    })
    const h = harness({ api, local: { state: stateOn(3), savedAt: 300 } })
    const result = await h.sync.signIn(TRAINER.id, TRAINER.passphrase)
    expect(result).toEqual({ ok: true })
    expect(attempts).toBe(1)
    expect(readCredentials(h.storage)).toEqual(TRAINER)
    expect(h.sync.status()).toEqual({ kind: "offline" })
  })

  test("an existing cloud save is never overwritten by signing in (AC-7)", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(200, 4) }),
    })
    const h = harness({ api, local: { state: stateOn(6), savedAt: 300 } })
    const result = await h.sync.signIn(TRAINER.id, TRAINER.passphrase)
    expect(result).toEqual({ ok: true })
    expect(api.pushes).toHaveLength(0)
    expect(h.adopted).toHaveLength(0)
    expect(readCredentials(h.storage)).toEqual(TRAINER)
  })

  test("an existing, newer cloud save is adopted on sign-in", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(900, 7) }),
    })
    const h = harness({ api, local: { state: stateOn(2), savedAt: 100 } })
    await h.sync.signIn(TRAINER.id, TRAINER.passphrase)
    expect(h.adopted[0]?.state.day).toBe(7)
  })

  test("a wrong passphrase is reported and changes nothing", async () => {
    const api = fakeApi({
      pull: async () => ({
        ok: false,
        reason: "unauthorized",
        error: "wrong_passphrase",
      }),
    })
    const h = harness({ api, local: { state: stateOn(2), savedAt: 100 } })
    const result = await h.sync.signIn(TRAINER.id, "not-the-one")
    expect(result).toEqual({ ok: false, reason: "wrong-passphrase" })
    expect(readCredentials(h.storage)).toBeNull()
    expect(h.storage.getItem(SAVE_KEY)).toBe(rawOf(stateOn(2), 100))
  })

  test("an unknown trainer id is reported as such", async () => {
    const api = fakeApi({
      getTrainer: async () => ({
        ok: false,
        reason: "not-found",
        error: "trainer_not_found",
      }),
    })
    const h = harness({ api })
    expect(await h.sync.signIn("trn_nope", "kestrel-42")).toEqual({
      ok: false,
      reason: "unknown-trainer",
    })
  })

  test("a trainer without a passphrase cannot be signed into yet", async () => {
    const api = fakeApi({
      getTrainer: async (id) => ({
        ok: true,
        value: { id, name: "", hasPassphrase: false },
      }),
    })
    const h = harness({ api })
    expect(await h.sync.signIn(TRAINER.id, "kestrel-42")).toEqual({
      ok: false,
      reason: "no-passphrase",
    })
  })

  test("an offline sign-in is quiet and keeps the player signed out", async () => {
    const api = fakeApi({
      getTrainer: async () => ({ ok: false, reason: "offline" }),
    })
    const h = harness({ api })
    expect(await h.sync.signIn(TRAINER.id, "kestrel-42")).toEqual({
      ok: false,
      reason: "offline",
    })
    expect(h.last()?.kind).toBe("offline")
  })

  test("creating a trainer names it, sets the passphrase and uploads the ranch", async () => {
    const api = fakeApi()
    const local = { state: stateOn(5), savedAt: 500 }
    const h = harness({ api, local })
    expect(await h.sync.createTrainer("Ana", "kestrel-42")).toEqual({
      ok: true,
    })
    expect(api.calls).toContain("createTrainer")
    expect(api.calls).toContain(
      'updateTrainer:trn_new:{"name":"Ana","passphrase":"kestrel-42"}',
    )
    expect(api.pushes[0]?.payload).toBe(rawOf(local.state, local.savedAt))
    expect(readCredentials(h.storage)).toEqual({
      id: "trn_new",
      name: "Ana",
      passphrase: "kestrel-42",
    })
  })

  test("a short passphrase is refused before any request", async () => {
    const api = fakeApi()
    const h = harness({ api })
    expect(await h.sync.createTrainer("Ana", "short")).toEqual({
      ok: false,
      reason: "invalid",
    })
    expect(api.calls).toEqual([])
  })

  test("credentials never enter the save (the save is exported and shared)", async () => {
    const api = fakeApi()
    const h = harness({ api, local: { state: stateOn(2), savedAt: 200 } })
    await h.sync.signIn(TRAINER.id, TRAINER.passphrase)
    const save = h.storage.getItem(SAVE_KEY) ?? ""
    expect(save).not.toContain(TRAINER.passphrase)
    expect(save).not.toContain(TRAINER.id)
    expect(h.storage.getItem(TRAINER_KEY)).toContain(TRAINER.passphrase)
  })
})

describe("cloud sync — push behind the autosave", () => {
  test("a local write while signed in is one push (AC-5)", async () => {
    const api = fakeApi()
    const h = harness({ api, signedIn: true })
    for (let write = 1; write <= 4; write++) {
      h.sync.noteLocalWrite(rawOf(stateOn(2), 100 + write))
      h.clock.advance(200)
    }
    expect(api.pushes).toHaveLength(0)
    h.clock.advance(2000)
    expect(api.pushes).toHaveLength(1)
    expect(api.pushes[0]?.savedAt).toBe(104)
    await settle()
    // The wire's `winner` is "incoming" | "stored": the synced stamp is the
    // pushed payload's own clock, not the receipt (F1).
    expect(h.last()).toEqual({ kind: "synced", at: 104 })
    expect(typeof (h.sync.status() as { at?: unknown }).at).toBe("number")
  })

  test("a result push submits the changed scores next to the save", async () => {
    const api = fakeApi()
    const h = harness({ api, signedIn: true })
    await h.sync.start()
    api.calls.length = 0
    h.sync.noteLocalWrite(rawOf({ ...stateOn(2), cupsWon: 1 }, 200))
    h.clock.advance(2500)
    await settle()
    expect(api.pushes).toHaveLength(1)
    const cups = api.submits.find((entry) => entry.category === "cups")
    expect(cups).toMatchObject({ value: 1, name: "Ana" })
    expect(h.last()).toEqual({ kind: "synced", at: 200 })
  })

  test("a failing score submit leaves the save push untouched", async () => {
    const api = fakeApi({
      submitScore: async () => ({ ok: false, reason: "offline" }),
    })
    const h = harness({ api, signedIn: true })
    await h.sync.start()
    h.sync.noteLocalWrite(rawOf({ ...stateOn(2), cupsWon: 1 }, 200))
    h.clock.advance(2500)
    await settle()
    expect(api.pushes).toHaveLength(1)
    const pushed = JSON.parse(api.pushes[0]?.payload ?? "null") as SaveData
    expect(pushed.state.cupsWon).toBe(1)
    expect(h.last()).toEqual({ kind: "synced", at: 200 })
  })

  test("a rejected score submit is quiet", async () => {
    const api = fakeApi({
      submitScore: async () => ({
        ok: false,
        reason: "rejected",
        error: "invalid_value",
      }),
    })
    const h = harness({ api, signedIn: true })
    await h.sync.start()
    h.sync.noteLocalWrite(rawOf(stateOn(2), 200))
    h.clock.advance(2500)
    await settle()
    expect(api.pushes).toHaveLength(1)
    expect(h.last()).toEqual({ kind: "synced", at: 200 })
    expect(h.adopted).toEqual([])
  })

  test("score submits wait until the save push resolves stored: true", async () => {
    let releasePush: (value: Awaited<ReturnType<CloudApi["push"]>>) => void =
      () => undefined
    const api = fakeApi({
      push: (id, _passphrase, payload, savedAt) => {
        api.calls.push(`push:${id}`)
        api.pushes.push({ id, payload, savedAt })
        return new Promise((resolve) => {
          releasePush = resolve
        })
      },
    })
    const h = harness({ api, signedIn: true })
    await h.sync.start()
    api.calls.length = 0
    h.sync.noteLocalWrite(rawOf({ ...stateOn(2), cupsWon: 1 }, 200))
    h.clock.advance(2500)
    await settle()
    expect(api.pushes).toHaveLength(1)
    expect(api.submits).toHaveLength(0)

    releasePush({ ok: true, value: { stored: true, winner: "incoming" } })
    await settle()
    expect(api.calls[0]).toBe("push:trn_abc")
    expect(
      api.calls.slice(1).every((call) => call.startsWith("submitScore:")),
    ).toBe(true)
    expect(
      api.submits.find((entry) => entry.category === "cups"),
    ).toMatchObject({ value: 1, name: "Ana" })
    expect(h.last()).toEqual({ kind: "synced", at: 200 })
  })

  test("a failed or offline save push emits no score submits", async () => {
    for (const failure of [
      { ok: false as const, reason: "offline" as const },
      {
        ok: false as const,
        reason: "rejected" as const,
        error: "payload_too_large",
      },
    ]) {
      const api = fakeApi({
        push: async (id, _passphrase, payload, savedAt) => {
          api.calls.push(`push:${id}`)
          api.pushes.push({ id, payload, savedAt })
          return failure
        },
      })
      const h = harness({ api, signedIn: true })
      await h.sync.start()
      api.calls.length = 0
      h.sync.noteLocalWrite(rawOf({ ...stateOn(2), cupsWon: 2 }, 200))
      h.clock.advance(2500)
      await settle()
      expect(api.pushes).toHaveLength(1)
      expect(api.submits).toHaveLength(0)
      expect(
        api.calls.filter((call) => call.startsWith("submitScore:")),
      ).toEqual([])
    }
  })

  test("a non-stored (ahead) save push emits no score submits", async () => {
    const api = fakeApi({
      push: async (id, _passphrase, payload, savedAt) => {
        api.calls.push(`push:${id}`)
        api.pushes.push({ id, payload, savedAt })
        return { ok: true, value: { stored: false, winner: "stored" } }
      },
    })
    const h = harness({ api, signedIn: true })
    await h.sync.start()
    api.calls.length = 0
    h.sync.noteLocalWrite(rawOf({ ...stateOn(2), cupsWon: 2 }, 200))
    h.clock.advance(2500)
    await settle()
    expect(api.pushes).toHaveLength(1)
    expect(api.submits).toHaveLength(0)
    expect(h.last()).toEqual({ kind: "ahead" })
  })

  test("a save push resolving after switching trainers emits no score submits", async () => {
    let releasePush: (value: Awaited<ReturnType<CloudApi["push"]>>) => void =
      () => undefined
    const api = fakeApi({
      push: (id, _passphrase, payload, savedAt) => {
        api.calls.push(`push:${id}`)
        api.pushes.push({ id, payload, savedAt })
        return new Promise((resolve) => {
          releasePush = resolve
        })
      },
    })
    const h = harness({ api, signedIn: true })
    await h.sync.start()
    h.sync.noteLocalWrite(rawOf({ ...stateOn(2), cupsWon: 2 }, 200))
    h.clock.advance(2500)
    await settle()
    expect(api.pushes).toHaveLength(1)

    h.sync.signOut()
    await h.sync.signIn("trn_other", "other-secret")
    releasePush({ ok: true, value: { stored: true, winner: "incoming" } })
    await settle()
    expect(api.submits).toHaveLength(0)
  })

  test("a superseded save push resolving stored: true emits no score submits", async () => {
    let pushCount = 0
    let releaseFirst: (value: Awaited<ReturnType<CloudApi["push"]>>) => void =
      () => undefined
    const api = fakeApi({
      push: (id, _passphrase, payload, savedAt) => {
        pushCount += 1
        api.calls.push(`push:${id}:${savedAt}`)
        api.pushes.push({ id, payload, savedAt })
        if (pushCount === 1) {
          return new Promise((resolve) => {
            releaseFirst = resolve
          })
        }
        return Promise.resolve({
          ok: true,
          value: { stored: true, winner: "incoming" },
        })
      },
    })
    const h = harness({ api, signedIn: true })
    await h.sync.start()
    h.sync.noteLocalWrite(rawOf({ ...stateOn(2), cupsWon: 1 }, 200))
    h.clock.advance(2500)
    await settle()
    expect(api.pushes).toHaveLength(1)
    expect(api.submits).toHaveLength(0)

    h.sync.noteLocalWrite(rawOf({ ...stateOn(2), cupsWon: 3 }, 201))
    h.clock.advance(2500)
    await settle()
    expect(api.pushes).toHaveLength(2)
    expect(
      api.submits.filter((entry) => entry.category === "cups"),
    ).toMatchObject([{ value: 3, name: "Ana" }])

    const submitsBefore = api.submits.length
    releaseFirst({ ok: true, value: { stored: true, winner: "incoming" } })
    await settle()
    expect(api.submits).toHaveLength(submitsBefore)
  })

  test("a local write while signed out makes no request", async () => {
    const api = fakeApi()
    const h = harness({ api })
    h.sync.noteLocalWrite(rawOf(stateOn(2), 100))
    h.clock.advance(10_000)
    expect(api.calls).toEqual([])
  })

  test("a failed push is offline, and the local save is untouched", async () => {
    const api = fakeApi({
      push: async () => ({ ok: false, reason: "offline" }),
    })
    const local = { state: stateOn(2), savedAt: 100 }
    const h = harness({ api, local, signedIn: true })
    h.sync.noteLocalWrite(rawOf(local.state, local.savedAt))
    h.clock.advance(2000)
    await settle()
    expect(h.last()?.kind).toBe("offline")
    expect(h.storage.getItem(SAVE_KEY)).toBe(rawOf(local.state, local.savedAt))
  })

  test("a cloud copy that is newer than the push is reported as ahead", async () => {
    const api = fakeApi({
      push: async () => ({
        ok: true,
        value: { stored: false, winner: "stored" },
      }),
    })
    const h = harness({ api, signedIn: true })
    h.sync.noteLocalWrite(rawOf(stateOn(2), 100))
    h.clock.advance(2000)
    await settle()
    expect(h.last()?.kind).toBe("ahead")
  })

  test("the adopted payload is not echoed straight back", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(900, 4) }),
    })
    const h = harness({ api, local: null, signedIn: true })
    await h.sync.start()
    expect(h.adopted).toHaveLength(1)
    // The store re-persists the adopted state (fresh savedAt) right after
    // adoption: that write must not become a push of the same content.
    h.sync.noteLocalWrite(rawOf(stateOn(4), 950))
    h.clock.advance(2000)
    expect(api.pushes).toHaveLength(0)
    h.sync.noteLocalWrite(rawOf(stateOn(5), 960))
    h.clock.advance(2000)
    expect(api.pushes).toHaveLength(1)
  })

  test("signing out forgets the trainer and keeps the ranch", async () => {
    const local = { state: stateOn(2), savedAt: 100 }
    const h = harness({ api: fakeApi(), local, signedIn: true })
    h.sync.signOut()
    expect(readCredentials(h.storage)).toBeNull()
    expect(h.storage.getItem(SAVE_KEY)).toBe(rawOf(local.state, local.savedAt))
    expect(h.last()?.kind).toBe("signed-out")
  })
})

describe("cloud sync — pending import authority (FR-3, AC-3)", () => {
  for (const cloudAt of [500, 1000, 9000]) {
    test(`a cloud stamp of ${cloudAt} never replaces a pending import`, async () => {
      const api = fakeApi({
        pull: async () => ({ ok: true, value: cloudSave(cloudAt, 4) }),
      })
      const local = { state: stateOn(9), savedAt: 1000 }
      const h = harness({ api, local, signedIn: true, pending: 1000 })
      await h.sync.start()
      expect(h.adopted).toHaveLength(0)
      expect(h.storage.getItem(SAVE_KEY)).toBe(
        rawOf(local.state, local.savedAt),
      )
      expect(api.pushes).toHaveLength(1)
      const ordering = Math.max(1000, cloudAt + 1)
      expect(api.pushes[0]?.savedAt).toBe(ordering)
      const pushed = JSON.parse(api.pushes[0]?.payload ?? "null") as SaveData
      expect(pushed.state.day).toBe(9)
      expect(pushed.savedAt).toBe(ordering)
      expect(readPendingImport(h.storage)).toBeNull()
      expect(h.last()).toEqual({ kind: "synced", at: ordering })
    })
  }

  test("a pending import's debounced push pulls and orders above the cloud stamp", async () => {
    let pulled = 0
    const api = fakeApi({
      pull: async () => {
        pulled += 1
        return { ok: true, value: cloudSave(5000, 4) }
      },
    })
    const local = { state: stateOn(9), savedAt: 1000 }
    const h = harness({ api, local, signedIn: true, pending: 1000 })
    h.sync.noteLocalWrite(rawOf(local.state, local.savedAt))
    h.clock.advance(2000)
    await settle()
    expect(pulled).toBe(1)
    expect(api.pushes).toHaveLength(1)
    expect(api.pushes[0]?.savedAt).toBe(5001)
    expect(h.adopted).toHaveLength(0)
    expect(readPendingImport(h.storage)).toBeNull()
    expect(h.last()).toEqual({ kind: "synced", at: 5001 })
  })

  test("an offline upload keeps authority and the local imported save", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(5000, 4) }),
      push: async () => ({ ok: false, reason: "offline" }),
    })
    const local = { state: stateOn(9), savedAt: 1000 }
    const h = harness({ api, local, signedIn: true, pending: 1000 })
    await h.sync.start()
    expect(h.adopted).toHaveLength(0)
    expect(readPendingImport(h.storage)).toEqual({ savedAt: 1000 })
    expect(h.storage.getItem(SAVE_KEY)).toBe(rawOf(local.state, local.savedAt))
    expect(h.last()?.kind).toBe("offline")
  })

  test("a rejected upload keeps authority and never adopts", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(5000, 4) }),
      push: async () => ({
        ok: false,
        reason: "rejected",
        error: "payload_too_large",
      }),
    })
    const local = { state: stateOn(9), savedAt: 1000 }
    const h = harness({ api, local, signedIn: true, pending: 1000 })
    await h.sync.start()
    expect(h.adopted).toHaveLength(0)
    expect(readPendingImport(h.storage)).toEqual({ savedAt: 1000 })
    expect(h.sync.status()).toEqual({ kind: "error" })
  })

  test("an offline boot pull keeps authority and never adopts", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: false, reason: "offline" }),
    })
    const local = { state: stateOn(9), savedAt: 1000 }
    const h = harness({ api, local, signedIn: true, pending: 1000 })
    await h.sync.start()
    expect(h.adopted).toHaveLength(0)
    expect(api.pushes).toHaveLength(0)
    expect(readPendingImport(h.storage)).toEqual({ savedAt: 1000 })
    expect(h.last()?.kind).toBe("offline")
  })

  test("a server that keeps its own copy leaves authority pending", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(5000, 4) }),
      push: async () => ({
        ok: true,
        value: { stored: false, winner: "stored" },
      }),
    })
    const local = { state: stateOn(9), savedAt: 1000 }
    const h = harness({ api, local, signedIn: true, pending: 1000 })
    await h.sync.start()
    expect(h.adopted).toHaveLength(0)
    expect(readPendingImport(h.storage)).toEqual({ savedAt: 1000 })
    expect(h.last()?.kind).toBe("ahead")
    expect(api.submits).toHaveLength(0)
  })

  test("a pending import submits scores after the bumped-savedAt push is accepted", async () => {
    const api = fakeApi({
      pull: async (id) => {
        api.calls.push(`pull:${id}`)
        return { ok: true, value: cloudSave(5000, 4) }
      },
    })
    const local = { state: { ...stateOn(9), cupsWon: 3 }, savedAt: 1000 }
    const h = harness({ api, local, signedIn: true, pending: 1000 })
    await h.sync.start()
    await settle()
    expect(api.pushes).toHaveLength(1)
    expect(api.pushes[0]?.savedAt).toBe(5001)
    const pushIndex = api.calls.indexOf("push:trn_abc")
    const firstScoreIndex = api.calls.findIndex((call) =>
      call.startsWith("submitScore:"),
    )
    expect(pushIndex).toBeGreaterThanOrEqual(0)
    expect(firstScoreIndex).toBeGreaterThan(pushIndex)
    expect(
      api.submits.find((entry) => entry.category === "cups"),
    ).toMatchObject({ value: 3, name: "Ana" })
    expect(h.last()).toEqual({ kind: "synced", at: 5001 })
  })

  test("a failed pull during pending-import push emits no score submits", async () => {
    const api = fakeApi({
      pull: async (id) => {
        api.calls.push(`pull:${id}`)
        return { ok: false, reason: "offline" }
      },
    })
    const local = { state: { ...stateOn(9), cupsWon: 3 }, savedAt: 1000 }
    const h = harness({ api, local, signedIn: true, pending: 1000 })
    h.sync.noteLocalWrite(rawOf(local.state, local.savedAt))
    h.clock.advance(2000)
    await settle()
    expect(api.pushes).toHaveLength(0)
    expect(api.submits).toHaveLength(0)
    expect(h.last()?.kind).toBe("offline")
  })

  test("onStored receives the accepted outbound payload with bumped savedAt", async () => {
    const stored: string[] = []
    const storage = createMemoryAdapter()
    const local = { state: { ...stateOn(9), cupsWon: 3 }, savedAt: 1000 }
    saveGame(storage, local.state, local.savedAt, null)
    writeCredentials(storage, TRAINER)
    writePendingImport(storage, { savedAt: 1000 })
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(5000, 4) }),
    })
    const uploader = createUploader({
      api,
      storage,
      credentials: () => TRAINER,
      setStatus: () => undefined,
      onStored: (outbound) => {
        stored.push(outbound)
      },
      afterUpload: () => undefined,
    })
    await uploader.uploadPending(5000)
    expect(stored).toHaveLength(1)
    expect(stored[0]).toBe(api.pushes[0]?.payload)
    const parsed = JSON.parse(stored[0] ?? "null") as SaveData
    expect(parsed.savedAt).toBe(5001)
    expect(parsed.state.cupsWon).toBe(3)
  })

  test("signing in never adopts over a pending import and uploads above the cloud stamp", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(5000, 4) }),
    })
    const local = { state: stateOn(9), savedAt: 1000 }
    const h = harness({ api, local, pending: 1000 })
    const result = await h.sync.signIn(TRAINER.id, TRAINER.passphrase)
    expect(result).toEqual({ ok: true })
    expect(h.adopted).toHaveLength(0)
    expect(api.pushes).toHaveLength(1)
    expect(api.pushes[0]?.savedAt).toBe(5001)
    expect(readPendingImport(h.storage)).toBeNull()
  })

  test("signing out clears pending import authority", () => {
    const local = { state: stateOn(9), savedAt: 1000 }
    const h = harness({
      api: fakeApi(),
      local,
      signedIn: true,
      pending: 1000,
    })
    h.sync.signOut()
    expect(readPendingImport(h.storage)).toBeNull()
    expect(h.storage.getItem(SAVE_KEY)).toBe(rawOf(local.state, local.savedAt))
    expect(h.last()?.kind).toBe("signed-out")
  })

  test("without authority a newer cloud copy is still adopted (FR-6)", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(9000, 4) }),
    })
    const h = harness({
      api,
      local: { state: stateOn(1), savedAt: 100 },
      signedIn: true,
    })
    await h.sync.start()
    expect(h.adopted).toHaveLength(1)
    expect(h.adopted[0]?.state.day).toBe(4)
    expect(readPendingImport(h.storage)).toBeNull()
    expect(h.last()?.kind).toBe("synced")
  })

  test("an orphaned pending marker with no local save is cleared so the cloud copy is adopted (F5)", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(900, 4) }),
    })
    const h = harness({ api, local: null, signedIn: true, pending: 1000 })
    await h.sync.start()
    expect(readPendingImport(h.storage)).toBeNull()
    expect(h.adopted).toHaveLength(1)
    expect(h.adopted[0]?.state.day).toBe(4)
    expect(h.last()).toEqual({ kind: "synced", at: 900 })
  })

  test("sign-in clears an orphaned pending marker before adopting the cloud copy (F5)", async () => {
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(900, 4) }),
    })
    const h = harness({ api, local: null, pending: 1000 })
    const result = await h.sync.signIn(TRAINER.id, TRAINER.passphrase)
    expect(result).toEqual({ ok: true })
    expect(readPendingImport(h.storage)).toBeNull()
    expect(h.adopted).toHaveLength(1)
    expect(h.adopted[0]?.state.day).toBe(4)
  })
})

describe("cloud sync — compatibility regressions (FR-6)", () => {
  test("an ordinary local write pushes directly without a pending authority pull", async () => {
    const api = fakeApi()
    const local = { state: stateOn(2), savedAt: 100 }
    const h = harness({ api, local, signedIn: true })
    const fresh = rawOf(stateOn(3), 200)
    h.sync.noteLocalWrite(fresh)
    h.clock.advance(2000)
    await settle()
    expect(api.calls.filter((call) => call.startsWith("pull:"))).toEqual([])
    expect(api.calls.filter((call) => call.startsWith("push:"))).toEqual([
      "push:trn_abc",
    ])
    expect(api.pushes).toHaveLength(1)
    expect(api.pushes[0]?.payload).toBe(fresh)
    expect(h.adopted).toHaveLength(0)
    expect(h.sync.status()).toEqual({ kind: "synced", at: 200 })
    expect(readPendingImport(h.storage)).toBeNull()
  })

  test("a signed-out ranch stays local and makes no request", async () => {
    const api = fakeApi()
    const local = { state: stateOn(2), savedAt: 100 }
    const h = harness({ api, local })
    await h.sync.start()
    h.sync.noteLocalWrite(rawOf(stateOn(3), 200))
    h.clock.advance(10_000)
    await settle()
    expect(api.calls).toEqual([])
    expect(h.adopted).toHaveLength(0)
    expect(h.sync.status()).toEqual({ kind: "signed-out" })
    expect(h.storage.getItem(SAVE_KEY)).toBe(rawOf(local.state, local.savedAt))
  })
})

describe("cloud sync — error status and retry (FR-4, FR-5)", () => {
  test("a refused boot pull is the distinct error status and keeps the ranch", async () => {
    for (const reason of ["conflict", "rejected"] as const) {
      const api = fakeApi({
        pull: async () => ({ ok: false, reason, error: "request_failed" }),
      })
      const local = { state: stateOn(2), savedAt: 100 }
      const h = harness({ api, local, signedIn: true })
      await h.sync.start()
      expect(h.adopted).toHaveLength(0)
      expect(h.sync.status()).toEqual({ kind: "error" })
      expect(h.storage.getItem(SAVE_KEY)).toBe(
        rawOf(local.state, local.savedAt),
      )
    }
  })

  test("retry resends a failed local push and returns to error on repeat failure", async () => {
    let failing = true
    const api = fakeApi({
      push: async (id, _passphrase, payload, savedAt) => {
        api.pushes.push({ id, payload, savedAt })
        if (failing) return { ok: false, reason: "rejected" }
        return { ok: true, value: { stored: true, winner: "incoming" } }
      },
    })
    const local = { state: stateOn(2), savedAt: 100 }
    const h = harness({ api, local, signedIn: true })
    h.sync.noteLocalWrite(rawOf(local.state, local.savedAt))
    h.clock.advance(2000)
    await settle()
    expect(h.sync.status()).toEqual({ kind: "error" })
    expect(h.storage.getItem(SAVE_KEY)).toBe(rawOf(local.state, local.savedAt))

    await h.sync.retry()
    expect(api.pushes).toHaveLength(2)
    expect(h.sync.status()).toEqual({ kind: "error" })
    expect(h.storage.getItem(SAVE_KEY)).toBe(rawOf(local.state, local.savedAt))

    failing = false
    const before = h.statuses.length
    await h.sync.retry()
    expect(api.pushes).toHaveLength(3)
    expect(h.statuses.slice(before).map((status) => status.kind)).toContain(
      "syncing",
    )
    expect(h.sync.status()).toEqual({ kind: "synced", at: 100 })
    expect(h.storage.getItem(SAVE_KEY)).toBe(rawOf(local.state, local.savedAt))
  })

  test("concurrent retries share one in-flight attempt", async () => {
    let pulls = 0
    let release: (value: Awaited<ReturnType<CloudApi["pull"]>>) => void = () =>
      undefined
    const api = fakeApi({
      pull: () => {
        pulls += 1
        if (pulls === 1)
          return Promise.resolve({ ok: false, reason: "rejected" })
        return new Promise((resolve) => {
          release = resolve
        })
      },
    })
    const h = harness({
      api,
      local: { state: stateOn(2), savedAt: 100 },
      signedIn: true,
    })
    await h.sync.start()
    expect(h.sync.status()).toEqual({ kind: "error" })
    const first = h.sync.retry()
    const second = h.sync.retry()
    expect(second).toBe(first)
    expect(pulls).toBe(2)
    expect(h.sync.status()).toEqual({ kind: "syncing" })
    release({ ok: false, reason: "offline" })
    await first
    expect(h.sync.status()).toEqual({ kind: "offline" })
    expect(pulls).toBe(2)
  })

  test("retry uploads a waiting local change before pulling the cloud", async () => {
    let pulls = 0
    const api = fakeApi({
      pull: async () => {
        pulls += 1
        return { ok: false, reason: "rejected" }
      },
    })
    const local = { state: stateOn(2), savedAt: 100 }
    const h = harness({ api, local, signedIn: true })
    await h.sync.start()
    expect(h.sync.status()).toEqual({ kind: "error" })
    const fresh = rawOf(stateOn(3), 200)
    h.sync.noteLocalWrite(fresh)
    await h.sync.retry()
    expect(pulls).toBe(1)
    expect(api.pushes).toHaveLength(1)
    expect(api.pushes[0]?.payload).toBe(fresh)
    expect(api.pushes[0]?.savedAt).toBe(200)
    expect(h.sync.status()).toEqual({ kind: "synced", at: 200 })
  })

  test("retry with no local work repeats the boot pull and adopts a newer cloud copy", async () => {
    let pulls = 0
    const api = fakeApi({
      pull: async () => {
        pulls += 1
        if (pulls === 1) return { ok: false, reason: "rejected" }
        return { ok: true, value: cloudSave(900, 7) }
      },
    })
    const h = harness({
      api,
      local: { state: stateOn(2), savedAt: 100 },
      signedIn: true,
    })
    await h.sync.start()
    expect(h.sync.status()).toEqual({ kind: "error" })
    await h.sync.retry()
    expect(pulls).toBe(2)
    expect(h.adopted[0]?.state.day).toBe(7)
    expect(h.sync.status()).toEqual({ kind: "synced", at: 900 })
  })

  test("retry prioritizes a pending import above the cloud stamp", async () => {
    let allowPush = false
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(5000, 4) }),
      push: async (id, _passphrase, payload, savedAt) => {
        api.pushes.push({ id, payload, savedAt })
        if (!allowPush) return { ok: false, reason: "rejected" }
        return { ok: true, value: { stored: true, winner: "incoming" } }
      },
    })
    const local = { state: stateOn(9), savedAt: 1000 }
    const h = harness({ api, local, signedIn: true, pending: 1000 })
    await h.sync.start()
    expect(h.sync.status()).toEqual({ kind: "error" })
    expect(h.adopted).toHaveLength(0)
    allowPush = true
    await h.sync.retry()
    expect(h.adopted).toHaveLength(0)
    expect(api.pushes[1]?.savedAt).toBe(5001)
    expect(readPendingImport(h.storage)).toBeNull()
    expect(h.sync.status()).toEqual({ kind: "synced", at: 5001 })
  })

  test("retry re-uploads after a failed first sign-in upload (F1)", async () => {
    let attempts = 0
    const api = fakeApi({
      push: async (id, _passphrase, payload, savedAt) => {
        attempts += 1
        api.pushes.push({ id, payload, savedAt })
        if (attempts === 1) return { ok: false, reason: "rejected" }
        return { ok: true, value: { stored: true, winner: "incoming" } }
      },
    })
    const local = { state: stateOn(3), savedAt: 300 }
    const h = harness({ api, local })
    expect(await h.sync.signIn(TRAINER.id, TRAINER.passphrase)).toEqual({
      ok: true,
    })
    expect(attempts).toBe(1)
    expect(h.sync.status()).toEqual({ kind: "error" })
    await h.sync.retry()
    expect(attempts).toBe(2)
    expect(api.pushes[1]?.payload).toBe(rawOf(local.state, local.savedAt))
    expect(api.pushes[1]?.savedAt).toBe(300)
    expect(h.sync.status()).toEqual({ kind: "synced", at: 300 })
  })

  test("retry re-uploads after a failed create-trainer upload (F1)", async () => {
    let attempts = 0
    const api = fakeApi({
      push: async (id, _passphrase, payload, savedAt) => {
        attempts += 1
        api.pushes.push({ id, payload, savedAt })
        if (attempts === 1) return { ok: false, reason: "offline" }
        return { ok: true, value: { stored: true, winner: "incoming" } }
      },
    })
    const local = { state: stateOn(5), savedAt: 500 }
    const h = harness({ api, local })
    expect(await h.sync.createTrainer("Ana", "kestrel-42")).toEqual({
      ok: true,
    })
    expect(attempts).toBe(1)
    expect(h.sync.status()).toEqual({ kind: "offline" })
    await h.sync.retry()
    expect(attempts).toBe(2)
    expect(api.pushes[1]?.id).toBe("trn_new")
    expect(api.pushes[1]?.payload).toBe(rawOf(local.state, local.savedAt))
    expect(h.sync.status()).toEqual({ kind: "synced", at: 500 })
  })

  test("pending-import retry drains queued work so no unraised push follows (F3)", async () => {
    let allowPush = false
    const api = fakeApi({
      pull: async () => ({ ok: true, value: cloudSave(5000, 4) }),
      push: async (id, _passphrase, payload, savedAt) => {
        api.pushes.push({ id, payload, savedAt })
        if (!allowPush) return { ok: false, reason: "rejected" }
        return { ok: true, value: { stored: true, winner: "incoming" } }
      },
    })
    const local = { state: stateOn(9), savedAt: 1000 }
    const h = harness({ api, local, signedIn: true, pending: 1000 })
    await h.sync.start()
    expect(h.sync.status()).toEqual({ kind: "error" })
    h.sync.noteLocalWrite(rawOf(stateOn(10), 1500))
    h.clock.advance(500)
    allowPush = true
    await h.sync.retry()
    expect(api.pushes).toHaveLength(2)
    expect(api.pushes[1]?.savedAt).toBe(5001)
    expect(readPendingImport(h.storage)).toBeNull()
    expect(h.sync.status()).toEqual({ kind: "synced", at: 5001 })
    h.clock.advance(20_000)
    expect(api.pushes).toHaveLength(2)
  })

  test("an older in-flight retry cannot clobber a newer payload or regress status (F3)", async () => {
    let call = 0
    let releaseRetry: (value: Awaited<ReturnType<CloudApi["push"]>>) => void =
      () => undefined
    const api = fakeApi({
      push: (id, _passphrase, payload, savedAt) => {
        call += 1
        api.pushes.push({ id, payload, savedAt })
        if (call === 1)
          return Promise.resolve({
            ok: false as const,
            reason: "rejected" as const,
          })
        if (call === 2)
          return new Promise<Awaited<ReturnType<CloudApi["push"]>>>(
            (resolve) => {
              releaseRetry = resolve
            },
          )
        return Promise.resolve({
          ok: true as const,
          value: { stored: true, winner: "incoming" as const },
        })
      },
    })
    const local = { state: stateOn(2), savedAt: 100 }
    const h = harness({ api, local, signedIn: true })
    h.sync.noteLocalWrite(rawOf(local.state, local.savedAt))
    h.clock.advance(2000)
    await settle()
    expect(h.sync.status()).toEqual({ kind: "error" })
    expect(api.pushes).toHaveLength(1)

    const pendingRetry = h.sync.retry()
    await settle()
    const newer = rawOf(stateOn(3), 200)
    h.sync.noteLocalWrite(newer)
    h.clock.advance(2000)
    await settle()
    expect(h.sync.status()).toEqual({ kind: "synced", at: 200 })

    releaseRetry({ ok: false, reason: "rejected" })
    await pendingRetry
    expect(api.pushes).toHaveLength(3)
    expect(h.sync.status()).toEqual({ kind: "synced", at: 200 })

    const pullsBefore = api.calls.filter((c) => c.startsWith("pull:")).length
    await h.sync.retry()
    expect(api.pushes).toHaveLength(3)
    expect(api.calls.filter((c) => c.startsWith("pull:"))).toHaveLength(
      pullsBefore + 1,
    )
  })

  test("a queued write from trainer A never pushes as trainer B after sign-out (F4)", async () => {
    const api = fakeApi()
    const local = { state: stateOn(2), savedAt: 100 }
    const h = harness({ api, local, signedIn: true })
    await h.sync.start()
    h.sync.noteLocalWrite(rawOf(stateOn(3), 150))
    h.sync.signOut()
    expect(await h.sync.signIn("trn_b", "kestrel-42")).toEqual({ ok: true })
    h.clock.advance(20_000)
    await settle()
    expect(api.pushes).toHaveLength(1)
    expect(api.pushes[0]?.id).toBe("trn_b")
    expect(api.pushes[0]?.payload).toBe(rawOf(local.state, local.savedAt))
  })

  test("a failed payload from trainer A is never retried for trainer B (F4)", async () => {
    let failFirst = true
    const api = fakeApi({
      push: async (id, _passphrase, payload, savedAt) => {
        api.pushes.push({ id, payload, savedAt })
        if (failFirst) {
          failFirst = false
          return { ok: false, reason: "offline" }
        }
        return { ok: true, value: { stored: true, winner: "incoming" } }
      },
      pull: async (id) => {
        api.calls.push(`pull:${id}`)
        if (id === TRAINER.id) return { ok: false, reason: "not-found" }
        return { ok: true, value: cloudSave(900, 7) }
      },
    })
    const local = { state: stateOn(2), savedAt: 100 }
    const h = harness({ api, local, signedIn: true })
    const stale = rawOf(stateOn(3), 150)
    h.sync.noteLocalWrite(stale)
    h.clock.advance(2000)
    await settle()
    expect(h.sync.status()).toEqual({ kind: "offline" })
    expect(api.pushes).toHaveLength(1)
    h.sync.signOut()
    expect(await h.sync.signIn("trn_b", "kestrel-42")).toEqual({ ok: true })
    expect(h.adopted[0]?.state.day).toBe(7)
    await h.sync.retry()
    expect(api.pushes).toHaveLength(1)
    expect(api.pushes[0]?.id).toBe(TRAINER.id)
  })

  test("switching trainer id in remember drops the previous trainer's parked payload (F4)", async () => {
    let failFirst = true
    const api = fakeApi({
      push: async (id, _passphrase, payload, savedAt) => {
        api.pushes.push({ id, payload, savedAt })
        if (failFirst) {
          failFirst = false
          return { ok: false, reason: "offline" }
        }
        return { ok: true, value: { stored: true, winner: "incoming" } }
      },
      pull: async (id) => {
        api.calls.push(`pull:${id}`)
        if (id === TRAINER.id) return { ok: false, reason: "not-found" }
        return { ok: true, value: cloudSave(900, 7) }
      },
    })
    const local = { state: stateOn(2), savedAt: 100 }
    const h = harness({ api, local, signedIn: true })
    const stale = rawOf(stateOn(3), 150)
    h.sync.noteLocalWrite(stale)
    h.clock.advance(2000)
    await settle()
    expect(h.sync.status()).toEqual({ kind: "offline" })
    expect(api.pushes).toHaveLength(1)
    expect(await h.sync.signIn("trn_b", "kestrel-42")).toEqual({ ok: true })
    expect(h.adopted[0]?.state.day).toBe(7)
    await h.sync.retry()
    expect(api.pushes).toHaveLength(1)
    expect(api.pushes[0]?.id).toBe(TRAINER.id)
  })
})
