/**
 * Deterministic creature-FX evidence fixture: a PII-free save whose active
 * creature samples gilded voxel DNA and is one day away from its baby->juvenile
 * growth evolution. Built through the real save writer/loader so the probe
 * exercises production boot, not a synthetic shortcut.
 */

import { visualSeedOf } from "../../apps/client/src/staging-seed"
import {
  ACTION_POINTS_PER_DAY,
  chooseStarter,
  createInitialState,
  createMemoryAdapter,
  SAVE_KEY,
  SAVE_VERSION,
  type SaveData,
  saveGame,
} from "../../packages/sim/src/index"
import { archetypes, type Dna, sampleDna } from "../../packages/voxel/src/index"
import {
  buildMatureFixture,
  parseMatureFixture,
  type SeedStorageState,
  seedStorageState,
} from "./fixture"

export const CREATURE_FX_FIXTURE_SAVE_VERSION = 27
export const CREATURE_FX_FIXTURE_SAVED_AT = 1_750_000_000_000
export const CREATURE_FX_FIXTURE_DAY = 54
export const CREATURE_FX_SPECIES_ID = "fire_drake"
export const CREATURE_FX_ARCHETYPE_ID = "draconic"
export const CREATURE_FX_CREATURE_SEED = 5
export const CREATURE_FX_CREATURE_NAME = "Fixture Gilt"
export const CREATURE_FX_PLAIN_CREATURE_SEED = 1
export const CREATURE_FX_PLAIN_CREATURE_NAME = "Fixture Plain"
export const CREATURE_FX_CREATURE_AGE_DAYS = 10
export const CREATURE_FX_CREATURE_STAGE = "baby"
export const CREATURE_FX_NEXT_STAGE = "juvenile"
export const CREATURE_FX_RARITY = "gilded"

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function creatureFxVisualSeed(data: SaveData): number {
  const creature = data.state.creature
  if (!creature) throw new Error("creature-fx fixture has no active creature")
  return visualSeedOf(creature.stats, creature.stage, creature.branch)
}

export function creatureFxActiveDna(data: SaveData): Dna {
  const archetype = archetypes[CREATURE_FX_ARCHETYPE_ID]
  if (!archetype) {
    throw new Error(
      `creature-fx fixture archetype ${CREATURE_FX_ARCHETYPE_ID} is missing`,
    )
  }
  return sampleDna(archetype.template, creatureFxVisualSeed(data))
}

export function buildCreatureFxFixture(
  seed: number = CREATURE_FX_CREATURE_SEED,
  name: string = CREATURE_FX_CREATURE_NAME,
): SaveData {
  if (SAVE_VERSION !== CREATURE_FX_FIXTURE_SAVE_VERSION) {
    throw new Error(
      `creature-fx fixture expects save v${CREATURE_FX_FIXTURE_SAVE_VERSION}, got v${SAVE_VERSION}`,
    )
  }
  const base = buildMatureFixture()
  const starter = chooseStarter(
    createInitialState(),
    CREATURE_FX_SPECIES_ID,
    seed,
  )
  const created = starter.creature
  if (!created) throw new Error("creature-fx fixture starter was not created")
  const state: SaveData["state"] = {
    ...base.state,
    day: CREATURE_FX_FIXTURE_DAY,
    phase: "day",
    actionPoints: ACTION_POINTS_PER_DAY,
    creature: {
      ...created,
      name,
      stage: CREATURE_FX_CREATURE_STAGE,
      ageDays: CREATURE_FX_CREATURE_AGE_DAYS,
      trained: { hp: 2, atk: 1, def: 1, spd: 1 },
      trainingProgram: null,
      trainingResult: null,
      trainingDays: 4,
      conditions: { hunger: 80, energy: 80, health: 100, mood: 70, bond: 35 },
    },
    settings: { ...base.state.settings },
    evolutionKnowledge: { juvenile: false, champion: false },
    claimedTiers: [],
    pendingRewards: [],
    stable: [],
  }
  return {
    version: SAVE_VERSION,
    state,
    savedAt: CREATURE_FX_FIXTURE_SAVED_AT,
    session: null,
  }
}

export type CreatureFxFixtureRarity = "gilded" | "plain" | "any"

