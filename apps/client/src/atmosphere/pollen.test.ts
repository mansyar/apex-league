import { describe, expect, spyOn, test } from "bun:test"
import * as THREE from "three"
import { AtmosphereController } from "./controller"
import {
  computePollenPlacements,
  createRanchPollen,
  disposePollen,
  isPollenVisibleForBlend,
  POLLEN_COLOR,
  POLLEN_COUNT,
  POLLEN_FRAGMENT_SHADER,
  POLLEN_MAX_Y,
  POLLEN_MIN_Y,
  POLLEN_PEAK_ALPHA,
  POLLEN_POINT_SCALE,
  POLLEN_RADIUS,
  POLLEN_SEED,
  POLLEN_VERTEX_SHADER,
  setPollenTime,
} from "./pollen"

describe("computePollenPlacements", () => {
  test("fixed full-density count, same on every call", () => {
    expect(POLLEN_COUNT).toBe(900)
    expect(computePollenPlacements().length).toBe(POLLEN_COUNT)
    expect(computePollenPlacements(7).length).toBe(POLLEN_COUNT)
  })

  test("deterministic: same seed identical, different seed differs", () => {
    const a = computePollenPlacements(1234)
    expect(computePollenPlacements(1234)).toEqual(a)
    const b = computePollenPlacements(4321)
    expect(b[0]).not.toEqual(a[0])
    expect(b).not.toEqual(a)
  })

  test("every base position is inside the ranch volume band", () => {
    expect(POLLEN_RADIUS).toBe(12)
    expect(POLLEN_MIN_Y).toBe(0.3)
    expect(POLLEN_MAX_Y).toBe(3.5)
    for (const p of computePollenPlacements()) {
      expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(POLLEN_RADIUS)
      expect(p.y).toBeGreaterThanOrEqual(POLLEN_MIN_Y)
      expect(p.y).toBeLessThanOrEqual(POLLEN_MAX_Y)
      expect(p.driftAmp).toBeGreaterThan(0)
      expect(p.size).toBeGreaterThan(0)
    }
  })

  test("no viewport branching or unseeded randomness by construction", async () => {
    const source = await Bun.file(
      new URL("./pollen.ts", import.meta.url),
    ).text()
    expect(source).not.toContain("window")
    expect(source).not.toContain("innerWidth")
    expect(source).not.toContain("devicePixelRatio")
    expect(source).not.toContain("Math.random")
  })
})

describe("createRanchPollen", () => {
  test("creates the named additive Points cloud at full density", () => {
    const pollen = createRanchPollen()
    expect(pollen.name).toBe("ranch-pollen")
    expect(pollen.frustumCulled).toBe(false)
    expect(pollen.geometry.getAttribute("position").count).toBe(POLLEN_COUNT)
    expect(pollen.geometry.getAttribute("aPollen").count).toBe(POLLEN_COUNT)
    expect(pollen.geometry.getAttribute("aPollen").itemSize).toBe(4)
    expect(pollen.geometry.getAttribute("aSize").count).toBe(POLLEN_COUNT)
    const material = pollen.material as THREE.ShaderMaterial
    expect(material.isShaderMaterial).toBe(true)
    expect(material.blending).toBe(THREE.AdditiveBlending)
    expect(material.depthWrite).toBe(false)
    expect(material.depthTest).toBe(true)
    expect(material.transparent).toBe(true)
    expect(material.uniforms.uTime?.value).toBe(0)
    expect(material.uniforms.uAlpha?.value).toBe(POLLEN_PEAK_ALPHA)
    expect(material.uniforms.uPointScale?.value).toBe(POLLEN_POINT_SCALE)
    // Low peak alpha so motes never obscure the creature.
    expect(POLLEN_PEAK_ALPHA).toBeLessThanOrEqual(0.5)
    expect(POLLEN_PEAK_ALPHA).toBeGreaterThan(0)
  })

  test("base positions in the geometry match the seeded placements", () => {
    const pollen = createRanchPollen(99)
    const placements = computePollenPlacements(99)
    const first = placements[0] as (typeof placements)[number]
    const position = pollen.geometry.getAttribute("position")
    expect(position.getX(0)).toBeCloseTo(first.x, 6)
    expect(position.getY(0)).toBeCloseTo(first.y, 6)
    expect(position.getZ(0)).toBeCloseTo(first.z, 6)
    const data = pollen.geometry.getAttribute("aPollen")
    expect(data.getX(0)).toBeCloseTo(first.phase, 6)
    expect(data.getY(0)).toBeCloseTo(first.driftAmp, 6)
  })

  test("color uniform is the warm ember-gold stop", () => {
    const pollen = createRanchPollen()
    const material = pollen.material as THREE.ShaderMaterial
    const color = material.uniforms.uColor?.value as THREE.Color
    const expected = new THREE.Color(POLLEN_COLOR).convertLinearToSRGB()
    expect(color.r).toBeCloseTo(expected.r, 12)
    expect(color.g).toBeCloseTo(expected.g, 12)
    expect(color.b).toBeCloseTo(expected.b, 12)
    expect(POLLEN_COLOR).toBe(0xffc96b)
    // Ember-gold: red-dominant, blue weakest.
    expect(color.r).toBeGreaterThan(color.g)
    expect(color.g).toBeGreaterThan(color.b)
  })

  test("shaders carry drift, shimmer, soft sprite, and distance fade", () => {
    expect(POLLEN_VERTEX_SHADER).toContain("uTime")
    expect(POLLEN_VERTEX_SHADER).toContain("aPollen")
    expect(POLLEN_VERTEX_SHADER).toContain("sin(")
    expect(POLLEN_VERTEX_SHADER).toContain("cos(")
    expect(POLLEN_VERTEX_SHADER).toContain("smoothstep")
    expect(POLLEN_FRAGMENT_SHADER).toContain("gl_PointCoord")
    expect(POLLEN_FRAGMENT_SHADER).toContain("smoothstep")
    const pollen = createRanchPollen()
    const material = pollen.material as THREE.ShaderMaterial
    expect(material.vertexShader).toBe(POLLEN_VERTEX_SHADER)
    expect(material.fragmentShader).toBe(POLLEN_FRAGMENT_SHADER)
  })
})

