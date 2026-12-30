import {
  type BattleResult,
  type FightStream,
  type FightTelemetry,
  hitsInRange,
  type PlaybackStep,
  readFrame,
  readTelemetryFrame,
  STREAM_PHASE,
  type StreamFrame,
  type StreamPhase,
  type TelemetryFrame,
  telemetryOf,
} from "@apex/sim"
import { simX, simZ } from "./arena-scale"
import {
  detectSpecialCutIn,
  projectWorldAnchor,
  type WorldProjector,
} from "./battle-telemetry-parts"
import type { createBattleHud } from "./battleHud"
import { streamGapMm } from "./battleHudParts"
import { reasonLine, renderSpeedButton } from "./battleUI"
import {
  createPlaybackDriver,
  type PlaybackDriver,
  type PlaybackFight,
  type PlaybackRun,
} from "./playbackDriver"
import type { FightCasting } from "./staging"
import { battleStampCopy } from "./verdict/copy"

export type { PlaybackFight }

/**
 * The shared battle-session shell: everything a fight needs between "the
 * whistle blows" and "back to where you came from", factored out of the
 * spar and cup screens that used to wire it by hand. Consumers own their
 * chrome (panels, chips, logs); the shell owns the driver wiring, the
 * broadcast HUD updates, the speed pill, and the verdict stamp.
 */

/** Injectable timer seam so the hold choreography tests without real clocks. */
export interface TimerPort {
  set(fn: () => void, ms: number): unknown
  clear(handle: unknown): void
}

export const defaultTimerPort: TimerPort = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

/**
 * The finish-hold state machine: at most one pending exit at a time.
 * `begin` supersedes any earlier hold (cancel-then-set); `cancel` drops a
 * pending exit without running it.
 */
export function createFinishHold(timers: TimerPort): {
  begin(run: () => void, ms: number): void
  cancel(): void
  pending(): boolean
} {
  let handle: unknown = null
  return {
    begin(run, ms) {
      if (handle !== null) timers.clear(handle)
      handle = timers.set(() => {
        handle = null
        run()
      }, ms)
    },
    cancel() {
      if (handle === null) return
      timers.clear(handle)
      handle = null
    },
    pending: () => handle !== null,
  }
}

/**
 * Spar stamp wording: the title names the winner; in a mirror match both
 * plates read the same display name, so the label is qualified by side
 * (the sim reports hpAfter/finalHp under stable side keys, not names).
 */
export function sparStampTitle(
  verdict: Readonly<BattleResult>,
  fight: PlaybackFight | null,
): string {
  return battleStampCopy({ verdict, fight, flow: "spar" }).title
}

/** Cup stamp wording: outcome-first, side-qualified for mirror matches. */
export function cupStampTitle(
  verdict: Readonly<BattleResult>,
  fight: PlaybackFight,
): string {
  return battleStampCopy({ verdict, fight, flow: "cup" }).title
}

export interface BattleSessionIo {
  /** The broadcast HUD the shell drives (created over the consumer's overlay). */
  hud: ReturnType<typeof createBattleHud>
  /** The fast/slow pill; the shell wires its click and visibility. */
  speedButton: HTMLButtonElement
  /** One playback step plays in the arena (the consumer also forwards it). */
  onStep: (step: PlaybackStep, instant: boolean) => void
  /**
   * One dense stream step for the arena (FR-13), when the fight carries a
   * trace. Optional: the reduced-motion and legacy paths never call it.
   */
  onFrame?: (stream: FightStream, step: number) => void
  /** Projects 3D world points to NDC for floating combat telemetry. */
  projectWorld?: WorldProjector
  /** The announcer line for the current event (log / feed). */
  onLine: (text: string) => void
  /** A replay pass is starting (optional; only the spar resets a log here). */
  onReplayStart?: (run: PlaybackRun) => void
  /** The fight is starting: cast the combatants onto the broadcast stage. */
  onFightStart: (casting: FightCasting) => void
  /** Pacing changed: the arena scales action animations to ms per step. */
  onPace: (msPerStep: number) => void
  /** Live reduced-motion read gating the playback (undefined = OS read). */
  motionPref?: () => boolean
  /** Stamp wording (spar names the winner; the cup reads victory/defeat). */
  stampTitle: (verdict: Readonly<BattleResult>, fight: PlaybackFight) => string
  /** Consumer-specific post-finish choreography (after stamp + pill hide). */
  onFinish: (info: {
    verdict: Readonly<BattleResult>
    replayed: boolean
    instant: boolean
  }) => void
}

