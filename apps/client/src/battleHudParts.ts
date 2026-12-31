/**
 * Battle HUD pure model + small DOM seam (split from battleHud.ts to keep
 * both modules under the 16 KB client cap). The helpers stay re-exported
 * from battleHud.ts; this module is imported only by its DOM driver.
 */
import {
  DOCTRINE_LABELS,
  type DoctrineId,
  type FightStream,
  type PlaybackStep,
  RULE_LABELS,
  type RuleId,
  STREAM_FIELD,
  STREAM_FIELDS,
  type TelemetryFrame,
} from "@apex/sim"

/** The rangefinder's two states: bodies touching, or holding at range. */
export type RangeState = "close" | "hold"

/**
 * Range after a step: only an approach closes the distance; every other kind
 * keeps the state, so the transition is monotonic hold→close. Used only on
 * the legacy paced path; dense playback reads the live stream distance.
 */
export function rangeAfterStep(
  kind: PlaybackStep["kind"],
  prev: RangeState,
): RangeState {
  return kind === "approach" ? "close" : prev
}

/** Center-to-center gap in sim mm at or below which fighters read "In close". */
export const CLOSE_RANGE_MM = 1200

/** Live horizontal separation of the two fighters in `stream` at `step` (mm). */
export function streamGapMm(stream: FightStream, step: number): number {
  const at = Math.max(0, Math.min(stream.steps - 1, Math.trunc(step)))
  const a = at * 2 * STREAM_FIELDS
  const b = a + STREAM_FIELDS
  const dx =
    (stream.data[a + STREAM_FIELD.x] as number) -
    (stream.data[b + STREAM_FIELD.x] as number)
  const dz =
    (stream.data[a + STREAM_FIELD.z] as number) -
    (stream.data[b + STREAM_FIELD.z] as number)
  return Math.hypot(dx, dz)
}

/** Bidirectional range from the live stream's center gap (FR-5). */
export function rangeFromGapMm(gapMm: number): RangeState {
  return gapMm <= CLOSE_RANGE_MM ? "close" : "hold"
}

/**
 * How long (in 20 ms sim steps) a landed callout outranks the 120 ms
 * `"closes the gap."` / `"holds."` movement filler from the continuous report.
 */
export const CALLOUT_HOLD_STEPS = 60

/** One decision tick's movement chatter, never a blow or a verdict. */
export function isMovementFiller(line: string): boolean {
  return line.endsWith(" closes the gap.") || line.endsWith(" holds.")
}

/**
 * Whether `line` may replace the announcer's current callout at `stepTick`.
 * Movement filler cannot clobber a real callout within `CALLOUT_HOLD_STEPS`.
 */
export function shouldAnnounceLine(
  line: string,
  stepTick: number,
  lastCalloutTick: number,
): boolean {
  return (
    !isMovementFiller(line) || stepTick - lastCalloutTick >= CALLOUT_HOLD_STEPS
  )
}

/** HP bar fill 0..1; floored at 0 (overkill) and safe against a max of 0. */
export function hpFraction(hp: number, max: number): number {
  if (max <= 0) return 0
  return Math.min(1, Math.max(0, hp / max))
}

/** Meter fill 0..1; safe against max <= 0, NaN, and negative values. */
export function meterFraction(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0
  return Math.min(1, Math.max(0, value / max))
}

/** Normalized poise and stamina micro-bar state for one fighter frame. */
export interface SubBarState {
  readonly poisePct: number
  readonly staminaPct: number
  readonly broken: boolean
}

/** Derive poise/stamina bar fractions and broken state from a telemetry frame. */
export function subBarState(frame: TelemetryFrame): SubBarState {
  return {
    poisePct: meterFraction(frame.poise, frame.poiseMax),
    staminaPct: meterFraction(frame.stamina, frame.staminaMax),
    broken: Number.isFinite(frame.poiseBreakMs) && frame.poiseBreakMs > 0,
  }
}

/** Damage at or above this mark kicks the whole placard, not just the plate. */
const KICK_DAMAGE = 15

/**
 * Hit reaction for one step's damage: the victim's plate always jolts on a
 * landed hit, and heavy hits kick the entire placard for extra weight.
 */
export function hitReaction(damage: number | undefined): {
  jolt: boolean
  kick: boolean
} {
  if (damage === undefined || damage <= 0) return { jolt: false, kick: false }
  return { jolt: true, kick: damage >= KICK_DAMAGE }
}

/** How many rangefinder pips light up per state (broadcast field position). */
export function chevronsFor(range: RangeState): number {
  return range === "close" ? 3 : 1
}

export const RANGE_LABELS: Record<RangeState, string> = {
  hold: "At range",
  close: "In close",
}

/** Below this fill fraction the bar reads danger. */
export const LOW_HP_FRACTION = 0.25

export interface BattleHudFighter {
  /** Display name for the bar label. */
  name: string
  /** Stable hpAfter key (BattleSide.id); names collide in mirror matches. */
  key: string
  element: string
  maxHp: number
  /** The plan this side fights under (FR-16); named on its plate. */
  doctrine?: DoctrineId
  /** The note laid over that plan (FR-13, FR-16); named after it. */
  rule?: RuleId
}

/** The plate label: name, then doctrine, then rule when known (FR-16). */
export function plateName(f: BattleHudFighter): string {
  const plan = f.doctrine ? ` · ${DOCTRINE_LABELS[f.doctrine]}` : ""
  const note = f.rule ? ` · ${RULE_LABELS[f.rule]}` : ""
  return `${f.name}${plan}${note}`
}

/** The context line above the fighter plates (cup round / spar). */
export function buildBattleContext(): HTMLElement {
  const context = document.createElement("div")
  context.className = "battle-hud-context"
  return context
}
