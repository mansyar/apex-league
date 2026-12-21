import { describe, expect, test } from "bun:test"
import {
  ARENA_BOUNDARY_WIDTH,
  ARENA_GEOMETRY_BUDGET,
  ARENA_PALETTE,
  ARENA_RIG,
  ARENA_SEED,
  type ArenaPaletteKey,
  arenaCrowdCapacity,
  arenaPaletteColor,
  arenaSeed,
} from "./params"

describe("arena palette", () => {
  test("every stop is a valid 24-bit RGB colour and frozen", () => {
    const keys = Object.keys(ARENA_PALETTE) as ArenaPaletteKey[]
    expect(keys.length).toBeGreaterThanOrEqual(7)
    for (const key of keys) {
      const value = arenaPaletteColor(key)
      expect(Number.isInteger(value)).toBe(true)
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(0xffffff)
      expect(ARENA_PALETTE[key] as number).toBe(value)
    }
    expect(Object.isFrozen(ARENA_PALETTE)).toBe(true)
  })

  test("pins the formal broadcast palette stops", () => {
    expect(ARENA_PALETTE.floor).toBe(0x626d7e)
    expect(ARENA_PALETTE.floorLine).toBe(0xf2ead6)
    expect(ARENA_PALETTE.trim).toBe(0xd9b36c)
    expect(ARENA_PALETTE.stand).toBe(0x6d7b96)
    expect(ARENA_PALETTE.standEmissive).toBe(0x505f7c)
    expect(ARENA_PALETTE.crowd).toBe(0x7f8dab)
    expect(ARENA_PALETTE.backdrop).toBe(0x3b465e)
    expect(ARENA_PALETTE.fascia).toBe(0x2d384c)
    expect(ARENA_PALETTE.fasciaGlow).toBe(0xf3dfb6)
    expect(ARENA_PALETTE.canopy).toBe(0x252f43)
    expect(ARENA_PALETTE.truss).toBe(0x5d6b82)
    expect(ARENA_PALETTE.fixture).toBe(0xf6dfae)
    expect(ARENA_PALETTE.scoreboard).toBe(0x1b2233)
    expect(ARENA_PALETTE.walkway).toBe(0x3c485e)
  })

  test("rig intensities are positive and frozen", () => {
    for (const light of Object.values(ARENA_RIG)) {
      expect(light.intensity).toBeGreaterThan(0)
    }
    expect(Object.isFrozen(ARENA_RIG)).toBe(true)
  })
})

describe("arena seeds", () => {
  test("base seed is pinned to the original crowd layout seed", () => {
    expect(ARENA_SEED).toBe(9107)
  })

  test("derived seeds are deterministic uint32 values in range", () => {
    const a = arenaSeed("crowd")
    const b = arenaSeed("crowd")
    expect(a).toBe(b)
    expect(Number.isInteger(a)).toBe(true)
    expect(a).toBeGreaterThanOrEqual(0)
    expect(a).toBeLessThanOrEqual(0xffffffff)
    expect(arenaSeed()).toBeGreaterThanOrEqual(0)
    expect(arenaSeed()).toBeLessThanOrEqual(0xffffffff)
  })

  test("different salts produce different seeds", () => {
    const seeds = new Set([
      arenaSeed("crowd"),
      arenaSeed("haze"),
      arenaSeed("lights"),
      arenaSeed(1),
      arenaSeed(2),
      arenaSeed(),
    ])
    expect(seeds.size).toBe(6)
  })
})

describe("arena geometry budget", () => {
  test("pins the bounded budget constants", () => {
    expect(ARENA_GEOMETRY_BUDGET.maxDrawCalls).toBeGreaterThan(0)
    expect(ARENA_GEOMETRY_BUDGET.maxInstancedCrowd).toBeGreaterThanOrEqual(512)
    expect(ARENA_GEOMETRY_BUDGET.crowdPerTier).toBe(80)
    expect(ARENA_GEOMETRY_BUDGET.crowdTierCount).toBe(4)
    expect(ARENA_GEOMETRY_BUDGET.crowdTierCount).toBeLessThanOrEqual(
      ARENA_GEOMETRY_BUDGET.maxCrowdTiers,
    )
    expect(ARENA_GEOMETRY_BUDGET.fixtureLightBanks).toBe(12)
    expect(ARENA_GEOMETRY_BUDGET.fixtureTrussRibs).toBe(24)
    expect(ARENA_GEOMETRY_BUDGET.fixtureScoreboards).toBe(4)
    expect(ARENA_GEOMETRY_BUDGET.maxInstancedDraws).toBeGreaterThanOrEqual(5)
    expect(ARENA_GEOMETRY_BUDGET.floorRadius).toBeCloseTo(10.4, 6)
    expect(ARENA_GEOMETRY_BUDGET.floorSegments).toBe(64)
    expect(ARENA_BOUNDARY_WIDTH).toBeCloseTo(0.18, 6)
    expect(Object.isFrozen(ARENA_GEOMETRY_BUDGET)).toBe(true)
  })

  test("crowd capacity fits the instance cap", () => {
    const capacity = arenaCrowdCapacity()
    expect(capacity).toBe(320)
    expect(capacity).toBeGreaterThanOrEqual(300)
    expect(capacity).toBeLessThanOrEqual(
      ARENA_GEOMETRY_BUDGET.maxInstancedCrowd,
    )
  })

  test("every budget value is positive and counts are integers", () => {
    for (const [key, value] of Object.entries(ARENA_GEOMETRY_BUDGET)) {
      expect(value).toBeGreaterThan(0)
      if (key !== "floorRadius") {
        expect(Number.isInteger(value)).toBe(true)
      }
    }
  })
})
