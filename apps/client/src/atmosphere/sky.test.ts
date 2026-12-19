import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { RANCH_SKY } from "../environment"
import { AtmosphereController } from "./controller"
import { sunDirection } from "./palette"
import { createRanchSky, setSkyTime } from "./sky"

function skyMaterial(sky: THREE.Mesh): THREE.ShaderMaterial {
  const material = sky.material as THREE.ShaderMaterial
  expect(material.isShaderMaterial).toBe(true)
  return material
}

describe("createRanchSky", () => {
  test("creates the named BackSide dome at the ranch radius", () => {
    const sky = createRanchSky()
    expect(sky.name).toBe("ranch-sky")
    const geometry = sky.geometry as THREE.SphereGeometry
    expect(geometry.parameters.radius).toBe(40)
    expect(skyMaterial(sky).side).toBe(THREE.BackSide)
  })

  test("carries uTime and the full palette as uniforms", () => {
    const material = skyMaterial(createRanchSky())
    for (const name of [
      "uTime",
      "uSunDir",
      "uHorizon",
      "uZenith",
      "uViolet",
      "uRose",
      "uSunCore",
      "uSunGlow",
      "uCloudLit",
      "uCloudShadow",
    ]) {
      expect(material.uniforms[name]).toBeDefined()
    }
    expect(material.uniforms.uTime?.value).toBe(0)
  })

  test("the horizon uniform displays as exactly RANCH_SKY", () => {
    const material = skyMaterial(createRanchSky())
    const horizon = material.uniforms.uHorizon?.value as THREE.Color
    expect(horizon.r).toBeCloseTo(0xd9 / 255, 4)
    expect(horizon.g).toBeCloseTo(0x8c / 255, 4)
    expect(horizon.b).toBeCloseTo(0x4a / 255, 4)
    expect(RANCH_SKY).toBe(0xd98c4a)
  })

  test("the sun uniform matches the ranch sun light direction", () => {
    const material = skyMaterial(createRanchSky())
    const dir = material.uniforms.uSunDir?.value as THREE.Vector3
    const expected = sunDirection()
    expect(dir.x).toBeCloseTo(expected.x, 12)
    expect(dir.y).toBeCloseTo(expected.y, 12)
    expect(dir.z).toBeCloseTo(expected.z, 12)
  })

  test("shaders are deterministic and wire fbm clouds, dither, and uTime", () => {
    const a = skyMaterial(createRanchSky())
    const b = skyMaterial(createRanchSky())
    expect(a.fragmentShader).toBe(b.fragmentShader)
    expect(a.fragmentShader.length).toBeGreaterThan(0)
    expect(a.fragmentShader).toContain("atmosphereFbm")
    expect(a.fragmentShader).toContain("atmosphereDither")
    expect(a.fragmentShader).toContain("uTime")
    expect(a.fragmentShader).toContain("uHorizon")
    // Two cloud layers: the fbm definition plus two evaluations in main.
    expect(a.fragmentShader.match(/atmosphereFbm\(/g)?.length).toBe(3)
  })
})

describe("setSkyTime", () => {
  test("uTime follows the atmosphere controller, frozen under reduced motion", () => {
    const sky = createRanchSky()
    const material = skyMaterial(sky)
    const controller = new AtmosphereController()

    setSkyTime(sky, controller.update(0.5, false))
    expect(material.uniforms.uTime?.value).toBe(0.5)

    // Reduced motion: controller time frozen ⇒ uniform frozen, bit-equal.
    setSkyTime(sky, controller.update(10, true))
    expect(material.uniforms.uTime?.value).toBe(0.5)

    // Resume: continues from the frozen time, no jump.
    setSkyTime(sky, controller.update(0.25, false))
    expect(material.uniforms.uTime?.value).toBe(0.75)
  })
})
