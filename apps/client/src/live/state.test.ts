import { describe, expect, test } from "bun:test"
import {
  errorCopy,
  isRoomEntryError,
  type LiveStatus,
  statusCopy,
  verdictCopy,
} from "./state"

const STATUSES: LiveStatus[] = [
  "idle",
  "connecting",
  "waiting",
  "ready",
  "fighting",
  "verdict",
  "error",
  "closed",
]

describe("statusCopy", () => {
  test("names every state with a distinct, quiet sentence", () => {
    const lines = STATUSES.map(statusCopy)
    expect(new Set(lines).size).toBe(STATUSES.length)
    for (const line of lines) expect(line.endsWith("!")).toBe(false)
  })
})

describe("errorCopy", () => {
  test("maps typed codes to coach language", () => {
    expect(errorCopy("bad_passphrase")).toContain("passphrase")
    expect(errorCopy("room_full")).toContain("full")
    expect(errorCopy("no_save").toLowerCase()).toContain("save")
    expect(errorCopy("no_save")).not.toContain("no_save")
    expect(errorCopy("invalid_save").toLowerCase()).toContain("cloud save")
    expect(errorCopy("invalid_save")).not.toContain("invalid_save")
    expect(errorCopy("duplicate_code").toLowerCase()).toContain("room code")
    expect(errorCopy("duplicate_code")).not.toContain("duplicate_code")
    expect(errorCopy("duplicate_code")).not.toBe(
      "The channel could not complete that request.",
    )
  })

  test("an unknown code never echoes server text", () => {
    expect(errorCopy("weird_code_42")).toBe(
      "The channel could not complete that request.",
    )
  })
})

describe("isRoomEntryError", () => {
  test("classifies all pre-start entry and handshake rejection codes as true", () => {
    const entryCodes = [
      "bad_code",
      "bad_passphrase",
      "no_save",
      "invalid_save",
      "room_not_found",
      "room_full",
      "duplicate_code",
      "duplicate_join",
      "malformed",
      "transport",
    ]
    for (const code of entryCodes) {
      expect(isRoomEntryError(code)).toBe(true)
    }
  })

  test("classifies in-room, terminal, and unknown codes as false", () => {
    for (const code of [
      "not_ready",
      "match_over",
      "stale_intent",
      "",
      "unknown",
      "weird_code_42",
    ]) {
      expect(isRoomEntryError(code)).toBe(false)
    }
  })
})

describe("verdictCopy", () => {
  test("a knockout reads from the local seat", () => {
    expect(
      verdictCopy({ code: "ABCD", reason: "ko", winnerSeat: 0 }, 0, ["A", "B"])
        .title,
    ).toBe("Victory")
    expect(
      verdictCopy({ code: "ABCD", reason: "ko", winnerSeat: 1 }, 0, ["A", "B"])
        .title,
    ).toBe("Defeat")
  })

  test("a forfeit keeps the winner explicit", () => {
    const win = verdictCopy(
      { code: "ABCD", reason: "forfeit", winnerSeat: 0 },
      0,
      ["A", "B"],
    )
    expect(win.title).toBe("Opponent forfeited")
    expect(win.sub).toContain("B")
    expect(
      verdictCopy({ code: "ABCD", reason: "forfeit", winnerSeat: 1 }, 0, [
        "A",
        "B",
      ]).title,
    ).toBe("You forfeited")
  })

  test("a draw and a double leave name both trainers fairly", () => {
    expect(
      verdictCopy({ code: "ABCD", reason: "double_ko", winnerSeat: null }, 0, [
        "A",
        "B",
      ]).title,
    ).toBe("Draw")
    expect(
      verdictCopy({ code: "ABCD", reason: "forfeit", winnerSeat: null }, 0, [
        "A",
        "B",
      ]).title,
    ).toBe("Bout cancelled")
  })

  test("a verdict before seating completed uses neutral copy", () => {
    expect(
      verdictCopy({ code: "ABCD", reason: "ko", winnerSeat: 0 }, null, [
        "A",
        "B",
      ]),
    ).toEqual({
      title: "Bout ended",
      sub: "The bout ended before seating completed.",
    })
    expect(
      verdictCopy({ code: "ABCD", reason: "forfeit", winnerSeat: 1 }, null, [
        "A",
        "B",
      ]),
    ).toEqual({
      title: "Bout ended",
      sub: "The bout ended before seating completed.",
    })
  })
})
