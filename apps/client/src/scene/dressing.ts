import { makeRng } from "@apex/voxel"
import * as THREE from "three"
import { buildPropGroupAsync, type PropGroupAsyncOptions } from "../prop"
import type { RanchMotion } from "../ranch/motion"
import type { GeometryBroker } from "../voxel/broker"

/**
 * The ranch set's dressing: the seeded scenery scatter (vegetation ring +
 * landmark trees and rocks) and the food pile landmark, both cross-faded
 * with the ranch set. Prop geometry comes from the shared async builder;
 * every scatter/mount is latest-wins and superseded results are disposed.
 */

/**
 * The food pile's fixed landmark spot. The creature's home anchor is the
 * origin where it idles; the food pile is a fixed landmark. Ceremony visuals
 * translate/rotate the creature as a runtime transform only — the sim is
 * untouched.
 */
export const PILE_POS = new THREE.Vector3(-2.4, 0, 0.4)

export interface RanchDressingHost {
  scene: THREE.Scene
  motion: RanchMotion
  /** Dispose + detach a scene-owned group (the scene's disposeGroup). */
  disposeGroup(group: THREE.Group): void
  /** Optional geometry broker seam (tests); shared broker when omitted. */
  broker?: GeometryBroker
}

export interface RanchDressing {
  /**
   * (Re)scatter the scenery from the creature's visual seed. Same seed →
   * identical scatter; no-op when unchanged. Resolves once the latest
   * scatter has mounted (or been superseded and disposed).
   */
  setProps(visualSeed: number): Promise<void>
  /** Show or hide the food pile (fedToday from the sim). */
  setFedToday(fedToday: boolean): Promise<void>
  /** Cross-fade the scenery + food pile with the ranch set (already clamped). */
  setBlend(blend: number): void
  /** Cancel pending builds and dispose every mounted dressing group. */
  dispose(): void
}

interface PropPlacement {
  propId: string
  seed: number
  x: number
  z: number
  rotY: number
}

interface BuiltProp {
  placement: PropPlacement
  prop: THREE.Group
}

function propOptions(broker?: GeometryBroker): PropGroupAsyncOptions {
  return broker ? { broker } : {}
}

function buildPlacement(
  placement: PropPlacement,
  broker?: GeometryBroker,
): Promise<BuiltProp | null> {
  return buildPropGroupAsync(
    placement.propId,
    placement.seed,
    propOptions(broker),
  ).then(
    (prop) => ({ placement, prop }),
    () => null,
  )
}

