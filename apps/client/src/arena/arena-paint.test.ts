import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { ARENA_BOUNDS } from "../../../../packages/sim/src/battle/continuous/resolve"
import { buildArena } from "../arena"
import { ARENA_HALF_X, ARENA_HALF_Z, simX, simZ } from "../arena-scale"
import {
  ARENA_DECAL_BASE_Y,
  ARENA_PAINT_Y,
  ARENA_TRIM_WIDTH,
  courtMarkingsGeometry,
  createArenaPaint,
  rectFrameGeometry,
} from "./paint"
import { ARENA_BOUNDARY_WIDTH } from "./params"

function xyPositions(geometry: THREE.BufferGeometry): number[] {
  const attribute = geometry.getAttribute("position")
  const values: number[] = []
  for (let i = 0; i < attribute.count; i++) {
    values.push(attribute.getX(i), attribute.getY(i))
  }
  return values
}

function maxInnerExtent(values: number[], limit: number): number {
  let best = 0
  for (let i = 0; i < values.length; i += 2) {
    const x = Math.abs(values[i] ?? 0)
    if (x <= limit + 1e-4) best = Math.max(best, x)
  }
  return best
}

function maxInnerDepthExtent(values: number[], limit: number): number {
  let best = 0
  for (let i = 0; i < values.length; i += 2) {
    const y = Math.abs(values[i + 1] ?? 0)
    if (y <= limit + 1e-4) best = Math.max(best, y)
  }
  return best
}

function paintParts(group: THREE.Group): THREE.Mesh[] {
  return group.children.filter(
    (child): child is THREE.Mesh =>
      child instanceof THREE.Mesh && child.userData.arenaRole === "paint",
  )
}

describe("boundary frame footprint and resolver-fence alignment", () => {
  test("rectFrameGeometry inner edge is exact for arbitrary half extents", () => {
    const values = xyPositions(rectFrameGeometry(2, 1.5, 0.2))
    expect(maxInnerExtent(values, 2)).toBeCloseTo(2, 5)
    expect(maxInnerDepthExtent(values, 1.5)).toBeCloseTo(1.5, 5)
    // No vertex may sit strictly inside the inner rectangle.
    for (let i = 0; i < values.length; i += 2) {
      const x = Math.abs(values[i] ?? 0)
      const y = Math.abs(values[i + 1] ?? 0)
      expect(x >= 2 - 1e-4 || y >= 1.5 - 1e-4).toBe(true)
    }
  })

  test("ARENA_HALF_X/Z single-source the sim resolver fence bounds", () => {
    expect(ARENA_HALF_X).toBeCloseTo(simX(ARENA_BOUNDS.maxX), 6)
    expect(ARENA_HALF_Z).toBeCloseTo(simZ(ARENA_BOUNDS.maxZ), 6)
    expect(ARENA_HALF_X).toBeCloseTo(3.2, 6)
    expect(ARENA_HALF_Z).toBeCloseTo(2.4, 6)
  })

  test("built boundary inner footprint equals ARENA_HALF_X/Z", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const boundary = handle.group.children.find(
      (child): child is THREE.Mesh => child.name === "arena-boundary",
    )
    expect(boundary).toBeDefined()
    const values = xyPositions(boundary?.geometry as THREE.BufferGeometry)
    expect(maxInnerExtent(values, ARENA_HALF_X)).toBeCloseTo(ARENA_HALF_X, 5)
    expect(maxInnerDepthExtent(values, ARENA_HALF_Z)).toBeCloseTo(
      ARENA_HALF_Z,
      5,
    )
    // The outer edge extends by exactly the boundary width.
    const maxX = Math.max(...values.filter((_, i) => i % 2 === 0).map(Math.abs))
    const maxY = Math.max(...values.filter((_, i) => i % 2 === 1).map(Math.abs))
    expect(maxX).toBeCloseTo(ARENA_HALF_X + ARENA_BOUNDARY_WIDTH, 5)
    expect(maxY).toBeCloseTo(ARENA_HALF_Z + ARENA_BOUNDARY_WIDTH, 5)
    // Trim sits just outside the boundary frame.
    const trim = handle.group.children.find(
      (child): child is THREE.Mesh => child.name === "arena-boundary-trim",
    )
    const trimValues = xyPositions(trim?.geometry as THREE.BufferGeometry)
    expect(
      maxInnerExtent(trimValues, ARENA_HALF_X + ARENA_BOUNDARY_WIDTH),
    ).toBeCloseTo(ARENA_HALF_X + ARENA_BOUNDARY_WIDTH, 5)
    expect(
      Math.max(...trimValues.filter((_, i) => i % 2 === 0).map(Math.abs)),
    ).toBeCloseTo(ARENA_HALF_X + ARENA_BOUNDARY_WIDTH + ARENA_TRIM_WIDTH, 5)
    handle.dispose()
  })
})

