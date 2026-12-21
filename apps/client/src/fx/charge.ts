import * as THREE from "three"
import { PROJECTILE_RADIUS, SHOT_ORIGIN_Y } from "./fx-data"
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
 * The tier-4 charge orb: one Fresnel shader orb that swells at the caster's
 * mouth line until the release frees it. Shader time advances on the shared
 * effect loop (freezing under hit-stop, pause, and reduced motion).
 */
export interface ChargeOrbHost {
  arenaGroup: THREE.Group
  loop: EffectLoop
  /** Motion preference provider (reduced keeps visuals calm). */
  pref: () => "full" | "reduced"
}

export interface ChargeOrb {
  /** Grow (or create) the charge orb at the caster's mouth line. */
  set(
    who: { group: THREE.Group },
    element: string | undefined,
    scale: number,
  ): void
  /** Release (and free) the charge orb geometry for this shot. */
  clear(): void
  /** Full layer teardown: clear any orb and dispose cached materials. */
  disposeAll(): void
}

export function createChargeOrb(host: ChargeOrbHost): ChargeOrb {
  const { arenaGroup, loop } = host
  const materials: FxMaterialCache = createFxMaterialCache()
  const shaderClock = new ShaderClock()
  /** The tier-4 Lance's charging orb, swelling at the thrower's mouth. */
  let chargeMesh: THREE.Mesh | null = null
  let chargeMaterial: THREE.ShaderMaterial | null = null
  let chargeElement: string | undefined

  const clear = (): void => {
    if (!chargeMesh) return
    arenaGroup.remove(chargeMesh)
    chargeMesh.geometry.dispose()
    chargeMesh = null
    if (chargeMaterial) {
      materials.release(chargeMaterial)
      chargeMaterial = null
    }
    shaderClock.reset()
  }

  const disposeAll = (): void => {
    clear()
    materials.releaseAll()
    shaderClock.reset()
  }

  const chargeStep = (dtMs: number): boolean => {
    if (!chargeMesh || !chargeMaterial) return false
    shaderClock.advance(
      dtMs,
      host.pref() === "reduced" ? REDUCED_CLOCK_OPTIONS : FULL_CLOCK_OPTIONS,
    )
    setFxMaterialTime(chargeMaterial, shaderClock.time)
    return true
  }

  return {
    set(who, element, scale) {
      if (host.pref() === "reduced") return
      if (!chargeMesh || !chargeMaterial) {
        chargeMaterial = materials.acquire({ kind: "orb", element })
        setFxMaterialTime(chargeMaterial, shaderClock.time)
        chargeMesh = new THREE.Mesh(
          new THREE.SphereGeometry(PROJECTILE_RADIUS * 1.1, 12, 10),
          chargeMaterial,
        )
        chargeElement = element
        arenaGroup.add(chargeMesh)
      } else if (chargeElement !== element) {
        const next = materials.acquire({ kind: "orb", element })
        setFxMaterialTime(next, shaderClock.time)
        materials.release(chargeMaterial)
        chargeMaterial = next
        chargeMesh.material = next
        chargeElement = element
      }
      // The caster may drift while charging - keep the orb on the mouth line.
      const at = who.group.position
      chargeMesh.position.set(at.x, at.y + SHOT_ORIGIN_Y, at.z)
      chargeMesh.scale.setScalar(scale)
      loop.add(chargeStep)
    },
    clear,
    disposeAll,
  }
}
