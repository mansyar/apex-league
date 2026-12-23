import { describe, expect, test } from "bun:test"
import { readdirSync, statSync } from "node:fs"
import { join } from "node:path"

const CAP_BYTES = 12 * 1024

const MODULE_FILES = [
  "broker.ts",
  "compute.ts",
  "protocol.ts",
  "worker-handler.ts",
  "worker.ts",
]

describe("voxel worker module cap", () => {
  test("every voxel worker module stays within the 12 KB worker sub-cap", () => {
    const dir = import.meta.dir
    const names = readdirSync(dir).filter(
      (name) => name.endsWith(".ts") && !name.includes(".test."),
    )
    for (const expected of MODULE_FILES) {
      expect(names).toContain(expected)
    }
    for (const name of names) {
      const bytes = statSync(join(dir, name)).size
      expect(`${name}:${bytes <= CAP_BYTES}`).toBe(`${name}:true`)
    }
  })
})
