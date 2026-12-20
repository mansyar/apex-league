import { describe, expect, test } from "bun:test"
import {
  DEFAULT_LIMIT,
  DEFAULT_OFFSET,
  isPageError,
  MAX_LIMIT,
  pageMeta,
  parsePageWindow,
} from "./pagination"

describe("shared pagination contract", () => {
  test("defaults to limit 100 and offset 0 when absent", () => {
    expect(parsePageWindow(undefined)).toEqual({
      limit: DEFAULT_LIMIT,
      offset: DEFAULT_OFFSET,
    })
    expect(parsePageWindow({})).toEqual({ limit: 100, offset: 0 })
    expect(DEFAULT_LIMIT).toBe(100)
    expect(MAX_LIMIT).toBe(100)
  })

  test("accepts boundaries and safe integers", () => {
    expect(parsePageWindow({ limit: "1", offset: "0" })).toEqual({
      limit: 1,
      offset: 0,
    })
    expect(parsePageWindow({ limit: "100", offset: "1000000" })).toEqual({
      limit: 100,
      offset: 1_000_000,
    })
  })

  test("rejects malformed and out-of-range limits", () => {
    for (const limit of ["", "0", "101", "abc", "1.5", "-1", " 1"]) {
      expect(parsePageWindow({ limit })).toEqual({
        error: "invalid_limit",
        field: "limit",
      })
    }
    expect(parsePageWindow({ limit: ["1"] })).toEqual({
      error: "invalid_limit",
      field: "limit",
    })
  })

  test("rejects malformed, negative, decimal, and unsafe offsets", () => {
    for (const offset of [
      "",
      "-1",
      "1.5",
      "abc",
      " 0",
      "9007199254740992",
      "999999999999999999999",
    ]) {
      expect(parsePageWindow({ offset })).toEqual({
        error: "invalid_offset",
        field: "offset",
      })
    }
  })

  test("names limit first when both values are invalid", () => {
    expect(parsePageWindow({ limit: "0", offset: "-1" })).toEqual({
      error: "invalid_limit",
      field: "limit",
    })
  })

  test("isPageError distinguishes errors from valid windows", () => {
    expect(isPageError(parsePageWindow({}))).toBe(false)
    expect(isPageError(parsePageWindow({ limit: "0" }))).toBe(true)
  })

  test("computes hasMore from the requested offset and returned page length", () => {
    expect(pageMeta({ limit: 10, offset: 0 }, 10, 25)).toEqual({
      total: 25,
      limit: 10,
      offset: 0,
      hasMore: true,
    })
    expect(pageMeta({ limit: 10, offset: 20 }, 5, 25)).toEqual({
      total: 25,
      limit: 10,
      offset: 20,
      hasMore: false,
    })
    expect(pageMeta({ limit: 10, offset: 30 }, 0, 25)).toEqual({
      total: 25,
      limit: 10,
      offset: 30,
      hasMore: false,
    })
  })
})
