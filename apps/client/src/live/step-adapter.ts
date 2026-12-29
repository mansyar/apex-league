/**
 * Pure stream-to-step adapter for Live PvP (FR-1, AC-1).
 *
 * The server streams dense 1-step `FightStream` snapshots over the live socket
 * without a `PlaybackStep` event log. This module diffs consecutive snapshots
 * using `@apex/sim`'s `readFrame`, `STREAM_MOVE_IDS`, and `STREAM_PHASE` to
 * synthesize the `PlaybackStep` beats that drive `BattleHud`, elemental
 * `projectile`/`impact` FX, KO pulses, and audio cues.
 *
 * Zero DOM, zero I/O, zero timers, and mirror-safe `trainerId` keys throughout.
 */

import {
  type FightStream,
  getMove,
  type LiveFighterCast,
  PLAYBACK_BEATS,
  PLAYBACK_PHASES,
  type PlaybackStep,
  type ReactionKind,
  readFrame,
  STREAM_FIELDS,
  STREAM_MOVE_IDS,
  STREAM_PHASE,
  type StreamFrame,
} from "@apex/sim"
import type { LiveVerdict } from "./protocol"

/** Minimal fighter casting metadata needed to label synthesized beats. */
export type LiveAdapterFighter = Pick<
  LiveFighterCast,
  "trainerId" | "name" | "element"
>

/** Result of feeding one accepted snapshot into the adapter. */
export interface LiveAdapterSnapshot {
  /** Per-side opening max HP captured on the first valid snapshot. */
  readonly maxHp: readonly [number, number]
  /** True only on the snapshot that first established opening max HP. */
  readonly opened: boolean
  /** Synthesized playback beats in deterministic order. */
  readonly steps: readonly PlaybackStep[]
}

export interface LiveStepAdapter {
  /** Current opening max HP once captured, or null before the first valid frame. */
  maxHp(): readonly [number, number] | null
  /** Diff one authoritative snapshot against the previous accepted step. */
  push(stream: FightStream, step: number): LiveAdapterSnapshot | null
  /** Synthesize terminal verdict steps (`down` with `ko: true`, or `judge`). */
  finish(verdict: LiveVerdict): readonly PlaybackStep[]
  /** Reset all state between bouts. */
  reset(): void
}

interface ResolvedMove {
  readonly moveId?: string
  readonly element?: string
  readonly melee: boolean
  readonly label?: string
}

const HEAVY_DAMAGE = 15

function blankFrame(): StreamFrame {
  return {
    x: 0,
    z: 0,
    facingX: 0,
    facingZ: 0,
    phase: STREAM_PHASE.none,
    phaseT: 0,
    hp: 0,
    hitstunMs: 0,
    pinned: false,
    dodgeBurst: false,
    moveIdx: 0,
  }
}

function resolveMove(
  moveIdx: number | undefined,
  attackerElement: string,
): ResolvedMove {
  const idx = moveIdx ?? 0
  const rawId = idx > 0 ? STREAM_MOVE_IDS[idx - 1] : undefined
  const def = rawId ? getMove(rawId) : undefined
  if (!def) {
    return {
      element: attackerElement,
      melee: false,
    }
  }
  return {
    moveId: def.id,
    element: def.melee ? undefined : (def.element ?? attackerElement),
    melee: def.melee,
    label: def.displayName,
  }
}

function isAttackWindow(phase: StreamFrame["phase"]): boolean {
  return phase === STREAM_PHASE.startup || phase === STREAM_PHASE.active
}

function makeHpMap(
  fighters: readonly [LiveAdapterFighter, LiveAdapterFighter],
  hp0: number,
  hp1: number,
): Readonly<Record<string, number>> {
  return {
    [fighters[0].trainerId]: hp0,
    [fighters[1].trainerId]: hp1,
  }
}

function reactionForDamage(damage: number, nextHp: number): ReactionKind {
  if (nextHp <= 0) return "down"
  return damage >= HEAVY_DAMAGE ? "stagger" : "glance"
}

