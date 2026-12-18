import { describe, expect, test } from "bun:test"
import {
  DEFAULT_DATABASE_PATH,
  DEFAULT_LIVE_MAX_ROOMS,
  databasePath,
  liveMaxRooms,
} from "./env"

describe("boot environment", () => {
  test("reads DATABASE_PATH when it is set", () => {
    expect(databasePath({ DATABASE_PATH: "/var/lib/apex/apex.sqlite" })).toBe(
      "/var/lib/apex/apex.sqlite",
    )
  })

  test("trims a padded value rather than opening a path with spaces in it", () => {
    expect(databasePath({ DATABASE_PATH: "  /data/apex.sqlite\n" })).toBe(
      "/data/apex.sqlite",
    )
  })

  test("falls back to a local development file when the variable is unset", () => {
    expect(databasePath({})).toBe(DEFAULT_DATABASE_PATH)
    // An empty value is a misconfiguration, not a request for the default:
    // treat it as unset rather than trying to open the working directory.
    expect(databasePath({ DATABASE_PATH: "   " })).toBe(DEFAULT_DATABASE_PATH)
  })
})

describe("LIVE_MAX_ROOMS", () => {
  test("defaults to 100 when unset or blank", () => {
    expect(DEFAULT_LIVE_MAX_ROOMS).toBe(100)
    expect(liveMaxRooms({})).toBe(100)
    // A blank line in a compose file is an omitted variable, not a zero cap.
    expect(liveMaxRooms({ LIVE_MAX_ROOMS: "" })).toBe(100)
    expect(liveMaxRooms({ LIVE_MAX_ROOMS: "   " })).toBe(100)
  })

  test("accepts a positive integer, trimmed", () => {
    expect(liveMaxRooms({ LIVE_MAX_ROOMS: "1" })).toBe(1)
    expect(liveMaxRooms({ LIVE_MAX_ROOMS: "250\n" })).toBe(250)
  })

  test("fails boot naming the variable for any invalid value", () => {
    // Zero would silently refuse every room, and a fractional or negative
    // value is a typo; dying at boot names the mistake where it can be fixed.
    for (const value of ["0", "-1", "1.5", "many", "1e2", "0x10"]) {
      expect(() => liveMaxRooms({ LIVE_MAX_ROOMS: value })).toThrow(
        /LIVE_MAX_ROOMS/,
      )
    }
  })
})
