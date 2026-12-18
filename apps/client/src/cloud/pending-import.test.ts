/**
 * Pending-import authority sidecar (FR-3, NFR-1, NFR-5, AC-3): its own
 * storage key with injected storage, tolerant of malformed entries, and
 * never touching the save schema or trainer credentials.
 */
import { describe, expect, test } from "bun:test"
import { createMemoryAdapter, SAVE_KEY, type SaveAdapter } from "@apex/sim"
import { readCredentials, writeCredentials } from "./credentials"
import {
  clearOrphanPending,
  clearPendingImport,
  PENDING_IMPORT_KEY,
  readPendingImport,
  writePendingImport,
} from "./pending-import"

const TRAINER = { id: "trn_abc", name: "Ana", passphrase: "kestrel-42" }

describe("pending import sidecar", () => {
  test("absent reads as null", () => {
    const storage = createMemoryAdapter()
    expect(readPendingImport(storage)).toBeNull()
  })

  test("writes, reads back, and clears its own key", () => {
    const storage = createMemoryAdapter()
    expect(writePendingImport(storage, { savedAt: 1234 })).toBe(true)
    expect(PENDING_IMPORT_KEY).not.toBe(SAVE_KEY)
    expect(storage.getItem(PENDING_IMPORT_KEY)).not.toBeNull()
    expect(readPendingImport(storage)).toEqual({ savedAt: 1234 })
    clearPendingImport(storage)
    expect(readPendingImport(storage)).toBeNull()
    expect(storage.getItem(PENDING_IMPORT_KEY)).toBeNull()
  })

  test("leaves the save payload and credentials untouched (NFR-1)", () => {
    const storage = createMemoryAdapter()
    const save = '{"version":26,"state":{},"savedAt":7}'
    storage.setItem(SAVE_KEY, save)
    writeCredentials(storage, TRAINER)
    writePendingImport(storage, { savedAt: 1234 })
    expect(storage.getItem(SAVE_KEY)).toBe(save)
    expect(readCredentials(storage)).toEqual(TRAINER)
  })

  test("treats malformed or unreadable entries as absent", () => {
    const malformed = [
      "{oops",
      "null",
      "[]",
      "123",
      "{}",
      JSON.stringify({ savedAt: "soon" }),
      JSON.stringify({ savedAt: null }),
    ]
    for (const raw of malformed) {
      const storage = createMemoryAdapter()
      storage.setItem(PENDING_IMPORT_KEY, raw)
      expect(readPendingImport(storage)).toBeNull()
    }
    const broken: SaveAdapter = {
      getItem: () => {
        throw new Error("denied")
      },
      setItem: () => {},
      removeItem: () => {},
    }
    expect(readPendingImport(broken)).toBeNull()
  })

  test("a refused write reports false and never throws", () => {
    const storage: SaveAdapter = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota")
      },
      removeItem: () => {
        throw new Error("denied")
      },
    }
    expect(writePendingImport(storage, { savedAt: 1 })).toBe(false)
    expect(() => clearPendingImport(storage)).not.toThrow()
  })

  test("clears an orphaned marker only when the local save is absent (F5)", () => {
    const storage = createMemoryAdapter()
    storage.setItem(SAVE_KEY, '{"version":26,"state":{},"savedAt":7}')
    writePendingImport(storage, { savedAt: 1234 })
    clearOrphanPending(storage)
    expect(readPendingImport(storage)).toEqual({ savedAt: 1234 })
    storage.removeItem(SAVE_KEY)
    clearOrphanPending(storage)
    expect(readPendingImport(storage)).toBeNull()
  })
})
