import { describe, expect, spyOn, test } from "bun:test"
import * as THREE from "three"
import { AtmosphereController } from "./controller"
import {
  computeGrassPlacements,
  createGrassTuftGeometry,
  createRanchGrass,
  createRanchGrassMaterial,
  disposeGrass,
  GRASS_BLADE_HEIGHT,
  GRASS_CLEARING_RADIUS,
  GRASS_COUNT,
  GRASS_DRY,
  GRASS_LUSH,
  GRASS_OUTER_RADIUS,
  GRASS_PILE_CLEAR_RADIUS,
  GRASS_PILE_POS,
  GRASS_SEED,
  GRASS_TIP_TINT,
  isGrassVisibleForBlend,
  setGrassTime,
} from "./grass"
import { GROUND_DRY_EARTH, GROUND_LUSH } from "./ground"

describe("computeGrassPlacements", () => {
  test("fixed full-density count, same on every call", () => {
    expect(GRASS_COUNT).toBe(3200)
    expect(computeGrassPlacements().length).toBe(GRASS_COUNT)
    expect(computeGrassPlacements(7).length).toBe(GRASS_COUNT)
  })

  test("deterministic: same seed identical, different seed differs", () => {
    const a = computeGrassPlacements(1234)
    const b = computeGrassPlacements(1234)
    expect(b).toEqual(a)
    const c = computeGrassPlacements(4321)
    expect(c[0]).not.toEqual(a[0])
    expect(c).not.toEqual(a)
  })

  test("clearing, pile disc, and outer radius hold for every tuft", () => {
    expect(GRASS_CLEARING_RADIUS).toBeGreaterThanOrEqual(2.2)
    expect(GRASS_OUTER_RADIUS).toBe(15)
    for (const p of computeGrassPlacements()) {
      const r = Math.hypot(p.x, p.z)
      expect(r).toBeGreaterThanOrEqual(GRASS_CLEARING_RADIUS)
      expect(r).toBeLessThanOrEqual(GRASS_OUTER_RADIUS)
      expect(
        Math.hypot(p.x - GRASS_PILE_POS.x, p.z - GRASS_PILE_POS.z),
      ).toBeGreaterThanOrEqual(GRASS_PILE_CLEAR_RADIUS)
      expect(Number.isFinite(p.rotY)).toBe(true)
      expect(p.scale).toBeGreaterThan(0)
      expect(p.tone).toBeGreaterThanOrEqual(0)
      expect(p.tone).toBeLessThanOrEqual(1)
    }
  })

  test("the pile exclusion mirrors the dressing PILE_POS landmark", () => {
    expect(GRASS_PILE_POS).toEqual({ x: -2.4, z: 0.4 })
    expect(GRASS_PILE_CLEAR_RADIUS).toBe(0.9)
  })

  test("no viewport branching by construction (no window in the module)", async () => {
    const source = await Bun.file(new URL("./grass.ts", import.meta.url)).text()
    expect(source).not.toContain("window")
    expect(source).not.toContain("innerWidth")
    expect(source).not.toContain("devicePixelRatio")
    expect(source).not.toContain("Math.random")
  })
})

describe("createGrassTuftGeometry", () => {
  test("six tapered blades with normals and uv height", () => {
    const geometry = createGrassTuftGeometry()
    const position = geometry.getAttribute("position")
    const normal = geometry.getAttribute("normal")
    const uv = geometry.getAttribute("uv")
    expect(position.count).toBe(18) // 6 blades × 3 verts, 1 triangle each
    expect(normal.count).toBe(18)
    expect(uv.count).toBe(18)
    expect(GRASS_BLADE_HEIGHT).toBe(0.72)
  })
})

describe("createRanchGrass", () => {
  test("creates the named single-draw InstancedMesh at full density", () => {
    const grass = createRanchGrass()
    expect(grass.name).toBe("ranch-grass")
    expect(grass.count).toBe(GRASS_COUNT)
    expect(grass.castShadow).toBe(false)
    expect(grass.frustumCulled).toBe(false)
    expect(grass.instanceColor?.count).toBe(GRASS_COUNT)
    const material = grass.material as THREE.MeshLambertMaterial
    expect(material.isMeshLambertMaterial).toBe(true)
    expect(material.side).toBe(THREE.DoubleSide)
  })

  test("seeded placement lands in the instance matrices", () => {
    const grass = createRanchGrass(99)
    const placements = computeGrassPlacements(99)
    const matrix = new THREE.Matrix4()
    grass.getMatrixAt(0, matrix)
    const pos = new THREE.Vector3().setFromMatrixPosition(matrix)
    const first = placements[0] as (typeof placements)[number]
    expect(pos.x).toBeCloseTo(first.x, 6)
    expect(pos.z).toBeCloseTo(first.z, 6)
  })
})

