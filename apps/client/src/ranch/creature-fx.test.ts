import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { applyBranchTint, buildCreatureGroupAsync } from "../creature"
import {
  CREATURE_FX_DISSOLVE_KEY,
  CREATURE_FX_DISSOLVE_PROGRAM_KEY,
  CREATURE_FX_MATERIAL_LOOK_KEY,
  CREATURE_FX_PROGRAM_CACHE_PREFIX,
} from "../creature-fx"
import { resetCreatureFxClock } from "../creature-fx/clock"
import { disposeObject3D } from "../scene-utils"
import type { GeometryBroker } from "../voxel/broker"
import { computeGeometry } from "../voxel/compute"
import { createApi } from "./api"
import { rebuild } from "./mount"
import { createRanchState } from "./state"
import type { RanchMotionDeps } from "./types"

const immediateBroker: GeometryBroker = {
  request(request) {
    return Promise.resolve(computeGeometry(request))
  },
  cancel() {
    return false
  },
  dispose() {},
}

function testDeps() {
  const scene = new THREE.Scene()
  const disposed: THREE.Group[] = []
  const deps: RanchMotionDeps = {
    scene,
    disposeGroup(group) {
      disposed.push(group)
      disposeObject3D(group)
      scene.remove(group)
    },
    onCreatureMoved() {},
    pileX: 0,
    pileZ: 0,
    broker: immediateBroker,
  }
  return { scene, disposed, deps }
}

function materialList(root: THREE.Object3D): THREE.MeshLambertMaterial[] {
  const list: THREE.MeshLambertMaterial[] = []
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    if (obj.material instanceof THREE.MeshLambertMaterial) {
      list.push(obj.material)
    }
  })
  return list
}

function compile(material: THREE.MeshLambertMaterial) {
  const shader = {
    uniforms: {} as Record<string, { value: number }>,
    vertexShader: THREE.ShaderLib.lambert.vertexShader,
    fragmentShader: THREE.ShaderLib.lambert.fragmentShader,
  }
  ;(material.onBeforeCompile as unknown as (value: unknown) => void)(shader)
  return shader
}

function uniform(shader: ReturnType<typeof compile>, name: string) {
  const slot = shader.uniforms[name]
  if (!slot) throw new Error(`missing uniform ${name}`)
  return slot
}

function first<T>(values: readonly T[]): T {
  const value = values[0]
  if (value === undefined) throw new Error("missing item")
  return value
}