export function createRanchDressing(host: RanchDressingHost): RanchDressing {
  const { scene, motion, disposeGroup, broker } = host

  let ranchScenery: THREE.Group | null = null
  let scenerySeed = -1
  let pendingScenery: { seed: number; promise: Promise<void> } | null = null
  let mountedScenerySeed = -1
  let sceneryToken = 0
  let foodPile: THREE.Group | null = null
  let foodPilePending: Promise<void> | null = null
  let foodPileToken = 0
  let fedTodayVisible = false
  let ranchBlendK = 1

  const buildFoodPile = (): Promise<void> => {
    const token = foodPileToken
    const work = buildPropGroupAsync(
      "foodPile",
      3301,
      propOptions(broker),
    ).then(
      (group) => {
        if (token !== foodPileToken) {
          disposeGroup(group)
          return
        }
        group.position.copy(PILE_POS)
        group.rotation.y = -0.4
        group.visible = fedTodayVisible && ranchBlendK > 0.5
        scene.add(group)
        foodPile = group
      },
      () => {},
    )
    const settled = work.then(() => {
      if (foodPilePending === settled) foodPilePending = null
    })
    return settled
  }

  return {
    setProps(visualSeed) {
      if (scenerySeed === visualSeed) {
        return pendingScenery?.seed === visualSeed
          ? pendingScenery.promise
          : Promise.resolve()
      }
      scenerySeed = visualSeed
      const token = ++sceneryToken
      const rng = makeRng(visualSeed)
      const placements: PropPlacement[] = []
      const scatter = (propId: string, angle: number, radius: number): void => {
        const seed = rng.int(2 ** 30)
        const rotY = rng.next() * Math.PI * 2
        placements.push({
          propId,
          seed,
          x: Math.cos(angle) * radius,
          z: Math.sin(angle) * radius,
          rotY,
        })
      }
      // Seeded vegetation ring: the creature's visualSeed picks each
      // tuft/bush position, variant, and facing. Ground radius keeps the
      // footprint clear (2.2+) and the horizon clear (rho <= 8.8).
      for (let i = 0; i < 16; i++) {
        scatter("tuft", rng.next() * Math.PI * 2, 2.2 + rng.next() * 6.6)
      }
      for (let i = 0; i < 5; i++) {
        scatter("bush", rng.next() * Math.PI * 2, 3.2 + rng.next() * 5.6)
      }
      // Landmark trees and rocks: fixed positions, fixed seeds — the
      // silhouettes the ranch composition hangs on.
      const landmark = (
        propId: string,
        x: number,
        z: number,
        rotY: number,
        seed: number,
      ): void => {
        placements.push({ propId, seed, x, z, rotY })
      }
      landmark("broadleafTree", -6.5, -4.5, 0.65, 1101)
      landmark("broadleafTree", 3, -5.5, -1.1, 1102)
      landmark("rock", -4.2, -3, 0.3, 2201)
      landmark("rock", 5.6, -4.4, -2.1, 2202)
      landmark("rock", -7.5, -1.6, 1.4, 2203)

      const scatterPromise = Promise.all(
        placements.map((placement) => buildPlacement(placement, broker)),
      ).then((results) => {
        const built: BuiltProp[] = []
        let failed = false
        for (const result of results) {
          if (result === null) failed = true
          else built.push(result)
        }
        if (token !== sceneryToken) {
          for (const { prop } of built) disposeGroup(prop)
          return
        }
        if (failed) {
          for (const { prop } of built) disposeGroup(prop)
          scenerySeed = mountedScenerySeed
          return
        }
        const scenery = new THREE.Group()
        scenery.name = "ranch-scenery"
        scenery.visible = ranchBlendK > 0.001
        for (const { placement, prop } of built) {
          prop.position.set(placement.x, 0, placement.z)
          prop.rotation.y = placement.rotY
          motion.registerSway(placement.propId, prop)
          scenery.add(prop)
        }
        if (ranchScenery) disposeGroup(ranchScenery)
        motion.resetProps()
        scene.add(scenery)
        ranchScenery = scenery
        mountedScenerySeed = visualSeed
        // Publish the fresh candidate list to the wanderer (FR3).
        motion.commitProps()
      })
      const settled = scatterPromise.finally(() => {
        if (pendingScenery?.seed === visualSeed && token === sceneryToken) {
          pendingScenery = null
        }
      })
      pendingScenery = { seed: visualSeed, promise: settled }
      return settled
    },
    setFedToday(fedToday) {
      fedTodayVisible = fedToday
      if (foodPile) {
        foodPile.visible = fedToday && ranchBlendK > 0.5
        return Promise.resolve()
      }
      if (!foodPilePending) foodPilePending = buildFoodPile()
      return foodPilePending
    },
    setBlend(blend) {
      ranchBlendK = blend
      if (ranchScenery) ranchScenery.visible = blend > 0.001
      if (foodPile) foodPile.visible = fedTodayVisible && blend > 0.5
    },
    dispose() {
      sceneryToken += 1
      foodPileToken += 1
      scenerySeed = -1
      mountedScenerySeed = -1
      pendingScenery = null
      if (ranchScenery) {
        disposeGroup(ranchScenery)
        ranchScenery = null
      }
      if (foodPile) {
        disposeGroup(foodPile)
        foodPile = null
      }
      foodPilePending = null
      motion.resetProps()
    },
  }
}
