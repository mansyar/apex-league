import { describe, expect, test } from "bun:test"
import { getMove, getSpecies } from "@apex/sim"
import { humanizeId, moveDisplayName, speciesDisplayName } from "./labels"

describe("humanizeId", () => {
  test("converts snake_case and hyphenated ids to readable title case", () => {
    expect(humanizeId("flare_dart")).toBe("Flare Dart")
    expect(humanizeId("future-solar-lance")).toBe("Future Solar Lance")
    expect(humanizeId("  cinder__burst  ")).toBe("Cinder Burst")
  })

  test("preserves uppercase acronyms and handles empty or punctuation-only ids", () => {
    expect(humanizeId("ATK Up")).toBe("ATK Up")
    expect(humanizeId("")).toBe("")
    expect(humanizeId("___")).toBe("")
  })
})

describe("moveDisplayName and speciesDisplayName", () => {
  test("resolves known move and species ids via @apex/sim", () => {
    const basic = getMove("basic")
    const drake = getSpecies("fire_drake")
    expect(basic).toBeDefined()
    expect(drake).toBeDefined()
    expect(moveDisplayName("basic")).toBe(basic?.displayName ?? "")
    expect(speciesDisplayName("fire_drake")).toBe(drake?.displayName ?? "")
  })

  test("falls back gracefully without throwing or leaking underscores on unknown future ids", () => {
    expect(moveDisplayName("future_solar_lance")).toBe("Future Solar Lance")
    expect(moveDisplayName("future_solar_lance")).not.toContain("_")
    expect(speciesDisplayName("storm_wyrm")).toBe("Storm Wyrm")
    expect(speciesDisplayName("storm_wyrm")).not.toContain("_")
  })
})