export function createLiveStepAdapter(
  fighters: readonly [LiveAdapterFighter, LiveAdapterFighter],
): LiveStepAdapter {
  const frames: [StreamFrame, StreamFrame] = [blankFrame(), blankFrame()]
  let maxHpState: [number, number] | null = null
  let lastTick = -1
  let lastHp: [number, number] = [0, 0]
  let attackLaunched: [boolean, boolean] = [false, false]
  let launchedMoveIdx: [number, number] = [-1, -1]
  let lastMove: [ResolvedMove | null, ResolvedMove | null] = [null, null]

  return {
    maxHp() {
      return maxHpState ? [maxHpState[0], maxHpState[1]] : null
    },

    push(stream, step) {
      if (!Number.isFinite(step) || step < 0) return null
      if (stream.steps <= 0 || stream.data.length < 2 * STREAM_FIELDS) {
        return null
      }
      const tick = Math.trunc(step)
      if (lastTick >= 0 && tick <= lastTick) return null

      const f0 = readFrame(stream, tick, 0, frames[0])
      const f1 = readFrame(stream, tick, 1, frames[1])
      if (!Number.isFinite(f0.hp) || !Number.isFinite(f1.hp)) return null

      let opened = false
      if (maxHpState === null) {
        if (f0.hp <= 0 || f1.hp <= 0) return null
        maxHpState = [f0.hp, f1.hp]
        lastHp = [f0.hp, f1.hp]
        opened = true
      }

      lastTick = tick
      const nextHps: [number, number] = [Math.max(0, f0.hp), Math.max(0, f1.hp)]
      const steps: PlaybackStep[] = []
      const snapshotHp = makeHpMap(fighters, lastHp[0], lastHp[1])

      // 1. Detect attack launches (`startup`/`active` transitions), deduped per
      //    attack window so repeated 20 Hz frames in the same swing fire once.
      for (const side of [0, 1] as const) {
        const frame = side === 0 ? f0 : f1
        const foe = side === 0 ? 1 : 0
        const attacker = fighters[side]
        const target = fighters[foe]
        const moveIdx = frame.moveIdx ?? 0

        if (!isAttackWindow(frame.phase)) {
          attackLaunched[side] = false
          launchedMoveIdx[side] = -1
          continue
        }

        const isNewWindow =
          !attackLaunched[side] ||
          (moveIdx > 0 && moveIdx !== launchedMoveIdx[side])
        if (!isNewWindow) continue

        attackLaunched[side] = true
        launchedMoveIdx[side] = moveIdx
        const resolved = resolveMove(moveIdx, attacker.element)
        // Single-slot attribution trade-off: snapshots carry no projectile
        // track, so if an attacker opens a melee swing before an in-flight
        // ranged projectile's HP drop lands, the later move overwrites this
        // slot and claims that damage beat.
        lastMove[side] = resolved

        if (resolved.melee) continue
        steps.push({
          tick,
          kind: "projectile",
          actor: attacker.name,
          actorKey: attacker.trainerId,
          target: target.name,
          moveId: resolved.moveId,
          element: resolved.element,
          hpAfter: snapshotHp,
          line: resolved.label
            ? `${attacker.name} fires ${resolved.label}.`
            : `${attacker.name} launches an attack.`,
          beats: PLAYBACK_BEATS.projectile,
          phases: PLAYBACK_PHASES.projectile,
        })
      }

      // 2. Diff HP drops progressively so each beat jolts one plate even when
      //    both fighters take damage on the same snapshot.
      const stepHp: [number, number] = [lastHp[0], lastHp[1]]
      for (const victimSide of [0, 1] as const) {
        const prevHp = lastHp[victimSide]
        const nextHp = nextHps[victimSide]
        if (prevHp <= 0 || nextHp >= prevHp) continue

        const attackerSide: 0 | 1 = victimSide === 0 ? 1 : 0
        const attacker = fighters[attackerSide]
        const victim = fighters[victimSide]
        const damage = prevHp - nextHp
        const move = lastMove[attackerSide]
        stepHp[victimSide] = nextHp
        const isMelee = move?.melee === true
        const kind = isMelee ? "melee" : "impact"
        const line = isMelee
          ? `${attacker.name} strikes ${victim.name} for ${damage}.`
          : move?.label
            ? `${attacker.name}'s ${move.label} hits ${victim.name} for ${damage}.`
            : `${attacker.name} hits ${victim.name} for ${damage}.`

        steps.push({
          tick,
          kind,
          actor: attacker.name,
          actorKey: attacker.trainerId,
          target: victim.name,
          moveId: move?.moveId,
          element: isMelee ? undefined : (move?.element ?? attacker.element),
          damage,
          hit: true,
          hpAfter: makeHpMap(fighters, stepHp[0], stepHp[1]),
          line,
          beats: PLAYBACK_BEATS[kind],
          phases: PLAYBACK_PHASES[kind],
          reaction: reactionForDamage(damage, nextHp),
        })
      }

      lastHp = [
        Math.min(lastHp[0], nextHps[0]),
        Math.min(lastHp[1], nextHps[1]),
      ]
      return {
        maxHp: [maxHpState[0], maxHpState[1]],
        opened,
        steps,
      }
    },

    finish(verdict) {
      const tick = Math.max(0, lastTick) + 1
      const winner = verdict.winnerSeat

      if (verdict.reason === "ko" && winner !== null) {
        const loser: 0 | 1 = winner === 0 ? 1 : 0
        const hp0 = loser === 0 ? 0 : lastHp[0]
        const hp1 = loser === 1 ? 0 : lastHp[1]
        return [
          {
            tick,
            kind: "down",
            actor: fighters[loser].name,
            actorKey: fighters[loser].trainerId,
            target: fighters[winner].name,
            hpAfter: makeHpMap(fighters, hp0, hp1),
            line: `${fighters[loser].name} is down.`,
            beats: PLAYBACK_BEATS.down,
            phases: PLAYBACK_PHASES.down,
            ko: true,
          },
        ]
      }

      const hpAfter = makeHpMap(fighters, lastHp[0], lastHp[1])
      if (verdict.reason === "forfeit") {
        if (winner !== null) {
          const loser: 0 | 1 = winner === 0 ? 1 : 0
          return [
            {
              tick,
              kind: "judge",
              actor: fighters[winner].name,
              actorKey: fighters[winner].trainerId,
              target: fighters[loser].name,
              hpAfter,
              line: `${fighters[loser].name} forfeited. ${fighters[winner].name} takes the bout.`,
              beats: PLAYBACK_BEATS.judge,
              phases: PLAYBACK_PHASES.judge,
            },
          ]
        }
        return [
          {
            tick,
            kind: "judge",
            actor: fighters[0].name,
            actorKey: fighters[0].trainerId,
            hpAfter,
            line: "Both trainers forfeited. Bout cancelled.",
            beats: PLAYBACK_BEATS.judge,
            phases: PLAYBACK_PHASES.judge,
          },
        ]
      }

      if (winner === null) {
        return [
          {
            tick,
            kind: "judge",
            actor: fighters[0].name,
            actorKey: fighters[0].trainerId,
            hpAfter,
            line: "The bout ends in a draw.",
            beats: PLAYBACK_BEATS.judge,
            phases: PLAYBACK_PHASES.judge,
          },
        ]
      }

      return [
        {
          tick,
          kind: "judge",
          actor: fighters[winner].name,
          actorKey: fighters[winner].trainerId,
          hpAfter,
          line: `Time's up. ${fighters[winner].name} takes the bout.`,
          beats: PLAYBACK_BEATS.judge,
          phases: PLAYBACK_PHASES.judge,
        },
      ]
    },

    reset() {
      maxHpState = null
      lastTick = -1
      lastHp = [0, 0]
      attackLaunched = [false, false]
      launchedMoveIdx = [-1, -1]
      lastMove = [null, null]
    },
  }
}
