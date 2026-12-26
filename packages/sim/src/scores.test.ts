import { describe, expect, test } from "bun:test"
import { type Creature, createCreature } from "./creature"
import type { RetiredRecord } from "./legacy"
import { deriveLeaderboardScores } from "./scores"
import { chooseStarter, createInitialState, type GameState } from "./state"

function baseState(): GameState {
  return chooseStarter(createInitialState(), "fire_drake", 42)
}

function withTraining(state: GameState, days: number): GameState {
  if (!state.creature) throw new Error("expected a creature")
  return { ...state, creature: { ...state.creature, trainingDays: days } }
}

function stashed(speciesId: string, trainingDays: number): Creature {
  return { ...createCreature(speciesId, 7), trainingDays }
}

function hallRecord(speciesId: string, branch: string): RetiredRecord {
  const creature = createCreature("fire_drake", 9)
  return {
    name: "Old",
    speciesId,
    archetypeId: creature.archetypeId,
    element: creature.element,
    affinity: null,
    stats: creature.stats,
    trained: creature.trained,
    cupsWon: 2,
    generation: 0,
    retiredOnDay: 60,
    traits: [],
    parents: [],
    branch,
    giftEgg: false,
  }
}

describe("deriveLeaderboardScores", () => {
  test("computes all four categories across active pet, stable, and Hall of Fame", () => {
    const state = withTraining(baseState(), 4)
    const scores = deriveLeaderboardScores({
      ...state,
      cupsWon: 5,
      ladder: { ...state.ladder, points: 14 },
      stable: [stashed("plant_ox", 6), stashed("water_axolotl", 2)],
      lineage: {
        generation: 1,
        hallOfFame: [hallRecord("water_axolotl", "tide_caller")],
      },
    })

    expect(scores).toEqual({
      cups: 5,
      ladder: 14,
      ap: 12,
      collection: 4,
    })
  })

  test("handles null active creature and empty stable/Hall of Fame", () => {
    const initial = createInitialState()
    expect(deriveLeaderboardScores(initial)).toEqual({
      cups: 0,
      ladder: 0,
      ap: 0,
      collection: 0,
    })

    const retiredOnly = deriveLeaderboardScores({
      ...initial,
      cupsWon: 2,
      ladder: { ...initial.ladder, points: 7 },
      stable: [stashed("plant_ox", 3)],
      lineage: {
        generation: 1,
        hallOfFame: [hallRecord("water_axolotl", "tide_caller")],
      },
    })
    expect(retiredOnly).toEqual({
      cups: 2,
      ladder: 7,
      ap: 3,
      collection: 2,
    })
  })

  test("collapses duplicate collection keys and splits Hall of Fame entries by branch", () => {
    const state = baseState()
    if (!state.creature) throw new Error("expected a creature")
    const twin = { ...state.creature }
    const scores = deriveLeaderboardScores({
      ...state,
      stable: [twin],
      lineage: {
        generation: 2,
        hallOfFame: [
          hallRecord("fire_drake", "cinder_courser"),
          hallRecord("fire_drake", "ember_warden"),
          hallRecord("fire_drake", "cinder_courser"),
        ],
      },
    })

    // Active fire_drake|baby|, twin duplicate ignored, two distinct retired champion branches.
    expect(scores.collection).toBe(3)
  })

  test("uses champion stage for Hall of Fame records even if a champion shares species and branch", () => {
    const state = baseState()
    if (!state.creature) throw new Error("expected a creature")
    const activeChampion: Creature = {
      ...state.creature,
      stage: "champion",
      branch: "cinder_courser",
    }
    const scores = deriveLeaderboardScores({
      ...state,
      creature: activeChampion,
      lineage: {
        generation: 1,
        hallOfFame: [hallRecord("fire_drake", "cinder_courser")],
      },
    })

    expect(scores.collection).toBe(1)
  })

  test("sanitizes invalid, negative, fractional, and missing fields to zero", () => {
    const malformed = {
      cupsWon: -2,
      ladder: { points: Number.NaN },
      creature: {
        speciesId: "",
        stage: "baby",
        branch: null,
        trainingDays: -5,
      },
      stable: [
        null,
        {
          speciesId: "plant_ox",
          stage: 123,
          branch: null,
          trainingDays: 1.5,
        },
        {
          speciesId: "water_axolotl",
          stage: "baby",
          branch: 42,
          trainingDays: Number.POSITIVE_INFINITY,
        },
        {
          speciesId: "fire_drake",
          stage: "juvenile",
          branch: "ember_warden",
          trainingDays: 3,
        },
      ],
      lineage: {
        hallOfFame: [
          null,
          { speciesId: "", branch: "x" },
          { speciesId: "stone_ram", branch: null },
        ],
      },
    } as unknown as GameState

    expect(deriveLeaderboardScores(malformed)).toEqual({
      cups: 0,
      ladder: 0,
      ap: 3,
      collection: 4,
    })
  })

  test("handles missing ladder, stable, and lineage objects safely", () => {
    const sparse = {
      cupsWon: 1.25,
      ladder: null,
      creature: null,
      stable: "not-an-array",
      lineage: null,
    } as unknown as GameState

    expect(deriveLeaderboardScores(sparse)).toEqual({
      cups: 0,
      ladder: 0,
      ap: 0,
      collection: 0,
    })
  })
})
