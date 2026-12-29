import type { LifeStage } from "@apex/sim"
import * as THREE from "three"
import { bodyProfileOf, bodyScaleFor } from "./arena-scale"
import {
  applyBranchTint,
  buildCreatureGroupAsync,
  type CreatureGroupAsyncOptions,
} from "./creature"
import { attachCreatureFx, type CreatureFxHandle } from "./creature-fx"
import { findEyes } from "./face-motion"
import type { DriveFighter } from "./fighter-driver"
import { phaseHash } from "./scene-logic"
import { disposeObject3D, lambertMaterialOf } from "./scene-utils"
import { composeStageProfile } from "./stage-motion"
import type { GeometryBroker } from "./voxel/broker"

/** Canonical home-slot x for a cast fighter, mirrored by `away`. */
export const HOME_X = 2.6

/** One staged fighter: a DriveFighter plus its fixed home spot. */
export interface Combatant extends DriveFighter {
  home: THREE.Vector3
  /** Rendered upright height after `bodyScaleFor` normalization, in world
   * units. The camera director uses it to size the tracked dolly to the
   * actual rig instead of the authored sim cylinder. */
  bodyHeight: number
  /** Conservative rendered ground-plane half-width after `bodyScaleFor`
   * normalization, in world units: half of the measured Box3's widest x/z
   * span. The broadcast camera uses it to keep both silhouettes apart and
   * the whole rendered footprint inside the frame. */
  bodyRadius: number
  /** Per-fighter material FX handle (gilded only; null keeps stock shader). */
  creatureFx: CreatureFxHandle | null
}

/** Casting entry: the sim-side description of one side of a fight. The
 * stage selects the life-stage build (defaults to the baby build when
 * omitted — rivals carry no stage in the sim). */
export interface CastInfo {
  archetypeId: string
  seed: number
  name: string
  key?: string
  stage?: LifeStage
  /** Earned form's accent wash (FR-10); `legacy` and unknown ids skip it. */
  branch?: string | null
}

/** Injectable seam for arena cast builds (tests pass a fake broker). */
export interface BuildSpotOptions {
  broker?: GeometryBroker
}

/** Build one fighter at its home spot from the shared async builder. The rig
 * is re-anchored onto its visual center and normalized to the arena footprint
 * exactly like the ranch scene does (Learnings §1), then captured for palette
 * restore. */
export async function buildSpot(
  info: CastInfo,
  away: 1 | -1,
  arenaGroup: THREE.Group,
  options: BuildSpotOptions = {},
): Promise<Combatant> {
  const builderOptions: CreatureGroupAsyncOptions = {
    stage: info.stage ?? "baby",
    ...(options.broker ? { broker: options.broker } : {}),
  }
  const inner = await buildCreatureGroupAsync(
    info.archetypeId,
    info.seed,
    builderOptions,
  )
  // Accent wash before the palette is captured: a hit flash restores the
  // tinted base, and a legacy or branchless side stays exactly as built.
  applyBranchTint(inner, info.branch)
  // Gilded shimmer attaches to existing Lambert materials on both arena
  // sides; non-gilded fighters keep the stock shader program.
  const creatureFx = attachCreatureFx(inner)
  inner.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.castShadow = true
  })
  // Learnings §1: the rig is built in voxel grid units and its group
  // origin is the rig grid origin — not the creature's visible mass —
  // so yaw turns and KO topples on the raw rig read as an arc.
  // Re-anchor exactly like the ranch scene: measure the whole-creature
  // visual center, wrap the rig in an identity-scale holder, and offset
  // the child so the visual center sits on the holder origin. All motion
  // code below drives the holder.
  inner.updateMatrixWorld(true)
  const innerBox = new THREE.Box3().setFromObject(inner)
  const center = innerBox.getCenter(new THREE.Vector3())
  const group = new THREE.Group()
  group.add(inner)
  inner.position.set(-center.x, 0, -center.z)
  // Sim scale: the holder is sized so the rig's widest ground span equals
  // this archetype's simulated diameter (`2 * radiusMm * MM_TO_WORLD`), so
  // a tortoise reads bigger than a heron and a body never outgrows the gap
  // the resolver holds. Applied to the holder (not the rig) so the baked
  // voxel scale contract is untouched and the squash spring keeps composing
  // on top of it.
  const size = innerBox.getSize(new THREE.Vector3())
  group.scale.setScalar(
    bodyScaleFor(info.archetypeId, Math.max(size.x, size.z)),
  )
  // Measure the rig AFTER the sim normalization: different archetypes and
  // stages render at very different upright heights, and the camera has to
  // frame the body people actually see, not the sim's collision cylinder.
  group.updateMatrixWorld(true)
  const renderedBox = new THREE.Box3().setFromObject(group)
  const bodyHeight = renderedBox.max.y - renderedBox.min.y
  // Half of the widest ground span is a conservative circular footprint:
  // it covers the rig at its authored yaw and at the mirrored yaw too.
  const bodyRadius =
    Math.max(
      renderedBox.max.x - renderedBox.min.x,
      renderedBox.max.z - renderedBox.min.z,
    ) / 2
  const combatant: Combatant = {
    name: info.name,
    key: info.key,
    group,
    home: new THREE.Vector3(HOME_X * away, 0, 0),
    bodyHeight,
    bodyRadius,
    creatureFx,
    away,
    down: false,
    baseColors: new Map(),
    profile: composeStageProfile(info.archetypeId, info.stage),
    stage: new THREE.Vector3(HOME_X * away, 0, 0),
    smooth: new THREE.Vector3(HOME_X * away, 0, 0),
    velocity: new THREE.Vector3(),
    walkPhase: 0,
    offset: new THREE.Vector3(),
    squash: { s: 0, v: 0 },
    lean: { pitch: 0, roll: 0 },
    fall: 0,
    phase: phaseHash(HOME_X * away, 0, info.seed),
    baseScale: group.scale.x,
    eyes: findEyes(group),
    faceSeed: info.seed,
  }
  group.position.copy(combatant.stage)
  // The rig fronts its local +Z, so the left fighter turns +90° to look
  // down +X — the driver keeps the yaw continuously correct from here;
  // this initial copy just avoids a first-frame spin.
  const initialYaw = away === 1 ? -Math.PI / 2 : Math.PI / 2
  group.rotation.set(0, initialYaw, 0)
  arenaGroup.add(group)
  // Capture the cast-time palette per part so a hit flash returns it to
  // base later.
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mat = lambertMaterialOf(obj)
      if (!mat) return
      combatant.baseColors.set(obj, mat.color.clone())
    }
  })
  return combatant
}

