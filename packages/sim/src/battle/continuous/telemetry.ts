/**
 * Companion battle telemetry sidecar (FR-1, FR-2, NFR-1).
 *
 * Records per-step poise, stamina, and break windows in a compact `Int16Array`
 * interleaved `[step][side][field]`, plus read-only hit classification records
 * (effectiveness tier, rear-angle counter, guard-break transition, move label).
 *
 * Mirrors `stream.ts`'s `WeakMap<BattleResult, ...>` pattern so `FightStream`
 * stays strictly at 9 fields, `BattleResult` stays untouched for saves and
 * goldens, and replay hashes remain bit-for-bit identical.
 */

import { getMove } from "../moves"
import type { BattleResult } from "../resolver"
import { type HitPosition, type StrikeStats, typeAgainst } from "./damage"
import type { ShotReport } from "./projectile"
import type { StrikeReport } from "./strike"
import { type FightState, STEP_MS } from "./types"

/** How many numbers each side contributes to one telemetry step. */
export const TELEMETRY_FIELDS = 5

/** Field order inside a side's telemetry record. */
export const TELEMETRY_FIELD = Object.freeze({
  poise: 0,
  poiseMax: 1,
  poiseBreakMs: 2,
  stamina: 3,
  staminaMax: 4,
} as const)

/** Matchup tier derived from `typeAgainst(attackerStats, targetStats)`. */
export type EffectivenessTier = "super" | "neutral" | "resist"

/** One side's readable poise/stamina state at one step. */
export interface TelemetryFrame {
  poise: number
  poiseMax: number
  poiseBreakMs: number
  stamina: number
  staminaMax: number
}

/** Read-only classification record for one landed melee strike or shot. */
export interface TelemetryHit {
  /** 1-based step index matching `state.step` when the blow landed. */
  readonly step: number
  readonly attackerSide: 0 | 1
  readonly targetSide: 0 | 1
  readonly moveId: string
  readonly label: string
  readonly damage: number
  readonly poiseDamage: number
  readonly effectiveness: EffectivenessTier
  readonly position: HitPosition
  readonly counter: boolean
  readonly rearCounter: boolean
  /** True only on the blow that transitioned victim `poiseBreakMs` 0 -> >0. */
  readonly poiseBreak: boolean
  readonly kind: "strike" | "shot"
}

/** A resolved fight's companion telemetry sidecar. */
export interface FightTelemetry {
  /** Recorded steps, including the opening state at index 0. */
  readonly steps: number
  /** Milliseconds of fight time per step. */
  readonly stepMs: number
  /** Both sides' stable keys, in fight order. */
  readonly keys: readonly [string, string]
  /** Interleaved `[step][side][field]`, `TELEMETRY_FIELDS` per side. */
  readonly data: Int16Array
  /** Chronological landed-hit classification records. */
  readonly hits: readonly TelemetryHit[]
}

/** Collects per-step poise/stamina frames and hit metadata during a fight. */
export interface TelemetryRecorder {
  push(
    state: FightState,
    before: FightState,
    strikes: readonly StrikeReport[],
    shots: readonly ShotReport[],
  ): void
  finish(): FightTelemetry
}

function clampInt16(value: number): number {
  const rounded = Math.round(value)
  if (rounded < -32768) return -32768
  if (rounded > 32767) return 32767
  return rounded
}

function effectivenessTier(
  attacker: StrikeStats,
  target: StrikeStats,
): EffectivenessTier {
  const factor = typeAgainst(attacker, target)
  if (factor.num > factor.den) return "super"
  if (factor.num < factor.den) return "resist"
  return "neutral"
}

function writeFrame(
  data: Int16Array,
  stepIndex: number,
  state: FightState,
): void {
  for (const side of [0, 1] as const) {
    const fighter = state.fighters[side]
    const base = (stepIndex * 2 + side) * TELEMETRY_FIELDS
    data[base + TELEMETRY_FIELD.poise] = clampInt16(fighter.poise)
    data[base + TELEMETRY_FIELD.poiseMax] = clampInt16(fighter.poiseMax)
    data[base + TELEMETRY_FIELD.poiseBreakMs] = clampInt16(fighter.poiseBreakMs)
    data[base + TELEMETRY_FIELD.stamina] = clampInt16(fighter.stamina)
    data[base + TELEMETRY_FIELD.staminaMax] = clampInt16(fighter.staminaMax)
  }
}

/**
 * A telemetry recorder sized for one fight. `capacity` is the max step count
 * plus the opening frame (`FIGHT_CAP_STEPS + 1`). Pass `first` to record the
 * opening state at index 0 immediately.
 */
