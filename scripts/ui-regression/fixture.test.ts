import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  createMemoryAdapter,
  grantLeagueRewards,
  isValidSaveState,
  loadBoot,
  loadSave,
  SAVE_KEY,
  SAVE_VERSION,
} from "../../packages/sim/src/index"
import {
  accordionSeedPayload,
  generateMatureFixtureRaw,
  loadMatureFixture,
  MATURE_FIXTURE_PATH,
  MATURE_FIXTURE_SAVED_AT,
  parseMatureFixture,
  seedSavePayload,
  seedStorageState,
} from "./fixture"

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex")
}

describe("mature-ranch fixture", () => {
  test("regenerates the committed fixture byte-for-byte and hash-for-hash", () => {
    const first = generateMatureFixtureRaw()
    const second = generateMatureFixtureRaw()
    expect(second).toBe(first)
    expect(sha256(second)).toBe(sha256(first))
    const committed = readFileSync(MATURE_FIXTURE_PATH, "utf8")
    expect(committed).toBe(first)
    expect(sha256(committed)).toBe(sha256(first))
  })

  test("committed fixture is a valid v27 save loaded through the real loader", () => {
    const raw = loadMatureFixture()
    const json = JSON.parse(raw) as { version: number }
    expect(json.version).toBe(SAVE_VERSION)
    expect(json.version).toBe(27)

    const data = parseMatureFixture(raw)
    expect(data.version).toBe(SAVE_VERSION)
    expect(isValidSaveState(data.state)).toBe(true)
    expect(data.savedAt).toBe(MATURE_FIXTURE_SAVED_AT)
    expect(data.session).toBeNull()

    const adapter = createMemoryAdapter()
    adapter.setItem(SAVE_KEY, raw)
    const loaded = loadSave(adapter)
    expect(loaded).not.toBeNull()
    expect(loaded?.version).toBe(SAVE_VERSION)
    expect(loaded?.savedAt).toBe(MATURE_FIXTURE_SAVED_AT)
    expect(loaded?.session).toBeNull()

    const boot = loadBoot(adapter)
    expect(boot).not.toBeNull()
    expect(boot !== null && "state" in boot).toBe(true)
    if (boot !== null && "state" in boot) {
      expect(boot.state.day).toBe(56)
      expect(boot.state.phase).toBe("cup")
      expect(boot.state.creature).not.toBeNull()
      expect(boot.state.pendingRewards).toEqual([])
    }
  })

  test("fixture is synthetic, PII-free and Silver-capable", () => {
    const raw = loadMatureFixture()
    const data = parseMatureFixture(raw)
    expect(data.state.creature?.name).toBe("Fixture Ember")
    expect(raw).not.toMatch(/https?:\/\//)
    expect(raw).not.toMatch(/\b(?:localhost|127\.0\.0\.1)\b/)
    expect(data.state.ladder).toEqual({
      tier: "silver",
      subTier: "II",
      points: 18,
    })
    expect(data.state.claimedTiers).toEqual([])
    expect(data.state.pendingRewards).toEqual([])
    expect(data.state.stable).toEqual([])
    expect(data.state.day).toBe(56)
    expect(data.state.day % 7).toBe(0)
    expect(data.state.phase).toBe("cup")

    // A non-forfeit finalized Silver cup is what grants the league gift; the
    // fixture must be able to receive it on its next real cup.
    const granted = grantLeagueRewards(data.state, false)
    expect(granted.claimedTiers).toContain("silver")
    expect(granted.pendingRewards.map((egg) => egg.speciesId)).toEqual([
      "electric_hound",
      "fernstag",
    ])
  })

  test("the accordion seed adds one pending league egg to a validated fixture", () => {
    const raw = loadMatureFixture()
    const payload = accordionSeedPayload(raw)
    const data = parseMatureFixture(payload)
    expect(data.state.pendingRewards).toEqual([
      { speciesId: "electric_hound", seed: 4242 },
    ])
    expect(data.state.settings.seenHints).toEqual(["boss-koda", "boss-hesse"])
    expect(data.state.day).toBe(56)
    expect(payload).not.toBe(raw)
  })

  test("seed payload round-trips through the real save writer and isolates copies", () => {
    const raw = loadMatureFixture()
    expect(seedSavePayload(raw)).toBe(raw)
    const state = seedStorageState("http://127.0.0.1:4567/some/path", raw)
    expect(state.cookies).toEqual([])
    expect(state.origins).toEqual([
      {
        origin: "http://127.0.0.1:4567",
        localStorage: [{ name: SAVE_KEY, value: raw }],
      },
    ])
    const other = seedStorageState("http://127.0.0.1:4567", raw)
    expect(other).toEqual(state)
    expect(other).not.toBe(state)
    expect(other.origins[0]).not.toBe(state.origins[0])
    expect(other.origins[0]?.localStorage[0]).not.toBe(
      state.origins[0]?.localStorage[0],
    )
  })

  test("wrong-version fixtures fail with a clear setup error", () => {
    const parsed = JSON.parse(loadMatureFixture()) as Record<string, unknown>
    parsed.version = 25
    expect(() => parseMatureFixture(JSON.stringify(parsed))).toThrow(
      /unsupported save version 25; expected 27/,
    )
    parsed.version = 26
    expect(() => parseMatureFixture(JSON.stringify(parsed))).toThrow(
      /unsupported save version 26; expected 27/,
    )
    delete parsed.version
    expect(() => parseMatureFixture(JSON.stringify(parsed))).toThrow(
      /unsupported save version/,
    )
  })

  test("corrupt fixtures fail with a clear setup error", () => {
    expect(() => parseMatureFixture("{not json")).toThrow(
      /mature-ranch fixture is not valid JSON/,
    )
    const badDay = JSON.parse(loadMatureFixture()) as {
      state: { day: number }
    }
    badDay.state.day = 0
    expect(() => parseMatureFixture(JSON.stringify(badDay))).toThrow(
      /failed save validation/,
    )
    const missingState = {
      version: SAVE_VERSION,
      savedAt: MATURE_FIXTURE_SAVED_AT,
      session: null,
    }
    expect(() => parseMatureFixture(JSON.stringify(missingState))).toThrow(
      /failed save validation/,
    )
  })

  test("fixture module has no external package or network dependencies", () => {
    const source = readFileSync(join(import.meta.dir, "fixture.ts"), "utf8")
    const specifiers = [...source.matchAll(/from\s+"([^"]+)"/g)].map(
      (match) => match[1] ?? "",
    )
    expect(specifiers.length).toBeGreaterThan(0)
    for (const specifier of specifiers) {
      expect(specifier.startsWith("node:") || specifier.startsWith(".")).toBe(
        true,
      )
    }
    const raw = loadMatureFixture()
    expect(raw).not.toMatch(/https?:\/\//)
    expect(raw).not.toMatch(/\b(?:localhost|127\.0\.0\.1)\b/)
  })

  test("loadMatureFixture rejects a wrong-version or missing file", () => {
    const dir = mkdtempSync(join(tmpdir(), "mature-fixture-"))
    const bad = join(dir, "bad.json")
    const parsed = JSON.parse(loadMatureFixture()) as Record<string, unknown>
    parsed.version = 25
    writeFileSync(bad, JSON.stringify(parsed))
    expect(() => loadMatureFixture(bad)).toThrow(
      /unsupported save version 25; expected 27/,
    )
    expect(() => loadMatureFixture(join(dir, "missing.json"))).toThrow(
      /could not be read/,
    )
  })
})
