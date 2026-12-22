/**
 * Deterministic mature-ranch save fixture for the UI regression harness.
 *
 * Generation (byte-deterministic, no clock/random/network input):
 *   bun scripts/ui-regression/fixture.ts
 *
 * The command rebuilds the state from the simulator's own initial state and
 * starter chooser, pins the synthetic seed/name/date, serializes through the
 * real save writer (`saveGame`), validates through the real save reader
 * (`migrate` + `isValidSaveState` + `loadSave` + `loadBoot`), and writes
 * `fixtures/mature-ranch-v27.json` in deterministic canonical JSON. Re-running
 * it must yield identical bytes and SHA-256; `fixture.test.ts` asserts that
 * equality.
 *
 * What the fixture contains (PII-free, synthetic, Silver-capable):
 *   - v27 save (`SAVE_VERSION`) with fixed `savedAt` and `session: null`
 *   - day 56, phase "cup" (56 is a cup day), full 3 action points
 *   - one active juvenile fire_drake named "Fixture Ember", age 28 days,
 *     partially trained on the Sprint program and healthy enough to care for
 *     and play a cup (re-pointing to Ring Craft costs no AP)
 *   - Silver II ladder (18 points), six prior cup wins, last cup day 49,
 *     boss scalps ["koda", "hesse"], no lineage hall of fame
 *   - claimedTiers [], pendingRewards [], stable [] so the next non-forfeit
 *     Silver cup grants the two Silver league eggs (electric_hound, fernstag)
 *     and the mature-ranch hatch flow grows the stable from 0 to 2
 *
 * Validation path: `parseMatureFixture` rejects invalid JSON, wrong/missing
 * save versions, migration failures, and payloads rejected by the real save
 * validator/loader. `seedSavePayload` validates the committed fixture through
 * that same loader path; `seedStorageState` builds a fresh per-context
 * storageState object so the committed fixture file is never mutated.
 */
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import {
  ACTION_POINTS_PER_DAY,
  CUP_INTERVAL_DAYS,
  chooseStarter,
  createInitialState,
  createMemoryAdapter,
  isValidSaveState,
  loadBoot,
  loadSave,
  migrate,
  SAVE_KEY,
  SAVE_VERSION,
  type SaveData,
  saveGame,
} from "../../packages/sim/src/index"

export const MATURE_FIXTURE_PATH = resolve(
  import.meta.dir,
  "fixtures/mature-ranch-v27.json",
)
export const MATURE_FIXTURE_SAVED_AT = 1_750_000_000_000
export const MATURE_FIXTURE_DAY = 56
export const MATURE_FIXTURE_CREATURE_SEED = 42_424
export const MATURE_FIXTURE_CREATURE_NAME = "Fixture Ember"
export const MATURE_FIXTURE_CREATURE_AGE_DAYS = 28
export const MATURE_FIXTURE_SAVE_VERSION = 27

export interface SeedStorageState {
  cookies: []
  origins: {
    origin: string
    localStorage: { name: string; value: string }[]
  }[]
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex")
}

const LINE_WIDTH = 80

function inlineJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(inlineJson).join(", ")}]`
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length === 0) {
      return "{}"
    }
    return `{ ${entries
      .map(([key, entry]) => `${JSON.stringify(key)}: ${inlineJson(entry)}`)
      .join(", ")} }`
  }
  return JSON.stringify(value)
}

function formatJson(
  value: unknown,
  indent: number,
  key: string | null,
  trailingComma: boolean,
): string {
  const pad = " ".repeat(indent * 2)
  const prefix = `${pad}${key === null ? "" : `${JSON.stringify(key)}: `}`
  const suffix = trailingComma ? "," : ""
  const inline = inlineJson(value)
  if (prefix.length + inline.length + suffix.length <= LINE_WIDTH) {
    return `${prefix}${inline}${suffix}`
  }
  if (Array.isArray(value)) {
    const items = value.map((item, index) =>
      formatJson(item, indent + 1, null, index < value.length - 1),
    )
    return `${prefix}[\n${items.join("\n")}\n${pad}]${suffix}`
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
    const members = entries.map(([entryKey, entry], index) =>
      formatJson(entry, indent + 1, entryKey, index < entries.length - 1),
    )
    return `${prefix}{\n${members.join("\n")}\n${pad}}${suffix}`
  }
  return `${prefix}${inline}${suffix}`
}

/** Biome-compatible canonical JSON formatting for the committed fixture file. */
function formatFixtureJson(value: unknown): string {
  return `${formatJson(value, 0, null, false)}\n`
}

export function buildMatureFixture(): SaveData {
  if (SAVE_VERSION !== MATURE_FIXTURE_SAVE_VERSION) {
    throw new Error(
      `mature-ranch fixture expects save version ${MATURE_FIXTURE_SAVE_VERSION}, but the simulator is at ${SAVE_VERSION}; regenerate the fixture`,
    )
  }
  const initial = createInitialState()
  const starter = chooseStarter(
    initial,
    "fire_drake",
    MATURE_FIXTURE_CREATURE_SEED,
  )
  const baseCreature = starter.creature
  if (baseCreature === null) {
    throw new Error("could not build the mature-ranch fixture creature")
  }
  const creature = {
    ...baseCreature,
    name: MATURE_FIXTURE_CREATURE_NAME,
    stage: "juvenile" as const,
    ageDays: MATURE_FIXTURE_CREATURE_AGE_DAYS,
    trained: { hp: 6, atk: 2, def: 2, spd: 2 },
    trainingProgram: "sprint" as const,
    trainingResult: null,
    trainingDays: 12,
    conditions: { hunger: 80, energy: 80, health: 100, mood: 70, bond: 35 },
  }
  const state = {
    ...starter,
    day: MATURE_FIXTURE_DAY,
    phase: "cup" as const,
    actionPoints: ACTION_POINTS_PER_DAY,
    creature,
    settings: { ...starter.settings },
    cupsWon: 6,
    lastCupDay: MATURE_FIXTURE_DAY - CUP_INTERVAL_DAYS,
    ladder: { points: 18, tier: "silver" as const, subTier: "II" as const },
    legendTitles: 0,
    bossDefeats: ["koda", "hesse"],
    lineage: { generation: 0, hallOfFame: [] },
    evolutionKnowledge: { juvenile: true, champion: false },
    claimedTiers: [],
    pendingRewards: [],
    stable: [],
  }
  return {
    version: SAVE_VERSION,
    state,
    savedAt: MATURE_FIXTURE_SAVED_AT,
    session: null,
  }
}

export function parseMatureFixture(raw: string): SaveData {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    throw new Error(
      `mature-ranch fixture is not valid JSON: ${messageOf(error)}`,
    )
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("mature-ranch fixture is not a JSON object")
  }
  const version = (parsed as { version?: unknown }).version
  if (version !== SAVE_VERSION) {
    throw new Error(
      `mature-ranch fixture has unsupported save version ${String(version)}; expected ${SAVE_VERSION}`,
    )
  }
  let data: SaveData
  try {
    data = migrate(parsed)
  } catch (error) {
    throw new Error(
      `mature-ranch fixture failed save migration: ${messageOf(error)}`,
    )
  }
  let valid = false
  try {
    valid = isValidSaveState(data.state)
  } catch (error) {
    throw new Error(
      `mature-ranch fixture failed save validation: ${messageOf(error)}`,
    )
  }
  if (!valid) {
    throw new Error(
      "mature-ranch fixture failed save validation (isValidSaveState)",
    )
  }
  const adapter = createMemoryAdapter()
  adapter.setItem(SAVE_KEY, raw)
  const loaded = loadSave(adapter)
  if (loaded === null) {
    throw new Error(
      "mature-ranch fixture failed save validation (loadSave returned null)",
    )
  }
  const boot = loadBoot(adapter)
  if (boot === null || !("state" in boot)) {
    throw new Error(
      "mature-ranch fixture failed save validation (loadBoot rejected the fixture)",
    )
  }
  return loaded
}

export function generateMatureFixtureRaw(): string {
  const data = buildMatureFixture()
  const adapter = createMemoryAdapter()
  if (!saveGame(adapter, data.state, data.savedAt, data.session)) {
    throw new Error(
      "could not serialize the mature-ranch fixture through the save writer",
    )
  }
  const raw = adapter.getItem(SAVE_KEY)
  if (raw === null) {
    throw new Error("the save writer did not produce a fixture payload")
  }
  parseMatureFixture(raw)
  const formatted = formatFixtureJson(JSON.parse(raw))
  parseMatureFixture(formatted)
  return formatted
}

export function loadMatureFixture(path: string = MATURE_FIXTURE_PATH): string {
  let raw: string
  try {
    raw = readFileSync(path, "utf8")
  } catch (error) {
    throw new Error(
      `mature-ranch fixture could not be read at ${path}: ${messageOf(error)}`,
    )
  }
  try {
    parseMatureFixture(raw)
  } catch (error) {
    throw new Error(`mature-ranch fixture ${path}: ${messageOf(error)}`)
  }
  return raw
}

/** A mature fixture variant carrying one pending league egg, so the rail's
 * More entry (and its folded gift chip) is present for the accordion scenario. */
export function accordionSeedPayload(raw: string): string {
  const data = parseMatureFixture(raw)
  const next: SaveData = {
    ...data,
    state: {
      ...data.state,
      settings: {
        ...data.state.settings,
        seenHints: ["boss-koda", "boss-hesse"],
      },
      pendingRewards: [{ speciesId: "electric_hound", seed: 4242 }],
    },
  }
  const nextRaw = JSON.stringify(next)
  parseMatureFixture(nextRaw)
  return nextRaw
}

export function seedSavePayload(raw: string): string {
  parseMatureFixture(raw)
  return raw
}

export function seedStorageState(url: string, raw: string): SeedStorageState {
  const payload = seedSavePayload(raw)
  let origin: string
  try {
    origin = new URL(url).origin
  } catch (error) {
    throw new Error(
      `could not derive the fixture storage origin from ${url}: ${messageOf(error)}`,
    )
  }
  return {
    cookies: [],
    origins: [
      {
        origin,
        localStorage: [{ name: SAVE_KEY, value: payload }],
      },
    ],
  }
}

export function matureFixtureHash(raw: string): string {
  return sha256(raw)
}

if (import.meta.main) {
  const raw = generateMatureFixtureRaw()
  mkdirSync(dirname(MATURE_FIXTURE_PATH), { recursive: true })
  writeFileSync(MATURE_FIXTURE_PATH, raw)
  const data = parseMatureFixture(raw)
  console.log(
    JSON.stringify(
      {
        path: MATURE_FIXTURE_PATH,
        bytes: Buffer.byteLength(raw, "utf8"),
        sha256: sha256(raw),
        version: data.version,
        day: data.state.day,
        phase: data.state.phase,
        tier: data.state.ladder.tier,
        subTier: data.state.ladder.subTier,
        points: data.state.ladder.points,
      },
      null,
      2,
    ),
  )
}
