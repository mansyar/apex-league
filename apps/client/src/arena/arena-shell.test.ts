import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { buildArena } from "../arena"
import { ARENA_HALF_X, ARENA_HALF_Z } from "../arena-scale"
import {
  ARENA_BOWL,
  ARENA_GEOMETRY_BUDGET,
  ARENA_PALETTE,
  ARENA_RIG,
} from "./params"
import {
  ARENA_SHELL,
  ARENA_SHELL_LIGHT_GLOW,
  ARENA_SHELL_SCOREBOARD_GLOW,
  ARENA_SHELL_TRIM_GLOW,
  createArenaShell,
} from "./shell"

const warmStops = ["trim", "fasciaGlow", "fixture"] as const
const coolStops = [
  "backdrop",
  "backdropDeep",
  "fascia",
  "canopy",
  "truss",
  "scoreboard",
  "walkway",
] as const

function rgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff]
}

function renderables(group: THREE.Group): THREE.Mesh[] {
  return group.children.filter(
    (child): child is THREE.Mesh => child instanceof THREE.Mesh,
  )
}

describe("shell palette and fixture identity", () => {
  test("warm cream/amber accents oppose cool slate/blue structure", () => {
    for (const key of warmStops) {
      const [r, g, b] = rgb(ARENA_PALETTE[key])
      expect(r).toBeGreaterThan(g)
      expect(g).toBeGreaterThan(b)
    }
    for (const key of coolStops) {
      const [r, g, b] = rgb(ARENA_PALETTE[key])
      expect(b).toBeGreaterThan(r)
      expect(b).toBeGreaterThanOrEqual(g)
    }
    expect(Object.isFrozen(ARENA_SHELL)).toBe(true)
    expect(ARENA_SHELL.backdropRadius).toBe(ARENA_BOWL.backdropRadius)
  })

  test("builds a layered no-texture shell and fixture silhouette", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    handle.group.updateMatrixWorld(true)
    const meshes = renderables(handle.group)
    const byName = new Map(meshes.map((mesh) => [mesh.name, mesh]))

    const backdrop = byName.get("arena-shell-backdrop")
    expect(backdrop).toBeDefined()
    expect(backdrop?.userData.arenaRole).toBe("backdrop")
    const sphere = backdrop?.geometry as THREE.SphereGeometry
    expect(sphere).toBeInstanceOf(THREE.SphereGeometry)
    expect(sphere.parameters.radius).toBe(ARENA_SHELL.backdropRadius)
    const backdropMat = backdrop?.material as THREE.MeshBasicMaterial
    expect(backdropMat.side).toBe(THREE.BackSide)
    expect(backdropMat.color.getHex()).toBe(ARENA_PALETTE.backdrop)

    for (const name of [
      "arena-shell-drum",
      "arena-shell-canopy",
      "arena-shell-trim",
      "arena-shell-truss",
      "arena-shell-light-banks",
      "arena-shell-scoreboards",
      "arena-shell-scoreboard-trim",
    ]) {
      expect(byName.get(name)).toBeDefined()
    }

    const truss = byName.get("arena-shell-truss") as THREE.InstancedMesh
    const banks = byName.get("arena-shell-light-banks") as THREE.InstancedMesh
    const boards = byName.get("arena-shell-scoreboards") as THREE.InstancedMesh
    const boardTrim = byName.get(
      "arena-shell-scoreboard-trim",
    ) as THREE.InstancedMesh
    expect(truss).toBeInstanceOf(THREE.InstancedMesh)
    expect(truss.count).toBe(ARENA_GEOMETRY_BUDGET.fixtureTrussRibs)
    expect(banks.count).toBe(ARENA_GEOMETRY_BUDGET.fixtureLightBanks)
    expect(boards.count).toBe(ARENA_GEOMETRY_BUDGET.fixtureScoreboards)
    expect(boardTrim.count).toBe(ARENA_GEOMETRY_BUDGET.fixtureScoreboards)

    // No textures, branding images, or hidden sky gaps: every shell piece
    // is texture-free and sits fully inside the enclosing dome.
    const instanceMatrix = new THREE.Matrix4()
    const worldMatrix = new THREE.Matrix4()
    const point = new THREE.Vector3()
    for (const mesh of meshes) {
      const material = mesh.material as THREE.MeshLambertMaterial
      expect(material.map ?? null).toBeNull()
      expect(material.alphaMap ?? null).toBeNull()
      expect(material.emissiveMap ?? null).toBeNull()
      expect(mesh.userData.arenaRole).toBeDefined()
      if (!String(mesh.name).startsWith("arena-shell-")) continue
      if (mesh === backdrop) continue
      const attr = mesh.geometry.getAttribute("position")
      const instances = mesh instanceof THREE.InstancedMesh ? mesh.count : 1
      for (let k = 0; k < instances; k++) {
        if (mesh instanceof THREE.InstancedMesh) {
          mesh.getMatrixAt(k, instanceMatrix)
          worldMatrix.multiplyMatrices(mesh.matrixWorld, instanceMatrix)
        } else worldMatrix.copy(mesh.matrixWorld)
        for (let i = 0; i < attr.count; i++) {
          point.fromBufferAttribute(attr, i).applyMatrix4(worldMatrix)
          expect(point.length()).toBeLessThan(ARENA_SHELL.backdropRadius)
          const insidePainted =
            Math.abs(point.x) < ARENA_HALF_X - 1e-4 &&
            Math.abs(point.z) < ARENA_HALF_Z - 1e-4
          expect(insidePainted).toBe(false)
        }
      }
    }
    handle.dispose()
  })

  test("shell fixtures stay within the drawable and instanced budgets", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const meshes = renderables(handle.group)
    const instanced = meshes.filter(
      (mesh) => mesh instanceof THREE.InstancedMesh,
    )
    expect(meshes.length).toBeLessThanOrEqual(
      ARENA_GEOMETRY_BUDGET.maxDrawCalls,
    )
    expect(instanced.length).toBeLessThanOrEqual(
      ARENA_GEOMETRY_BUDGET.maxInstancedDraws,
    )
    const shellInstanced = instanced.filter((mesh) =>
      String(mesh.name).startsWith("arena-shell-"),
    )
    expect(shellInstanced).toHaveLength(4)
    expect(
      handle.group.children.some((child) => child instanceof THREE.Group),
    ).toBe(false)
    handle.dispose()
  })

  test("every mesh owns unique geometry/material and disposes once", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const meshes = renderables(handle.group)
    const geometries = new Set(meshes.map((mesh) => mesh.geometry))
    const materials = new Set(meshes.map((mesh) => mesh.material))
    expect(geometries.size).toBe(meshes.length)
    expect(materials.size).toBe(meshes.length)
    const counts = new Map<object, number>()
    const track = (resource: {
      addEventListener: (type: "dispose", cb: () => void) => void
    }) => {
      counts.set(resource, 0)
      resource.addEventListener("dispose", () => {
        counts.set(resource, (counts.get(resource) ?? 0) + 1)
      })
    }
    for (const mesh of meshes) {
      track(mesh.geometry)
      const material = mesh.material
      if (Array.isArray(material)) {
        for (const mat of material) track(mat)
      } else track(material)
    }
    handle.dispose()
    for (const count of counts.values()) expect(count).toBe(1)
    expect(handle.group.parent).toBeNull()
  })

  test("setBlend scales fixture glow without altering floor/rig readability", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const meshes = renderables(handle.group)
    const glows = meshes
      .map((mesh) => mesh.material as THREE.MeshLambertMaterial)
      .filter(
        (material) =>
          material instanceof THREE.MeshLambertMaterial &&
          typeof material.userData.arenaGlow === "number",
      )
    expect(glows.length).toBe(5)
    for (const material of glows) {
      expect(material.emissiveIntensity).toBe(0)
      const base = material.userData.arenaGlow as number
      expect(base).toBeLessThanOrEqual(1.2)
    }
    handle.setBlend(0.5)
    for (const material of glows) {
      const base = material.userData.arenaGlow as number
      expect(material.emissiveIntensity).toBeCloseTo(base * 0.5, 6)
    }
    handle.setBlend(1)
    for (const material of glows) {
      const base = material.userData.arenaGlow as number
      expect(material.emissiveIntensity).toBeCloseTo(base, 6)
    }
    handle.setBlend(0)
    for (const material of glows) {
      expect(material.emissiveIntensity).toBe(0)
    }
    expect(ARENA_SHELL_TRIM_GLOW).toBeLessThanOrEqual(1.2)
    expect(ARENA_SHELL_LIGHT_GLOW).toBeLessThanOrEqual(1.2)
    expect(ARENA_SHELL_SCOREBOARD_GLOW).toBeLessThanOrEqual(1.2)

    handle.setBlend(1)
    const floor = meshes.find((mesh) => mesh.name === "arena-floor")
    const floorMat = floor?.material as THREE.MeshLambertMaterial
    expect(floorMat.color.getHex()).toBe(ARENA_PALETTE.floor)
    expect(floorMat.emissiveIntensity).toBe(1)
    const lights = handle.group.children.filter(
      (child): child is THREE.Light => child instanceof THREE.Light,
    )
    expect(lights).toHaveLength(4)
    const byColor = (color: number) =>
      lights.find(
        (light) =>
          "color" in light &&
          (light as THREE.Light & { color: THREE.Color }).color.getHex() ===
            color,
      )
    for (const def of [
      ARENA_RIG.ambient,
      { ...ARENA_RIG.hemi, color: ARENA_RIG.hemi.sky },
      ARENA_RIG.key,
      ARENA_RIG.rim,
    ]) {
      const light = byColor(def.color)
      expect(light).toBeDefined()
      expect(light?.intensity).toBeCloseTo(def.intensity, 6)
    }
    handle.dispose()
  })

  test("shell builder owns fresh materials per build", () => {
    const first = createArenaShell()
    const second = createArenaShell()
    expect(first.map((mesh) => mesh.name)).toEqual(
      second.map((mesh) => mesh.name),
    )
    const firstMaterials = new Set(first.map((mesh) => mesh.material))
    for (const mesh of second) {
      expect(firstMaterials.has(mesh.material)).toBe(false)
    }
    for (const list of [first, second]) {
      for (const mesh of list) {
        mesh.geometry.dispose()
        const material = mesh.material
        if (Array.isArray(material)) {
          for (const mat of material) mat.dispose()
        } else material.dispose()
      }
    }
  })
})
