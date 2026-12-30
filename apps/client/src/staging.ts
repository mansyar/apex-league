import type { FightStream, LifeStage, PlaybackStep } from "@apex/sim"
import type * as THREE from "three"
import { isArenaKoPulseStep } from "./arena/pulse"
import { createDenseStage, type DenseStage } from "./dense-playback"
import type { DirectorContext } from "./director"
import { createFighterDriver, type DriveFighter } from "./fighter-driver"
import { bindActiveHitStop } from "./fx/loop"
import {
  buildSpotPair,
  type Combatant,
  disposeFighter,
  settlePalettes,
} from "./roster"
import { createDirectorFeed } from "./staging-director"
import { createBattleEffects } from "./staging-fx"
import { createStepChoreo } from "./steps"
import type { GeometryBroker } from "./voxel/broker"

/**
 * Creature staging for the broadcast arena: two living fighters on the
 * show floor performing authored attack sequences. Each attack has real
 * grammar — walk to contact with a gait bob, anticipation wind-up, a
 * committed strike, follow-through, and a weighted victim reaction —
 * instead of tweening between home posts. Pure presentation: nothing
 * here reads or writes GameState; the fight is already resolved.
 */

/** Spar pacing at normal speed, in ms per step (the playback baseline). */
const NORMAL_STEP_MS = 900

/** How long one scripted attack animates for at the normal pace, in ms. */
const BASE_STEP_ANIM_MS = 620

/** Resting gap and contact distance live in the steps registry. */

/**
 * Show-floor bounds live in the fighter-driver module (the pose loop
 * clamps stage targets against them).
 */
export interface FightCasting {
  /** Which creature stands on the left (home) side. The stage selects
   * the voxel build (champion track) — rivals may omit it. */
  owned: {
    archetypeId: string
    seed: number
    name: string
    key?: string
    stage?: LifeStage
    /** Earned form's accent wash (FR-10); legacy/unknown ids skip it. */
    branch?: string | null
    /** Species element for elemental melee impact bursts. */
    element?: string
  }
  /** Which creature stands on the right (away) side. */
  rival: {
    archetypeId: string
    seed: number
    name: string
    key?: string
    stage?: LifeStage
    branch?: string | null
    /** Species element for elemental melee impact bursts. */
    element?: string
  }
}

export interface Staging {
  /** Build and place both combatants facing each other. Latest-wins. */
  cast(casting: FightCasting): Promise<void>
  /** Drive one playback step: closes, strikes, recoils, dodges, falls. */
  applyStep(step: PlaybackStep, instant?: boolean): void
  /**
   * Draw one dense-stream step (FR-13): the fight plays as a continuous
   * trace, and `applyStep` only paints shot effects on top.
   */
  applyFrame(stream: FightStream, step: number): void
  /** Big-hit hook: main.ts points this at the broadcast camera shake. */
  setBigHitHandler(handler: (strength: number) => void): void
  /**
   * KO-significant hook: fired once on a non-instant terminal down step in
   * full-motion mode (never on routine hits); app/arena points it at the
   * arena pulse. Optional so existing stubs stay source-compatible.
   */
  setKoHandler?(handler: (() => void) | null): void
  /**
   * Camera-director hook (FR6): the drive loop reports the live battle
   * context each frame; main.ts feeds it through nextShot into the scene.
   */
  setDirectorHandler(handler: ((ctx: DirectorContext) => void) | null): void
  /** 'reduced' suppresses gait, flash, and shake; combat stays legible. */
  setMotionPref(pref: "full" | "reduced"): void
  /**
   * Current spar pacing (ms per playback step) — action animations scale
   * with it so fast-forward speeds the whole fight up instead of cutting
   * swings off mid-animation.
   */
  setPace(msPerStep: number): void
  /**
   * Suspend/resume the battle effect loop for a hidden tab (F5). An effect
   * caught mid-play is held and continues on return instead of running on
   * unseen or snapping to its end state.
   */
  setPaused(paused: boolean): void
  /** Remove the combatants (panel closed, back to idle ranch bowl). */
  clear(): void
}

/**
 * Pure gating for the KO-significant venue pulse: only a full-motion,
 * non-instant terminal down step may trigger it. Routine hits never match.
 */
export function shouldTriggerArenaKoPulse(
  step: Pick<PlaybackStep, "kind" | "ko">,
  instant: boolean,
  motionPref: "full" | "reduced",
): boolean {
  return (
    step.kind === "down" &&
    isArenaKoPulseStep(step.ko, instant, motionPref === "reduced")
  )
}

