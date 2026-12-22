import { SICK_HEALTH } from "@apex/sim"
import { makeRng } from "@apex/voxel"
import {
  createPlayCeremony,
  createRestCeremony,
  createTreatCeremony,
  createWalk,
  createWander,
  type EvolutionKind,
  MORNING_AFTER_PET_VARIANT,
  type PetVariant,
  phaseHash,
  pickPetReaction,
  pickVisitTarget,
  stageScale,
  standPointOnLineTo,
  WANDER_DISC_RADIUS,
  windBaseAmp,
} from "../scene-logic"
import { buildBall, buildSparkle, disposeBall, disposeSparkle } from "./effects"
import {
  beginEvolutionFx,
  cancelRanchEvolution,
  resetEvolutionFx,
  syncRanchEvolutionFx,
} from "./evolution-fx"
import { updateRanch } from "./frame"
import { moodModeFrom } from "./mood"
import { rebuild } from "./mount"
import type { RanchState } from "./state"
import type { RanchMotion } from "./types"

/**
 * The SceneHandle-facing surface: every ceremony starter, the prop
 * registration, and the frame entry point. Pure plumbing over the shared
 * state — no pose math lives here (see poses.ts / idle.ts / frame.ts).
 */
export function createApi(s: RanchState): RanchMotion {
  return {
    get group() {
      return s.creatureGroup
    },
    rebuild(archetypeId, seed, stage, branch) {
      return rebuild(s, archetypeId, seed, stage, branch)
    },
    updateConditions(conditions) {
      s.lastConditions = conditions
      // An active momentary droopy window owns the mode until it expires.
      if (s.droopyUntil === 0 || performance.now() >= s.droopyUntil) {
        s.mode = conditions ? moodModeFrom(conditions) : "normal"
      }
    },
    droopyMoment(durationMs = 6000) {
      s.mode = "droopy"
      s.droopyUntil = performance.now() + durationMs
    },
    startFeed() {
      if (!s.creatureGroup) return
      // A new ceremony takes over: an in-flight rest is replaced (the
      // non-cancelable policy governs the committed action, and the next
      // ceremony legitimately owns the creature's motion).
      s.rest = createRestCeremony()
      s.restActive = false
      s.treat = createTreatCeremony()
      s.treatActive = false
      cancelPlay(s)
      // A feed takes the creature over: abandon any in-flight wander trip
      // (FR3 — wander is suspended during the ceremony) and let the
      // ceremony machine drive from the creature's current pose.
      s.wander?.abort()
      // Straight-line approach: the stand point sits ON the line from the
      // creature's current position to the pile center, stopped 1.15 world
      // units short of the pile so the creature stands just before it and
      // faces it — the shortest way, exactly as specified. (Reduced motion
      // ignores the stand spot; the machine nibbles in place wherever the
      // creature currently stands.)
      const spot = standPointOnLineTo(
        s.creatureGroup.position.x,
        s.creatureGroup.position.z,
        s.deps.pileX,
        s.deps.pileZ,
        1.15,
      )
      s.standX = spot.x
      s.standZ = spot.z
      // The walk starts from wherever the creature currently stands and
      // faces, so successive feeds re-trigger cleanly (non-cancelable
      // policy) and the turn eases instead of snapping.
      s.walk.begin(
        s.creatureGroup.position.x,
        s.creatureGroup.position.z,
        s.standX,
        s.standZ,
        s.creatureGroup.rotation.y,
      )
    },
    startRest() {
      if (!s.creatureGroup) return
      // Rest preempts an in-flight feed walk or wander trip: reset the walk
      // machine so no ghost walk resumes after the creature wakes (the
      // same fresh-machine trick startEvolution uses). The rest ceremony
      // itself runs where the creature currently stands.
      s.walk = createWalk(s.reducedMotion)
      s.wander?.abort()
      s.treat = createTreatCeremony()
      s.treatActive = false
      cancelPlay(s)
      s.rest.begin(s.reducedMotion)
    },
    startTreat() {
      if (!s.creatureGroup) return
      // Treat preempts an in-flight walk or wander trip the same way rest
      // does (fresh walk machine so no ghost walk resumes), and replaces an
      // in-flight rest. The balm moment runs where the creature stands.
      s.walk = createWalk(s.reducedMotion)
      s.wander?.abort()
      s.rest = createRestCeremony()
      s.restActive = false
      cancelPlay(s)
      if (!s.sparkle) s.sparkle = buildSparkle(s.creatureGroup)
      s.treat.begin(s.reducedMotion)
    },
    startPlay() {
      if (!s.creatureGroup) return
      // Play preempts rest/treat (they own the pose) and any wander trip.
      // The walk machine is NOT reset: the chase leg begins from the
      // current pose via its safe mid-walk begin().
      s.rest = createRestCeremony()
      s.restActive = false
      s.treat = createTreatCeremony()
      s.treatActive = false
      s.wander?.abort()
      const ox = s.creatureGroup.position.x
      const oz = s.creatureGroup.position.z
      s.playHome = { x: ox, z: oz }
      // Deterministic per-play landing: a visit-style spot near a
      // registered prop when one qualifies, else a seeded angle clamped
      // inside the moss disc.
      const rng = makeRng((s.wanderSeed + s.playSeedCounter * 0x9e3779b9) | 0)
      s.playSeedCounter++
      const hit = pickVisitTarget(s.wanderCandidates, ox, oz, rng)
      if (hit) {
        // Pull the landing 70% of the way in: a full visit distance makes
        // the chase ~4 s each leg — twice the whole feed ceremony. A short
        // romp reads better inside a 3-AP day.
        s.playLanding = {
          x: ox + (hit.x - ox) * 0.7,
          z: oz + (hit.z - oz) * 0.7,
        }
      } else {
        const angle = rng.next() * Math.PI * 2
        const dist = 4.5 + rng.next() * 2
        let lx = ox + Math.cos(angle) * dist
        let lz = oz + Math.sin(angle) * dist
        const d = Math.hypot(lx, lz)
        if (d > WANDER_DISC_RADIUS - 1) {
          lx *= (WANDER_DISC_RADIUS - 1) / d
          lz *= (WANDER_DISC_RADIUS - 1) / d
        }
        s.playLanding = { x: lx, z: lz }
      }
      if (!s.ball) s.ball = buildBall(s.deps.scene)
      s.play.begin(ox, oz, s.playLanding.x, s.playLanding.z, s.reducedMotion)
    },
    startPet(): PetVariant | null {
      // No creature on stage, or a ceremony already owns it: ignore the pet
      // outright (never yank a sleeper out of its pose).
      if (
        !s.creatureGroup ||
        s.restActive ||
        s.treatActive ||
        s.playActive ||
        s.evolutionActive
      ) {
        return null
      }
      // Mood drives the reaction; a sick creature (the same health gate the
      // idle uses) always gets the weak stir instead of a perky one.
      const mood = s.lastConditions?.mood ?? 60
      const sick = s.lastConditions
        ? s.lastConditions.health < SICK_HEALTH
        : false
      // The ritual day's FIRST accepted pet (postcup_morning_after FR-5)
      // takes the class's variant instead of the mood's pick — but the
      // sick gate still wins (review F1): a sick creature stirs no matter
      // the day. Later pets read the mood again.
      const variant =
        s.morningAfterPetPending && !sick
          ? MORNING_AFTER_PET_VARIANT[s.morningAfterClass]
          : pickPetReaction(mood, sick)
      if (!s.petMachine.begin(variant, s.reducedMotion)) return null
      if (s.morningAfterPetPending) {
        // The one-pet window closes on the first accepted pet. The pet that
        // dismisses a running ceremony counts as that first pet: the pose
        // stays withheld while the release plays, but the reaction (and its
        // chirp) are the ritual's.
        s.morningAfterPetPending = false
        if (s.morningAfterActive) s.morningAfter.dismiss()
      }
      s.petTime = 0
      return variant
    },
    startEvolution(
      archetypeId,
      seed,
      targetStage,
      onDone,
      branch,
      kind: EvolutionKind = "growth",
    ) {
      if (!s.creatureGroup) return
      // Preempt an in-flight feed walk (the growth moment takes over) and
      // abandon any wander trip, then begin from the current pose. The
      // scale journey follows the stage ladder: a champion ceremony starts
      // at the juvenile's scale and settles grander.
      if (onDone) s.evolutionDone = onDone
      s.walk = createWalk(s.reducedMotion)
      s.wander?.abort()
      s.rest = createRestCeremony()
      s.restActive = false
      s.treat = createTreatCeremony()
      s.treatActive = false
      cancelPlay(s)
      s.evolutionSwap = {
        archetypeId,
        seed,
        stage: targetStage,
        branch: branch ?? null,
      }
      s.evolutionDay = s.day
      s.evolution.begin(
        s.creatureGroup.rotation.y,
        s.reducedMotion,
        {
          fromScale: stageScale(s.currentStage),
          toScale: stageScale(targetStage),
        },
        kind,
      )
      beginEvolutionFx(s.evolutionFx, kind, s.reducedMotion)
      syncRanchEvolutionFx(s)
    },
    clearEvolution() {
      cancelRanchEvolution(s)
    },
    startMorningAfter(derivation) {
      if (!s.creatureGroup) return
      // The machine is the one owner of the ritual's state: a running
      // ceremony ignores the begin, and reduced motion jump-cuts inside it.
      s.morningAfter.begin(derivation, s.reducedMotion)
    },
    setRanchDay(day) {
      s.day = day
    },
    resetProps() {
      s.windProps = []
      s.windSalt = 0
      s.wanderCandidates.length = 0
    },
    registerSway(propId, prop) {
      // Wander candidates (FR3): tufts and bushes are legitimate visit
      // spots; rocks, trees, and the food pile never register.
      if (propId === "tuft" || propId === "bush") {
        s.wanderCandidates.push({ x: prop.position.x, z: prop.position.z })
      }
      const baseAmp = windBaseAmp(propId)
      if (baseAmp <= 0) return
      s.windProps.push({
        group: prop,
        baseAmp,
        phase: phaseHash(prop.position.x, prop.position.z, s.windSalt++),
      })
    },
    commitProps() {
      s.wander?.setCandidates(s.wanderCandidates)
    },
    setReducedMotion(reduced) {
      const changed = s.reducedMotion !== reduced
      s.reducedMotion = reduced
      // The idle machines captured the previous flag at creation; rebuild
      // them so the new motion mode applies immediately (the wanderer
      // pauses its rhythm, the walk restarts from home — an accessibility
      // flip legitimately resets ornamental motion).
      s.walk = createWalk(reduced)
      if (s.wander) {
        s.wander.pause()
        s.wander = createWander(reduced, s.wanderSeed)
      }
      // Any motion flip clamps the evolution FX inert: reduced prefers the
      // instant swap, and a later flip must not resume a stale dissolve.
      if (changed) {
        resetEvolutionFx(s.evolutionFx)
        syncRanchEvolutionFx(s)
      }
    },
    update(t, dt, ranchActive) {
      updateRanch(s, t, dt, ranchActive)
    },
    dispose() {
      // Invalidate every in-flight rebuild so a late result disposes itself
      // instead of mounting into a torn-down scene.
      s.rebuildToken += 1
      s.evolutionSwap = null
      s.evolutionDay = -1
      resetEvolutionFx(s.evolutionFx)
      syncRanchEvolutionFx(s)
      disposeSparkle(s.sparkle)
      s.sparkle = null
      disposeBall(s.ball, s.deps.scene)
      s.ball = null
      s.creatureFx?.dispose()
      if (s.creatureDissolve && s.creatureDissolve !== s.creatureFx) {
        s.creatureDissolve.dispose()
      }
      s.creatureFx = null
      s.creatureDissolve = null
      if (s.creatureGroup) s.deps.disposeGroup(s.creatureGroup)
    },
  }
}

/** Tear down an in-flight play ceremony without touching the walk
 * machine (whoever cancels play owns the creature next). */
function cancelPlay(s: RanchState): void {
  s.play = createPlayCeremony()
  s.playActive = false
  s.prevPlayPhase = "idle"
  if (s.ball) s.ball.visible = false
}
