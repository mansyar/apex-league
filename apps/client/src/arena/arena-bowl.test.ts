import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { buildArena } from "../arena"
import { ARENA_HALF_X, ARENA_HALF_Z } from "../arena-scale"
import {
  ARENA_BOWL_BARRIER_GLOW,
  ARENA_BOWL_FASCIA_GLOW,
  createArenaBowl,
} from "./bowl"
import { ARENA_BOWL, ARENA_GEOMETRY_BUDGET, ARENA_PALETTE } from "./params"

function positions(geometry: THREE.BufferGeometry): number[] {
  const attribute = geometry.getAttribute("position")
  const values: number[] = []
  for (let i = 0; i < attribute.count; i++) {
    values.push(attribute.getX(i), attribute.getY(i), attribute.getZ(i))
  }
  return values
}

function disposeMeshes(meshes: THREE.Mesh[]): void {
  for (const mesh of meshes) {
    mesh.geometry.dispose()
    const material = mesh.material
    if (Array.isArray(material)) {
      for (const mat of material) mat.dispose()
    } else material.dispose()
  }
}

describe("arena bowl construction", () => {
  test("deterministic geometry across two constructions", () => {
    const first = createArenaBowl()
    const second = createArenaBowl()
    expect(first.map((mesh) => mesh.name)).toEqual(
      second.map((mesh) => mesh.name),
    )
    expect(first).toHaveLength(second.length)
    for (let i = 0; i < first.length; i++) {
      const a = first[i] as THREE.Mesh
      const b = second[i] as THREE.Mesh
      expect(a.geometry.getAttribute("position").count).toBe(
        b.geometry.getAttribute("position").count,
      )
      expect(positions(a.geometry)).toEqual(positions(b.geometry))
      expect(a.geometry).not.toBe(b.geometry)
      expect(a.material).not.toBe(b.material)
    }
    disposeMeshes(first)
    disposeMeshes(second)
  })

  test("keeps the apron clear, painted rect free, and stays inside the envelope", () => {
    const meshes = createArenaBowl()
    const apron = ARENA_BOWL.apronRadius
    const floorRadius = ARENA_GEOMETRY_BUDGET.floorRadius
    for (const mesh of meshes) {
      mesh.updateMatrixWorld(true)
      const attribute = mesh.geometry.getAttribute("position")
      for (let i = 0; i < attribute.count; i++) {
        const x = attribute.getX(i)
        const y = attribute.getY(i)
        const z = attribute.getZ(i)
        const radius = Math.hypot(x, z)
        expect(radius).toBeGreaterThanOrEqual(apron - 1e-4)
        expect(radius).toBeLessThanOrEqual(15)
        expect(y).toBeGreaterThanOrEqual(-1e-4)
        expect(y).toBeLessThanOrEqual(ARENA_BOWL.fasciaTopY + 0.5)
        // Nothing structural sits inside the painted court rectangle.
        const insidePainted =
          Math.abs(x) < ARENA_HALF_X - 1e-4 && Math.abs(z) < ARENA_HALF_Z - 1e-4
        expect(insidePainted).toBe(false)
      }
    }
    const barrier = meshes.find((m) => m.name === "arena-bowl-barrier")
    const stands = meshes.find((m) => m.name === "arena-bowl-stands")
    expect(barrier).toBeDefined()
    expect(stands).toBeDefined()
    const barrierAttr = barrier?.geometry.getAttribute("position")
    let barrierMin = Number.POSITIVE_INFINITY
    for (let i = 0; i < (barrierAttr?.count ?? 0); i++) {
      barrierMin = Math.min(
        barrierMin,
        Math.hypot(barrierAttr?.getX(i) ?? 0, barrierAttr?.getZ(i) ?? 0),
      )
    }
    expect(barrierMin).toBeCloseTo(apron, 4)
    const standAttr = stands?.geometry.getAttribute("position")
    let standMin = Number.POSITIVE_INFINITY
    for (let i = 0; i < (standAttr?.count ?? 0); i++) {
      standMin = Math.min(
        standMin,
        Math.hypot(standAttr?.getX(i) ?? 0, standAttr?.getZ(i) ?? 0),
      )
    }
    expect(standMin).toBeCloseTo(floorRadius, 4)
    disposeMeshes(meshes)
  })

  test("merges static pieces by material within the drawable budget", () => {
    const meshes = createArenaBowl()
    expect(meshes).toHaveLength(6)
    expect(new Set(meshes.map((mesh) => mesh.name)).size).toBe(6)
    expect(new Set(meshes.map((mesh) => mesh.geometry)).size).toBe(6)
    expect(new Set(meshes.map((mesh) => mesh.material)).size).toBe(6)
    for (const mesh of meshes) {
      expect(mesh.userData.arenaRole).toBe("structure")
      expect(mesh.parent).toBeNull()
    }

    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const bowlMeshes = handle.group.children.filter(
      (child): child is THREE.Mesh =>
        child instanceof THREE.Mesh &&
        String(child.name).startsWith("arena-bowl-"),
    )
    expect(bowlMeshes).toHaveLength(6)
    const renderables = handle.group.children.filter(
      (child) => child instanceof THREE.Mesh,
    )
    expect(renderables.length).toBeLessThanOrEqual(
      ARENA_GEOMETRY_BUDGET.maxDrawCalls,
    )
    expect(
      handle.group.children.some((child) => child instanceof THREE.Group),
    ).toBe(false)
    handle.dispose()
  })

  test("bowl accents start dark and scale linearly with setBlend", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const glows = handle.group.children
      .filter((child): child is THREE.Mesh => child instanceof THREE.Mesh)
      .filter((child) => String(child.name).startsWith("arena-bowl-"))
      .map((child) => ({
        name: child.name,
        material: child.material as THREE.MeshLambertMaterial,
      }))
      .filter((entry) => typeof entry.material.userData.arenaGlow === "number")
    expect(glows).toHaveLength(2)
    for (const glow of glows) {
      expect(glow.material.emissiveIntensity).toBe(0)
      const base = glow.material.userData.arenaGlow as number
      expect(base).toBeGreaterThan(0)
    }
    handle.setBlend(0.5)
    for (const glow of glows) {
      const base = glow.material.userData.arenaGlow as number
      expect(glow.material.emissiveIntensity).toBeCloseTo(base * 0.5, 6)
    }
    handle.setBlend(1)
    for (const glow of glows) {
      const base = glow.material.userData.arenaGlow as number
      expect(glow.material.emissiveIntensity).toBeCloseTo(base, 6)
    }
    handle.setBlend(0)
    for (const glow of glows) {
      expect(glow.material.emissiveIntensity).toBe(0)
    }
    const barrierGlow = glows.find(
      (entry) => entry.name === "arena-bowl-barrier-trim",
    )
    const fasciaGlow = glows.find(
      (entry) => entry.name === "arena-bowl-fascia-trim",
    )
    expect(barrierGlow?.material.userData.arenaGlow).toBe(
      ARENA_BOWL_BARRIER_GLOW,
    )
    expect(barrierGlow?.material.emissive.getHex()).toBe(ARENA_PALETTE.trim)
    expect(fasciaGlow?.material.userData.arenaGlow).toBe(ARENA_BOWL_FASCIA_GLOW)
    handle.dispose()
  })

  test("disposes each bowl geometry and material exactly once", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const bowlMeshes = handle.group.children.filter(
      (child): child is THREE.Mesh =>
        child instanceof THREE.Mesh &&
        String(child.name).startsWith("arena-bowl-"),
    )
    const counts = new Map<object, number>()
    for (const mesh of bowlMeshes) {
      const material = mesh.material as THREE.Material
      counts.set(mesh.geometry, 0)
      counts.set(material, 0)
      mesh.geometry.addEventListener("dispose", () => {
        counts.set(mesh.geometry, (counts.get(mesh.geometry) ?? 0) + 1)
      })
      material.addEventListener("dispose", () => {
        counts.set(material, (counts.get(material) ?? 0) + 1)
      })
    }
    handle.dispose()
    expect(bowlMeshes).toHaveLength(6)
    expect(counts.size).toBe(12)
    for (const count of counts.values()) expect(count).toBe(1)
    expect(handle.group.parent).toBeNull()
    expect(scene.children).toHaveLength(0)
  })
})
