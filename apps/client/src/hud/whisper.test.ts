import { describe, expect, test } from "bun:test"
import { advanceWhisper, trainingWhisper } from "./whisper"

describe("the espresso whispers", () => {
  test("names the assigned program and the cleared state truthfully", () => {
    expect(trainingWhisper("sprint")).toBe("Sprint Work set for tonight.")
    expect(trainingWhisper("power")).toBe("Power Lifting set for tonight.")
    expect(trainingWhisper(null)).toBe("Training cleared for tonight.")
  })

  test("names the new day after Advance Day settles", () => {
    expect(advanceWhisper(57)).toBe("Day 57 begins at first light.")
  })
})
