import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { ARENA_FOG_FAR, ARENA_FOG_NEAR, ARENA_SKY, buildArena } from "../arena"
import { RANCH_SKY } from "../environment"

function lightsIn(group: THREE.Group): THREE.Light[] {
  return group.children.filter(
    (child): child is THREE.Light => child instanceof THREE.Light,
  )
}

function glowMaterialsIn(group: THREE.Group): THREE.MeshLambertMaterial[] {
  const out: THREE.MeshLambertMaterial[] = []
  for (const child of group.children) {
    if (!(child instanceof THREE.Mesh)) continue
    const material = child.material
    if (
      material instanceof THREE.MeshLambertMaterial &&
      typeof material.userData.arenaGlow === "number"
    ) {
      out.push(material)
    }
  }
  return out
}

describe("buildArena lifecycle contract", () => {
  test("returns the facade handle, group name, and initial hidden state", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    expect(handle.group.name).toBe("arena")
    expect(handle.group.parent).toBe(scene)
    expect(handle.group.visible).toBe(false)
    expect(typeof handle.setBlend).toBe("function")
    expect(typeof handle.dispose).toBe("function")
    expect(scene.children).toEqual([handle.group])
    const lights = lightsIn(handle.group)
    expect(lights.length).toBeGreaterThanOrEqual(4)
    for (const light of lights) {
      expect(light.intensity).toBe(0)
    }
    // No nested group wrappers: every set piece sits directly in the set.
    expect(
      handle.group.children.some((child) => child instanceof THREE.Group),
    ).toBe(false)
    handle.dispose()
  })

  test("setBlend clamps and scales visible light rig with the set", () => {
    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0x000000, 1, 2)
    const handle = buildArena(scene)
    const lights = lightsIn(handle.group)

    handle.setBlend(0.5)
    expect(handle.group.visible).toBe(true)
    const half = lights.map((light) => light.intensity)
    for (const intensity of half) expect(intensity).toBeGreaterThan(0)

    handle.setBlend(1)
    const full = lights.map((light) => light.intensity)
    full.forEach((intensity, i) => {
      expect(intensity).toBeCloseTo((half[i] ?? 0) * 2, 6)
    })
    expect((scene.fog as THREE.Fog).color.getHex()).toBe(ARENA_SKY)
    expect((scene.fog as THREE.Fog).near).toBe(ARENA_FOG_NEAR)
    expect((scene.fog as THREE.Fog).far).toBe(ARENA_FOG_FAR)

    // Over-range blends clamp to the same ends of the cross-fade.
    handle.setBlend(5)
    expect(lights.map((light) => light.intensity)).toEqual(full)
    handle.setBlend(-5)
    expect(handle.group.visible).toBe(false)
    for (const light of lights) expect(light.intensity).toBe(0)
    handle.dispose()
  })

  test("setBlend(NaN) settles to ranch from an arena-visible state", () => {
    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0x000000, 1, 2)
    const handle = buildArena(scene)
    const lights = lightsIn(handle.group)
    const glows = glowMaterialsIn(handle.group)
    expect(glows.length).toBeGreaterThan(0)

    handle.setBlend(1)
    expect(handle.group.visible).toBe(true)
    for (const light of lights) expect(light.intensity).toBeGreaterThan(0)
    for (const glow of glows) expect(glow.emissiveIntensity).toBeGreaterThan(0)
    expect((scene.fog as THREE.Fog).color.getHex()).toBe(ARENA_SKY)

    handle.setBlend(Number.NaN)
    expect(handle.group.visible).toBe(false)
    for (const light of lights) expect(light.intensity).toBe(0)
    for (const glow of glows) expect(glow.emissiveIntensity).toBe(0)
    const fog = scene.fog as THREE.Fog
    expect(fog.color.getHex()).toBe(RANCH_SKY)
    expect(fog.near).toBe(16)
    expect(fog.far).toBe(30)
    expect(Number.isFinite(fog.near)).toBe(true)
    expect(Number.isFinite(fog.far)).toBe(true)
    handle.dispose()
  })

  test("dispose removes the group and disposes its GPU resources cleanly", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const floor = handle.group.children.find(
      (child): child is THREE.Mesh =>
        child instanceof THREE.Mesh &&
        child.geometry instanceof THREE.CircleGeometry,
    )
    expect(floor).toBeDefined()
    let geometryDisposed = false
    let materialDisposed = false
    const floorMat = floor?.material
    if (!(floorMat instanceof THREE.Material)) {
      throw new Error("expected the floor mesh to own a single material")
    }
    floor?.geometry.addEventListener("dispose", () => {
      geometryDisposed = true
    })
    floorMat.addEventListener("dispose", () => {
      materialDisposed = true
    })

    handle.dispose()
    expect(geometryDisposed).toBe(true)
    expect(materialDisposed).toBe(true)
    expect(handle.group.parent).toBeNull()
    expect(handle.group.visible).toBe(false)
    expect(scene.children).toHaveLength(0)
    // A second dispose is a harmless no-op on the scene.
    expect(() => handle.dispose()).not.toThrow()
    expect(scene.children).toHaveLength(0)
  })

  test("repeated builds leak no scene children or group wrappers", () => {
    const scene = new THREE.Scene()
    const first = buildArena(scene)
    const second = buildArena(scene)
    expect(scene.children).toHaveLength(2)
    first.dispose()
    expect(scene.children).toEqual([second.group])
    second.dispose()
    expect(scene.children).toHaveLength(0)
  })
})
