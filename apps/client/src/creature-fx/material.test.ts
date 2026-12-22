import { beforeEach, describe, expect, test } from "bun:test"
import * as THREE from "three"
import { applyBranchTint, branchTint } from "../creature"
import { disposeObject3D } from "../scene-utils"
import {
  CREATURE_FX_REDUCED_UNIFORM,
  CREATURE_FX_TIME_UNIFORM,
  resetCreatureFxClock,
} from "./clock"
import {
  attachCreatureDissolve,
  attachCreatureFx,
  CREATURE_FX_DEPTH_PROGRAM_KEY,
  CREATURE_FX_DISSOLVE_KEY,
  CREATURE_FX_DISSOLVE_PROGRAM_KEY,
  CREATURE_FX_MATERIAL_LOOK_KEY,
  CREATURE_FX_PROGRAM_CACHE_PREFIX,
  creatureFxProgramCacheKey,
} from "./material"

function stubDna(root: THREE.Object3D, rarity: unknown): void {
  root.userData.dna = rarity === undefined ? { seed: 1 } : { seed: 1, rarity }
}

function gildedMeshRoot(
  material = new THREE.MeshLambertMaterial({ vertexColors: true }),
) {
  const root = new THREE.Group()
  const inner = new THREE.Group()
  const geometry = new THREE.BoxGeometry(1, 1, 1)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = "body"
  mesh.castShadow = true
  mesh.receiveShadow = true
  inner.add(mesh)
  root.add(inner)
  root.userData.dna = { seed: 1, rarity: ["gilded"] }
  return { root, inner, mesh, geometry, material }
}

function compile(material: THREE.MeshLambertMaterial) {
  const shader = {
    uniforms: {} as Record<string, { value: number }>,
    vertexShader: THREE.ShaderLib.lambert.vertexShader,
    fragmentShader: THREE.ShaderLib.lambert.fragmentShader,
  }
  const hook = material.onBeforeCompile as unknown as (value: unknown) => void
  hook(shader)
  return shader
}

function uniform(shader: ReturnType<typeof compile>, name: string) {
  const slot = shader.uniforms[name]
  if (!slot) throw new Error(`missing uniform ${name}`)
  return slot
}

function compileDepth(material: THREE.MeshDepthMaterial) {
  const shader = {
    uniforms: {} as Record<string, { value: number }>,
    vertexShader: THREE.ShaderLib.depth.vertexShader,
    fragmentShader: THREE.ShaderLib.depth.fragmentShader,
  }
  const hook = material.onBeforeCompile as unknown as (value: unknown) => void
  hook(shader)
  return shader
}

function depthUniform(shader: ReturnType<typeof compileDepth>, name: string) {
  const slot = shader.uniforms[name]
  if (!slot) throw new Error(`missing depth uniform ${name}`)
  return slot
}