describe("ranch gilded creature FX (FR-3, FR-5, AC-3, AC-4, AC-7)", () => {
  test("gilded active rig attaches without changing the mesh contract", async () => {
    resetCreatureFxClock()
    const { scene, deps } = testDeps()
    const s = createRanchState(deps)
    await rebuild(s, "draconic", 12, "juvenile", "cinder_courser")
    expect(s.creatureFx).not.toBeNull()
    if (!s.creatureFx) return
    expect(s.creatureFx.lookId).toBe("gilded")
    expect(s.creatureDissolve).toBe(s.creatureFx)
    expect(s.creatureFx.dissolve).toBe(0)
    expect(s.creatureFx.reconstruct).toBe(0)
    const rig = s.creatureGroup
    if (!rig) throw new Error("missing rig")
    expect(scene.children).toEqual([rig])
    expect(rig.children.length).toBe(1)

    const reference = await buildCreatureGroupAsync("draconic", 12, {
      stage: "juvenile",
      broker: immediateBroker,
    })
    applyBranchTint(reference, "cinder_courser")
    const actualMaterials = materialList(rig)
    const referenceMaterials = materialList(reference)
    expect(actualMaterials.length).toBeGreaterThan(0)
    expect(actualMaterials.length).toBe(referenceMaterials.length)
    const actualColors = actualMaterials.map((m) => m.color.getHex())
    const referenceColors = referenceMaterials.map((m) => m.color.getHex())
    expect(actualColors).toEqual(referenceColors)
    for (const material of actualMaterials) {
      expect(material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]).toBe("gilded")
      expect(material.customProgramCacheKey()).toStartWith(
        CREATURE_FX_PROGRAM_CACHE_PREFIX,
      )
      expect(material.userData.uCreatureFxHooks).toBeUndefined()
    }
    const meshCount = (root: THREE.Object3D): number => {
      let count = 0
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) count += 1
      })
      return count
    }
    expect(meshCount(rig)).toBe(meshCount(reference))
    disposeObject3D(reference)
  })

  test("handle drives dissolve/reconstruct without traversing the rig", async () => {
    resetCreatureFxClock()
    const { deps } = testDeps()
    const s = createRanchState(deps)
    await rebuild(s, "draconic", 12, "baby")
    const rig = s.creatureGroup
    const handle = s.creatureFx
    if (!rig || !handle) throw new Error("missing gilded rig")
    const shader = compile(first(materialList(rig)))
    handle.setDissolve(0.35)
    expect(uniform(shader, "uCreatureFxDissolve").value).toBe(0.35)
    handle.setReconstruct(0.45)
    expect(uniform(shader, "uCreatureFxReconstruct").value).toBe(0.45)
    handle.reset()
    expect(uniform(shader, "uCreatureFxDissolve").value).toBe(0)
    expect(uniform(shader, "uCreatureFxReconstruct").value).toBe(0)
  })

  test("non-gilded active rig gets only the inert dissolve seam, no shimmer", async () => {
    const { deps } = testDeps()
    const s = createRanchState(deps)
    await rebuild(s, "draconic", 42, "juvenile")
    expect(s.creatureFx).toBeNull()
    const dissolve = s.creatureDissolve
    expect(dissolve).not.toBeNull()
    if (!dissolve) return
    expect(dissolve.dissolve).toBe(0)
    expect(dissolve.reconstruct).toBe(0)
    const rig = s.creatureGroup
    if (!rig) throw new Error("missing rig")
    const materials = materialList(rig)
    expect(materials.length).toBeGreaterThan(0)
    for (const material of materials) {
      expect(material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]).toBeUndefined()
      expect(material.userData[CREATURE_FX_DISSOLVE_KEY]).toBe("dissolve")
      expect(material.customProgramCacheKey()).toBe(
        CREATURE_FX_DISSOLVE_PROGRAM_KEY,
      )
      expect(
        material
          .customProgramCacheKey()
          .startsWith(CREATURE_FX_PROGRAM_CACHE_PREFIX),
      ).toBe(false)
      // Inert uniforms bypass erosion; no additive shimmer injection.
      const shader = compile(material)
      expect(shader.fragmentShader).toContain("creatureFxErosionCut")
      expect(shader.fragmentShader).toContain("discard")
      expect(shader.fragmentShader).not.toContain("gl_FragColor.rgb +=")
      expect(uniform(shader, "uCreatureFxDissolve").value).toBe(0)
      expect(uniform(shader, "uCreatureFxReconstruct").value).toBe(0)
    }
    dissolve.setDissolve(0.5)
    const shader = compile(first(materials))
    expect(uniform(shader, "uCreatureFxDissolve").value).toBe(0.5)
    dissolve.reset()
    expect(uniform(shader, "uCreatureFxDissolve").value).toBe(0)
  })

  test("rebuild replaces and disposes the previous rig handle and materials", async () => {
    const { scene, deps } = testDeps()
    const s = createRanchState(deps)
    await rebuild(s, "draconic", 12, "baby")
    const firstHandle = s.creatureFx
    const firstRig = s.creatureGroup
    if (!firstHandle || !firstRig) throw new Error("missing first rig")
    let firstDisposed = 0
    for (const material of materialList(firstRig)) {
      material.addEventListener("dispose", () => {
        firstDisposed += 1
      })
    }
    await rebuild(s, "draconic", 12, "juvenile")
    expect(firstHandle.disposed).toBe(true)
    expect(firstDisposed).toBe(materialList(firstRig).length)
    expect(s.creatureFx).not.toBeNull()
    expect(s.creatureFx).not.toBe(firstHandle)
    expect(s.creatureGroup).not.toBe(firstRig)
    expect(scene.children.length).toBe(1)

    const secondHandle = s.creatureFx
    const secondDissolve = s.creatureDissolve
    await rebuild(s, "draconic", 42, "juvenile")
    expect(secondHandle?.disposed).toBe(true)
    expect(secondDissolve?.disposed).toBe(true)
    expect(s.creatureFx).toBeNull()
    expect(s.creatureDissolve).not.toBeNull()
    const thirdMaterials = s.creatureGroup ? materialList(s.creatureGroup) : []
    expect(thirdMaterials.length).toBeGreaterThan(0)
    for (const material of thirdMaterials) {
      expect(material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]).toBeUndefined()
      expect(material.userData[CREATURE_FX_DISSOLVE_KEY]).toBe("dissolve")
    }
  })

  test("ranch dispose tears down the gilded rig and materials", async () => {
    const { scene, deps } = testDeps()
    const s = createRanchState(deps)
    const api = createApi(s)
    await rebuild(s, "draconic", 12, "baby")
    const rig = s.creatureGroup
    if (!rig) throw new Error("missing rig")
    let disposedMaterials = 0
    for (const material of materialList(rig)) {
      material.addEventListener("dispose", () => {
        disposedMaterials += 1
      })
    }
    const handle = s.creatureDissolve
    api.dispose()
    expect(handle?.disposed).toBe(true)
    expect(s.creatureFx).toBeNull()
    expect(s.creatureDissolve).toBeNull()
    expect(disposedMaterials).toBe(materialList(rig).length)
    expect(scene.children.length).toBe(0)
  })
})
