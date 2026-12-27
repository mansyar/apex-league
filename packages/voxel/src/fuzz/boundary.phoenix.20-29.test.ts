import { expect, test } from "bun:test"
import { generate } from "../archetype"
import { PHOENIX_GRID } from "../phoenix"
import { voxelize } from "../voxelizer"

// Roster Wave 6 boundary fuzz (gate slice first three seeds; full list via
// APEX_FUZZ_SWEEP=full). Mirrors the Wave 5 shards so parallel tests split work.
const FULL_CHUNK = [20, 21, 22, 23, 24, 25, 26, 27, 28, 29]
const CHUNK =
  process.env.APEX_FUZZ_SWEEP === "full" ? FULL_CHUNK : FULL_CHUNK.slice(0, 3)

test("no phoenix voxel touches the grid boundary over the gate slice (full list via APEX_FUZZ_SWEEP=full)", () => {
  const R = PHOENIX_GRID - 1
  let violations = 0
  for (const seed of CHUNK) {
    const { build } = generate("phoenix", seed)
    const grid = voxelize(build.fields, PHOENIX_GRID)
    for (const part of grid.parts) {
      for (const [x, y, z] of part.voxels) {
        if (x === 0 || y === 0 || z === 0 || x === R || y === R || z === R)
          violations++
      }
    }
  }
  expect(violations).toBe(0)
}, 120000)