describe("creature-fx Lambert injection (FR-3..FR-5, AC-4, AC-5)", () => {
  beforeEach(() => {
    resetCreatureFxClock()
  })

  test("attaches in place without replacing materials or render properties", () => {
    const material = new THREE.MeshLambertMaterial({
      color: 0x3a6b2a,
      emissive: 0x112211,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      fog: true,
    })
    const { root, inner, mesh, geometry } = gildedMeshRoot(material)
    const color = material.color.getHex()
    const emissive = material.emissive.getHex()
    const childCount = root.children.length
    const innerChildren = inner.children.length
    const handle = attachCreatureFx(root)
    expect(handle).not.toBeNull()
    if (!handle) return
    expect(handle.lookId).toBe("gilded")
    expect(handle.disposed).toBe(false)
    expect(handle.dissolve).toBe(0)
    expect(handle.reconstruct).toBe(0)
    expect(root.children.length).toBe(childCount)
    expect(inner.children.length).toBe(innerChildren)
    expect(inner.children[0]).toBe(mesh)
    expect(mesh.geometry).toBe(geometry)
    expect(mesh.material).toBe(material)
    expect(mesh.castShadow).toBe(true)
    expect(mesh.receiveShadow).toBe(true)
    expect(material.color.getHex()).toBe(color)
    expect(material.emissive.getHex()).toBe(emissive)
    expect(material.vertexColors).toBe(true)
    expect(material.transparent).toBe(true)
    expect(material.opacity).toBe(0.8)
    expect(material.side).toBe(THREE.DoubleSide)
    expect(material.fog).toBe(true)
    expect(material.map).toBeNull()
    expect(material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]).toBe("gilded")
    expect(material.customProgramCacheKey()).toBe(
      creatureFxProgramCacheKey("gilded"),
    )
  })

  test("keeps stock Lambert stages and binds shared + per-rig uniforms", () => {
    const { root, material } = gildedMeshRoot()
    const handle = attachCreatureFx(root)
    expect(handle).not.toBeNull()
    if (!handle) return
    const shader = compile(material)
    expect(shader.vertexShader).toContain("varying vec3 vCreatureFxLocal")
    expect(shader.vertexShader).toContain(
      "vCreatureFxLocal = transformed - objectNormal * 0.01",
    )
    expect(shader.fragmentShader).toContain("atmosphereHash12")
    expect(shader.fragmentShader).toContain("#include <color_fragment>")
    expect(shader.fragmentShader).toContain(
      "#include <lights_lambert_pars_fragment>",
    )
    expect(shader.fragmentShader).toContain("#include <normal_fragment_maps>")
    expect(shader.fragmentShader).toContain("#include <opaque_fragment>")
    expect(shader.fragmentShader).toContain("#include <fog_fragment>")
    expect(shader.fragmentShader).toContain("discard")
    expect(shader.fragmentShader).toContain("gl_FragColor.rgb +=")
    expect(shader.uniforms.uCreatureFxTime).toBe(CREATURE_FX_TIME_UNIFORM)
    expect(shader.uniforms.uCreatureFxReduced).toBe(CREATURE_FX_REDUCED_UNIFORM)
    expect(uniform(shader, "uCreatureFxDissolve").value).toBe(0)
    expect(uniform(shader, "uCreatureFxReconstruct").value).toBe(0)

    handle.setDissolve(0.4)
    expect(uniform(shader, "uCreatureFxDissolve").value).toBe(0.4)
    expect(handle.dissolve).toBe(0.4)
    handle.setReconstruct(2)
    expect(uniform(shader, "uCreatureFxReconstruct").value).toBe(1)
    handle.setReconstruct(-3)
    expect(uniform(shader, "uCreatureFxReconstruct").value).toBe(0)
    handle.setDissolve(Number.NaN)
    expect(handle.dissolve).toBe(0)
    handle.setReconstruct(0.6)
    handle.reset()
    expect(handle.dissolve).toBe(0)
    expect(handle.reconstruct).toBe(0)
    expect(uniform(shader, "uCreatureFxDissolve").value).toBe(0)
    expect(uniform(shader, "uCreatureFxReconstruct").value).toBe(0)
  })

  test("all parts of one rig share its handle, separate rigs stay isolated", () => {
    const root = new THREE.Group()
    const first = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshLambertMaterial(),
    )
    const second = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshLambertMaterial({ color: 0x888888 }),
    )
    root.add(first, second)
    stubDna(root, ["gilded"])
    const other = gildedMeshRoot()
    const handle = attachCreatureFx(root)
    const otherHandle = attachCreatureFx(other.root)
    expect(handle).not.toBeNull()
    expect(otherHandle).not.toBeNull()
    if (!handle || !otherHandle) return
    const a = compile(first.material as THREE.MeshLambertMaterial)
    const b = compile(second.material as THREE.MeshLambertMaterial)
    const c = compile(other.material)
    expect(a.uniforms.uCreatureFxDissolve).toBe(b.uniforms.uCreatureFxDissolve)
    expect(a.uniforms.uCreatureFxDissolve).not.toBe(
      c.uniforms.uCreatureFxDissolve,
    )
    handle.setDissolve(0.25)
    expect(uniform(a, "uCreatureFxDissolve").value).toBe(0.25)
    expect(uniform(b, "uCreatureFxDissolve").value).toBe(0.25)
    expect(uniform(c, "uCreatureFxDissolve").value).toBe(0)
  })

  test("preserves branch tint and hit-flash base color restore", () => {
    const { root, material } = gildedMeshRoot()
    expect(applyBranchTint(root, "cinder_courser")).toBe(true)
    const tint = branchTint("cinder_courser")
    if (!tint) throw new Error("missing branch tint")
    expect(material.color.getHex()).toBe(tint.getHex())
    const handle = attachCreatureFx(root)
    expect(handle).not.toBeNull()
    if (!handle) return
    expect(material.color.getHex()).toBe(tint.getHex())
    const base = material.color.clone()
    material.color.setRGB(1, 1, 1)
    expect(material.color.getHex()).toBe(0xffffff)
    material.color.copy(base)
    expect(material.color.getHex()).toBe(tint.getHex())
    expect(applyBranchTint(root, null)).toBe(false)
    expect(material.color.getHex()).toBe(tint.getHex())
  })

  test("composes with an existing onBeforeCompile hook", () => {
    const material = new THREE.MeshLambertMaterial()
    const original = (shader: { uniforms: Record<string, unknown> }) => {
      shader.uniforms.uExistingHook = { value: 7 }
    }
    material.onBeforeCompile =
      original as unknown as typeof material.onBeforeCompile
    const { root } = gildedMeshRoot(material)
    const handle = attachCreatureFx(root)
    expect(handle).not.toBeNull()
    const shader = {
      uniforms: {} as Record<string, { value: number }>,
      vertexShader: THREE.ShaderLib.lambert.vertexShader,
      fragmentShader: THREE.ShaderLib.lambert.fragmentShader,
    }
    ;(material.onBeforeCompile as unknown as (value: unknown) => void)(shader)
    expect(uniform(shader, "uExistingHook").value).toBe(7)
    expect(shader.uniforms.uCreatureFxTime).toBe(CREATURE_FX_TIME_UNIFORM)
  })

  test("non-gilded, unknown and malformed DNA keep the stock program", () => {
    const cases: unknown[] = [
      ["common"],
      [],
      ["GILDED"],
      "gilded",
      undefined,
      null,
    ]
    for (const rarity of cases) {
      const { root, material } = gildedMeshRoot()
      if (rarity === undefined) {
        stubDna(root, undefined)
      } else if (rarity === null) {
        root.userData.dna = null
      } else {
        stubDna(root, rarity)
      }
      const beforeHook = material.onBeforeCompile
      const beforeKey = material.customProgramCacheKey
      const handle = attachCreatureFx(root)
      expect(handle).toBeNull()
      expect(material.onBeforeCompile).toBe(beforeHook)
      expect(material.customProgramCacheKey).toBe(beforeKey)
      expect(material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]).toBeUndefined()
      const key = material.customProgramCacheKey()
      expect(key.startsWith(CREATURE_FX_PROGRAM_CACHE_PREFIX)).toBe(false)
    }
  })

  test("dispose restores hooks, invalidates the program, and is idempotent", () => {
    const { root, material } = gildedMeshRoot()
    const beforeHook = material.onBeforeCompile
    const beforeKey = material.customProgramCacheKey
    const versionBeforeAttach = material.version
    let disposedEvents = 0
    material.addEventListener("dispose", () => {
      disposedEvents += 1
    })
    const handle = attachCreatureFx(root)
    expect(handle).not.toBeNull()
    if (!handle) return
    expect(material.version).toBe(versionBeforeAttach + 1)
    const versionBeforeDispose = material.version
    handle.setDissolve(0.5)
    handle.dispose()
    expect(handle.disposed).toBe(true)
    expect(handle.dissolve).toBe(0)
    expect(handle.reconstruct).toBe(0)
    expect(material.onBeforeCompile).toBe(beforeHook)
    expect(material.customProgramCacheKey).toBe(beforeKey)
    expect(material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]).toBeUndefined()
    expect(material.version).toBe(versionBeforeDispose + 1)
    expect(disposedEvents).toBe(0)
    handle.setDissolve(0.9)
    expect(handle.dissolve).toBe(0)
    handle.dispose()
    const reattached = attachCreatureFx(root)
    expect(reattached).not.toBeNull()
    reattached?.dispose()
    disposeObject3D(root)
    expect(disposedEvents).toBe(1)
  })

  test("attaching twice is a no-op and never stacks hooks", () => {
    const { root, mesh, material } = gildedMeshRoot()
    const first = attachCreatureFx(root)
    expect(first).not.toBeNull()
    const hook = material.onBeforeCompile
    const depth = mesh.customDepthMaterial
    expect(depth).toBeInstanceOf(THREE.MeshDepthMaterial)
    const second = attachCreatureFx(root)
    expect(second).toBeNull()
    expect(material.onBeforeCompile).toBe(hook)
    expect(mesh.customDepthMaterial).toBe(depth)
  })

  test("dissolve-only seam attaches to non-gilded rigs without shimmer", () => {
    const { root, material } = gildedMeshRoot()
    stubDna(root, ["common"])
    expect(attachCreatureFx(root)).toBeNull()
    const handle = attachCreatureDissolve(root)
    expect(handle).not.toBeNull()
    if (!handle) return
    expect(handle.disposed).toBe(false)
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
    const shader = compile(material)
    expect(shader.vertexShader).toContain(
      "vCreatureFxLocal = transformed - objectNormal * 0.01",
    )
    expect(shader.fragmentShader).toContain("discard")
    expect(shader.fragmentShader).toContain("creatureFxErosionCut")
    // No shimmer/glint is injected for non-gilded rigs.
    expect(shader.fragmentShader).not.toContain("gl_FragColor.rgb +=")
    expect(shader.uniforms.uCreatureFxTime).toBe(CREATURE_FX_TIME_UNIFORM)
    expect(shader.uniforms.uCreatureFxReduced).toBe(CREATURE_FX_REDUCED_UNIFORM)
    expect(uniform(shader, "uCreatureFxDissolve").value).toBe(0)
    expect(uniform(shader, "uCreatureFxReconstruct").value).toBe(0)
    handle.setDissolve(1.5)
    expect(handle.dissolve).toBe(1)
    expect(uniform(shader, "uCreatureFxDissolve").value).toBe(1)
    handle.setReconstruct(0.4)
    expect(handle.reconstruct).toBe(0.4)
    handle.reset()
    expect(handle.dissolve).toBe(0)
    expect(handle.reconstruct).toBe(0)
    handle.dispose()
    expect(handle.disposed).toBe(true)
    expect(material.userData[CREATURE_FX_DISSOLVE_KEY]).toBeUndefined()
    handle.setDissolve(0.5)
    expect(handle.dissolve).toBe(0)
  })

  test("dissolve-only seam restores hooks and never stacks on a gilded rig", () => {
    const plain = gildedMeshRoot()
    stubDna(plain.root, ["common"])
    const beforeHook = plain.material.onBeforeCompile
    const beforeKey = plain.material.customProgramCacheKey
    const handle = attachCreatureDissolve(plain.root)
    expect(handle).not.toBeNull()
    expect(attachCreatureDissolve(plain.root)).toBeNull()
    handle?.dispose()
    expect(plain.material.onBeforeCompile).toBe(beforeHook)
    expect(plain.material.customProgramCacheKey).toBe(beforeKey)
    expect(plain.material.userData[CREATURE_FX_DISSOLVE_KEY]).toBeUndefined()

    const gilded = gildedMeshRoot()
    expect(attachCreatureFx(gilded.root)).not.toBeNull()
    expect(attachCreatureDissolve(gilded.root)).toBeNull()
    expect(gilded.material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]).toBe(
      "gilded",
    )
    expect(gilded.material.userData[CREATURE_FX_DISSOLVE_KEY]).toBeUndefined()
  })

  test("attaches one rig-shared custom depth material synced to its uniforms", () => {
    const material = new THREE.MeshLambertMaterial()
    const root = new THREE.Group()
    const first = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material)
    const second = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material)
    root.add(first, second)
    stubDna(root, ["gilded"])
    const handle = attachCreatureFx(root)
    expect(handle).not.toBeNull()
    if (!handle) return
    const depth = first.customDepthMaterial
    expect(depth).toBeInstanceOf(THREE.MeshDepthMaterial)
    if (!(depth instanceof THREE.MeshDepthMaterial)) return
    expect(second.customDepthMaterial).toBe(depth)
    expect(depth.depthPacking).toBe(THREE.RGBADepthPacking)
    expect(depth.customProgramCacheKey()).toBe(CREATURE_FX_DEPTH_PROGRAM_KEY)
    expect(CREATURE_FX_DEPTH_PROGRAM_KEY).not.toBe(
      creatureFxProgramCacheKey("gilded"),
    )
    const lambert = compile(material)
    const depthShader = compileDepth(depth)
    expect(depthShader.vertexShader).toContain("varying vec3 vCreatureFxLocal")
    expect(depthShader.vertexShader).toContain(
      "vCreatureFxLocal = transformed - normal * 0.01",
    )
    expect(depthShader.fragmentShader).toContain("creatureFxVoxelHash")
    expect(depthShader.fragmentShader).toContain("discard")
    expect(depthShader.fragmentShader).not.toContain("uCreatureFxTime")
    expect(depthUniform(depthShader, "uCreatureFxDissolve")).toBe(
      uniform(lambert, "uCreatureFxDissolve"),
    )
    expect(depthUniform(depthShader, "uCreatureFxReconstruct")).toBe(
      uniform(lambert, "uCreatureFxReconstruct"),
    )
    handle.setDissolve(0.35)
    handle.setReconstruct(0.6)
    expect(depthUniform(depthShader, "uCreatureFxDissolve").value).toBe(0.35)
    expect(depthUniform(depthShader, "uCreatureFxReconstruct").value).toBe(0.6)
    handle.reset()
    expect(depthUniform(depthShader, "uCreatureFxDissolve").value).toBe(0)
    expect(depthUniform(depthShader, "uCreatureFxReconstruct").value).toBe(0)
    handle.dispose()
    expect(first.customDepthMaterial).toBeUndefined()
    expect(second.customDepthMaterial).toBeUndefined()
  })

  test("restores previous custom depth material and disposes its own", () => {
    const { root, mesh } = gildedMeshRoot()
    const previous = new THREE.MeshDepthMaterial()
    let previousDisposed = 0
    previous.addEventListener("dispose", () => {
      previousDisposed += 1
    })
    mesh.customDepthMaterial = previous
    const handle = attachCreatureFx(root)
    expect(handle).not.toBeNull()
    if (!handle) return
    const depth = mesh.customDepthMaterial
    expect(depth).toBeInstanceOf(THREE.MeshDepthMaterial)
    expect(depth).not.toBe(previous)
    if (!(depth instanceof THREE.MeshDepthMaterial)) return
    let depthDisposed = 0
    depth.addEventListener("dispose", () => {
      depthDisposed += 1
    })
    handle.dispose()
    expect(mesh.customDepthMaterial).toBe(previous)
    expect(depthDisposed).toBe(1)
    expect(previousDisposed).toBe(0)
    handle.dispose()
    expect(depthDisposed).toBe(1)
  })

  test("dissolve-only seam attaches and cleans up shadow-pass erosion", () => {
    const { root, mesh, material } = gildedMeshRoot()
    stubDna(root, ["common"])
    const handle = attachCreatureDissolve(root)
    expect(handle).not.toBeNull()
    if (!handle) return
    const depth = mesh.customDepthMaterial
    expect(depth).toBeInstanceOf(THREE.MeshDepthMaterial)
    if (!(depth instanceof THREE.MeshDepthMaterial)) return
    const lambert = compile(material)
    const depthShader = compileDepth(depth)
    expect(depthShader.fragmentShader).not.toContain("gl_FragColor.rgb +=")
    expect(depthUniform(depthShader, "uCreatureFxDissolve")).toBe(
      uniform(lambert, "uCreatureFxDissolve"),
    )
    handle.setDissolve(0.7)
    expect(depthUniform(depthShader, "uCreatureFxDissolve").value).toBe(0.7)
    let disposed = 0
    depth.addEventListener("dispose", () => {
      disposed += 1
    })
    handle.dispose()
    expect(mesh.customDepthMaterial).toBeUndefined()
    expect(disposed).toBe(1)
  })
})
