import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { createDecalLayer } from "./decal"
import { DECAL_LIFE_MS, DECAL_MAX } from "./fx-data"
import { decalPop, fadeOver } from "./fx-math"
import { FX_ELEMENT_MODES, type FxElementMode } from "./glsl/element-modes"
import { EffectLoop } from "./loop"

function makeDecals(
  opts: { pref?: () => "full" | "reduced"; frozen?: () => boolean } = {},
) {
  const arena = new THREE.Group()
  let t = 0
  let pending: ((time: number) => void) | null = null
  let frozen = opts.frozen ?? (() => false)
  const loop = new EffectLoop(
    () => frozen(),
    () => t,
    (cb) => {
      pending = cb
      return 1
    },
    () => {
      pending = null
    },
  )
  const layer = createDecalLayer({
    arenaGroup: arena,
    loop,
    pref: opts.pref ?? (() => "full"),
  })
  return {
    arena,
    layer,
    loop,
    setFrozen(fn: () => boolean) {
      frozen = fn
    },
    frame(ms = 100) {
      t += ms
      const cb = pending
      pending = null
      cb?.(t)
    },
    hasPending: () => pending !== null,
  }
}

function decalMesh(arena: THREE.Group, index = 0): THREE.Mesh {
  const mesh = arena.children[index]
  if (!(mesh instanceof THREE.Mesh)) throw new Error("missing decal mesh")
  return mesh
}

function decalMaterial(arena: THREE.Group, index = 0): THREE.ShaderMaterial {
  const material = decalMesh(arena, index).material
  if (!(material instanceof THREE.ShaderMaterial)) {
    throw new Error("decal material is not a ShaderMaterial")
  }
  return material
}

