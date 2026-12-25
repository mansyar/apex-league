/**
 * Server-authoritative cloud-save roster loader tests (FR-3, AC-3).
 * Uses `:memory:` SQLite with zero network or timers; proves stored saves are
 * never mutated during migration or validation.
 */

import { describe, expect, test } from "bun:test"
import {
  chooseStarter,
  createInitialState,
  effectiveStats,
  LIVE_ERROR_CODES,
  liveFighterSeed,
  SAVE_VERSION,
  serializeSave,
} from "@apex/sim"
import { openDatabase } from "../db"
import { createTrainer } from "../identity/trainer"
import { pushSave, readSave } from "../saves/store"
import { dbRosterLoader, loadFighterFromDb } from "./roster"

function makeV27Payload(
  speciesId: "fire_drake" | "water_axolotl" = "fire_drake",
) {
  const state = chooseStarter(createInitialState(), speciesId, 42)
  const creature = state.creature
  if (!creature) throw new Error("Expected starter creature")
  return {
    state: {
      ...state,
      creature: {
        ...creature,
        name: speciesId === "fire_drake" ? "Ember" : "Brook",
        trained: { hp: 3, atk: 2, def: 1, spd: 2 },
        trainingDays: 2,
      },
    },
    payload: serializeSave({
      version: SAVE_VERSION,
      state: {
        ...state,
        creature: {
          ...creature,
          name: speciesId === "fire_drake" ? "Ember" : "Brook",
          trained: { hp: 3, atk: 2, def: 1, spd: 2 },
          trainingDays: 2,
        },
      },
      savedAt: 1000,
      session: null,
    }),
  }
}

describe("loadFighterFromDb", () => {
  test("resolves a valid v27 cloud save into side and cast with deterministic seed", () => {
    const db = openDatabase(":memory:")
    const trainer = createTrainer(db)
    const { state, payload } = makeV27Payload("fire_drake")
    pushSave(db, trainer.id, { payload, savedAt: 1000 })

    const outcome = loadFighterFromDb(db, trainer.id, {
      code: "APEX19",
      seat: 0,
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    const creature = state.creature
    if (!creature) throw new Error("Expected starter creature")
    const expectedSeed = liveFighterSeed(
      trainer.id,
      creature.speciesId,
      "APEX19",
      0,
    )
    expect(outcome.fighter.cast).toMatchObject({
      trainerId: trainer.id,
      name: "Ember",
      speciesId: "fire_drake",
      element: "fire",
      stage: "baby",
      branch: null,
      seed: expectedSeed,
      affinity: null,
    })
    expect(outcome.fighter.side.stats).toEqual(effectiveStats(creature))
    expect(outcome.fighter.side.element).toBe("fire")
    expect(readSave(db, trainer.id)?.payload).toBe(payload)
  })

  test("migrates a valid older v25 save in memory without mutating the stored row", () => {
    const db = openDatabase(":memory:")
    const trainer = createTrainer(db)
    const base = chooseStarter(createInitialState(), "water_axolotl", 99)
    const creature = base.creature
    if (!creature) throw new Error("Expected starter creature")
    // Build a pre-fold v25 save (HP stat gets folded by v25 -> v26: round(hp * 21 / 10)).
    const rawHp = 40
    const rawTrainedHp = 2
    const legacySave = {
      version: 25,
      savedAt: 500,
      session: null,
      state: {
        ...base,
        creature: {
          ...creature,
          name: "Ripple",
          stats: { ...creature.stats, hp: rawHp },
          trained: { ...creature.trained, hp: rawTrainedHp },
        },
      },
    }
    const rawPayload = JSON.stringify(legacySave)
    pushSave(db, trainer.id, { payload: rawPayload, savedAt: 500 })

    const outcome = dbRosterLoader(db)(trainer.id, { code: "APEX19", seat: 1 })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.fighter.cast.speciesId).toBe("water_axolotl")
    expect(outcome.fighter.cast.name).toBe("Ripple")
    const expectedMigrated = {
      ...creature,
      name: "Ripple",
      stats: { ...creature.stats, hp: Math.round((rawHp * 21) / 10) },
      trained: {
        ...creature.trained,
        hp: Math.min(13, Math.round((rawTrainedHp * 21) / 10)),
      },
    }
    expect(outcome.fighter.side.stats).toEqual(effectiveStats(expectedMigrated))
    // Stored payload stays byte-for-byte identical.
    expect(readSave(db, trainer.id)?.payload).toBe(rawPayload)
  })

  test("returns no_save when the trainer has no cloud save", () => {
    const db = openDatabase(":memory:")
    const trainer = createTrainer(db)

    const outcome = loadFighterFromDb(db, trainer.id, {
      code: "APEX19",
      seat: 0,
    })

    expect(outcome).toEqual({ ok: false, code: LIVE_ERROR_CODES.noSave })
  })

  test("returns invalid_save on corrupt JSON, failed shape validation, missing creature, or future version", () => {
    const db = openDatabase(":memory:")
    const corrupt = createTrainer(db)
    pushSave(db, corrupt.id, { payload: "{not-json", savedAt: 1 })
    expect(
      loadFighterFromDb(db, corrupt.id, { code: "APEX19", seat: 0 }),
    ).toEqual({ ok: false, code: LIVE_ERROR_CODES.invalidSave })

    const future = createTrainer(db)
    pushSave(db, future.id, {
      payload: JSON.stringify({ version: SAVE_VERSION + 1, state: {} }),
      savedAt: 1,
    })
    expect(
      loadFighterFromDb(db, future.id, { code: "APEX19", seat: 0 }),
    ).toEqual({ ok: false, code: LIVE_ERROR_CODES.invalidSave })

    const brokenShape = createTrainer(db)
    pushSave(db, brokenShape.id, {
      payload: JSON.stringify({
        version: SAVE_VERSION,
        savedAt: 1,
        session: null,
        state: { day: 0 },
      }),
      savedAt: 1,
    })
    expect(
      loadFighterFromDb(db, brokenShape.id, { code: "APEX19", seat: 0 }),
    ).toEqual({ ok: false, code: LIVE_ERROR_CODES.invalidSave })

    const noCreature = createTrainer(db)
    pushSave(db, noCreature.id, {
      payload: serializeSave({
        version: SAVE_VERSION,
        state: createInitialState(),
        savedAt: 1,
        session: null,
      }),
      savedAt: 1,
    })
    expect(
      loadFighterFromDb(db, noCreature.id, { code: "APEX19", seat: 0 }),
    ).toEqual({ ok: false, code: LIVE_ERROR_CODES.invalidSave })
  })

  test("returns invalid_save on unknown species without throwing or mutating the row", () => {
    const db = openDatabase(":memory:")
    const trainer = createTrainer(db)
    const state = chooseStarter(createInitialState(), "fire_drake", 42)
    const creature = state.creature
    if (!creature) throw new Error("Expected starter creature")
    const badPayload = serializeSave({
      version: SAVE_VERSION,
      state: {
        ...state,
        creature: { ...creature, speciesId: "ghost_unicorn" },
      },
      savedAt: 1000,
      session: null,
    })
    pushSave(db, trainer.id, { payload: badPayload, savedAt: 1000 })

    const outcome = loadFighterFromDb(db, trainer.id, {
      code: "APEX19",
      seat: 0,
    })

    expect(outcome).toEqual({ ok: false, code: LIVE_ERROR_CODES.invalidSave })
    expect(readSave(db, trainer.id)?.payload).toBe(badPayload)
  })
})
