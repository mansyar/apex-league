import { describe, expect, test } from "bun:test"
import { bodyProfileOf, MM_TO_WORLD } from "../arena-scale"
import {
  burstPhysics,
  DECAL_LIFE_MS,
  DECAL_MAX,
  decalRadius,
  decalRing,
  FLASH_MS,
  FLASH_SHELL_MAX_RADIUS,
  PROJECTILE_RADIUS,
  SHOT_ORIGIN_Y,
  SHOT_TARGET_Y,
  trailOpacity,
  trailRadius,
} from "./fx-data"

describe("fx data registry", () => {
  test("golden: the shared scale constants are pinned", () => {
    // Derived from MM_TO_WORLD (0.0008) and the 900 mm default body height.
    expect(PROJECTILE_RADIUS).toBe(0.08)
    expect(FLASH_MS).toBe(180)
    expect(FLASH_SHELL_MAX_RADIUS).toBeCloseTo(0.42, 6)
    expect(DECAL_MAX).toBe(6)
    expect(DECAL_LIFE_MS).toBe(1800)
    expect(SHOT_ORIGIN_Y).toBeCloseTo(0.36, 6)
    expect(SHOT_TARGET_Y).toBeCloseTo(0.288, 6)
  })

  test("golden: FX scale derives from MM_TO_WORLD and attacker body height (AC-2, FR-7)", () => {
    expect(MM_TO_WORLD).toBe(0.0008)
    const bodyHeightWorld = bodyProfileOf(undefined).heightMm * MM_TO_WORLD
    const originRatio = SHOT_ORIGIN_Y / bodyHeightWorld
    expect(SHOT_ORIGIN_Y).toBeCloseTo(bodyHeightWorld * 0.5, 6)
    expect(originRatio).toBeGreaterThanOrEqual(0.35)
    expect(originRatio).toBeLessThanOrEqual(0.85)
    expect(SHOT_TARGET_Y / bodyHeightWorld).toBeCloseTo(0.4, 6)
    const radiusRatio = PROJECTILE_RADIUS / bodyHeightWorld
    expect(PROJECTILE_RADIUS).toBeCloseTo(100 * MM_TO_WORLD, 6)
    expect(radiusRatio).toBeGreaterThan(0.05)
    expect(radiusRatio).toBeLessThan(0.25)
    expect(FLASH_SHELL_MAX_RADIUS).toBeLessThanOrEqual(0.45)
  })

  test("golden: element burst physics per element (FR7)", () => {
    expect(burstPhysics("fire")).toEqual({ gravity: -2.2, sway: 0.5 })
    expect(burstPhysics("water")).toEqual({ gravity: 10, sway: 0 })
    expect(burstPhysics("plant")).toEqual({ gravity: 1.8, sway: 1.0 })
    expect(burstPhysics("electric")).toEqual({ gravity: -1, sway: 1.6 })
    expect(burstPhysics("earth")).toEqual({ gravity: 14, sway: 0 })
    expect(burstPhysics("wind")).toEqual({ gravity: 1.2, sway: 1.4 })
  })

  test("golden: unknown elements keep the neutral scatter", () => {
    expect(burstPhysics("shadow")).toEqual({ gravity: 7, sway: 0 })
    expect(burstPhysics(undefined)).toEqual({ gravity: 7, sway: 0 })
  })

  test("golden: decal radius grows with blow strength and caps", () => {
    expect(decalRadius(0)).toBe(0.08)
    expect(decalRadius(10)).toBeCloseTo(0.2)
    expect(decalRadius(16.5)).toBeCloseTo(0.278)
    expect(decalRadius(100)).toBe(0.36)
  })

  test("golden: outline elements leave ring marks, others discs (FR-6)", () => {
    expect(decalRing("water")).toBe(true)
    expect(decalRing("wind")).toBe(true)
    expect(decalRing("electric")).toBe(true)
    expect(decalRing("fire")).toBe(false)
    expect(decalRing("earth")).toBe(false)
    expect(decalRing("plant")).toBe(false)
    expect(decalRing(undefined)).toBe(false)
    expect(decalRing("shadow")).toBe(false)
  })

  test("golden: trail segments taper toward the tail with a floor", () => {
    expect(trailRadius(1, 0)).toBeCloseTo(0.068)
    expect(trailRadius(1, 3)).toBeCloseTo(0.032)
    expect(trailRadius(0.5, 3)).toBeCloseTo(0.016)
  })

  test("golden: trail opacity fades along the tail", () => {
    expect(trailOpacity(0)).toBeCloseTo(0.55)
    expect(trailOpacity(1)).toBeCloseTo(0.45)
    expect(trailOpacity(3)).toBeCloseTo(0.25)
  })
})
