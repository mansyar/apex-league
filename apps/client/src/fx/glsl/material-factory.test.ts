import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { elementColor } from "../../move-fx/looks"
import { EARTH_DUST_TINT } from "../../move-fx/moves/fallback"
import { FX_ELEMENT_MODE_ORDER, FX_ELEMENT_MODES } from "./element-modes"
import {
  createFxMaterialCache,
  createFxShaderMaterial,
  type FxMaterialSpec,
  fxMaterialKey,
} from "./material-factory"
import { FX_MATERIAL_KINDS, type FxMaterialKind } from "./shaders"

function colorUniform(
  material: THREE.ShaderMaterial,
  name: string,
): THREE.Color {
  const uniform = material.uniforms[name]
  if (uniform === undefined || !(uniform.value instanceof THREE.Color)) {
    throw new Error(`missing color uniform ${name}`)
  }
  return uniform.value
}

function numberUniform(material: THREE.ShaderMaterial, name: string): number {
  const uniform = material.uniforms[name]
  if (uniform === undefined || typeof uniform.value !== "number") {
    throw new Error(`missing numeric uniform ${name}`)
  }
  return uniform.value
}

describe("fxMaterialKey", () => {
  test("normalizes tint case and quantizes seed variants", () => {
    expect(
      fxMaterialKey({
        kind: "core",
        element: "earth",
        tint: EARTH_DUST_TINT,
        seed: 1,
      }),
    ).toBe(
      fxMaterialKey({
        kind: "core",
        element: "earth",
        tint: EARTH_DUST_TINT.toUpperCase(),
        seed: 9,
      }),
    )
    expect(fxMaterialKey({ kind: "core", element: "earth", seed: 0 })).not.toBe(
      fxMaterialKey({ kind: "core", element: "earth", seed: 1 }),
    )
    expect(fxMaterialKey({ kind: "orb", element: undefined })).not.toBe(
      fxMaterialKey({ kind: "orb", element: "shadow" }),
    )
  })
})

describe("createFxShaderMaterial uniforms", () => {
  test("derives element color, mode index and default uniforms", () => {
    const material = createFxShaderMaterial({ kind: "core", element: "fire" })
    expect(numberUniform(material, "uTime")).toBe(0)
    expect(numberUniform(material, "uMode")).toBe(FX_ELEMENT_MODES.fire.index)
    expect(numberUniform(material, "uSeed")).toBe(0)
    expect(numberUniform(material, "uIntensity")).toBe(1)
    expect(numberUniform(material, "uProgress")).toBe(1)
    expect(numberUniform(material, "uRing")).toBe(0)
    expect(colorUniform(material, "uColor").getHexString()).toBe(
      new THREE.Color(elementColor("fire")).getHexString(),
    )
    expect(colorUniform(material, "uTint").getHexString()).toBe(
      new THREE.Color(elementColor("fire")).getHexString(),
    )
    expect(material.vertexShader).toContain("vViewDir")
    expect(material.fragmentShader).toContain("float fxModePattern")
    expect(material.fragmentShader).toContain(FX_ELEMENT_MODES.fire.pattern)
    expect(material.transparent).toBe(true)
    expect(material.depthWrite).toBe(false)
    expect(material.blending).toBe(THREE.AdditiveBlending)
  })

  test("honors tint overrides such as EARTH_DUST_TINT", () => {
    const material = createFxShaderMaterial({
      kind: "decal",
      element: "earth",
      tint: EARTH_DUST_TINT,
      ring: true,
    })
    expect(colorUniform(material, "uColor").getHexString()).toBe(
      new THREE.Color(elementColor("earth")).getHexString(),
    )
    expect(colorUniform(material, "uTint").getHexString()).toBe(
      new THREE.Color(EARTH_DUST_TINT).getHexString(),
    )
    expect(numberUniform(material, "uMode")).toBe(FX_ELEMENT_MODES.earth.index)
    expect(numberUniform(material, "uRing")).toBe(1)
    expect(material.blending).toBe(THREE.NormalBlending)
    expect(material.side).toBe(THREE.DoubleSide)
  })

  test("non-luminous cores and trails can override additive blending", () => {
    const material = createFxShaderMaterial({
      kind: "core",
      element: "earth",
      blending: "normal",
    })
    expect(material.blending).toBe(THREE.NormalBlending)
    const cache = createFxMaterialCache()
    const normal = cache.acquire({
      kind: "core",
      element: "earth",
      blending: "normal",
    })
    const additive = cache.acquire({ kind: "core", element: "earth" })
    expect(normal).not.toBe(additive)
    expect(normal.blending).toBe(THREE.NormalBlending)
    expect(additive.blending).toBe(THREE.AdditiveBlending)
    expect(cache.size()).toBe(2)
  })

  test("unknown elements fall back to neutral mode and fallback color", () => {
    const material = createFxShaderMaterial({
      kind: "orb",
      element: "shadow",
    })
    expect(numberUniform(material, "uMode")).toBe(
      FX_ELEMENT_MODES.neutral.index,
    )
    expect(material.fragmentShader).toContain(FX_ELEMENT_MODES.neutral.pattern)
    expect(colorUniform(material, "uColor").getHexString()).toBe(
      new THREE.Color(elementColor("shadow")).getHexString(),
    )
  })
})

