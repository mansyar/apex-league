import type { Stage } from "@apex/voxel"
import * as THREE from "three"
import {
  applyBranchTint,
  buildCreatureGroupAsync,
  type CreatureGroupAsyncOptions,
} from "../creature"
import { attachCreatureDissolve, attachCreatureFx } from "../creature-fx"
import { findEyes } from "../face-motion"
import { createWander, stageScale } from "../scene-logic"
import {
  failEvolutionFxHandoff,
  mountEvolutionFxRig,
  syncRanchEvolutionFx,
} from "./evolution-fx"
import type { RanchState } from "./state"

/**
 * Build a creature rig (archetype + seed + stage) with the visual-center
 * holder contract and the stage's world scale. Kept as its own step so
 * the evolution ceremony's swap reuses the exact same path. `branch` applies
 * the per-instance accent wash (FR-10) after the rig is built and before it
 * joins the scene, so a respawn or evolution picks up the earned form while
 * a null/legacy branch leaves the colours untouched.
 *
 * Geometry comes from the shared async builder. A newer request supersedes
 * an older in-flight one: the previous rig stays mounted until the latest
 * result arrives, and superseded results are disposed without being mounted.
 */
export function rebuild(
  s: RanchState,
  archetypeId: string,
  seed: number,
  stage: Stage,
  branch?: string | null,
): Promise<void> {
  const token = ++s.rebuildToken
  const options: CreatureGroupAsyncOptions = {
    stage,
    ...(s.deps.broker ? { broker: s.deps.broker } : {}),
  }
  const pending = buildCreatureGroupAsync(archetypeId, seed, options)
    .then((inner) => {
      if (token !== s.rebuildToken) {
        s.deps.disposeGroup(inner)
        return
      }
      mountRig(s, inner, archetypeId, seed, stage, branch)
    })
    .catch(() => {
      // Cancelled/disposed or failed builds leave the current rig in place
      // and never surface an unhandled rejection. The latest failed handoff
      // resets FX inert so a dissolved outgoing rig becomes visible again.
      if (token !== s.rebuildToken) return
      failEvolutionFxHandoff(s.evolutionFx)
      syncRanchEvolutionFx(s)
    })
  s.pendingRebuild = pending
  return pending
}

function mountRig(
  s: RanchState,
  inner: THREE.Group,
  archetypeId: string,
  seed: number,
  stage: Stage,
  branch?: string | null,
): void {
  // Accent wash (FR-10): one material colour per part, in place — no new
  // geometry, material, or mesh. Applied before the rig joins the scene.
  applyBranchTint(inner, branch)
  // Gilded rigs attach the full shimmer + dissolve handle; every other rig
  // gets the dissolve-only seam (no shimmer, stock look while inert). The
  // gilded handle is reused for dissolve so both share one uniform pair.
  const creatureFx = attachCreatureFx(inner)
  const creatureDissolve = creatureFx ?? attachCreatureDissolve(inner)
  // The rig is built in voxel GRID units inside an inner group that
  // carries the tiny world scale — children positions are ~20× larger
  // than world units, so mutating them to re-anchor went wrong by that
  // factor (the visible mass kept sitting ~1.7 units off the origin and
  // every yaw pivot swung the body around a distant axis — user-reported
  // "arc/turn that moves the position"). Instead: keep the rig untouched
  // inside its scaled group, measure the visual center of the WHOLE
  // creature, and wrap it in an identity-scale holder whose child offset
  // (in true world units) places the visual center on the holder origin.
  // All motion code drives the holder afterwards. The stage scale lives
  // on the holder too (never on rig children — learnings.md), so babies
  // measure the same visual center the adult would.
  inner.updateMatrixWorld(true)
  const innerBox = new THREE.Box3().setFromObject(inner)
  const center = innerBox.getCenter(new THREE.Vector3())
  const previous = s.creatureGroup
  const previousFx = s.creatureFx
  const previousDissolve = s.creatureDissolve
  const rig = new THREE.Group()
  rig.add(inner)
  inner.position.set(-center.x, 0, -center.z)
  rig.scale.setScalar(stageScale(stage))
  s.creatureGroup = rig
  s.creatureFx = creatureFx
  s.creatureDissolve = creatureDissolve
  s.currentStage = stage
  // The archetype is the other half of the rig identity. Latch it here —
  // the single rebuild path used by both setCreature and the evolution
  // swap — so per-frame profile factors (and the morning-after temper)
  // read the rig that is actually on screen, never a stale identity.
  s.archetypeId = archetypeId
  rig.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.castShadow = true
  })
  if (mountEvolutionFxRig(s.evolutionFx, s.reducedMotion)) {
    // Incoming growth rig starts fully eroded and reconstructs in.
    creatureDissolve?.setDissolve(0)
    creatureDissolve?.setReconstruct(1)
  } else {
    creatureDissolve?.reset()
  }
  s.deps.scene.add(rig)
  previousFx?.dispose()
  if (previousDissolve && previousDissolve !== previousFx) {
    previousDissolve.dispose()
  }
  if (previous) {
    s.deps.disposeGroup(previous)
  }
  // Cache the rig part refs once per build — the idle loop would
  // otherwise run five O(n) scene-graph searches every frame. The eyes
  // are found here too, so the face idle never searches per frame.
  s.rigParts = {
    body: rig.getObjectByName("body") ?? undefined,
    head: rig.getObjectByName("head") ?? undefined,
    tail: rig.getObjectByName("tail") ?? undefined,
    tailTip: rig.getObjectByName("tailTip") ?? undefined,
    eyes: findEyes(rig),
  }
  s.faceSeed = seed
  // One wanderer per scene lifetime (FR3): rebuilding the creature (day
  // advance, training) pauses the machine — the 20–40 s rhythm survives
  // visual rebuilds instead of restarting. A feed ceremony still aborts
  // it cleanly via startFeed.
  if (s.wander) {
    s.wander.pause()
  } else {
    s.wander = createWander(s.reducedMotion, seed)
  }
  s.wanderSeed = seed
  s.headBaseY = rig.getObjectByName("head")?.position.y ?? 0
}
