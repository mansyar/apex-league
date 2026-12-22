import { describe, expect, test } from "bun:test"
import { creatureFxLookForDna, creatureFxLookForRarityId } from "./looks"

describe("creature-fx rarity mapping (FR-3, AC-3)", () => {
  test("maps only gilded to the gilded look", () => {
    const look = creatureFxLookForRarityId("gilded")
    expect(look?.id).toBe("gilded")
    expect(creatureFxLookForRarityId("common")).toBeNull()
    expect(creatureFxLookForRarityId("uncommon")).toBeNull()
    expect(creatureFxLookForRarityId("rare")).toBeNull()
    expect(creatureFxLookForRarityId("epic")).toBeNull()
    expect(creatureFxLookForRarityId("legendary")).toBeNull()
    expect(creatureFxLookForRarityId("Gilded")).toBeNull()
    expect(creatureFxLookForRarityId("")).toBeNull()
    expect(creatureFxLookForRarityId("toString")).toBeNull()
    expect(creatureFxLookForRarityId("__proto__")).toBeNull()
    expect(creatureFxLookForRarityId(undefined)).toBeNull()
    expect(creatureFxLookForRarityId(null)).toBeNull()
  })

  test("look parameters are pure, finite constants", () => {
    const look = creatureFxLookForRarityId("gilded")
    expect(look).not.toBeNull()
    if (!look) return
    expect(look.id).toBe("gilded")
    for (const value of Object.values(look)) {
      if (typeof value === "number") {
        expect(Number.isFinite(value)).toBe(true)
      }
    }
    expect(creatureFxLookForRarityId("gilded")).toEqual(look)
  })

  test("DNA mapping requires a rarity array containing gilded", () => {
    expect(creatureFxLookForDna({ rarity: ["gilded"] })?.id).toBe("gilded")
    expect(creatureFxLookForDna({ rarity: ["common", "gilded"] })?.id).toBe(
      "gilded",
    )
    expect(creatureFxLookForDna({ rarity: ["common"] })).toBeNull()
    expect(creatureFxLookForDna({ rarity: [] })).toBeNull()
    expect(creatureFxLookForDna({ rarity: ["GILDED"] })).toBeNull()
    expect(creatureFxLookForDna({ rarity: ["gilded-ish"] })).toBeNull()
    expect(creatureFxLookForDna({ rarity: "gilded" })).toBeNull()
    expect(creatureFxLookForDna({ rarity: [1, "gilded"] })).toBeNull()
    expect(creatureFxLookForDna({})).toBeNull()
    expect(creatureFxLookForDna(undefined)).toBeNull()
    expect(creatureFxLookForDna(null)).toBeNull()
  })
})
