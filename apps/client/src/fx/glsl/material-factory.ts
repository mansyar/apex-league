/**
 * Cached `ShaderMaterial` factory for the elemental FX layer.
 *
 * Ownership contract:
 * - `acquire(spec)` returns a shared material handle and increments that
 *   variant's reference count. Callers never dispose a material they
 *   acquired; they call `release(material)` exactly once when their effect
 *   or layer releases that variant.
 * - `release(material)` decrements the reference count (never below zero)
 *   without disposing or evicting. Cached variants stay resident across
 *   sequential spawns within an active fight so shader programs are not
 *   recompiled per effect. Releasing an unknown or already-released handle
 *   returns false.
 * - `releaseAll()` force-disposes every cached material (layer/scene
 *   teardown) regardless of outstanding references; handles from before the
 *   call are stale and release as no-ops.
 * - The cache is bounded by finite variants: kind x element mode x tint x
 *   quantized seed variant x ring flag x neutral base color.
 */

import * as THREE from "three"
import { elementColor } from "../../move-fx/looks"
import {
  FX_ELEMENT_MODES,
  resolveFxMode,
  resolveFxPalette,
} from "./element-modes"
import { fxSeedVariant } from "./primitives"
import {
  FX_VERTEX_SHADER,
  type FxMaterialKind,
  fxFragmentShader,
} from "./shaders"

export type FxMaterialBlending = "additive" | "normal"

export interface FxMaterialSpec {
  readonly kind: FxMaterialKind
  readonly element: string | undefined
  readonly tint?: string | undefined
  readonly seed?: number | undefined
  readonly ring?: boolean | undefined
  /** Non-luminous cores/trails opt out of additive light. */
  readonly blending?: FxMaterialBlending | undefined
}

interface CacheEntry {
  readonly key: string
  readonly material: THREE.ShaderMaterial
  refs: number
}

function canonicalTint(tint: string | undefined): string | null {
  if (tint === undefined) return null
  return tint.trim().toLowerCase()
}

function resolveBlending(spec: FxMaterialSpec): FxMaterialBlending {
  if (spec.blending !== undefined) return spec.blending
  return spec.kind === "decal" ? "normal" : "additive"
}

/** Pure cache key for a material spec (also used by tests). */
export function fxMaterialKey(spec: FxMaterialSpec): string {
  const mode = resolveFxMode(spec.element)
  const tint = canonicalTint(spec.tint) ?? "-"
  const seed = fxSeedVariant(spec.seed)
  const ring = spec.ring === true ? 1 : 0
  const blending = resolveBlending(spec)
  // Neutral mode covers both undefined and unknown elements, whose resolved
  // base colors can differ; include the finite neutral base color in the key.
  const neutral = mode === "neutral" ? elementColor(spec.element) : "-"
  return `${spec.kind}|${mode}|${tint}|${seed}|${ring}|${blending}|${neutral}`
}

/** Build one shader material for a spec with element/tint-driven uniforms. */
export function createFxShaderMaterial(
  spec: FxMaterialSpec,
): THREE.ShaderMaterial {
  const mode = resolveFxMode(spec.element)
  const grammar = FX_ELEMENT_MODES[mode]
  const palette = resolveFxPalette(spec.element, spec.tint, mode)
  const seed = fxSeedVariant(spec.seed)
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: palette.color },
      uTint: { value: palette.tint },
      uAccent: { value: palette.accent },
      uMode: { value: grammar.index },
      uSeed: { value: seed },
      uIntensity: { value: 1 },
      uProgress: { value: 1 },
      uRing: { value: spec.ring === true ? 1 : 0 },
    },
    vertexShader: FX_VERTEX_SHADER,
    fragmentShader: fxFragmentShader(spec.kind, mode),
    transparent: true,
    depthWrite: false,
    blending:
      resolveBlending(spec) === "normal"
        ? THREE.NormalBlending
        : THREE.AdditiveBlending,
    side:
      spec.kind === "decal" || spec.kind === "ring"
        ? THREE.DoubleSide
        : THREE.FrontSide,
  })
  material.name = `fx-${spec.kind}-${mode}`
  return material
}

export class FxMaterialCache {
  private readonly entries = new Map<string, CacheEntry>()
  private readonly handles = new Map<THREE.ShaderMaterial, CacheEntry>()

  /** Borrow the cached material for `spec`, creating it on first use. */
  acquire(spec: FxMaterialSpec): THREE.ShaderMaterial {
    const key = fxMaterialKey(spec)
    const existing = this.entries.get(key)
    if (existing !== undefined) {
      existing.refs += 1
      return existing.material
    }
    const material = createFxShaderMaterial(spec)
    const entry: CacheEntry = { key, material, refs: 1 }
    this.entries.set(key, entry)
    this.handles.set(material, entry)
    return material
  }

  /** Release one reference without disposing (cache teardown does that). */
  release(material: THREE.ShaderMaterial): boolean {
    const entry = this.handles.get(material)
    if (entry === undefined || entry.refs <= 0) return false
    entry.refs -= 1
    return true
  }

  /** Force-dispose every cached material (layer/scene teardown). */
  releaseAll(): number {
    const disposals = [...this.entries.values()]
    this.entries.clear()
    this.handles.clear()
    for (const entry of disposals) entry.material.dispose()
    return disposals.length
  }

  /** Number of distinct cached material variants (retained until teardown). */
  size(): number {
    return this.entries.size
  }

  /** Outstanding references for a material (0 when released or unknown). */
  refCount(material: THREE.ShaderMaterial): number {
    return this.handles.get(material)?.refs ?? 0
  }
}

/** Create an independent cache; each scene/layer owns its own instance. */
export function createFxMaterialCache(): FxMaterialCache {
  return new FxMaterialCache()
}
