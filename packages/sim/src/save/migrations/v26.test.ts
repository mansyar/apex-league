/**
 * The v26 -> v27 step (FR-3, AC-3, NFR-6): the arena camera preference widens
 * from two modes to three without touching any existing choice or unrelated
 * field. Fresh saves default to spectator; existing cinematic and broadcast
 * saves survive migration byte-for-value, and corrupt or missing camera
 * values still fail validation rather than being silently rewritten.
 */

import { describe, expect, test } from "bun:test"

import {
  chooseStarter,
  createInitialState,
  type GameState,
  setArenaCamera,
  setMusicVolume,
  setReducedMotion,
} from "../../state"
import { migrate } from "../migrate"
import { SAVE_VERSION } from "../schema"
import { createMemoryAdapter, loadGame, SAVE_KEY } from "../storage"
import { migrateFromV26 } from "./v26"

/** A complete v26 payload: the current shape with version pinned to 26. */
const v26Payload = (arenaCamera: "cinematic" | "broadcast") => {
  const base = setArenaCamera(
    setMusicVolume(
      setReducedMotion(
        chooseStarter(createInitialState(), "fire_drake", 42),
        true,
      ),
      0.35,
    ),
    arenaCamera,
  )
  const state = structuredClone(base) as unknown as Record<string, unknown>
  return {
    version: 26,
    state,
    session: null,
    savedAt: 123456,
  }
}

describe("v26 -> v27 migration (arena camera spectator track)", () => {
  for (const camera of ["cinematic", "broadcast"] as const) {
    test(`preserves a v26 ${camera} save and every unrelated field`, () => {
      const raw = v26Payload(camera)
      const migrated = migrate(raw)
      expect(migrated.version).toBe(SAVE_VERSION)
      expect(migrated.savedAt).toBe(123456)
      expect(migrated.session).toBeNull()
      expect(migrated.state.settings.arenaCamera).toBe(camera)
      expect(migrated.state.settings.reducedMotion).toBe(true)
      expect(migrated.state.settings.musicVolume).toBe(0.35)
      const expected = raw.state as unknown as GameState
      expect(migrated.state).toEqual(expected)
    })
  }

  test("does not mutate the input payload", () => {
    const raw = v26Payload("broadcast")
    const snapshot = structuredClone(raw)
    const migrated = migrate(raw)
    expect(raw).toEqual(snapshot)
    expect(migrated.version).toBe(27)
  })

  test("forwards unknown save-level fields non-destructively", () => {
    const raw = { ...v26Payload("cinematic"), extra: { keep: true } }
    const migrated = migrateFromV26(raw)
    expect(migrated.extra).toEqual({ keep: true })
    expect(migrated.version).toBe(27)
  })

  test("a corrupt v26 camera preference fails the load", () => {
    const raw = v26Payload("cinematic")
    const settings = (raw.state as Record<string, unknown>).settings as Record<
      string,
      unknown
    >
    settings.arenaCamera = "wall"
    const adapter = createMemoryAdapter()
    adapter.setItem(SAVE_KEY, JSON.stringify(raw))
    expect(loadGame(adapter)).toBeNull()
  })

  test("a v26 payload missing the camera preference fails the load", () => {
    const raw = v26Payload("cinematic")
    const settings = (raw.state as Record<string, unknown>).settings as Record<
      string,
      unknown
    >
    delete settings.arenaCamera
    const adapter = createMemoryAdapter()
    adapter.setItem(SAVE_KEY, JSON.stringify(raw))
    expect(loadGame(adapter)).toBeNull()
  })

  test("a v26 cinematic save loads with its choice intact", () => {
    for (const camera of ["cinematic", "broadcast"] as const) {
      const adapter = createMemoryAdapter()
      adapter.setItem(SAVE_KEY, JSON.stringify(v26Payload(camera)))
      const loaded = loadGame(adapter)
      expect(loaded?.settings.arenaCamera).toBe(camera)
    }
  })
})