describe("grass wind material", () => {
  test("onBeforeCompile injects world-space gust wind and tip gradient", () => {
    const material = createRanchGrassMaterial()
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: "#include <begin_vertex>\n#include <project_vertex>\n",
      fragmentShader: "#include <color_fragment>\n",
    }
    ;(material.onBeforeCompile as unknown as (s: typeof shader) => void)(shader)
    expect(shader.vertexShader).toContain("instanceMatrix")
    expect(shader.vertexShader).toContain("atmosphereHash12")
    expect(shader.vertexShader).toContain("uGrassTime")
    expect(shader.vertexShader).toContain("vGrassH")
    expect(shader.fragmentShader).toContain("uGrassTipTint")
    expect(shader.fragmentShader).toContain("vGrassH")
    expect(shader.uniforms.uGrassTime).toBeDefined()
    const tip = shader.uniforms.uGrassTipTint?.value as THREE.Color
    expect(tip.r).toBeGreaterThan(tip.b) // warm dry tips
    expect(GRASS_TIP_TINT.r).toBeCloseTo(1.35, 12)
  })

  test("wind bend recomputes gl_Position after the real project_vertex chunk", () => {
    const material = createRanchGrassMaterial()
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: THREE.ShaderLib.lambert.vertexShader,
      fragmentShader: THREE.ShaderLib.lambert.fragmentShader,
    }
    ;(material.onBeforeCompile as unknown as (s: typeof shader) => void)(shader)
    // Expand the real three.js chunks the way the WebGLProgram does.
    const expanded = shader.vertexShader
      .replace("#include <begin_vertex>", THREE.ShaderChunk.begin_vertex)
      .replace("#include <project_vertex>", THREE.ShaderChunk.project_vertex)
    const glPosition = "gl_Position = projectionMatrix * mvPosition;"
    const firstGlPosition = expanded.indexOf(glPosition)
    const bend = expanded.indexOf("mvPosition.xyz +=")
    const secondGlPosition = expanded.indexOf(
      glPosition,
      firstGlPosition + glPosition.length,
    )
    expect(firstGlPosition).toBeGreaterThanOrEqual(0)
    expect(bend).toBeGreaterThan(firstGlPosition)
    expect(secondGlPosition).toBeGreaterThan(bend)
  })

  test("two materials inject identical shader text", () => {
    const headers: string[] = []
    for (const material of [
      createRanchGrassMaterial(),
      createRanchGrassMaterial(),
    ]) {
      const shader = {
        uniforms: {} as Record<string, { value: unknown }>,
        vertexShader: "#include <begin_vertex>\n#include <project_vertex>\n",
        fragmentShader: "#include <color_fragment>\n",
      }
      ;(material.onBeforeCompile as unknown as (s: typeof shader) => void)(
        shader,
      )
      headers.push(shader.vertexShader + shader.fragmentShader)
    }
    expect(headers[0]).toBe(headers[1])
  })

  test("uGrassTime follows supplied time and freezes with the controller", () => {
    const grass = createRanchGrass()
    const material = grass.material as THREE.MeshLambertMaterial
    const uniform = material.userData.uGrassTime as { value: number }
    const controller = new AtmosphereController()

    setGrassTime(grass, controller.update(0.5, false))
    expect(uniform.value).toBe(0.5)
    // Reduced motion: controller time frozen ⇒ uniform frozen, bit-equal,
    // and re-applying the same frozen time is idempotent.
    const frozen = controller.update(10, true)
    setGrassTime(grass, frozen)
    setGrassTime(grass, frozen)
    expect(Object.is(uniform.value, frozen)).toBe(true)
    // Resume continues from the frozen time.
    setGrassTime(grass, controller.update(0.25, false))
    expect(uniform.value).toBe(0.75)
    // Non-finite never poisons the uniform.
    setGrassTime(grass, Number.NaN)
    expect(uniform.value).toBe(0.75)
  })
})

describe("grass palette and blend", () => {
  test("lush and dry stops harmonize with the ground palette", () => {
    expect(GRASS_LUSH).toBe(GROUND_LUSH)
    expect(GRASS_DRY).toBe(GROUND_DRY_EARTH)
  })

  test("visible only above the ranch-blend hide threshold (arena rule)", () => {
    expect(GRASS_SEED).toBe(20261220)
    expect(isGrassVisibleForBlend(1)).toBe(true)
    expect(isGrassVisibleForBlend(0.002)).toBe(true)
    expect(isGrassVisibleForBlend(0.001)).toBe(false)
    expect(isGrassVisibleForBlend(0)).toBe(false)
    expect(isGrassVisibleForBlend(Number.NaN)).toBe(false)
  })
})

describe("disposeGrass", () => {
  test("disposes instance buffers, geometry, and material (spyable)", () => {
    const grass = createRanchGrass()
    const meshDispose = spyOn(grass, "dispose")
    const geometryDispose = spyOn(grass.geometry, "dispose")
    const materialDispose = spyOn(
      grass.material as THREE.MeshLambertMaterial,
      "dispose",
    )
    disposeGrass(grass)
    expect(meshDispose).toHaveBeenCalledTimes(1)
    expect(geometryDispose).toHaveBeenCalledTimes(1)
    expect(materialDispose).toHaveBeenCalledTimes(1)
  })
})
