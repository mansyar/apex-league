import * as THREE from "three"
import { DECAL_LIFE_MS, DECAL_MAX, decalRadius, decalRing } from "./fx-data"
import { decalPop, fadeOver } from "./fx-math"
import {
  FULL_CLOCK_OPTIONS,
  REDUCED_CLOCK_OPTIONS,
  ShaderClock,
  setFxMaterialTime,
} from "./glsl/clock"
import {
  createFxMaterialCache,
  type FxMaterialCache,
} from "./glsl/material-factory"
import type { EffectLoop } from "./loop"

/**
 * The floor-mark layer (FR7): each landed blow burns a fading procedural
 * shader mark under the impact. Marks stack a hair above the floor so they
 * never z-fight, cap out at DECAL_MAX (oldest is recycled first), and
 * linger DECAL_LIFE_MS. Reduced motion reads skip the marks entirely.
 */

interface Decal {
  mesh: THREE.Mesh
  material: THREE.ShaderMaterial
  /** Accumulated age (ms), frozen during a hit-stop. */
  elapsed: number
  life: number
}

/** Build the floor-mark layer over the shared effect loop. */
export function createDecalLayer(host: {
  arenaGroup: THREE.Group
  loop: EffectLoop
  /** Motion preference provider (reduced keeps visuals calm). */
  pref: () => "full" | "reduced"
}): {
  /** Burn a floor mark under a landed blow; strength scales the mark. */
  spawn(at: THREE.Vector3, element: string | undefined, strength: number): void
  /** Strip every decal (panel teardown). */
  disposeAll(): void
} {
  const { arenaGroup, loop, pref } = host
  const decals: Decal[] = []
  const materials: FxMaterialCache = createFxMaterialCache()
  const shaderClock = new ShaderClock()
  /** Deterministic per-spawn seed sequence (mod 8 keeps live variants unique). */
  let spawnSeq = 0

  const disposeDecal = (decal: Decal): void => {
    arenaGroup.remove(decal.mesh)
    decal.mesh.geometry.dispose()
    materials.release(decal.material)
  }

  /** Advance every decal: quick pop-in, long fade. */
  const decalStep = (dtMs: number): boolean => {
    shaderClock.advance(
      dtMs,
      pref() === "reduced" ? REDUCED_CLOCK_OPTIONS : FULL_CLOCK_OPTIONS,
    )
    const time = shaderClock.time
    for (let i = decals.length - 1; i >= 0; i--) {
      const decal = decals[i]
      if (!decal) continue
      decal.elapsed += dtMs
      const k = Math.min(1, decal.elapsed / decal.life)
      decal.mesh.scale.setScalar(decalPop(k))
      setFxMaterialTime(decal.material, time)
      const progress = decal.material.uniforms.uProgress
      if (progress !== undefined) progress.value = k
      const intensity = decal.material.uniforms.uIntensity
      if (intensity !== undefined) intensity.value = fadeOver(0.55, k)
      if (k >= 1) {
        disposeDecal(decal)
        decals.splice(i, 1)
      }
    }
    return decals.length > 0
  }

  return {
    spawn(at: THREE.Vector3, element: string | undefined, strength: number) {
      if (pref() === "reduced") return
      if (decals.length >= DECAL_MAX) {
        const oldest = decals.shift()
        if (oldest) disposeDecal(oldest)
      }
      const radius = decalRadius(strength)
      const ring = decalRing(element)
      const material = materials.acquire({
        kind: "decal",
        element,
        seed: spawnSeq++,
        ring,
      })
      setFxMaterialTime(material, shaderClock.time)
      const progress = material.uniforms.uProgress
      if (progress !== undefined) progress.value = 0
      const intensity = material.uniforms.uIntensity
      if (intensity !== undefined) intensity.value = 0.55
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(radius * 2, radius * 2),
        material,
      )
      mesh.rotation.x = -Math.PI / 2
      // A touch above the floor, stacked per decal, so marks never z-fight.
      mesh.position.set(at.x, 0.026 + decals.length * 0.004, at.z)
      mesh.scale.setScalar(0.2)
      arenaGroup.add(mesh)
      decals.push({ mesh, material, elapsed: 0, life: DECAL_LIFE_MS })
      loop.add(decalStep)
    },
    disposeAll(): void {
      for (const decal of decals) disposeDecal(decal)
      decals.length = 0
      materials.releaseAll()
      shaderClock.reset()
      spawnSeq = 0
    },
  }
}