describe("setPollenTime", () => {
  test("uTime follows supplied time and freezes with the controller", () => {
    const pollen = createRanchPollen()
    const material = pollen.material as THREE.ShaderMaterial
    const uniform = material.uniforms.uTime
    expect(uniform).toBeDefined()
    const controller = new AtmosphereController()

    setPollenTime(pollen, controller.update(0.5, false))
    expect(uniform?.value).toBe(0.5)

    // Reduced motion: frozen controller time ⇒ frozen uniform,
    // bit-identical, and re-applying it is idempotent.
    const frozen = controller.update(10, true)
    setPollenTime(pollen, frozen)
    setPollenTime(pollen, frozen)
    expect(Object.is(uniform?.value, frozen)).toBe(true)

    // Resume continues from the frozen time (no jump).
    setPollenTime(pollen, controller.update(0.25, false))
    expect(uniform?.value).toBe(0.75)

    // Non-finite never poisons the uniform.
    setPollenTime(pollen, Number.NaN)
    expect(uniform?.value).toBe(0.75)
  })

  test("shader output is a pure function of uTime (frozen ⇒ static field)", () => {
    // Drift/shimmer enter only through uTime terms; with the uniform
    // frozen the vertex/fragment text (and thus every mote position
    // and alpha) is unchanged frame over frame.
    expect(POLLEN_VERTEX_SHADER).not.toContain("uFrame")
    expect(POLLEN_VERTEX_SHADER.match(/uTime/g)?.length).toBeGreaterThanOrEqual(
      4,
    )
  })
})

describe("pollen blend and disposal", () => {
  test("visible only above the ranch-blend hide threshold (arena rule)", () => {
    expect(POLLEN_SEED).toBe(20261221)
    expect(isPollenVisibleForBlend(1)).toBe(true)
    expect(isPollenVisibleForBlend(0.002)).toBe(true)
    expect(isPollenVisibleForBlend(0.001)).toBe(false)
    expect(isPollenVisibleForBlend(0)).toBe(false)
    expect(isPollenVisibleForBlend(Number.NaN)).toBe(false)
  })

  test("disposePollen disposes geometry and material (spyable)", () => {
    const pollen = createRanchPollen()
    const geometryDispose = spyOn(pollen.geometry, "dispose")
    const materialDispose = spyOn(
      pollen.material as THREE.ShaderMaterial,
      "dispose",
    )
    disposePollen(pollen)
    expect(geometryDispose).toHaveBeenCalledTimes(1)
    expect(materialDispose).toHaveBeenCalledTimes(1)
  })
})
