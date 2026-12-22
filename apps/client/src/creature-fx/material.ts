import * as THREE from "three"
import {
  CREATURE_FX_DISSOLVE_DEFAULT,
  CREATURE_FX_RECONSTRUCT_DEFAULT,
  type CreatureFxRigUniforms,
  createCreatureFxRigUniforms,
} from "./clock"
import {
  CREATURE_FX_DISSOLVE_INJECTION,
  CREATURE_FX_SHIMMER_INJECTION,
  CREATURE_FX_VERTEX_DECLARATION,
  CREATURE_FX_VERTEX_INJECTION,
  creatureFxFragmentHeader,
} from "./glsl"
import { creatureFxLookForDna, GILDED_LOOK, type GildedLook } from "./looks"

export const CREATURE_FX_MATERIAL_LOOK_KEY = "creatureFxLookId"
export const CREATURE_FX_DISSOLVE_KEY = "creatureFxDissolve"
export const CREATURE_FX_PROGRAM_CACHE_PREFIX = "creature-fx-lambert-v1-"
/** Dissolve-only program for non-gilded rigs: distinct from stock and gilded. */
export const CREATURE_FX_DISSOLVE_PROGRAM_KEY =
  "creature-fx-dissolve-lambert-v1"

/** Stable program identity for one mapped look; distinct from stock Lambert. */
export function creatureFxProgramCacheKey(lookId: string): string {
  return `${CREATURE_FX_PROGRAM_CACHE_PREFIX}${lookId}`
}

/** Per-rig dissolve/reconstruct control surface shared by every ranch rig. */
export interface CreatureDissolveHandle {
  readonly dissolve: number
  readonly reconstruct: number
  readonly disposed: boolean
  setDissolve(value: number): void
  setReconstruct(value: number): void
  reset(): void
  dispose(): void
}

export interface CreatureFxHandle extends CreatureDissolveHandle {
  readonly lookId: string
}

interface OriginalHooks {
  onBeforeCompile: THREE.MeshLambertMaterial["onBeforeCompile"]
  customProgramCacheKey: THREE.MeshLambertMaterial["customProgramCacheKey"]
  markerKey: string
}

interface InjectionSpec {
  look: GildedLook
  markerKey: string
  markerValue: string
  programKey: string
  shimmer: boolean
}

const originalHooks = new WeakMap<THREE.MeshLambertMaterial, OriginalHooks>()

type ShaderParameters = Parameters<
  THREE.MeshLambertMaterial["onBeforeCompile"]
>[0]
type ShaderRenderer = Parameters<
  THREE.MeshLambertMaterial["onBeforeCompile"]
>[1]

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

function injectLambertFx(
  material: THREE.MeshLambertMaterial,
  uniforms: CreatureFxRigUniforms,
  spec: InjectionSpec,
): boolean {
  if (
    material.userData[CREATURE_FX_MATERIAL_LOOK_KEY] !== undefined ||
    material.userData[CREATURE_FX_DISSOLVE_KEY] !== undefined
  ) {
    return false
  }
  const original: OriginalHooks = {
    onBeforeCompile: material.onBeforeCompile,
    customProgramCacheKey: material.customProgramCacheKey,
    markerKey: spec.markerKey,
  }
  originalHooks.set(material, original)
  const header = creatureFxFragmentHeader(spec.look)
  material.onBeforeCompile = (
    shader: ShaderParameters,
    renderer: ShaderRenderer,
  ): void => {
    original.onBeforeCompile.call(material, shader, renderer)
    shader.uniforms.uCreatureFxTime = uniforms.time
    shader.uniforms.uCreatureFxReduced = uniforms.reduced
    shader.uniforms.uCreatureFxDissolve = uniforms.dissolve
    shader.uniforms.uCreatureFxReconstruct = uniforms.reconstruct
    shader.vertexShader =
      CREATURE_FX_VERTEX_DECLARATION +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>${CREATURE_FX_VERTEX_INJECTION}`,
      )
    const dissolved = shader.fragmentShader.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>${CREATURE_FX_DISSOLVE_INJECTION}`,
    )
    const shimmered = spec.shimmer
      ? dissolved.replace(
          "#include <opaque_fragment>",
          `#include <opaque_fragment>${CREATURE_FX_SHIMMER_INJECTION}`,
        )
      : dissolved
    shader.fragmentShader = header + shimmered
  }
  material.customProgramCacheKey = () => spec.programKey
  material.userData[spec.markerKey] = spec.markerValue
  material.needsUpdate = true
  return true
}

/**
 * Inject the procedural rarity look into an existing Lambert material via
 * onBeforeCompile. Colour/palette/branch tint/emissive stay in `material.color`,
 * `material.emissive` and vertex colors; we only add additive sheen/glint and
 * the inert dissolve/reconstruct erosion.
 */
export function injectCreatureFxMaterial(
  material: THREE.MeshLambertMaterial,
  look: GildedLook,
  uniforms: CreatureFxRigUniforms,
): boolean {
  return injectLambertFx(material, uniforms, {
    look,
    markerKey: CREATURE_FX_MATERIAL_LOOK_KEY,
    markerValue: look.id,
    programKey: creatureFxProgramCacheKey(look.id),
    shimmer: true,
  })
}