export function createStaging(
  arenaGroup: THREE.Group,
  broker?: GeometryBroker,
  viewPosition?: () => THREE.Vector3,
): Staging {
  let owned: Combatant | null = null
  let rival: Combatant | null = null
  let castToken = 0
  let actionRaf: number | null = null
  let driveRaf: number | null = null
  /** Held action clock: start, elapsed ms, and resumable tick (F6). */
  let actionStart = 0
  let actionElapsed = 0
  let actionTick: (() => void) | null = null
  /** Dense playback machinery (created on the first streamed frame). */
  let dense: DenseStage | null = null
  /** This cast's sim body radii in mm for the contact distance. */
  let denseRadii: [number, number] | undefined
  /** This cast's fighter elements for elemental melee bursts. */
  let denseElements: [string | undefined, string | undefined] | undefined
  /** True while a dense stream owns the bodies (FR-13). */
  let denseMode = false
  /** Current spar pacing (ms per playback step); animations scale off it. */
  let paceMs = NORMAL_STEP_MS
  /** Kind of the previously applied step - tells a ranged arrival
   * (projectile → impact) from a point-blank special (impact alone). */
  let prevStepKind: PlaybackStep["kind"] | null = null
  /** Camera-director plumbing: the latest step + when it started. */
  let directorHandler: ((ctx: DirectorContext) => void) | null = null
  let lastStep: PlaybackStep | null = null
  let lastStepAt = 0
  const feedDirector = createDirectorFeed()
  /** Action animation length at the current pace, floor-clamped. */
  const animMs = (): number =>
    Math.max(120, BASE_STEP_ANIM_MS * (paceMs / NORMAL_STEP_MS))
  /** Big-hit callback (camera punch); wired by main.ts to the scene shake. */
  const onBigHit: { current: ((strength: number) => void) | null } = {
    current: null,
  }
  /** KO-significant pulse callback; routine hits never reach it. */
  const onKo: { current: (() => void) | null } = { current: null }

  /** Visual intensity preference: 'full' shakes; 'reduced' keeps it calm. */
  let motionPref: "full" | "reduced" = "full"

  /**
   * The shared effect machinery: one loop drives flash, projectiles,
   * bursts, decals and the charge orb; the hit-stop clock it owns also
   * freezes the action clock and drive loop below.
   */
  const effects = createBattleEffects({
    arenaGroup,
    pref: () => motionPref,
    onBigHit,
    ...(viewPosition !== undefined ? { viewPosition } : {}),
  })
  bindActiveHitStop(() => effects.hitStop.active())

  /** Big-hit punch: freeze the frame briefly and shake the broadcast cam. */
  const bigHit = (damage: number | undefined): void => {
    if (denseMode) return
    effects.hitStop.trigger(damage, (s) => {
      if (motionPref === "full" && onBigHit.current) onBigHit.current(s)
    })
  }

  // ── Living-fight driver ────────────────────────────────────────────────
  // One loop owns every fighter's pose every frame: walk to stage with a
  // gait, weight (squash spring), lean into movement, face the rival,
  // render falls. Steps only set intents (stage targets, actions).
  const pair = (): Array<[Combatant, Combatant]> => {
    if (owned && rival)
      return [
        [owned, rival],
        [rival, owned],
      ]
    return []
  }

  // The pose loop itself lives in the fighter-driver module; the staging
  // factory keeps the rAF wiring, the step choreography, and the
  // camera-director feed.
  const driver = createFighterDriver({
    pair,
    pref: () => motionPref,
    // The world holds for a hit-stop; the eye holds with it.
    glanceSuppressed: () => effects.hitStop.active(),
  })

  const drive = (): void => {
    const now = performance.now()
    driver.step(now)
    // Camera-director feed (FR6): report the live battle context every
    // frame. Melee/projectile steps run on the action clock; every other
    // beat paces by the step duration.
    if (directorHandler && owned && rival) {
      const step = lastStep
      const span =
        step !== null && (step.kind === "melee" || step.kind === "projectile")
          ? animMs()
          : paceMs
      feedDirector({
        handler: directorHandler,
        step,
        span,
        startedAt: lastStepAt,
        now,
        actor: owned.group.position,
        target: rival.group.position,
        projectile: effects.firstProjectilePosition(),
        heightA: owned.bodyHeight,
        heightB: rival.bodyHeight,
        bodyRadiusA: owned.bodyRadius,
        bodyRadiusB: rival.bodyRadius,
      })
    }
    driveRaf = requestAnimationFrame(drive)
  }

  /** Start (or restart) the driver; idempotent per cast. */
  const startDrive = (): void => {
    if (driveRaf !== null) cancelAnimationFrame(driveRaf)
    driver.syncClock(performance.now())
    driveRaf = requestAnimationFrame(drive)
  }

  const stop = (): void => {
    if (actionRaf !== null) {
      cancelAnimationFrame(actionRaf)
      actionRaf = null
    }
    actionTick = null
    actionElapsed = 0
    if (driveRaf !== null) {
      cancelAnimationFrame(driveRaf)
      driveRaf = null
    }
    // Cross-fight staleness: no launch skip, no stale director cut.
    prevStepKind = null
    lastStep = null
    lastStepAt = 0
    denseMode = false
    denseRadii = undefined
    denseElements = undefined
    dense?.reset()
    effects.disposeAll()
  }

  // ── Step choreography ──
  /** Drive one step; the per-kind work lives in the steps/ registry. */
  const choreo = createStepChoreo({
    effects,
    bigHit: (damage) => bigHit(damage),
    startAction: (run, ao, at) => {
      startAction(run, ao, at)
    },
    cancelAction: () => {
      if (actionRaf !== null) {
        cancelAnimationFrame(actionRaf)
        actionRaf = null
      }
      actionTick = null
    },
    animMs,
    paceRatio: () => paceMs / NORMAL_STEP_MS,
    reduced: () => motionPref === "reduced",
    prevKind: () => prevStepKind,
    streamOwnsBodies: () => denseMode,
  })

  /** One scripted action on staging's own clock (hit-stop aware). */
  const startAction = (
    run: (t: number, o: DriveFighter, r: DriveFighter) => void,
    o: DriveFighter,
    r: DriveFighter,
  ): number => {
    actionStart = performance.now()
    actionElapsed = 0
    const tick = (): void => {
      // Micro hit-stop: while the freeze window is open, action time
      // holds still (the window itself keeps draining on wall time).
      if (effects.hitStop.active()) {
        actionRaf = requestAnimationFrame(tick)
        return
      }
      const span = animMs()
      actionElapsed = Math.min(
        span,
        Math.max(0, performance.now() - actionStart),
      )
      const t = actionElapsed / span
      run(t, o, r)
      if (t < 1) {
        actionRaf = requestAnimationFrame(tick)
      } else {
        actionRaf = null
        actionTick = null
      }
    }
    // Every reschedule writes the CURRENT frame id into the shared slot,
    // so a cancel from the next step always reaches the live loop.
    actionTick = tick
    actionRaf = requestAnimationFrame(tick)
    return actionRaf
  }

  return {
    cast(casting) {
      const token = ++castToken
      stop()
      effects.disposeAllDecals()
      disposeFighter(owned, arenaGroup)
      disposeFighter(rival, arenaGroup)
      owned = null
      rival = null
      const elements: [string | undefined, string | undefined] = [
        casting.owned.element,
        casting.rival.element,
      ]
      return buildSpotPair(
        casting.owned,
        casting.rival,
        arenaGroup,
        () => token === castToken,
        broker ? { broker } : {},
        (pair) => {
          owned = pair.owned
          rival = pair.rival
          denseRadii = pair.radii
          denseElements = elements
          startDrive()
        },
      )
    },
    applyStep(step, instant = false) {
      const o = owned
      const r = rival
      if (!o || !r) return
      const kind = step.kind
      if (shouldTriggerArenaKoPulse(step, instant, motionPref)) {
        onKo.current?.()
      }
      lastStep = step
      lastStepAt = performance.now()
      if (denseMode) {
        // The stream owns the bodies. The shot beats still run: a launch
        // and its arrival are effect choreography (the orb, the bolt in
        // flight, the pop), not position — and the stream has no
        // projectile track to draw them from.
        if (kind === "projectile" || kind === "impact") {
          choreo.apply(step, instant, o, r)
        }
        prevStepKind = kind
        return
      }
      choreo.apply(step, instant, o, r)
      prevStepKind = kind
    },
    applyFrame(stream, step) {
      if (!owned || !rival) return
      if (!dense) {
        dense = createDenseStage({
          arenaGroup,
          effects,
          shake: (strength) => {
            if (motionPref === "full" && onBigHit.current) {
              onBigHit.current(strength)
            }
          },
          pref: () => motionPref,
        })
      }
      denseMode = true
      dense.apply(stream, step, owned, rival, denseRadii, denseElements)
    },
    setBigHitHandler(handler) {
      onBigHit.current = handler
    },
    setKoHandler(handler) {
      onKo.current = handler
    },
    setDirectorHandler(handler) {
      directorHandler = handler
    },
    setMotionPref(pref) {
      motionPref = pref
    },
    setPace(msPerStep) {
      paceMs = msPerStep
    },
    setPaused(paused) {
      effects.setPaused(paused)
      if (paused) {
        if (actionRaf !== null && actionTick !== null) {
          cancelAnimationFrame(actionRaf)
          actionRaf = null
          actionElapsed = Math.min(
            animMs(),
            Math.max(0, performance.now() - actionStart),
          )
        }
        if (driveRaf !== null) {
          cancelAnimationFrame(driveRaf)
          driveRaf = null
        }
      } else {
        startDrive()
        if (actionTick !== null && actionRaf === null) {
          actionStart = performance.now() - actionElapsed
          actionRaf = requestAnimationFrame(actionTick)
        }
      }
    },
    clear() {
      castToken += 1
      stop()
      dense?.dispose()
      dense = null
      effects.disposeAllDecals()
      settlePalettes([owned, rival])
      disposeFighter(owned, arenaGroup)
      disposeFighter(rival, arenaGroup)
      owned = null
      rival = null
    },
  }
}