describe("FxMaterialCache acquisition and ownership", () => {
  test("reuses one material for identical specs and tracks references", () => {
    const cache = createFxMaterialCache()
    const spec: FxMaterialSpec = { kind: "core", element: "water" }
    const first = cache.acquire(spec)
    const second = cache.acquire({
      kind: "core",
      element: "water",
      tint: undefined,
      seed: 0,
    })
    expect(second).toBe(first)
    expect(cache.size()).toBe(1)
    expect(cache.refCount(first)).toBe(2)
  })

  test("distinct element, kind, tint, seed or ring specs are separate materials", () => {
    const cache = createFxMaterialCache()
    const base = cache.acquire({ kind: "core", element: "fire" })
    expect(cache.acquire({ kind: "core", element: "water" })).not.toBe(base)
    expect(cache.acquire({ kind: "trail", element: "fire" })).not.toBe(base)
    expect(cache.acquire({ kind: "core", element: "fire", seed: 1 })).not.toBe(
      base,
    )
    expect(
      cache.acquire({ kind: "decal", element: "fire", ring: true }),
    ).not.toBe(base)
    expect(
      cache.acquire({ kind: "core", element: "earth", tint: EARTH_DUST_TINT }),
    ).not.toBe(cache.acquire({ kind: "core", element: "earth" }))
    expect(cache.size()).toBe(7)
  })

  test("undef and unknown neutral elements keep distinct fallback materials", () => {
    const cache = createFxMaterialCache()
    const missing = cache.acquire({ kind: "orb", element: undefined })
    const unknown = cache.acquire({ kind: "orb", element: "shadow" })
    expect(unknown).not.toBe(missing)
    expect(colorUniform(missing, "uColor").getHexString()).toBe(
      new THREE.Color(elementColor(undefined)).getHexString(),
    )
    expect(colorUniform(unknown, "uColor").getHexString()).toBe(
      new THREE.Color(elementColor("shadow")).getHexString(),
    )
    expect(colorUniform(missing, "uColor").getHexString()).not.toBe(
      colorUniform(unknown, "uColor").getHexString(),
    )
    expect(cache.size()).toBe(2)
  })

  test("caches every finite kind x mode shader variant separately", () => {
    const cache = createFxMaterialCache()
    const shaders = new Set<string>()
    for (const kind of FX_MATERIAL_KINDS) {
      for (const mode of FX_ELEMENT_MODE_ORDER) {
        const material = cache.acquire({
          kind: kind as FxMaterialKind,
          element: mode,
        })
        shaders.add(material.fragmentShader)
      }
    }
    expect(cache.size()).toBe(
      FX_MATERIAL_KINDS.length * FX_ELEMENT_MODE_ORDER.length,
    )
    expect(shaders.size).toBe(cache.size())
  })

  test("releasing the last reference retains the cached material until releaseAll", () => {
    const cache = createFxMaterialCache()
    const spec: FxMaterialSpec = { kind: "ring", element: "electric" }
    const material = cache.acquire(spec)
    let disposed = 0
    material.addEventListener("dispose", () => {
      disposed += 1
    })
    expect(cache.release(material)).toBe(true)
    expect(disposed).toBe(0)
    expect(cache.size()).toBe(1)
    expect(cache.refCount(material)).toBe(0)
    expect(cache.release(material)).toBe(false)
    expect(disposed).toBe(0)
    const next = cache.acquire(spec)
    expect(next).toBe(material)
    expect(cache.refCount(material)).toBe(1)
    expect(cache.releaseAll()).toBe(1)
    expect(disposed).toBe(1)
    expect(cache.size()).toBe(0)
    expect(cache.release(material)).toBe(false)
    expect(disposed).toBe(1)
  })

  test("a shared material stays alive until releaseAll after every owner releases it", () => {
    const cache = createFxMaterialCache()
    const spec: FxMaterialSpec = { kind: "trail", element: "wind" }
    const material = cache.acquire(spec)
    cache.acquire(spec)
    let disposed = 0
    material.addEventListener("dispose", () => {
      disposed += 1
    })
    expect(cache.release(material)).toBe(true)
    expect(disposed).toBe(0)
    expect(cache.size()).toBe(1)
    expect(cache.refCount(material)).toBe(1)
    expect(cache.acquire(spec)).toBe(material)
    expect(cache.refCount(material)).toBe(2)
    expect(cache.release(material)).toBe(true)
    expect(disposed).toBe(0)
    expect(cache.release(material)).toBe(true)
    expect(cache.refCount(material)).toBe(0)
    expect(cache.release(material)).toBe(false)
    expect(disposed).toBe(0)
    expect(cache.size()).toBe(1)
    expect(cache.releaseAll()).toBe(1)
    expect(disposed).toBe(1)
    expect(cache.size()).toBe(0)
  })

  test("releaseAll force-disposes every material and invalidates old handles", () => {
    const cache = createFxMaterialCache()
    const fire = cache.acquire({ kind: "core", element: "fire" })
    const water = cache.acquire({ kind: "core", element: "water" })
    cache.acquire({ kind: "core", element: "fire" })
    let disposed = 0
    fire.addEventListener("dispose", () => {
      disposed += 1
    })
    water.addEventListener("dispose", () => {
      disposed += 1
    })
    expect(cache.releaseAll()).toBe(2)
    expect(disposed).toBe(2)
    expect(cache.size()).toBe(0)
    expect(cache.release(fire)).toBe(false)
    expect(disposed).toBe(2)
  })
})