export function createTelemetryRecorder(
  keys: readonly [string, string],
  capacity: number,
  stats: readonly [StrikeStats, StrikeStats],
  first?: FightState,
): TelemetryRecorder {
  const data = new Int16Array(capacity * 2 * TELEMETRY_FIELDS)
  const hits: TelemetryHit[] = []
  const effectiveness: readonly [EffectivenessTier, EffectivenessTier] = [
    effectivenessTier(stats[0], stats[1]),
    effectivenessTier(stats[1], stats[0]),
  ]
  const sideOf = (key: string): 0 | 1 => (keys[0] === key ? 0 : 1)
  let steps = 0

  if (first) {
    writeFrame(data, 0, first)
    steps = 1
  }

  return {
    push(state, before, strikes, shots) {
      if (steps >= capacity) return
      writeFrame(data, steps, state)
      steps++

      if (strikes.length === 0 && shots.length === 0) return

      const brokeThisStep: [boolean, boolean] = [
        before.fighters[0].poiseBreakMs === 0 &&
          state.fighters[0].poiseBreakMs > 0,
        before.fighters[1].poiseBreakMs === 0 &&
          state.fighters[1].poiseBreakMs > 0,
      ]
      const brokeMarked: [boolean, boolean] = [false, false]
      const remainingPoise: [number, number] = [
        before.fighters[0].poise,
        before.fighters[1].poise,
      ]

      const recordHit = (
        attackerKey: string,
        targetKey: string,
        moveId: string,
        damage: number,
        poiseDamage: number,
        position: HitPosition,
        counter: boolean,
        kind: "strike" | "shot",
      ): void => {
        const attackerSide = sideOf(attackerKey)
        const targetSide = sideOf(targetKey)
        let poiseBreak = false
        if (brokeThisStep[targetSide] && !brokeMarked[targetSide]) {
          remainingPoise[targetSide] -= poiseDamage
          if (remainingPoise[targetSide] <= 0) {
            poiseBreak = true
            brokeMarked[targetSide] = true
          }
        }
        hits.push({
          step: state.step,
          attackerSide,
          targetSide,
          moveId,
          label: getMove(moveId)?.displayName ?? moveId,
          damage,
          poiseDamage,
          effectiveness: effectiveness[attackerSide],
          position,
          counter,
          rearCounter: position === "rear" && counter,
          poiseBreak,
          kind,
        })
      }

      for (const strike of strikes) {
        recordHit(
          strike.attackerKey,
          strike.targetKey,
          strike.moveId,
          strike.damage,
          strike.poiseDamage,
          strike.position,
          strike.counter,
          "strike",
        )
      }
      for (const shot of shots) {
        if (shot.outcome !== "hit") continue
        recordHit(
          shot.ownerKey,
          shot.targetKey,
          shot.moveId,
          shot.damage,
          shot.poiseDamage,
          shot.position,
          shot.counter,
          "shot",
        )
      }
    },
    finish() {
      return { steps, stepMs: STEP_MS, keys, data, hits }
    },
  }
}

/**
 * One side's poise/stamina frame at `step`, written into `out` so playback
 * allocates nothing per frame. `step` is clamped to the recorded range.
 */
export function readTelemetryFrame(
  telemetry: FightTelemetry,
  step: number,
  side: 0 | 1,
  out: TelemetryFrame,
): TelemetryFrame {
  const maxStep = Math.max(0, telemetry.steps - 1)
  const at = Math.max(0, Math.min(maxStep, Math.trunc(step)))
  const base = (at * 2 + side) * TELEMETRY_FIELDS
  const data = telemetry.data
  out.poise = data[base + TELEMETRY_FIELD.poise] as number
  out.poiseMax = data[base + TELEMETRY_FIELD.poiseMax] as number
  out.poiseBreakMs = data[base + TELEMETRY_FIELD.poiseBreakMs] as number
  out.stamina = data[base + TELEMETRY_FIELD.stamina] as number
  out.staminaMax = data[base + TELEMETRY_FIELD.staminaMax] as number
  return out
}

/** All recorded hits with `fromStep <= hit.step <= toStep` (inclusive). */
export function hitsInRange(
  telemetry: FightTelemetry,
  fromStep: number,
  toStep: number,
): TelemetryHit[] {
  if (fromStep > toStep) return []
  const result: TelemetryHit[] = []
  for (const hit of telemetry.hits) {
    if (hit.step < fromStep) continue
    if (hit.step > toStep) break
    result.push(hit)
  }
  return result
}

const sidecars = new WeakMap<BattleResult, FightTelemetry>()

/** Attach a fight's telemetry sidecar to its result, and return the result. */
export function rememberTelemetry<T extends BattleResult>(
  result: T,
  telemetry: FightTelemetry,
): T {
  sidecars.set(result, telemetry)
  return result
}

/**
 * The telemetry sidecar for a result resolved in this session, or `undefined`
 * for restored/legacy verdicts with no attached telemetry.
 */
export function telemetryOf(
  result: Readonly<BattleResult>,
): FightTelemetry | undefined {
  return sidecars.get(result as BattleResult)
}
