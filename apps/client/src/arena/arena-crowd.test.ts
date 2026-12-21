import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { buildArena } from "../arena"
import { ARENA_HALF_X, ARENA_HALF_Z } from "../arena-scale"
import {
  ARENA_CROWD_SHADER_KEY,
  ARENA_CROWD_SWAY,
  ARENA_CROWD_VERTEX_HEADER,
  ARENA_CROWD_VERTEX_INJECTION,
  computeCrowdPlacements,
  createArenaCrowd,
  createArenaCrowdMaterial,
  setArenaCrowdTime,
} from "./crowd"
import {
  ARENA_BOWL,
  ARENA_CROWD_CAPSULE,
  ARENA_GEOMETRY_BUDGET,
  ARENA_PALETTE,
  ARENA_SEATING_BANDS,
  arenaCrowdCapacity,
} from "./params"

function crowdFrom(handle: ReturnType<typeof buildArena>): THREE.InstancedMesh {
  const mesh = handle.group.children.find(
    (child) =>
      child instanceof THREE.InstancedMesh &&
      child.userData.arenaRole === "crowd",
  )
  if (!(mesh instanceof THREE.InstancedMesh)) {
    throw new Error("crowd instanced mesh missing")
  }
  return mesh
}

describe("arena crowd placement and instancing", () => {
  test("two builds produce identical seeded placements and buffers", () => {
    const first = computeCrowdPlacements()
    const second = computeCrowdPlacements()
    expect(second).toEqual(first)
    expect(first).toHaveLength(arenaCrowdCapacity())

    const meshA = createArenaCrowd()
    const meshB = createArenaCrowd()
    expect(meshA.count).toBe(meshB.count)
    expect(Array.from(meshA.instanceMatrix.array)).toEqual(
      Array.from(meshB.instanceMatrix.array),
    )
    expect(Array.from(meshA.instanceColor?.array ?? [])).toEqual(
      Array.from(meshB.instanceColor?.array ?? []),
    )
    const phaseA = meshA.geometry.getAttribute("aCrowdPhase")
    const phaseB = meshB.geometry.getAttribute("aCrowdPhase")
    expect(Array.from(phaseA.array)).toEqual(Array.from(phaseB.array))
    meshA.geometry.dispose()
    meshB.geometry.dispose()
    ;(meshA.material as THREE.Material).dispose()
    ;(meshB.material as THREE.Material).dispose()
  })

  test("seats every band inside its tread bounds and clear of structure", () => {
    const placements = computeCrowdPlacements()
    expect(placements).toHaveLength(320)
    const perBand = new Map<number, number>()
    let minRadius = Number.POSITIVE_INFINITY
    for (const p of placements) {
      perBand.set(p.band, (perBand.get(p.band) ?? 0) + 1)
      const band = ARENA_SEATING_BANDS[p.band]
      expect(band).toBeDefined()
      if (!band) continue
      const radius = Math.hypot(p.x, p.z)
      minRadius = Math.min(minRadius, radius)
      expect(radius).toBeGreaterThanOrEqual(band.innerRadius + 0.18)
      expect(radius).toBeLessThanOrEqual(band.outerRadius - 0.18)
      expect(p.y).toBeGreaterThanOrEqual(band.topY)
      expect(p.y).toBeLessThanOrEqual(
        band.topY + ARENA_CROWD_CAPSULE.height * 1.2,
      )
      expect(p.scaleX).toBeGreaterThanOrEqual(0.85)
      expect(p.scaleX).toBeLessThanOrEqual(1.2)
      expect(p.scaleY).toBeGreaterThanOrEqual(0.85)
      expect(p.scaleY).toBeLessThanOrEqual(1.2)
      expect(p.scaleZ).toBeGreaterThanOrEqual(0.85)
      expect(p.scaleZ).toBeLessThanOrEqual(1.2)
      expect(p.phase).toBeGreaterThanOrEqual(0)
      expect(p.phase).toBeLessThan(Math.PI * 2 + 1e-9)
      const insidePainted =
        Math.abs(p.x) < ARENA_HALF_X - 1e-4 &&
        Math.abs(p.z) < ARENA_HALF_Z - 1e-4
      expect(insidePainted).toBe(false)
      expect(p.band).toBeLessThanOrEqual(
        ARENA_GEOMETRY_BUDGET.crowdTierCount - 1,
      )
    }
    expect(minRadius).toBeGreaterThan(ARENA_BOWL.apronRadius)
    expect(perBand.size).toBe(ARENA_GEOMETRY_BUDGET.crowdTierCount)
    for (const count of perBand.values()) {
      expect(count).toBe(ARENA_GEOMETRY_BUDGET.crowdPerTier)
    }
  })

  test("uses one instanced draw and no per-spectator meshes", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const crowdMeshes = handle.group.children.filter(
      (child) =>
        child instanceof THREE.Mesh && child.userData.arenaRole === "crowd",
    )
    expect(crowdMeshes).toHaveLength(1)
    const crowd = crowdFrom(handle)
    expect(crowd).toBeInstanceOf(THREE.InstancedMesh)
    expect(crowd.count).toBe(arenaCrowdCapacity())
    const meshes = handle.group.children.filter(
      (child): child is THREE.Mesh => child instanceof THREE.Mesh,
    )
    const instanced = meshes.filter(
      (mesh) => mesh instanceof THREE.InstancedMesh,
    )
    expect(instanced.length).toBeLessThanOrEqual(
      ARENA_GEOMETRY_BUDGET.maxInstancedDraws,
    )
    expect(meshes.length).toBeLessThanOrEqual(
      ARENA_GEOMETRY_BUDGET.maxDrawCalls,
    )
    expect(
      handle.group.children.some((child) => child instanceof THREE.Group),
    ).toBe(false)
    handle.dispose()
  })

  test("caches shader parameters and owns its material/geometry once", () => {
    const material = createArenaCrowdMaterial()
    expect(material).toBeInstanceOf(THREE.MeshLambertMaterial)
    expect(material.color.getHex()).toBe(ARENA_PALETTE.crowd)
    expect(material.customProgramCacheKey()).toBe(ARENA_CROWD_SHADER_KEY)
    const uniforms = material.userData.arenaCrowdUniforms as {
      uArenaTime: { value: number }
      uArenaSeed: { value: number }
      uArenaAmplitude: { value: number }
    }
    expect(uniforms.uArenaTime.value).toBe(0)
    expect(uniforms.uArenaSeed.value).toBe(ARENA_CROWD_SWAY.seed)
    expect(uniforms.uArenaAmplitude.value).toBe(ARENA_CROWD_SWAY.amplitude)
    expect(ARENA_CROWD_VERTEX_HEADER).toContain("uArenaTime")
    expect(ARENA_CROWD_VERTEX_HEADER).toContain("aCrowdPhase")
    expect(ARENA_CROWD_VERTEX_HEADER).toContain("uArenaSeed")
    expect(ARENA_CROWD_VERTEX_HEADER).toContain("uArenaAmplitude")
    expect(ARENA_CROWD_VERTEX_INJECTION).toContain("transformed")

    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const crowd = crowdFrom(handle)
    const crowdMat = crowd.material as THREE.MeshLambertMaterial
    const crowdUniforms = crowdMat.userData
      .arenaCrowdUniforms as typeof uniforms
    expect(crowdUniforms.uArenaTime.value).toBe(0)
    expect(crowdUniforms.uArenaSeed.value).toBe(ARENA_CROWD_SWAY.seed)
    expect(crowdUniforms.uArenaAmplitude.value).toBe(ARENA_CROWD_SWAY.amplitude)
    const second = createArenaCrowd()
    const secondMat = second.material as THREE.MeshLambertMaterial
    expect(secondMat).not.toBe(crowdMat)
    expect(secondMat.customProgramCacheKey()).toBe(ARENA_CROWD_SHADER_KEY)
    second.geometry.dispose()
    secondMat.dispose()

    let geometryDisposed = 0
    let materialDisposed = 0
    crowd.geometry.addEventListener("dispose", () => {
      geometryDisposed += 1
    })
    crowdMat.addEventListener("dispose", () => {
      materialDisposed += 1
    })
    handle.dispose()
    expect(geometryDisposed).toBe(1)
    expect(materialDisposed).toBe(1)
    expect(crowd.geometry.getAttribute("aCrowdPhase").count).toBe(
      arenaCrowdCapacity(),
    )
    expect(crowd.instanceColor).not.toBeNull()
  })

  test("per-instance scale, facing, tint and phase vary deterministically", () => {
    const placements = computeCrowdPlacements()
    const rotations = new Set(placements.map((p) => p.rotationY.toFixed(4)))
    const phases = new Set(placements.map((p) => p.phase.toFixed(4)))
    const scales = new Set(placements.map((p) => p.scaleY.toFixed(4)))
    const tints = new Set(placements.map((p) => p.tintR.toFixed(4)))
    expect(rotations.size).toBeGreaterThan(100)
    expect(phases.size).toBeGreaterThan(100)
    expect(scales.size).toBeGreaterThan(20)
    expect(tints.size).toBeGreaterThan(20)
    const minTint = Math.min(...placements.map((p) => p.tintB))
    const maxTint = Math.max(...placements.map((p) => p.tintR))
    expect(minTint).toBeGreaterThanOrEqual(0.75)
    expect(maxTint).toBeLessThanOrEqual(1.2)
  })

  test("setArenaCrowdTime ignores non-finite input and reduced motion", () => {
    const crowd = createArenaCrowd()
    const material = crowd.material as THREE.MeshLambertMaterial
    const uniforms = material.userData.arenaCrowdUniforms as {
      uArenaTime: { value: number }
    }
    setArenaCrowdTime(crowd, 2.5)
    expect(uniforms.uArenaTime.value).toBe(2.5)
    setArenaCrowdTime(crowd, Number.NaN)
    expect(uniforms.uArenaTime.value).toBe(2.5)
    setArenaCrowdTime(crowd, Number.POSITIVE_INFINITY)
    expect(uniforms.uArenaTime.value).toBe(2.5)
    setArenaCrowdTime(crowd, 4, true)
    expect(uniforms.uArenaTime.value).toBe(2.5)
    setArenaCrowdTime(crowd, 3.25, false)
    expect(uniforms.uArenaTime.value).toBe(3.25)
    crowd.geometry.dispose()
    material.dispose()
  })
})
