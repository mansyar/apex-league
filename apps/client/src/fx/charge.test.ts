import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { createChargeOrb } from "./charge"
import { SHOT_ORIGIN_Y } from "./fx-data"
import { FX_ELEMENT_MODES } from "./glsl/element-modes"
import { EffectLoop } from "./loop"

function makeClock() {
  let t = 0
  let pending: ((time: number) => void) | null = null
  return {
    now: () => t,
    advance(ms: number) {
      t += ms
    },
    schedule(cb: (time: number) => void): number {
      pending = cb
      return 7
    },
    cancel(id: number) {
      if (id === 7) pending = null
    },
    frame() {
      const cb = pending
      pending = null
      cb?.(t)
    },
    hasPending: () => pending !== null,
  }
}

function makeOrb(
  opts: { pref?: () => "full" | "reduced"; frozen?: () => boolean } = {},
) {
  const clock = makeClock()
  const arena = new THREE.Group()
  const frozen = opts.frozen ?? (() => false)
  const loop = new EffectLoop(frozen, clock.now, clock.schedule, clock.cancel)
  const orb = createChargeOrb({
    arenaGroup: arena,
    loop,
    pref: opts.pref ?? (() => "full"),
  })
  const caster = (x = 0, y = 0, z = 0) => {
    const group = new THREE.Group()
    group.position.set(x, y, z)
    return { group }
  }
  return {
    orb,
    arena,
    loop,
    clock,
    caster,
    frame(ms = 100) {
      clock.advance(ms)
      clock.frame()
    },
  }
}

function orbMesh(arena: THREE.Group): THREE.Mesh {
  const mesh = arena.children[0]
  if (!(mesh instanceof THREE.Mesh)) throw new Error("missing charge orb mesh")
  return mesh
}

function orbMaterial(arena: THREE.Group): THREE.ShaderMaterial {
  const material = orbMesh(arena).material
  if (!(material instanceof THREE.ShaderMaterial)) {
    throw new Error("charge orb material is not a ShaderMaterial")
  }
  return material
}

