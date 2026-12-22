import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import * as THREE from "three"
import { ShaderLib } from "three"
import { createCreatureFxRigUniforms } from "./clock"
import {
  CREATURE_FX_DEPTH_DISCARD_INJECTION,
  CREATURE_FX_DEPTH_VERTEX_INJECTION,
  CREATURE_FX_DISSOLVE_INJECTION,
  CREATURE_FX_SHIMMER_INJECTION,
  CREATURE_FX_VERTEX_DECLARATION,
  CREATURE_FX_VERTEX_INJECTION,
  creatureFxDepthFragmentHeader,
  creatureFxFragmentHeader,
  creatureFxVoxelHashCpu,
} from "./glsl"
import { creatureFxLookForRarityId } from "./looks"
import {
  CREATURE_FX_MATERIAL_LOOK_KEY,
  creatureFxProgramCacheKey,
  injectCreatureFxMaterial,
} from "./material"

describe("creature-fx procedural GLSL (FR-4, FR-6, NFR-2)", () => {
  test("fragment source is deterministic and purely procedural", () => {
    const look = creatureFxLookForRarityId("gilded")
    expect(look).not.toBeNull()
    if (!look) return
    const first = creatureFxFragmentHeader(look)
    const second = creatureFxFragmentHeader(look)
    expect(first).toBe(second)
    expect(first).toContain("atmosphereHash12")
    expect(first).toContain("fxFresnel")
    expect(first).toContain("floor(localPos)")
    expect(first).toContain("uCreatureFxTime")
    expect(first).toContain("uCreatureFxReduced")
    expect(first).toContain("uCreatureFxDissolve")
    expect(first).toContain("uCreatureFxReconstruct")
    expect(first).not.toMatch(
      /sampler|texture\s*\(|Math\.random|Date\.|performance\./,
    )
  })

  test("vertex hook records voxel-local position without replacing Lambert", () => {
    expect(CREATURE_FX_VERTEX_DECLARATION).toContain(
      "varying vec3 vCreatureFxLocal",
    )
    expect(CREATURE_FX_VERTEX_INJECTION).toContain(
      "vCreatureFxLocal = transformed - objectNormal * 0.01",
    )
    expect(CREATURE_FX_DEPTH_VERTEX_INJECTION).toContain(
      "vCreatureFxLocal = transformed - normal * 0.01",
    )
    const lambert = ShaderLib.lambert.vertexShader
    expect(lambert).toContain("#include <begin_vertex>")
    expect(lambert.indexOf("#include <beginnormal_vertex>")).toBeLessThan(
      lambert.indexOf("#include <begin_vertex>"),
    )
    expect(ShaderLib.depth.vertexShader).toContain("#include <begin_vertex>")
  })

  test("inward-normal bias keeps integer face samples in the interior cell", () => {
    // A +X voxel face at x = 1.0 belongs to cell 0 ([0, 1)); the inward bias
    // moves the sample to 0.99 before floor() instead of landing on cell 1.
    expect(creatureFxVoxelHashCpu(1 - 0.01, 0, 0)).toBe(
      creatureFxVoxelHashCpu(0.5, 0, 0),
    )
    expect(creatureFxVoxelHashCpu(1, 0, 0)).not.toBe(
      creatureFxVoxelHashCpu(0.99, 0, 0),
    )
    // A -X voxel face at x = 0.0 moves inward to 0.01, also cell 0.
    expect(creatureFxVoxelHashCpu(0 - -1 * 0.01, 0, 0)).toBe(
      creatureFxVoxelHashCpu(0.5, 0, 0),
    )
  })

  test("shadow-pass depth GLSL mirrors the voxel erosion discard", () => {
    const first = creatureFxDepthFragmentHeader()
    const second = creatureFxDepthFragmentHeader()
    expect(first).toBe(second)
    expect(first).toContain("uCreatureFxDissolve")
    expect(first).toContain("uCreatureFxReconstruct")
    expect(first).toContain("creatureFxVoxelHash")
    expect(first).toContain("creatureFxErosionCut")
    expect(first).toContain("varying vec3 vCreatureFxLocal")
    expect(first).not.toMatch(
      /sampler|texture\s*\(|uCreatureFxTime|creatureFxGlint|Math\.random/,
    )
    expect(CREATURE_FX_DEPTH_DISCARD_INJECTION).toContain("discard")
    expect(CREATURE_FX_DEPTH_DISCARD_INJECTION).toContain(
      "creatureFxVoxelHash(vCreatureFxLocal)",
    )
    expect(ShaderLib.depth.fragmentShader).toContain(
      "#include <clipping_planes_fragment>",
    )
  })

  test("shimmer and inert dissolve chunks stay anchored to stock stages", () => {
    expect(CREATURE_FX_SHIMMER_INJECTION).toContain("gl_FragColor.rgb +=")
    expect(CREATURE_FX_SHIMMER_INJECTION).toContain("uCreatureFxReduced")
    expect(CREATURE_FX_DISSOLVE_INJECTION).toContain("discard")
    expect(CREATURE_FX_DISSOLVE_INJECTION).toContain("uCreatureFxDissolve")
    expect(CREATURE_FX_DISSOLVE_INJECTION).toContain("uCreatureFxReconstruct")
  })

  test("CPU voxel hash mirror is deterministic and cell-quantized", () => {
    const row = [0, 1, 2, 3, 4, 5].map((x) => creatureFxVoxelHashCpu(x, 0, 0))
    expect(row.map((value) => value.toFixed(9))).toEqual([
      "0.224044865",
      "0.887246121",
      "0.698816865",
      "0.457372500",
      "0.616951885",
      "0.337017329",
    ])
    expect(creatureFxVoxelHashCpu(1.7, -2.3, 5.9)).toBe(
      creatureFxVoxelHashCpu(1.1, -2.9, 5.2),
    )
    expect(creatureFxVoxelHashCpu(1.7, -2.3, 5.9).toFixed(9)).toBe(
      "0.002363267",
    )
    expect(creatureFxVoxelHashCpu(Number.NaN, Infinity, 0)).toBe(
      creatureFxVoxelHashCpu(0, 0, 0),
    )
    for (let x = -4; x <= 4; x += 1) {
      for (let y = -4; y <= 4; y += 1) {
        const value = creatureFxVoxelHashCpu(x, y, x - y)
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThan(1)
      }
    }
    expect(creatureFxVoxelHashCpu(0, 0, 0)).not.toBe(
      creatureFxVoxelHashCpu(1, 0, 0),
    )
  })

  test("program cache keys are stable and distinct per mapped look", () => {
    const gilded = creatureFxProgramCacheKey("gilded")
    expect(gilded).toBe("creature-fx-lambert-v1-gilded")
    expect(gilded).toBe(creatureFxProgramCacheKey("gilded"))
    expect(gilded).not.toBe(creatureFxProgramCacheKey("other"))
    const stock = new THREE.MeshLambertMaterial()
    expect(stock.customProgramCacheKey()).not.toBe(gilded)
    const material = new THREE.MeshLambertMaterial()
    const look = creatureFxLookForRarityId("gilded")
    if (!look) throw new Error("missing gilded look")
    expect(
      injectCreatureFxMaterial(material, look, createCreatureFxRigUniforms()),
    ).toBe(true)
    expect(material.customProgramCacheKey()).toBe(gilded)
    expect(material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]).toBe("gilded")
  })

  test("creature-fx sources contain no wall clock or Math.random", () => {
    const dir = import.meta.dir
    const files = readdirSync(dir).filter(
      (name) => name.endsWith(".ts") && !name.endsWith(".test.ts"),
    )
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      const source = readFileSync(join(dir, file), "utf8")
      expect(source).not.toMatch(/Math\.random\s*\(/)
      expect(source).not.toMatch(/Date\.now\s*\(/)
      expect(source).not.toMatch(/new Date\s*\(/)
      expect(source).not.toMatch(/performance\.now\s*\(/)
    }
  })
})