export function parseCreatureFxFixture(
  raw: string,
  rarityMode: CreatureFxFixtureRarity = "gilded",
): SaveData {
  let data: SaveData
  try {
    data = parseMatureFixture(raw)
  } catch (error) {
    throw new Error(`creature-fx fixture: ${errorText(error)}`)
  }
  if (!data.state.creature) {
    throw new Error("creature-fx fixture: no active creature")
  }
  const dna = creatureFxActiveDna(data)
  const gilded = dna.rarity.includes(CREATURE_FX_RARITY)
  if (rarityMode === "gilded" && !gilded) {
    throw new Error(
      `creature-fx fixture: active creature is not ${CREATURE_FX_RARITY} (rarity: ${dna.rarity.join(",") || "none"})`,
    )
  }
  if (rarityMode === "plain" && gilded) {
    throw new Error(
      `creature-fx fixture: active creature is unexpectedly ${CREATURE_FX_RARITY}`,
    )
  }
  return data
}

function serializeFixture(
  data: SaveData,
  rarityMode: CreatureFxFixtureRarity,
): string {
  const adapter = createMemoryAdapter()
  saveGame(adapter, data.state, data.savedAt, data.session)
  const raw = adapter.getItem(SAVE_KEY)
  if (raw === null)
    throw new Error("creature-fx fixture: save writer produced no payload")
  parseCreatureFxFixture(raw, rarityMode)
  const formatted = `${JSON.stringify(JSON.parse(raw), null, 2)}\n`
  parseCreatureFxFixture(formatted, rarityMode)
  return formatted
}

export function generateCreatureFxFixtureRaw(): string {
  return serializeFixture(buildCreatureFxFixture(), "gilded")
}

export function generateCreatureFxNonGildedFixtureRaw(): string {
  return serializeFixture(
    buildCreatureFxFixture(
      CREATURE_FX_PLAIN_CREATURE_SEED,
      CREATURE_FX_PLAIN_CREATURE_NAME,
    ),
    "plain",
  )
}

export function creatureFxReducedMotionSeedPayload(
  raw: string,
  rarityMode: CreatureFxFixtureRarity = "gilded",
): string {
  const data = parseCreatureFxFixture(raw, rarityMode)
  const nextRaw = JSON.stringify({
    ...data,
    state: {
      ...data.state,
      settings: { ...data.state.settings, reducedMotion: true },
    },
  })
  parseCreatureFxFixture(nextRaw, rarityMode)
  return nextRaw
}

export function creatureFxSeedStorageState(
  url: string,
  raw: string = generateCreatureFxFixtureRaw(),
): SeedStorageState {
  parseCreatureFxFixture(raw, "any")
  return seedStorageState(url, raw)
}

export interface CreatureFxFixtureSummary {
  readonly speciesId: string
  readonly archetypeId: string
  readonly seed: number
  readonly visualSeed: number
  readonly rarity: string[]
  readonly stage: string
  readonly nextStage: string
  readonly ageDays: number
  readonly day: number
}

export function creatureFxFixtureSummary(
  raw: string = generateCreatureFxFixtureRaw(),
  seed: number = CREATURE_FX_CREATURE_SEED,
  rarityMode: CreatureFxFixtureRarity = "gilded",
): CreatureFxFixtureSummary {
  const data = parseCreatureFxFixture(raw, rarityMode)
  const creature = data.state.creature
  if (!creature) throw new Error("creature-fx fixture: no active creature")
  return {
    speciesId: creature.speciesId,
    archetypeId: CREATURE_FX_ARCHETYPE_ID,
    seed,
    visualSeed: creatureFxVisualSeed(data),
    rarity: [...creatureFxActiveDna(data).rarity],
    stage: creature.stage,
    nextStage: CREATURE_FX_NEXT_STAGE,
    ageDays: creature.ageDays,
    day: data.state.day,
  }
}

export function creatureFxNonGildedFixtureSummary(
  raw: string = generateCreatureFxNonGildedFixtureRaw(),
): CreatureFxFixtureSummary {
  return creatureFxFixtureSummary(raw, CREATURE_FX_PLAIN_CREATURE_SEED, "plain")
}