describe("charge orb Fresnel shader (FR-5, FR-6, FR-7, FR-9)", () => {
  test("set creates a cached Fresnel orb shader at the caster mouth line", () => {
    const { orb, arena, caster } = makeOrb()
    orb.set(caster(-2, 0.5, 1), "water", 0.4)
    expect(arena.children.length).toBe(1)
    const mesh = orbMesh(arena)
    expect(mesh.position.x).toBe(-2)
    expect(mesh.position.y).toBeCloseTo(0.5 + SHOT_ORIGIN_Y, 6)
    expect(mesh.position.z).toBe(1)
    expect(mesh.scale.x).toBe(0.4)
    expect(mesh.scale.y).toBe(0.4)
    expect(mesh.scale.z).toBe(0.4)
    const mat = orbMaterial(arena)
    expect(mat.fragmentShader).toContain("fxFresnel")
    expect(mat.fragmentShader).toContain(FX_ELEMENT_MODES.water.pattern)
    expect(mat.uniforms.uMode?.value).toBe(FX_ELEMENT_MODES.water.index)
    expect(mat.blending).toBe(THREE.AdditiveBlending)
    orb.clear()
  })

  test("unknown elements fall back to the neutral Fresnel orb", () => {
    const { orb, arena, caster } = makeOrb()
    orb.set(caster(), "shadow", 1)
    const mat = orbMaterial(arena)
    expect(mat.uniforms.uMode?.value).toBe(FX_ELEMENT_MODES.neutral.index)
    expect(mat.fragmentShader).toContain(FX_ELEMENT_MODES.neutral.pattern)
    orb.clear()
  })

  test("follows the caster and updates scale on repeated set calls", () => {
    const { orb, arena, caster } = makeOrb()
    const who = caster(0, 0, 0)
    orb.set(who, "fire", 0.3)
    expect(arena.children.length).toBe(1)
    who.group.position.set(3, 1, -2)
    orb.set(who, "fire", 1.8)
    const mesh = orbMesh(arena)
    expect(mesh.position.x).toBe(3)
    expect(mesh.position.y).toBeCloseTo(1 + SHOT_ORIGIN_Y, 6)
    expect(mesh.position.z).toBe(-2)
    expect(mesh.scale.x).toBe(1.8)
    // Repeated set on the same element reuses the same orb and material.
    expect(arena.children.length).toBe(1)
    orb.clear()
  })

  test("swaps the shader material when the element changes", () => {
    const { orb, arena, caster } = makeOrb()
    orb.set(caster(), "fire", 1)
    const first = orbMaterial(arena)
    let disposed = 0
    first.addEventListener("dispose", () => {
      disposed += 1
    })
    orb.set(caster(), "plant", 1)
    const second = orbMaterial(arena)
    expect(second).not.toBe(first)
    expect(disposed).toBe(0)
    expect(second.fragmentShader).toContain(FX_ELEMENT_MODES.plant.pattern)
    orb.clear()
    expect(disposed).toBe(0)
    orb.disposeAll()
    expect(disposed).toBe(1)
  })

  test("shader time advances from the effect loop clock", () => {
    const { orb, arena, caster, frame } = makeOrb()
    orb.set(caster(), "electric", 1)
    const mat = orbMaterial(arena)
    expect(mat.uniforms.uTime?.value).toBe(0)
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
    orb.clear()
  })

  test("hit-stop freezes shader time and resumes without snapping", () => {
    let frozen = false
    const { orb, arena, caster, frame } = makeOrb({ frozen: () => frozen })
    orb.set(caster(), "fire", 1)
    const mat = orbMaterial(arena)
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    frozen = true
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    frozen = false
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
    orb.clear()
  })

  test("hidden-tab pause holds shader time and resumes from the same phase", () => {
    const { orb, arena, caster, loop, frame } = makeOrb()
    orb.set(caster(), "wind", 1)
    const mat = orbMaterial(arena)
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    loop.pause()
    frame(500)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    loop.resume()
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
    orb.clear()
  })

  test("reduced motion skips the orb and freezes shader time when toggled", () => {
    const reducedCtx = makeOrb({ pref: () => "reduced" })
    reducedCtx.orb.set(reducedCtx.caster(), "fire", 1)
    expect(reducedCtx.arena.children.length).toBe(0)
    expect(reducedCtx.clock.hasPending()).toBe(false)

    let reduced = false
    const { orb, arena, caster, frame } = makeOrb({
      pref: () => (reduced ? "reduced" : "full"),
    })
    orb.set(caster(), "fire", 1)
    const mat = orbMaterial(arena)
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    reduced = true
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    reduced = false
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
    orb.clear()
  })

  test("clear frees geometry and retains the cached material until disposeAll", () => {
    const { orb, arena, caster } = makeOrb()
    orb.set(caster(), "earth", 1)
    const mesh = orbMesh(arena)
    const mat = orbMaterial(arena)
    let materialDisposed = 0
    let geometryDisposed = 0
    mat.addEventListener("dispose", () => {
      materialDisposed += 1
    })
    mesh.geometry.addEventListener("dispose", () => {
      geometryDisposed += 1
    })
    orb.clear()
    expect(arena.children.length).toBe(0)
    expect(materialDisposed).toBe(0)
    expect(geometryDisposed).toBe(1)
    orb.clear()
    expect(materialDisposed).toBe(0)
    expect(geometryDisposed).toBe(1)

    // A fresh charge after clear reuses the cached shader material.
    orb.set(caster(1, 0, 0), "earth", 0.5)
    expect(arena.children.length).toBe(1)
    expect(orbMaterial(arena)).toBe(mat)
    orb.clear()
    expect(arena.children.length).toBe(0)
    expect(materialDisposed).toBe(0)

    orb.disposeAll()
    expect(materialDisposed).toBe(1)
    orb.disposeAll()
    expect(materialDisposed).toBe(1)
  })
})