/**
 * Inject only the inert dissolve/reconstruct erosion (plus the shared
 * Fresnel edge) for non-gilded rigs. No shimmer/glint is added, and with
 * both uniforms at 0 the fragment path is the untouched stock Lambert look.
 */
export function injectCreatureDissolveMaterial(
  material: THREE.MeshLambertMaterial,
  uniforms: CreatureFxRigUniforms,
): boolean {
  return injectLambertFx(material, uniforms, {
    look: GILDED_LOOK,
    markerKey: CREATURE_FX_DISSOLVE_KEY,
    markerValue: "dissolve",
    programKey: CREATURE_FX_DISSOLVE_PROGRAM_KEY,
    shimmer: false,
  })
}

function createDissolveHandle(
  uniforms: CreatureFxRigUniforms,
  materials: THREE.MeshLambertMaterial[],
): CreatureDissolveHandle {
  let disposed = false
  return {
    get dissolve(): number {
      return uniforms.dissolve.value
    },
    get reconstruct(): number {
      return uniforms.reconstruct.value
    },
    get disposed(): boolean {
      return disposed
    },
    setDissolve(value: number): void {
      if (disposed) return
      uniforms.dissolve.value = clamp01(value)
    },
    setReconstruct(value: number): void {
      if (disposed) return
      uniforms.reconstruct.value = clamp01(value)
    },
    reset(): void {
      if (disposed) return
      uniforms.dissolve.value = CREATURE_FX_DISSOLVE_DEFAULT
      uniforms.reconstruct.value = CREATURE_FX_RECONSTRUCT_DEFAULT
    },
    dispose(): void {
      if (disposed) return
      disposed = true
      uniforms.dissolve.value = CREATURE_FX_DISSOLVE_DEFAULT
      uniforms.reconstruct.value = CREATURE_FX_RECONSTRUCT_DEFAULT
      for (const material of materials) {
        const original = originalHooks.get(material)
        if (original) {
          material.onBeforeCompile = original.onBeforeCompile
          material.customProgramCacheKey = original.customProgramCacheKey
          delete material.userData[original.markerKey]
          originalHooks.delete(material)
          material.needsUpdate = true
        }
      }
      materials.length = 0
    },
  }
}

function createHandle(
  look: GildedLook,
  uniforms: CreatureFxRigUniforms,
  materials: THREE.MeshLambertMaterial[],
): CreatureFxHandle {
  const base = createDissolveHandle(uniforms, materials)
  return {
    get lookId(): string {
      return look.id
    },
    get dissolve(): number {
      return base.dissolve
    },
    get reconstruct(): number {
      return base.reconstruct
    },
    get disposed(): boolean {
      return base.disposed
    },
    setDissolve(value: number): void {
      base.setDissolve(value)
    },
    setReconstruct(value: number): void {
      base.setReconstruct(value)
    },
    reset(): void {
      base.reset()
    },
    dispose(): void {
      base.dispose()
    },
  }
}

/**
 * Opt-in attachment seam: only gilded rigs get the full shimmer handle.
 * Non-gilded (and unknown) rigs return null here and keep the stock look;
 * ranch rigs that need growth-evolution dissolve attach through
 * `attachCreatureDissolve` instead (dissolve-only, no shimmer). No meshes,
 * textures or per-frame traversal are added — the handle holds this rig's
 * dissolve/reconstruct uniforms directly.
 */
export function attachCreatureFx(
  root: THREE.Object3D,
): CreatureFxHandle | null {
  const look = creatureFxLookForDna(root.userData.dna)
  if (!look) return null
  const uniforms = createCreatureFxRigUniforms()
  const materials: THREE.MeshLambertMaterial[] = []
  root.traverse((object) => {
    if (!object || !(object instanceof THREE.Mesh)) return
    const material = object.material
    if (!(material instanceof THREE.MeshLambertMaterial)) return
    if (injectCreatureFxMaterial(material, look, uniforms)) {
      materials.push(material)
    }
  })
  if (materials.length === 0) return null
  return createHandle(look, uniforms, materials)
}

/**
 * Dissolve-capable seam for every ranch rig (gilded rigs reuse their
 * attachCreatureFx handle's shared dissolve/reconstruct uniforms instead).
 * Non-gilded materials get only the inert dissolve erosion and Fresnel edge
 * — no shimmer — so they keep their stock look while uniforms are 0.
 */
export function attachCreatureDissolve(
  root: THREE.Object3D,
): CreatureDissolveHandle | null {
  const uniforms = createCreatureFxRigUniforms()
  const materials: THREE.MeshLambertMaterial[] = []
  root.traverse((object) => {
    if (!object || !(object instanceof THREE.Mesh)) return
    const material = object.material
    if (!(material instanceof THREE.MeshLambertMaterial)) return
    if (injectCreatureDissolveMaterial(material, uniforms)) {
      materials.push(material)
    }
  })
  if (materials.length === 0) return null
  return createDissolveHandle(uniforms, materials)
}
