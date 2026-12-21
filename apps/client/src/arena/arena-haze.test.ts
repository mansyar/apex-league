import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { ARENA_FOG_FAR, ARENA_FOG_NEAR, buildArena } from "../arena"
import {
  ARENA_HAZE,
  ARENA_HAZE_CONE_FRAGMENT,
  ARENA_HAZE_CONE_VERTEX,
  ARENA_HAZE_FOG,
  ARENA_HAZE_MOTE_FRAGMENT,
  ARENA_HAZE_MOTE_VERTEX,
  ARENA_HAZE_SHELL_FRAGMENT,
  ARENA_HAZE_SHELL_VERTEX,
  computeArenaHazeCones,
  computeArenaHazeMotes,
  createArenaHaze,
  isArenaHazeVisibleForBlend,
} from "./haze"

interface HazeUniforms {
  readonly uTime: { value: number }
  readonly uBlend: { value: number }
}

function uniformsOf(object: THREE.Object3D): HazeUniforms {
  const material = (object as THREE.Mesh).material
  if (!(material instanceof THREE.ShaderMaterial)) {
    throw new Error("haze shader material missing")
  }
  return material.userData.arenaHazeUniforms as HazeUniforms
}

function hazeObjectsOf(handle: ReturnType<typeof buildArena>): {
  shell: THREE.Mesh
  cones: THREE.InstancedMesh
  motes: THREE.Points
} {
  const shell = handle.group.children.find(
    (child) => child.name === "arena-haze-shell",
  )
  const cones = handle.group.children.find(
    (child) => child.name === "arena-haze-cones",
  )
  const motes = handle.group.children.find(
    (child) => child.name === "arena-haze-motes",
  )
  if (
    !(shell instanceof THREE.Mesh) ||
    !(cones instanceof THREE.InstancedMesh) ||
    !(motes instanceof THREE.Points)
  ) {
    throw new Error("arena haze objects missing")
  }
  return { shell, cones, motes }
}

describe("arena haze deterministic placement", () => {
  test("motes repeat for the same seed and differ for another", () => {
    const a = computeArenaHazeMotes()
    const b = computeArenaHazeMotes()
    const other = computeArenaHazeMotes(1234)
    expect(a).toHaveLength(ARENA_HAZE.moteCount)
    expect(a).toEqual(b)
    expect(a).not.toEqual(other)
  })

  test("motes stay in the seeded venue shell outside the show floor", () => {
    for (const mote of computeArenaHazeMotes()) {
      const radius = Math.hypot(mote.x, mote.z)
      expect(radius).toBeGreaterThanOrEqual(ARENA_HAZE.moteMinRadius - 1e-6)
      expect(radius).toBeLessThanOrEqual(ARENA_HAZE.moteMaxRadius + 1e-6)
      expect(mote.y).toBeGreaterThanOrEqual(ARENA_HAZE.moteMinY)
      expect(mote.y).toBeLessThanOrEqual(ARENA_HAZE.moteMaxY)
      expect(mote.driftAmp).toBeGreaterThan(0)
      expect(mote.size).toBeGreaterThan(0)
      // Far outside the painted fight rectangle (|x| < 3.2, |z| < 2.4).
      expect(Math.abs(mote.x) > 3.2 || Math.abs(mote.z) > 2.4).toBe(true)
    }
  })

  test("fixture cones are deterministic and ring the light banks", () => {
    const first = computeArenaHazeCones()
    const second = computeArenaHazeCones()
    expect(first).toEqual(second)
    expect(first).toHaveLength(ARENA_HAZE.coneCount)
    const centerY = (ARENA_HAZE.coneBottomY + ARENA_HAZE.coneTopY) / 2
    for (const cone of first) {
      expect(cone.y).toBeCloseTo(centerY, 10)
      expect(Math.hypot(cone.x, cone.z)).toBeCloseTo(ARENA_HAZE.coneRadius, 6)
    }
  })
})

