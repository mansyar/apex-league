/**
 * Integrated atmosphere safeguards (Phase 4, P4.T1).
 *
 * Cross-module invariants the per-module tests cannot see on their own:
 * the horizon color chain stays single-sourced at RANCH_SKY, the ranch
 * sun light and the sky's sun glow point the same way, the full-density
 * counts are pinned, every ranch-only layer hides at the same blend
 * threshold (arena never shows ranch atmosphere), and ONE frozen
 * controller time freezes sky, grass, and pollen together.
 */
import { describe, expect, test } from "bun:test"
import type * as THREE from "three"
import { RANCH_SKY } from "../environment"
import { PILE_POS } from "../scene/dressing"
import { RANCH_SUN_INTENSITY, RANCH_SUN_POSITION } from "../scene-setup"
import { AtmosphereController } from "./controller"
import {
  computeGrassPlacements,
  createRanchGrass,
  GRASS_COUNT,
  GRASS_OUTER_RADIUS,
  GRASS_PILE_CLEAR_RADIUS,
  GRASS_PILE_POS,
  isGrassVisibleForBlend,
  setGrassTime,
} from "./grass"
import {
  computeGrounding,
  GROUND_HORIZON,
  RANCH_BLEND_HIDE_THRESHOLD,
} from "./ground"
import { ATMOSPHERE_HORIZON, SUN_POSITION, sunDirection } from "./palette"
import {
  computePollenPlacements,
  createRanchPollen,
  isPollenVisibleForBlend,
  POLLEN_COUNT,
  POLLEN_MAX_Y,
  POLLEN_MIN_Y,
  POLLEN_RADIUS,
  setPollenTime,
} from "./pollen"
import { createRanchSky, setSkyTime } from "./sky"

describe("horizon seam stays single-sourced", () => {
  test("palette, ground, and environment all read RANCH_SKY", () => {
    expect(ATMOSPHERE_HORIZON).toBe(RANCH_SKY)
    expect(GROUND_HORIZON).toBe(RANCH_SKY)
  })

  test("ranch sun light position matches the sky sun-glow direction", () => {
    expect(RANCH_SUN_POSITION).toEqual(SUN_POSITION)
    const dir = sunDirection().toArray()
    const len = Math.hypot(...SUN_POSITION)
    SUN_POSITION.forEach((v, i) => {
      expect(dir[i]).toBeCloseTo(v / len, 12)
    })
    // The retuned rig stays a deliberate, pinned choice — not drift.
    expect(RANCH_SUN_INTENSITY).toBe(2.4)
  })
})

describe("grass pile exclusion mirrors the dressing landmark", () => {
  test("GRASS_PILE_POS matches PILE_POS", () => {
    const grassPilePos: { x: number; z: number } = GRASS_PILE_POS
    expect(grassPilePos.x).toBe(PILE_POS.x)
    expect(grassPilePos.z).toBe(PILE_POS.z)
  })
})

describe("full density is identical on every viewport", () => {
  test("grass count and exclusions hold over the default field", () => {
    expect(GRASS_COUNT).toBe(3200)
    const placements = computeGrassPlacements()
    expect(placements).toHaveLength(GRASS_COUNT)
    for (const p of placements) {
      const r = Math.hypot(p.x, p.z)
      expect(r).toBeGreaterThanOrEqual(2.2)
      expect(r).toBeLessThanOrEqual(GRASS_OUTER_RADIUS)
      expect(
        Math.hypot(p.x - GRASS_PILE_POS.x, p.z - GRASS_PILE_POS.z),
      ).toBeGreaterThanOrEqual(GRASS_PILE_CLEAR_RADIUS)
    }
  })

  test("pollen count and volume band hold over the default field", () => {
    expect(POLLEN_COUNT).toBe(900)
    const placements = computePollenPlacements()
    expect(placements).toHaveLength(POLLEN_COUNT)
    for (const p of placements) {
      expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(POLLEN_RADIUS)
      expect(p.y).toBeGreaterThanOrEqual(POLLEN_MIN_Y)
      expect(p.y).toBeLessThanOrEqual(POLLEN_MAX_Y)
    }
  })
})

describe("arena hiding uses one threshold everywhere", () => {
  test("grass, pollen, and grounding agree at every blend edge", () => {
    for (const blend of [0, RANCH_BLEND_HIDE_THRESHOLD, 0.002, 0.5, 1]) {
      const expected = blend > RANCH_BLEND_HIDE_THRESHOLD
      expect(isGrassVisibleForBlend(blend)).toBe(expected)
      expect(isPollenVisibleForBlend(blend)).toBe(expected)
      expect(computeGrounding({ x: 0, z: 0 }, 0.55, blend).visible).toBe(
        expected,
      )
    }
    expect(isGrassVisibleForBlend(Number.NaN)).toBe(false)
    expect(isPollenVisibleForBlend(Number.NaN)).toBe(false)
    expect(computeGrounding({ x: 0, z: 0 }, 0.55, Number.NaN).visible).toBe(
      false,
    )
  })
})

describe("one frozen controller time freezes the whole ranch atmosphere", () => {
  test("sky, grass, and pollen uniforms hold bit-identical under freeze", () => {
    const controller = new AtmosphereController()
    controller.update(1.25, false)
    const frozen = controller.update(0.016, true)
    // Repeated reduced-motion ticks never advance the clock.
    expect(controller.update(0.016, true)).toBe(frozen)
    expect(controller.update(0.5, true)).toBe(frozen)

    const sky = createRanchSky()
    const grass = createRanchGrass()
    const pollen = createRanchPollen()
    setSkyTime(sky, frozen)
    setGrassTime(grass, frozen)
    setPollenTime(pollen, frozen)

    const skyUniform = (sky.material as THREE.ShaderMaterial).uniforms.uTime
    const grassUniform = (grass.material as THREE.MeshLambertMaterial).userData
      .uGrassTime as { value: number }
    const pollenUniform = (pollen.material as THREE.ShaderMaterial).uniforms
      .uTime

    // Re-applying the same frozen time is a no-op on every layer.
    setSkyTime(sky, frozen)
    setGrassTime(grass, frozen)
    setPollenTime(pollen, frozen)
    expect(skyUniform?.value).toBe(frozen)
    expect(grassUniform.value).toBe(frozen)
    expect(pollenUniform?.value).toBe(frozen)

    // Non-finite time never poisons a uniform.
    setSkyTime(sky, Number.NaN)
    setGrassTime(grass, Number.POSITIVE_INFINITY)
    setPollenTime(pollen, Number.NaN)
    expect(skyUniform?.value).toBe(frozen)
    expect(grassUniform.value).toBe(frozen)
    expect(pollenUniform?.value).toBe(frozen)

    // Resume continues from the frozen value — jump-free.
    const resumed = controller.update(0.016, false)
    expect(resumed).toBe(frozen + 0.016)
  })
})

describe("creature grounding tracks the creature", () => {
  test("blob follows pet XZ and grows with footprint", () => {
    const small = computeGrounding({ x: 1.5, z: -2 }, 0.4)
    const large = computeGrounding({ x: 1.5, z: -2 }, 1.2)
    expect(small.x).toBe(1.5)
    expect(small.z).toBe(-2)
    expect(large.radius).toBeGreaterThan(small.radius)
  })
})