/** The two fighters of one cast, both mounted on the show floor. */
export interface CastPair {
  owned: Combatant
  rival: Combatant
  radii: [number, number]
}

/**
 * Build both fighters concurrently. Latest-wins: `isCurrent` is checked
 * before each build and before `onReady`; a superseded result is disposed
 * and never reaches `onReady` or replaces the mounted pair.
 */
export async function buildSpotPair(
  ownedInfo: CastInfo,
  rivalInfo: CastInfo,
  arenaGroup: THREE.Group,
  isCurrent: () => boolean,
  options: BuildSpotOptions,
  onReady: (pair: CastPair) => void,
): Promise<void> {
  const build = async (
    info: CastInfo,
    away: 1 | -1,
  ): Promise<Combatant | null> => {
    try {
      const spot = await buildSpot(info, away, arenaGroup, options)
      if (!isCurrent()) {
        disposeFighter(spot, arenaGroup)
        return null
      }
      return spot
    } catch {
      return null
    }
  }
  const [ownedSpot, rivalSpot] = await Promise.all([
    build(ownedInfo, -1),
    build(rivalInfo, 1),
  ])
  if (!isCurrent() || !ownedSpot || !rivalSpot) {
    disposeFighter(ownedSpot, arenaGroup)
    disposeFighter(rivalSpot, arenaGroup)
    return
  }
  onReady({
    owned: ownedSpot,
    rival: rivalSpot,
    radii: [
      bodyProfileOf(ownedInfo.archetypeId).radiusMm,
      bodyProfileOf(rivalInfo.archetypeId).radiusMm,
    ],
  })
}

/** Remove a fighter from the arena and dispose its rig. */
export function disposeFighter(
  c: Combatant | null,
  arenaGroup: THREE.Group,
): void {
  if (!c) return
  c.creatureFx?.dispose()
  disposeObject3D(c.group)
  arenaGroup.remove(c.group)
}

/** Settle every fighter back to base before disposal — a fighter hit
 * mid-flash in the final beat would otherwise carry the white pop into
 * the next fight (materials are fresh per cast, but the screenshot
 * timeline showed lingering whites between fights). */
export function settlePalettes(fighters: Array<Combatant | null>): void {
  for (const c of fighters) {
    if (!c) continue
    for (const [mesh, base] of c.baseColors) {
      lambertMaterialOf(mesh)?.color.copy(base)
    }
    c.group.rotation.set(0, c.group.rotation.y, 0)
    c.group.scale.setScalar(c.baseScale)
  }
}
