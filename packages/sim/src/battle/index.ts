/**
 * Battle barrel: the resolver, clock, policy, and exhibition helper for
 * one 1v1 exhibition. All of it is pure and deterministic — none of this
 * reads GameState, the save, or the DOM.
 */

export {
  ELEMENT_HUE,
  incomingTypeFactor,
  type TypeFactor,
  typeFactor,
} from "./chart"
export {
  BASIC,
  type BattleEvent,
  type BattleEventKind,
  type BattleFighter,
  CLOSE,
  type Clock,
  type ClockFighter,
  createClock,
  createClockFighter,
  createTieOrder,
  HOLD,
  type PlanFn,
  type PlannedAction,
  type Range,
  type TickOutcome,
} from "./clock"
export {
  bandFor,
  DOCTRINE_IDS,
  DOCTRINE_LABELS,
  DOCTRINES,
  type Doctrine,
  type DoctrineId,
  doctrineForTactic,
  profileForDoctrine,
  type RangeBand,
  tacticForDoctrine,
} from "./continuous/controller"
export {
  KEEP_BACK_FLOOR_PERCENT,
  RULE_IDS,
  RULE_LABELS,
  RULES,
  type RuleDef,
  type RuleId,
} from "./continuous/controller-rule"
export { startingHp } from "./continuous/hp"
export {
  ARENA_BOUNDS,
  downEnding,
  type Ending,
  engagementFor,
  FIGHT_CAP_MS,
  FIGHT_CAP_STEPS,
  OPENING_GAP_MM,
  pointsWinner,
  resolveContinuous,
} from "./continuous/resolve"
export {
  DODGE_PHASET_BIT,
  type FightStream,
  MOVE_INDEX_SHIFT,
  PHASE_MASK,
  readFrame,
  rememberStream,
  STREAM_FIELD,
  STREAM_FIELDS,
  STREAM_MOVE_IDS,
  STREAM_PHASE,
  type StreamFrame,
  type StreamPhase,
  stepIndexAt,
  streamOf,
} from "./continuous/stream"
export {
  type EffectivenessTier,
  type FightTelemetry,
  hitsInRange,
  readTelemetryFrame,
  rememberTelemetry,
  TELEMETRY_FIELD,
  TELEMETRY_FIELDS,
  type TelemetryFrame,
  type TelemetryHit,
  telemetryOf,
} from "./continuous/telemetry"
export { strikeDamage } from "./damage"
export { makeExhibition, type SparSetup } from "./exhibition"
export { getFrameData } from "./frames"
export { BASIC_MOVE, getMove, type MoveDef } from "./moves"
export {
  buildPlaybackScript,
  PLAYBACK_BEATS,
  PLAYBACK_PHASES,
  type PlaybackPhases,
  type PlaybackStep,
  type PlaybackStepKind,
  type ReactionKind,
} from "./playback"
export { chooseAction, type Tactic } from "./policy"
export {
  type BattleReason,
  type BattleResult,
  type BattleSide,
  resolveBattle,
} from "./resolver"
