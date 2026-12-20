/**
 * Battle HUD pure model + small DOM seam (split from battleHud.ts to keep
 * both modules under the 12 KB client cap). The helpers stay re-exported
 * from battleHud.ts; this module is imported only by its DOM driver.
 */
import {
  DOCTRINE_LABELS,
  type DoctrineId,
  type PlaybackStep,
  RULE_LABELS,
  type RuleId,
} from "@apex/sim"

/** The rangefinder's two states: bodies touching, or holding at range. */
export type RangeState = "close" | "hold"

/**
 * Range after a step: only an approach closes the distance; every other kind
 * keeps the state, so the transition is monotonic hold→close.
 */
export function rangeAfterStep(
  kind: PlaybackStep["kind"],
  prev: RangeState,
): RangeState {
  return kind === "approach" ? "close" : prev
}

/** HP bar fill 0..1; floored at 0 (overkill) and safe against a max of 0. */
export function hpFraction(hp: number, max: number): number {
  if (max <= 0) return 0
  return Math.min(1, Math.max(0, hp / max))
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
  context.setAttribute("aria-hidden", "true")
  return context
}
