/**
 * Pure sim fighter builder (FR-2, AC-2): converts a validated `Creature` into
 * the authoritative `BattleSide` and the wire `LiveFighterCast`, reusing
 * `effectiveStats`, `knownMoves`, `defaultLoadout`, and `getSpecies`.
 */

import { describe, expect, test } from "bun:test"
import { branchesForSpecies } from "../branches"
import {
  type Creature,
  createCreature,
  createCreatureFrom,
  effectiveStats,
} from "../creature"
import { defaultLoadout, knownMoves } from "../loadout"
import { getSpecies } from "../species"
import { parseMessage } from "./parse"
import { buildLiveFighter, liveFighterSeed } from "./roster"
import { LIVE_PROTOCOL_VERSION } from "./types"

function mustSpecies(id: string) {
  const species = getSpecies(id)
  if (!species) throw new Error(`Missing test species: ${id}`)
  return species
}

describe("liveFighterSeed", () => {
  test("is deterministic and produces an unsigned 32-bit integer", () => {
    const first = liveFighterSeed("trainer-1", "fire_drake")
    const second = liveFighterSeed("trainer-1", "fire_drake")
    const other = liveFighterSeed("trainer-2", "fire_drake")
    expect(first).toBe(second)
    expect(first).not.toBe(other)
    expect(Number.isInteger(first)).toBe(true)
    expect(first).toBeGreaterThanOrEqual(0)
    expect(first).toBeLessThanOrEqual(0xffffffff)
  })
})

describe("buildLiveFighter", () => {
  test("builds a starter baby with effective stats, default loadout, and wire-valid cast", () => {
    const species = mustSpecies("fire_drake")
    const creature: Creature = {
      ...createCreature("fire_drake", 42),
      name: "Ember",
      trained: { hp: 3, atk: 2, def: 1, spd: 1 },
      trainingDays: 2,
    }
    const seed = liveFighterSeed("trainer-1", creature.speciesId)
    const fighter = buildLiveFighter(creature, "trainer-1", seed)

    expect(fighter.side).toEqual({
      name: "Ember",
      id: "trainer-1",
      element: "fire",
      affinity: null,
      stats: effectiveStats(creature),
      kit: [...defaultLoadout(creature, species)],
      tactic: "balanced",
      temperament: species.temperament,
    })
    expect(fighter.cast).toEqual({
      trainerId: "trainer-1",
      name: "Ember",
      speciesId: "fire_drake",
      archetypeId: species.archetypeId,
      element: "fire",
      stage: "baby",
      branch: null,
      seed,
      affinity: null,
    })

    const parsed = parseMessage(
      JSON.stringify({
        v: LIVE_PROTOCOL_VERSION,
        kind: "start",
        code: "APEX19",
        seed: 7,
        fighters: [fighter.cast, fighter.cast],
      }),
    )
    expect(parsed.ok).toBe(true)
  })

  test("preserves evolved branch, affinity drift, and a legal custom loadout with signature move", () => {
    const species = mustSpecies("water_axolotl")
    const branch = branchesForSpecies(species.id)[0]
    if (!branch?.signatureMove) {
      throw new Error("Expected starter branch with signature move")
    }
    const base = createCreature("water_axolotl", 99)
    const withBranch: Creature = {
      ...base,
      name: "Rivulet",
      stage: "champion",
      branch: branch.id,
      affinity: "plant",
      trained: { hp: 5, atk: 3, def: 2, spd: 4 },
      trainingDays: 6,
    }
    const known = knownMoves(withBranch, species)
    expect(known).toContain(branch.signatureMove)
    const legalLoadout = [species.kit[0], species.kit[3], branch.signatureMove]
    const creature: Creature = { ...withBranch, loadout: legalLoadout }

    const fighter = buildLiveFighter(creature, "trainer-2", -1)

    expect(fighter.side.element).toBe("water")
    expect(fighter.side.affinity).toBe("plant")
    expect(fighter.side.branch).toBe(branch.id)
    expect(fighter.side.stats).toEqual(effectiveStats(creature))
    expect(fighter.side.kit).toEqual(legalLoadout)
    expect(fighter.cast.stage).toBe("champion")
    expect(fighter.cast.branch).toBe(branch.id)
    expect(fighter.cast.affinity).toBe("plant")
    expect(fighter.cast.seed).toBe(-1 >>> 0)
  })

  test("supports wave-5 discovery species", () => {
    for (const speciesId of ["loam_badger", "surge_frog", "flint_pangolin"]) {
      const species = mustSpecies(speciesId)
      const branch = branchesForSpecies(species.id)[0]
      if (!branch) throw new Error(`Missing branch for ${speciesId}`)
      const creature: Creature = {
        ...createCreatureFrom(species, 123),
        stage: "juvenile",
        branch: branch.id,
        trainingDays: 4,
      }
      const fighter = buildLiveFighter(creature, "trainer-w5", 77)
      expect(fighter.side.element).toBe(species.element)
      expect(fighter.side.temperament).toBe(species.temperament)
      expect(fighter.side.kit).toEqual([...defaultLoadout(creature, species)])
      expect(fighter.cast.speciesId).toBe(species.id)
      expect(fighter.cast.archetypeId).toBe(species.archetypeId)
      expect(fighter.cast.branch).toBe(branch.id)
    }
  })

  test("falls back to defaultLoadout on empty, short, oversized, duplicate, unknown, locked, or wrong-branch loadouts", () => {
    const species = mustSpecies("fire_drake")
    const otherSpecies = mustSpecies("water_axolotl")
    const otherBranch = branchesForSpecies(otherSpecies.id)[0]
    if (!otherBranch?.signatureMove) {
      throw new Error("Expected other species branch with signature")
    }
    const base: Creature = {
      ...createCreature("fire_drake", 11),
      trainingDays: 0,
      stage: "baby",
    }
    const fallback = [...defaultLoadout(base, species)]

    const badLoadouts: ReadonlyArray<readonly string[]> = [
      [],
      [species.kit[0]],
      [species.kit[0], species.kit[1], species.kit[2], species.kit[3], "extra"],
      [species.kit[0], species.kit[0]],
      [species.kit[0], "basic"],
      [species.kit[0], "not_a_real_move"],
      [species.kit[0], species.kit[3]], // tier 4 locked at trainingDays: 0
      [species.kit[0], otherBranch.signatureMove],
    ]

    for (const loadout of badLoadouts) {
      const fighter = buildLiveFighter({ ...base, loadout }, "trainer-1", 1)
      expect(fighter.side.kit).toEqual(fallback)
    }

    const withNull = buildLiveFighter(
      { ...base, loadout: null },
      "trainer-1",
      1,
    )
    expect(withNull.side.kit).toEqual(fallback)

    const withUndefined = buildLiveFighter(
      { ...base, loadout: undefined } as unknown as Creature,
      "trainer-1",
      1,
    )
    expect(withUndefined.side.kit).toEqual(fallback)
  })

  test("does not mutate the input creature and rejects unknown species", () => {
    const creature = createCreature("fire_drake", 5)
    const before = structuredClone(creature)
    buildLiveFighter(creature, "trainer-1", 12)
    expect(creature).toEqual(before)

    const unknown: Creature = { ...creature, speciesId: "missing_species" }
    expect(() => buildLiveFighter(unknown, "trainer-1", 12)).toThrow(
      "Unknown species: missing_species",
    )
  })
})