export interface BattleSession {
  /** The underlying driver, for anything the shell does not cover. */
  driver: PlaybackDriver
  /**
   * Start a fight: show the HUD fighters, fire onFightStart, then start
   * the playback. On the paced path the speed pill is armed; on the
   * reduced-motion instant path it stays hidden (there is nothing to
   * speed up in a text dump).
   */
  begin(
    fight: PlaybackFight,
    verdict: Readonly<BattleResult>,
    casting: FightCasting,
  ): "instant" | "paced"
  /** Cancel any in-flight timer chain. */
  stop(): void
  /**
   * Suspend/resume the playback for a hidden tab (F5); the fight holds its
   * place and resumes on return.
   */
  setPaused(paused: boolean): void
  /** Replay the last run slowly. */
  replay(): void
  /** Hide the broadcast HUD. */
  hideHud(): void
  /** The shared finish-hold machine (the cup walks home on it). */
  hold: ReturnType<typeof createFinishHold>
}

const emptyStreamFrame = (): StreamFrame => ({
  x: 0,
  z: 0,
  facingX: 0,
  facingZ: 0,
  phase: STREAM_PHASE.none,
  phaseT: 0,
  hp: 0,
  hitstunMs: 0,
  pinned: false,
})

const emptyTelemetryFrame = (): TelemetryFrame => ({
  poise: 0,
  poiseMax: 0,
  poiseBreakMs: 0,
  stamina: 0,
  staminaMax: 0,
})

