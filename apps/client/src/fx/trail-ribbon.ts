import * as THREE from "three"
import type { ShotLook } from "../move-fx"
import { trailRadius } from "./fx-data"
import { shotArc, trailLag } from "./fx-math"

/**
 * Shader-driven trail ribbon (FR-2): one tapered quad strip streamed
 * behind a shot instead of discrete segment meshes. The family still
 * selects a distinct width profile and blending (dust stays normal),
 * while the shared trail shader animates the flow via `uTime`.
 */

/** Cross-sections in a ribbon; matches the four legacy trail segments. */
export const TRAIL_RIBBON_SAMPLES = 4

type TrailProfile = readonly [number, number, number, number]

const FAMILY_PROFILES: Record<ShotLook["trail"], TrailProfile> = {
  embers: [0.95, 0.7, 0.48, 0.28],
  droplets: [0.75, 1.0, 0.82, 0.42],
  seeds: [0.55, 0.95, 0.6, 0.88],
  orbs: [1.0, 0.9, 0.68, 0.42],
  dust: [1.0, 0.86, 0.7, 0.52],
  streaks: [0.5, 0.42, 0.34, 0.24],
}

/** Width multipliers per trail family (also pinned by tests). */
export function trailRibbonProfile(
  family: ShotLook["trail"],
): readonly number[] {
  return FAMILY_PROFILES[family]
}

export interface TrailRibbon {
  readonly mesh: THREE.Mesh
  /** Reposition the strip along the shot path. Allocation-free per frame. */
  update(
    from: THREE.Vector3,
    dir: THREE.Vector3,
    travel: number,
    arc: number | undefined,
  ): void
}

/** Build a quad-strip trail mesh using the element's cached trail material. */
export function buildTrailRibbon(
  look: ShotLook,
  size: number,
  material: THREE.ShaderMaterial,
): TrailRibbon {
  const samples = TRAIL_RIBBON_SAMPLES
  const positions = new Float32Array(samples * 2 * 3)
  const normals = new Float32Array(samples * 2 * 3)
  const uvs = new Float32Array(samples * 2 * 2)
  const indices: number[] = []
  const profile = FAMILY_PROFILES[look.trail]
  const widths: number[] = []
  for (let i = 0; i < samples; i++) {
    const r = trailRadius(size, i)
    widths.push(r * (profile[i] ?? 0))
    const v = i / (samples - 1)
    uvs[i * 4] = 0
    uvs[i * 4 + 1] = v
    uvs[i * 4 + 2] = 1
    uvs[i * 4 + 3] = v
    normals[i * 6 + 2] = 1
    normals[i * 6 + 5] = 1
    if (i < samples - 1) {
      const a = i * 2
      const b = a + 1
      const c = a + 2
      const d = a + 3
      // Both windings so the strip renders from either side without
      // mutating the shared material's side setting.
      indices.push(a, c, b, b, c, d, a, b, c, b, d, c)
    }
  }
  const geometry = new THREE.BufferGeometry()
  const positionAttr = new THREE.BufferAttribute(positions, 3)
  geometry.setAttribute("position", positionAttr)
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3))
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false

  const update = (
    from: THREE.Vector3,
    dir: THREE.Vector3,
    travel: number,
    arc: number | undefined,
  ): void => {
    for (let i = 0; i < samples; i++) {
      const lag = trailLag(travel, i)
      const x = from.x + dir.x * lag
      const y = from.y + dir.y * lag + shotArc(lag, arc)
      const z = from.z + dir.z * lag
      const w = widths[i] ?? 0
      const o = i * 6
      positions[o] = x
      positions[o + 1] = y + w
      positions[o + 2] = z
      positions[o + 3] = x
      positions[o + 4] = y - w
      positions[o + 5] = z
    }
    positionAttr.needsUpdate = true
  }

  return { mesh, update }
}
