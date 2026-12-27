import { expect, test } from "bun:test"
import { generate } from "../archetype"
import { SERPENT_GRID } from "../serpent"
import { voxelize } from "../voxelizer"

// Roster Wave 6 boundary fuzz (gate slice first three seeds; full list via
// APEX_FUZZ_SWEEP=full). Mirrors the Wave 5 shards so parallel tests split work.
const FULL_CHUNK = [30, 31, 32, 33, 34, 35, 36, 37, 38, 39]
const CHUNK =
  process.env.APEX_FUZZ_SWEEP === "full" ? FULL_CHUNK : FULL_CHUNK.slice(0, 3)

test("no serpent voxel touches the grid boundary over the gate slice (full list via APEX_FUZZ_SWEEP=full)", () => {
  const R = SERPENT_GRID - 1
  let violations = 0
  for (const seed of CHUNK) {
    const { build } = generate("serpent", seed)
    const grid = voxelize(build.fields, SERPENT_GRID)
    for (const part of grid.parts) {
      for (const [x, y, z] of part.voxels) {
        if (x === 0 || y === 0 || z === 0 || x === R || y === R || z === R)
          violations++
      }
    }
  }
  expect(violations).toBe(0)
}, 120000)