export function createBattleSession(io: BattleSessionIo): BattleSession {
  const hold = createFinishHold(defaultTimerPort)
  let lastFight: PlaybackFight | null = null
  let lastTelemetry: FightTelemetry | null = null
  let lastTelemetryStep = -1
  let prevPhases: [StreamPhase, StreamPhase] = [
    STREAM_PHASE.none,
    STREAM_PHASE.none,
  ]
  let lastHp: Record<string, number> = {}
  const streamFrames: [StreamFrame, StreamFrame] = [
    emptyStreamFrame(),
    emptyStreamFrame(),
  ]
  const telemetryFrames: [TelemetryFrame, TelemetryFrame] = [
    emptyTelemetryFrame(),
    emptyTelemetryFrame(),
  ]

  const resetTelemetryTracking = (fight: PlaybackFight | null): void => {
    lastTelemetryStep = -1
    prevPhases = [STREAM_PHASE.none, STREAM_PHASE.none]
    lastHp = fight
      ? {
          [fight.owned.key]: fight.owned.maxHp,
          [fight.rival.key]: fight.rival.maxHp,
        }
      : {}
  }

  const hudSideFor = (keys: readonly [string, string], side: 0 | 1): 0 | 1 => {
    if (!lastFight) return side
    if (lastFight.owned.key === lastFight.rival.key) return side
    if (keys[0] === lastFight.owned.key && keys[1] === lastFight.rival.key) {
      return side
    }
    if (keys[0] === lastFight.rival.key && keys[1] === lastFight.owned.key) {
      return side === 0 ? 1 : 0
    }
    return keys[side] === lastFight.rival.key ? 1 : 0
  }

  const driver = createPlaybackDriver({
    onStep: (step, instant) => {
      io.onStep(step, instant)
      io.hud.update(step)
      if (
        !instant &&
        !lastTelemetry &&
        step.damage !== undefined &&
        step.damage > 0 &&
        lastFight
      ) {
        const ownedHp = step.hpAfter[lastFight.owned.key]
        const rivalHp = step.hpAfter[lastFight.rival.key]
        let targetHudSide: 0 | 1
        if (
          ownedHp !== undefined &&
          ownedHp < (lastHp[lastFight.owned.key] ?? ownedHp)
        ) {
          targetHudSide = 0
        } else if (
          rivalHp !== undefined &&
          rivalHp < (lastHp[lastFight.rival.key] ?? rivalHp)
        ) {
          targetHudSide = 1
        } else {
          targetHudSide =
            (step.actorKey ?? step.actor) === lastFight.owned.key ? 1 : 0
        }
        io.hud.showTelemetryPopup?.({
          side: targetHudSide,
          anchor: projectWorldAnchor({ side: targetHudSide }),
          damage: step.damage,
        })
      }
      if (lastFight) {
        const ownedHp = step.hpAfter[lastFight.owned.key]
        const rivalHp = step.hpAfter[lastFight.rival.key]
        if (ownedHp !== undefined) lastHp[lastFight.owned.key] = ownedHp
        if (rivalHp !== undefined) lastHp[lastFight.rival.key] = rivalHp
      }
    },
    onLine: io.onLine,
    onFrame: (stream, step) => {
      io.hud.updateRange(streamGapMm(stream, step))
      const elements: readonly [string, string] = [
        lastFight?.owned.element ?? "fire",
        lastFight?.rival.element ?? "fire",
      ]
      for (const side of [0, 1] as const) {
        const sf = readFrame(stream, step, side, streamFrames[side])
        const hudSide = hudSideFor(stream.keys, side)
        const cutIn = detectSpecialCutIn({
          side: hudSide,
          phase: sf.phase,
          prevPhase: prevPhases[side],
          moveIdx: sf.moveIdx ?? 0,
          casterElement: elements[hudSide],
        })
        prevPhases[side] = sf.phase
        if (cutIn) {
          const anchor = projectWorldAnchor({
            world: { x: simX(sf.x), y: 1.35, z: simZ(sf.z) },
            side: hudSide,
            project: io.projectWorld,
            yOffsetPct: -8,
          })
          io.hud.showCutIn?.(cutIn, anchor)
        }
      }
      if (lastTelemetry) {
        const f0 = readTelemetryFrame(
          lastTelemetry,
          step,
          0,
          telemetryFrames[0],
        )
        const f1 = readTelemetryFrame(
          lastTelemetry,
          step,
          1,
          telemetryFrames[1],
        )
        const side0IsRival = hudSideFor(lastTelemetry.keys, 0) === 1
        io.hud.updateMeters?.(side0IsRival ? f1 : f0, side0IsRival ? f0 : f1)
        if (step > lastTelemetryStep) {
          const hits = hitsInRange(lastTelemetry, lastTelemetryStep + 1, step)
          for (const hit of hits) {
            const targetStreamSide =
              stream.keys[0] === lastTelemetry.keys[hit.targetSide] ? 0 : 1
            const targetHudSide = hudSideFor(lastTelemetry.keys, hit.targetSide)
            const tf = streamFrames[targetStreamSide]
            const anchor = projectWorldAnchor({
              world: { x: simX(tf.x), y: 0.9, z: simZ(tf.z) },
              side: targetHudSide,
              project: io.projectWorld,
            })
            io.hud.showTelemetryPopup?.({
              side: targetHudSide,
              anchor,
              damage: hit.damage,
              effectiveness: hit.effectiveness,
              rearCounter: hit.rearCounter,
              poiseBreak: hit.poiseBreak,
              label: hit.label,
            })
          }
        }
      }
      lastTelemetryStep = step
      io.onFrame?.(stream, step)
    },
    onReplayStart: (run) => {
      resetTelemetryTracking(lastFight)
      io.hud.clearTelemetry?.()
      io.onReplayStart?.(run)
    },
    onFinish: ({ verdict, replayed, instant }) => {
      // Verdict as a broadcast stamp over the full-bleed arena; the
      // subline carries the ending reason. The speed pill belongs to a
      // live run only.
      io.hud.stamp(
        io.stampTitle(verdict, lastFight as PlaybackFight),
        reasonLine(verdict),
      )
      io.speedButton.style.display = "none"
      io.onFinish({ verdict, replayed, instant })
    },
    onPace: io.onPace,
    motionPref: io.motionPref,
  })

  io.speedButton.addEventListener("click", () => {
    renderSpeedButton(io.speedButton, driver.speedToggle())
  })

  return {
    driver,
    hold,
    begin(fight, verdict, casting) {
      lastFight = fight
      lastTelemetry = telemetryOf(verdict) ?? null
      resetTelemetryTracking(fight)
      io.hud.show(fight)
      io.onFightStart(casting)
      const path = driver.start(fight, verdict)
      if (path === "paced") {
        renderSpeedButton(io.speedButton, "paced")
        io.speedButton.style.display = ""
      }
      return path
    },
    stop: () => {
      driver.stop()
      hold.cancel()
    },
    setPaused: (paused) => {
      driver.setPaused(paused)
    },
    replay: () => {
      driver.replay()
    },
    hideHud: () => {
      io.hud.hide()
    },
  }
}
