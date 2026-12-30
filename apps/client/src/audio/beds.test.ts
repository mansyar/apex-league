import { describe, expect, test } from "bun:test"
import { BED_SCENES, bedMeta } from "./beds"

describe("beds", () => {
  test("every scene maps to procedural D-major synthesis metadata", () => {
    for (const scene of BED_SCENES) {
      const meta = bedMeta[scene]
      expect(meta.key).toBe("D-major")
      expect(meta.bpm).toBeGreaterThan(0)
      expect(meta.character.length).toBeGreaterThan(0)
    }
  })

  test("the table covers exactly the three scene beds", () => {
    expect([...BED_SCENES].sort()).toEqual(["arena", "cup", "ranch"])
  })
})