describe("arena haze shader time and reduced motion", () => {
  test("haze start hidden with zero blend and update uniformly", () => {
    const haze = createArenaHaze()
    expect(haze.objects).toEqual([haze.shell, haze.cones, haze.motes])
    for (const object of haze.objects) {
      expect(object.visible).toBe(false)
      expect(object.userData.arenaRole).toBe("haze")
      const uniforms = uniformsOf(object)
      expect(uniforms.uTime.value).toBe(0)
      expect(uniforms.uBlend.value).toBe(0)
    }
    const shellUniforms = uniformsOf(haze.shell)
    expect(haze.update(2.5)).toBeUndefined()
    expect(shellUniforms.uTime.value).toBe(2.5)
    for (const object of haze.objects) {
      expect(uniformsOf(object).uTime.value).toBe(2.5)
    }
    haze.dispose()
  })

  test("reduced motion freezes drift without resetting and ignores bad times", () => {
    const haze = createArenaHaze()
    const timeRef = uniformsOf(haze.motes).uTime
    haze.update(1.25)
    expect(timeRef.value).toBe(1.25)
    haze.update(9, true)
    expect(timeRef.value).toBe(1.25)
    haze.update(Number.NaN)
    haze.update(Number.POSITIVE_INFINITY)
    expect(timeRef.value).toBe(1.25)
    haze.update(-0.5)
    expect(timeRef.value).toBe(-0.5)
    expect(uniformsOf(haze.motes).uTime).toBe(timeRef)
    haze.dispose()
  })

  test("no per-frame allocations across repeated updates", () => {
    const haze = createArenaHaze()
    const refs = haze.objects.map((object) => uniformsOf(object).uTime)
    const geometries = haze.objects.map((object) => {
      const mesh = object as THREE.Mesh | THREE.Points
      return mesh.geometry
    })
    const matrices = haze.cones.instanceMatrix
    for (let i = 0; i < 240; i++) {
      expect(haze.update(i / 60)).toBeUndefined()
    }
    haze.objects.forEach((object, index) => {
      const ref = refs[index]
      const geometry = geometries[index]
      if (!ref || !geometry) throw new Error("haze object missing")
      expect(uniformsOf(object).uTime).toBe(ref)
      expect((object as THREE.Mesh | THREE.Points).geometry).toBe(geometry)
    })
    expect(haze.cones.instanceMatrix).toBe(matrices)
    expect(haze.cones.instanceMatrix.version).toBe(1)
    haze.dispose()
  })
})

describe("arena haze blend visibility and readability bounds", () => {
  test("blend clamps and hides below the shared threshold", () => {
    const haze = createArenaHaze()
    haze.setBlend(1)
    for (const object of haze.objects) {
      expect(object.visible).toBe(true)
      expect(uniformsOf(object).uBlend.value).toBe(1)
    }
    haze.setBlend(0.5)
    for (const object of haze.objects) {
      expect(object.visible).toBe(true)
      expect(uniformsOf(object).uBlend.value).toBe(0.5)
    }
    haze.setBlend(4)
    expect(uniformsOf(haze.shell).uBlend.value).toBe(1)
    haze.setBlend(-2)
    for (const object of haze.objects) {
      expect(object.visible).toBe(false)
      expect(uniformsOf(object).uBlend.value).toBe(0)
    }
    haze.setBlend(Number.NaN)
    for (const object of haze.objects) {
      expect(object.visible).toBe(false)
      expect(uniformsOf(object).uBlend.value).toBe(0)
    }
    haze.setBlend(ARENA_HAZE.hideThreshold)
    expect(haze.shell.visible).toBe(false)
    expect(isArenaHazeVisibleForBlend(ARENA_HAZE.hideThreshold)).toBe(false)
    expect(isArenaHazeVisibleForBlend(0.002)).toBe(true)
    expect(isArenaHazeVisibleForBlend(Number.NaN)).toBe(false)
    haze.dispose()
  })

  test("opacity, depth and texture-free shaders stay bounded", () => {
    const haze = createArenaHaze()
    for (const source of [
      ARENA_HAZE_SHELL_VERTEX,
      ARENA_HAZE_SHELL_FRAGMENT,
      ARENA_HAZE_CONE_VERTEX,
      ARENA_HAZE_CONE_FRAGMENT,
      ARENA_HAZE_MOTE_VERTEX,
      ARENA_HAZE_MOTE_FRAGMENT,
    ]) {
      expect(source).not.toContain("sampler2D")
      expect(source).not.toContain("texture2D")
    }
    expect(ARENA_HAZE.shellOpacity).toBeLessThan(0.25)
    expect(ARENA_HAZE.coneOpacity).toBeLessThan(0.15)
    expect(ARENA_HAZE.moteOpacity).toBeLessThan(0.5)
    for (const object of haze.objects) {
      const material = (object as THREE.Mesh | THREE.Points)
        .material as THREE.ShaderMaterial
      expect(material.transparent).toBe(true)
      expect(material.depthWrite).toBe(false)
      expect(material.depthTest).toBe(true)
      expect("map" in material).toBe(false)
    }
    expect(haze.shell.renderOrder).toBeGreaterThanOrEqual(0)
    expect(haze.motes.renderOrder).toBeGreaterThan(haze.shell.renderOrder)
    haze.dispose()
  })

  test("arena facade blends, fogs, and keeps haze inside the arena group", () => {
    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0x000000, 16, 30)
    const handle = buildArena(scene)
    const haze = hazeObjectsOf(handle)
    for (const object of [haze.shell, haze.cones, haze.motes]) {
      expect(object.parent).toBe(handle.group)
    }
    handle.setBlend(0)
    for (const object of [haze.shell, haze.cones, haze.motes]) {
      expect(object.visible).toBe(false)
      expect(uniformsOf(object).uBlend.value).toBe(0)
    }
    expect(scene.fog.near).toBe(16)
    expect(scene.fog.far).toBe(30)
    handle.setBlend(1)
    for (const object of [haze.shell, haze.cones, haze.motes]) {
      expect(object.visible).toBe(true)
      expect(uniformsOf(object).uBlend.value).toBe(1)
    }
    expect(ARENA_FOG_NEAR).toBe(ARENA_HAZE_FOG.near)
    expect(ARENA_FOG_FAR).toBe(ARENA_HAZE_FOG.far)
    expect(scene.fog.near).toBeCloseTo(ARENA_FOG_NEAR, 10)
    expect(scene.fog.far).toBeCloseTo(ARENA_FOG_FAR, 10)
    handle.update(3, false)
    expect(uniformsOf(haze.cones).uTime.value).toBe(3)
    handle.update(10, true)
    expect(uniformsOf(haze.cones).uTime.value).toBe(3)
    handle.dispose()
  })
})