describe("procedural GLSL floor decals (FR-4, FR-6, FR-7, FR-9)", () => {
  test("preserves the decal cap and lifetime constants", () => {
    expect(DECAL_MAX).toBe(6)
    expect(DECAL_LIFE_MS).toBe(1800)
  })

  test("six elements plus fallback render distinct procedural shader patterns", () => {
    const elements: Array<string | undefined> = [
      "fire",
      "water",
      "plant",
      "electric",
      "earth",
      "wind",
      "shadow",
      undefined,
    ]
    for (const element of elements) {
      const { arena, layer } = makeDecals()
      layer.spawn(new THREE.Vector3(), element, 4)
      const mat = decalMaterial(arena)
      const mode: FxElementMode =
        element === "fire" ||
        element === "water" ||
        element === "plant" ||
        element === "electric" ||
        element === "earth" ||
        element === "wind"
          ? element
          : "neutral"
      expect(mat.fragmentShader).toContain(FX_ELEMENT_MODES[mode].pattern)
      expect(mat.uniforms.uMode?.value).toBe(FX_ELEMENT_MODES[mode].index)
      expect(mat.blending).toBe(THREE.NormalBlending)
      expect(mat.side).toBe(THREE.DoubleSide)
      layer.disposeAll()
    }
  })

  test("ring elements use the shader ring flag while discs stay solid", () => {
    const { arena, layer } = makeDecals()
    for (const element of ["water", "wind", "electric"]) {
      layer.spawn(new THREE.Vector3(), element, 4)
      const mat = decalMaterial(arena, arena.children.length - 1)
      expect(mat.uniforms.uRing?.value).toBe(1)
    }
    for (const element of ["fire", "earth", "plant"]) {
      layer.spawn(new THREE.Vector3(), element, 4)
      const mat = decalMaterial(arena, arena.children.length - 1)
      expect(mat.uniforms.uRing?.value).toBe(0)
    }
    layer.disposeAll()
  })

  test("deterministic per-spawn seed variation cycles across the finite variants", () => {
    const { arena, layer } = makeDecals()
    for (let i = 0; i < 3; i++) {
      layer.spawn(new THREE.Vector3(), "fire", 2)
    }
    expect(
      [0, 1, 2].map((i) => decalMaterial(arena, i).uniforms.uSeed?.value),
    ).toEqual([0, 1, 2])
    const distinct = new Set([0, 1, 2].map((i) => decalMaterial(arena, i)))
    expect(distinct.size).toBe(3)
    layer.disposeAll()
    layer.spawn(new THREE.Vector3(), "fire", 2)
    layer.spawn(new THREE.Vector3(), "fire", 2)
    expect(
      [0, 1].map((i) => decalMaterial(arena, i).uniforms.uSeed?.value),
    ).toEqual([0, 1])
    layer.disposeAll()
  })

  test("pop, fade, flat floor placement, and lifetime are preserved", () => {
    const { arena, layer, frame } = makeDecals()
    layer.spawn(new THREE.Vector3(1, 5, -2), "fire", 4)
    const mesh = decalMesh(arena)
    expect(mesh.rotation.x).toBeCloseTo(-Math.PI / 2, 6)
    expect(mesh.position.x).toBe(1)
    expect(mesh.position.z).toBe(-2)
    expect(mesh.position.y).toBeCloseTo(0.026, 6)
    expect(mesh.scale.x).toBeCloseTo(0.2, 6)
    const mat = decalMaterial(arena)
    expect(mat.uniforms.uProgress?.value).toBe(0)
    expect(mat.uniforms.uIntensity?.value).toBeCloseTo(0.55, 6)
    expect(mat.uniforms.uTime?.value).toBe(0)

    frame(100)
    const k = 100 / DECAL_LIFE_MS
    expect(mesh.scale.x).toBeCloseTo(decalPop(k), 6)
    expect(mat.uniforms.uProgress?.value).toBeCloseTo(k, 6)
    expect(mat.uniforms.uIntensity?.value).toBeCloseTo(fadeOver(0.55, k), 6)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    expect(arena.children.length).toBe(1)

    // Still alive before the full lifetime, gone once it completes.
    for (let i = 0; i < 16; i++) frame(100)
    expect(arena.children.length).toBe(1)
    frame(100)
    expect(arena.children.length).toBe(0)
  })

  test("stacking offsets and FIFO cap eviction release evicted decals", () => {
    const { arena, layer } = makeDecals()
    const disposed: number[] = []
    for (let i = 0; i < DECAL_MAX + 2; i++) {
      layer.spawn(new THREE.Vector3(i, 0, 0), "plant", 4)
      const mat = decalMaterial(arena, arena.children.length - 1)
      mat.addEventListener("dispose", () => {
        disposed.push(i)
      })
    }
    expect(arena.children.length).toBe(DECAL_MAX)
    expect(disposed).toEqual([])
    const ys = (arena.children as THREE.Mesh[]).map((m) => m.position.y)
    // Survivors are the post-eviction spawns (their y was assigned at spawn).
    expect(ys[0]).toBeCloseTo(0.034, 6)
    expect(ys[1]).toBeCloseTo(0.038, 6)
    expect(ys[2]).toBeCloseTo(0.042, 6)
    expect(ys[3]).toBeCloseTo(0.046, 6)
    expect(ys[5]).toBeCloseTo(0.046, 6)
    const seeds = new Set(
      (arena.children as THREE.Mesh[]).map((mesh) => {
        const mat = mesh.material as THREE.ShaderMaterial
        return mat.uniforms.uSeed?.value
      }),
    )
    expect(seeds.size).toBe(DECAL_MAX)
    layer.disposeAll()
    expect(disposed).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  })

  test("reduced motion skips decals entirely", () => {
    const { arena, layer, hasPending } = makeDecals({
      pref: () => "reduced",
    })
    layer.spawn(new THREE.Vector3(), "fire", 4)
    expect(arena.children.length).toBe(0)
    expect(hasPending()).toBe(false)
  })

  test("shader time freezes under hit-stop, pause, and reduced motion", () => {
    let reduced = false
    const ctx = makeDecals({ pref: () => (reduced ? "reduced" : "full") })
    ctx.layer.spawn(new THREE.Vector3(), "water", 4)
    const mat = decalMaterial(ctx.arena)
    ctx.frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)

    ctx.setFrozen(() => true)
    ctx.frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    ctx.setFrozen(() => false)
    ctx.frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.2, 6)

    ctx.loop.pause()
    ctx.frame(500)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
    ctx.loop.resume()
    ctx.frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.3, 6)

    reduced = true
    ctx.frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.3, 6)
    reduced = false
    ctx.frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.4, 6)
    ctx.layer.disposeAll()
  })

  test("disposeAll removes decals and disposes materials once across cycles", () => {
    const { arena, layer } = makeDecals()
    for (let cycle = 0; cycle < 4; cycle++) {
      layer.spawn(new THREE.Vector3(), "earth", 4)
      layer.spawn(new THREE.Vector3(), "wind", 4)
      const mats = [decalMaterial(arena, 0), decalMaterial(arena, 1)]
      let disposed = 0
      for (const mat of mats) {
        mat.addEventListener("dispose", () => {
          disposed += 1
        })
      }
      layer.disposeAll()
      expect(arena.children.length).toBe(0)
      expect(disposed).toBe(2)
      layer.disposeAll()
      expect(disposed).toBe(2)
    }
  })
})