describe("paint y-layering below FX decals", () => {
  test("every paint layer is above the floor and below the decal base", () => {
    const ys = Object.values(ARENA_PAINT_Y)
    expect(new Set(ys).size).toBe(ys.length)
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(0.01)
      expect(y).toBeLessThan(ARENA_DECAL_BASE_Y)
    }
    expect(ARENA_DECAL_BASE_Y).toBe(0.026)
    expect(ARENA_DECAL_BASE_Y - Math.max(...ys)).toBeGreaterThanOrEqual(0.005)
  })

  test("built paint parts are crisp basic meshes on distinct y layers", () => {
    const parts = createArenaPaint()
    expect(parts).toHaveLength(6)
    expect(new Set(parts.map((part) => part.name)).size).toBe(6)
    for (const part of parts) {
      expect(part.userData.arenaRole).toBe("paint")
      expect(part.rotation.x).toBeCloseTo(-Math.PI / 2, 6)
      expect(part.material).toBeInstanceOf(THREE.MeshBasicMaterial)
      expect((part.material as THREE.MeshBasicMaterial).map).toBeNull()
      expect(part.position.y).toBeLessThan(ARENA_DECAL_BASE_Y)
    }
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const mounted = paintParts(handle.group)
    expect(mounted).toHaveLength(6)
    const expected: Record<string, number> = {
      "arena-boundary": ARENA_PAINT_Y.boundary,
      "arena-boundary-trim": ARENA_PAINT_Y.trim,
      "arena-center-ring": ARENA_PAINT_Y.centerRing,
      "arena-center-ring-inner": ARENA_PAINT_Y.centerRingInner,
      "arena-center-emblem": ARENA_PAINT_Y.centerEmblem,
      "arena-court-markings": ARENA_PAINT_Y.markings,
    }
    for (const mesh of mounted) {
      expect(mesh.position.y).toBe(expected[mesh.name] as number)
    }
    const floor = handle.group.children.find(
      (child): child is THREE.Mesh => child.name === "arena-floor",
    )
    expect(floor?.position.y).toBe(0)
    expect(floor?.userData.arenaRole).toBe("floor")
    handle.dispose()
  })

  test("court markings stay inside the painted rectangle", () => {
    const geometry = courtMarkingsGeometry(ARENA_HALF_X, ARENA_HALF_Z)
    const attribute = geometry.getAttribute("position")
    expect(attribute.count).toBeGreaterThan(0)
    for (let i = 0; i < attribute.count; i++) {
      expect(Math.abs(attribute.getX(i))).toBeLessThanOrEqual(ARENA_HALF_X)
      expect(Math.abs(attribute.getY(i))).toBeLessThanOrEqual(ARENA_HALF_Z)
    }
    geometry.dispose()
  })
})

describe("no structural geometry inside the painted rectangle", () => {
  test("only the floor and court paint occupy the painted rect", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    handle.group.updateMatrixWorld(true)
    const point = new THREE.Vector3()
    const instanceMatrix = new THREE.Matrix4()
    const worldMatrix = new THREE.Matrix4()
    const inside = (x: number, z: number): boolean =>
      Math.abs(x) < ARENA_HALF_X - 1e-4 && Math.abs(z) < ARENA_HALF_Z - 1e-4

    let structuralMeshes = 0
    for (const child of handle.group.children) {
      if (!(child instanceof THREE.Mesh)) continue
      const role = child.userData.arenaRole
      // The enclosing backdrop dome surrounds the court from above/afar; the
      // check is about ground-level structural geometry intruding on the
      // painted rect.
      if (role === "floor" || role === "paint" || role === "backdrop") continue
      structuralMeshes++
      if (child instanceof THREE.InstancedMesh) {
        for (let i = 0; i < child.count; i++) {
          child.getMatrixAt(i, instanceMatrix)
          worldMatrix.multiplyMatrices(child.matrixWorld, instanceMatrix)
          const x = worldMatrix.elements[12] ?? 0
          const z = worldMatrix.elements[14] ?? 0
          expect(inside(x, z)).toBe(false)
        }
        continue
      }
      const position = child.geometry.getAttribute("position")
      expect(position).toBeDefined()
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(child.matrixWorld)
        expect(inside(point.x, point.z)).toBe(false)
      }
    }
    expect(structuralMeshes).toBeGreaterThan(0)
    handle.dispose()
  })
})
