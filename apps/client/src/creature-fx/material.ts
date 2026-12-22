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
import { creatureFxLookForDna, type GildedLook } from "./looks"

export const CREATURE_FX_MATERIAL_LOOK_KEY = "creatureFxLookId"
export const CREATURE_FX_PROGRAM_CACHE_PREFIX = "creature-fx-lambert-v1-"

/** Stable program identity for one mapped look; distinct from stock Lambert. */
export function creatureFxProgramCacheKey(lookId: string): string {
  return `${CREATURE_FX_PROGRAM_CACHE_PREFIX}${lookId}`
}

export interface CreatureFxHandle {
  readonly lookId: string
  readonly dissolve: number
  readonly reconstruct: number
  readonly disposed: boolean
  setDissolve(value: number): void
  setReconstruct(value: number): void
  reset(): void
  dispose(): void
}

interface OriginalHooks {
  onBeforeCompile: THREE.MeshLambertMaterial["onBeforeCompile"]
  customProgramCacheKey: THREE.MeshLambertMaterial["customProgramCacheKey"]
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
  if (material.userData[CREATURE_FX_MATERIAL_LOOK_KEY] !== undefined) {
    return false
  }
  const original: OriginalHooks = {
    onBeforeCompile: material.onBeforeCompile,
    customProgramCacheKey: material.customProgramCacheKey,
  }
  originalHooks.set(material, original)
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
    shader.fragmentShader =
      creatureFxFragmentHeader(look) +
      shader.fragmentShader
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>${CREATURE_FX_DISSOLVE_INJECTION}`,
        )
        .replace(
          "#include <opaque_fragment>",
          `#include <opaque_fragment>${CREATURE_FX_SHIMMER_INJECTION}`,
        )
  }
  material.customProgramCacheKey = () => creatureFxProgramCacheKey(look.id)
  material.userData[CREATURE_FX_MATERIAL_LOOK_KEY] = look.id
  return true
}

function createHandle(
  look: GildedLook,
  uniforms: CreatureFxRigUniforms,
  materials: THREE.MeshLambertMaterial[],
): CreatureFxHandle {
  let disposed = false
  return {
    get lookId(): string {
      return look.id
    },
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
          originalHooks.delete(material)
        }
        delete material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]
      }
      materials.length = 0
    },
  }
}

/**
 * Opt-in attachment seam: only gilded rigs get a handle. Non-gilded (and
 * unknown) rigs return null and keep their original materials/program.
 * No meshes, textures or per-frame traversal are added — the handle holds
 * this rig's dissolve/reconstruct uniforms directly.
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
