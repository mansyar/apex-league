/**
 * Status classification (FR-4, FR-5): only reachability and credentials have
 * their own states; every other refusal is the distinct `error` status, while
 * a missing cloud save stays the quiet `ahead` state it always was.
 */
import { describe, expect, test } from "bun:test"
import { createCloudApi } from "./api"
import { statusForFailure } from "./status"

describe("cloud status classification", () => {
  test("offline stays offline", () => {
    expect(statusForFailure({ reason: "offline" })).toEqual({ kind: "offline" })
  })

  test("an unauthorized response stays locked", () => {
    expect(statusForFailure({ reason: "unauthorized" })).toEqual({
      kind: "locked",
    })
  })

  test("a missing cloud save stays ahead, not an error", () => {
    expect(statusForFailure({ reason: "not-found" })).toEqual({
      kind: "ahead",
    })
  })

  test("413, 409 and 500 responses all settle on the distinct error status", async () => {
    for (const status of [413, 409, 500]) {
      const api = createCloudApi({
        origin: "https://api.example.test",
        fetch: async () =>
          new Response(JSON.stringify({ error: "request_failed" }), {
            status,
            headers: { "content-type": "application/json" },
          }),
        signal: () => undefined,
      })
      const result = await api.pull("trn_abc", "kestrel-42")
      expect(result.ok).toBe(false)
      if (result.ok) throw new Error("expected the pull to fail")
      expect(statusForFailure(result)).toEqual({ kind: "error" })
    }
  })

  test("a rejected failure also settles on error", () => {
    expect(statusForFailure({ reason: "rejected" })).toEqual({
      kind: "error",
    })
    expect(statusForFailure({ reason: "conflict" })).toEqual({
      kind: "error",
    })
  })
})