describe("arena haze ownership and disposal", () => {
  test("dispose frees every geometry/material once and detaches objects", () => {
    const haze = createArenaHaze()
    const host = new THREE.Group()
    for (const object of haze.objects) host.add(object)
    let geometryDisposals = 0
    let materialDisposals = 0
    const geometries = haze.objects.map((object) => {
      const geometry = (object as THREE.Mesh | THREE.Points).geometry
      geometry.addEventListener("dispose", () => {
        geometryDisposals += 1
      })
      return geometry
    })
    const materials = haze.objects.map((object) => {
      const material = (object as THREE.Mesh | THREE.Points).material
      if (!(material instanceof THREE.Material)) {
        throw new Error("haze material missing")
      }
      material.addEventListener("dispose", () => {
        materialDisposals += 1
      })
      return material
    })
    expect(new Set(geometries).size).toBe(haze.objects.length)
    expect(new Set(materials).size).toBe(haze.objects.length)
    haze.dispose()
    haze.dispose()
    expect(geometryDisposals).toBe(haze.objects.length)
    expect(materialDisposals).toBe(haze.objects.length)
    expect(host.children).toHaveLength(0)
  })

  test("setBlend and update are no-ops after dispose", () => {
    const haze = createArenaHaze()
    haze.dispose()
    for (const object of haze.objects) {
      expect(object.visible).toBe(false)
    }
    haze.setBlend(1)
    haze.update(5)
    for (const object of haze.objects) {
      expect(object.visible).toBe(false)
      const uniforms = uniformsOf(object)
      expect(uniforms.uBlend.value).toBe(0)
      expect(uniforms.uTime.value).toBe(0)
    }
  })

  test("arena dispose releases the Points cloud geometry/material too", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const { motes, shell, cones } = hazeObjectsOf(handle)
    let pointGeometryDisposals = 0
    let pointMaterialDisposals = 0
    motes.geometry.addEventListener("dispose", () => {
      pointGeometryDisposals += 1
    })
    const pointMaterial = motes.material
    if (Array.isArray(pointMaterial)) throw new Error("expected one material")
    pointMaterial.addEventListener("dispose", () => {
      pointMaterialDisposals += 1
    })
    const shellGeometry = shell.geometry
    let shellDisposals = 0
    shellGeometry.addEventListener("dispose", () => {
      shellDisposals += 1
    })
    expect(cones.parent).toBe(handle.group)
    handle.dispose()
    handle.dispose()
    expect(scene.children).toHaveLength(0)
    expect(pointGeometryDisposals).toBe(1)
    expect(pointMaterialDisposals).toBe(1)
    expect(shellDisposals).toBe(1)
    expect(motes.parent).toBeNull()
    expect(cones.parent).toBeNull()
  })
})
