/**
 * Deterministic micro-variation and voice-cap gating for procedural Web Audio
 * cues. Zero `Math.random` usage: repeated combat hits vary cleanly across a
 * bounded round-robin table while staying reproducible under tests.
 */

const DEFAULT_MAX_DETUNE_CENTS = 55
const DEFAULT_GAIN_FLOOR = 0.86
const DEFAULT_STEPS = 8
const DEFAULT_SEED = 0x51a7c0de
const DEFAULT_MAX_VOICES = 12
const DEFAULT_MIN_GAP_SEC = 0.025

/** One bounded pitch-and-gain variation sample for a cue trigger. */
export interface CueVariation {
  /** Pitch offset in cents (100 cents = 1 semitone). */
  readonly detuneCents: number
  /** Equivalent playback-rate multiplier (`2 ** (detuneCents / 1200)`). */
  readonly rate: number
  /** Gain multiplier within `[gainFloor, 1]`. */
  readonly gainScale: number
}

/** Configuration for {@link MicroVariator}. */
export interface MicroVariatorOptions {
  /** Symmetric detune bound in cents (`>= 0`). Default `55`. */
  readonly maxDetuneCents?: number
  /** Minimum gain multiplier in `[0, 1]`. Default `0.86`. */
  readonly gainFloor?: number
  /** Seed for the deterministic round-robin table. */
  readonly seed?: number
  /** Number of steps in the repeating cycle (minimum `2`). Default `8`. */
  readonly steps?: number
}

/** Configuration for {@link VoiceGate}. */
export interface VoiceGateOptions {
  /** Maximum concurrent active voices. Default `12`. */
  readonly maxVoices?: number
  /** Minimum seconds between triggers of the same key. Default `0.025`. */
  readonly minGapSec?: number
}

/** Deterministic mulberry32 PRNG returning values in `[0, 1)`. */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clampNonNegative(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback
  return Math.max(0, value)
}

function clampUnit(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback
  return Math.min(1, Math.max(0, value))
}

function buildTable(
  maxDetuneCents: number,
  gainFloor: number,
  seed: number,
  steps: number,
): readonly CueVariation[] {
  if (maxDetuneCents === 0 && gainFloor === 1) {
    return [{ detuneCents: 0, rate: 1, gainScale: 1 }]
  }
  const rng = createSeededRng(seed)
  const rawCount = Math.max(2, Math.floor(steps))
  // Keep cycle length even so sign/half alternation also holds on wrap-around.
  const count = rawCount % 2 === 0 ? rawCount : rawCount + 1
  const gainSpan = 1 - gainFloor
  const entries: CueVariation[] = []
  for (let i = 0; i < count; i += 1) {
    const isHigh = i % 2 === 1
    const sign = isHigh ? 1 : -1
    const magnitude = 0.25 + rng() * 0.75
    const detuneCents =
      maxDetuneCents === 0 ? 0 : sign * magnitude * maxDetuneCents
    const gainFrac = isHigh ? 0.55 + rng() * 0.45 : rng() * 0.45
    const gainScale = gainSpan === 0 ? 1 : gainFloor + gainFrac * gainSpan
    entries.push({
      detuneCents,
      rate: 2 ** (detuneCents / 1200),
      gainScale,
    })
  }
  return entries
}

/**
 * Deterministic round-robin pitch/gain micro-variator. Adjacent calls are
 * guaranteed to differ whenever `maxDetuneCents > 0` or `gainFloor < 1`,
 * including across cycle wrap-around.
 */
export class MicroVariator {
  private readonly table: readonly CueVariation[]
  private cursor = 0

  constructor(options: MicroVariatorOptions = {}) {
    const maxDetuneCents = clampNonNegative(
      options.maxDetuneCents,
      DEFAULT_MAX_DETUNE_CENTS,
    )
    const gainFloor = clampUnit(options.gainFloor, DEFAULT_GAIN_FLOOR)
    const seed =
      options.seed !== undefined && Number.isFinite(options.seed)
        ? Math.floor(options.seed)
        : DEFAULT_SEED
    const steps =
      options.steps !== undefined && Number.isFinite(options.steps)
        ? options.steps
        : DEFAULT_STEPS
    this.table = buildTable(maxDetuneCents, gainFloor, seed, steps)
  }

  /** Return the next bounded variation and advance the cursor. */
  next(): CueVariation {
    const entry = this.table[this.cursor] ?? {
      detuneCents: 0,
      rate: 1,
      gainScale: 1,
    }
    this.cursor = (this.cursor + 1) % this.table.length
    return entry
  }

  /** Reset the round-robin cursor back to step 0. */
  reset(): void {
    this.cursor = 0
  }
}

/**
 * Bounded concurrent voice cap and per-key cooldown gate to prevent audio
 * flooding during `2x`/`4x` fast-forward playback.
 */
export class VoiceGate {
  private readonly maxVoices: number
  private readonly minGapSec: number
  private activeEnds: number[] = []
  private readonly lastByKey = new Map<string, number>()

  constructor(options: VoiceGateOptions = {}) {
    const maxRaw =
      options.maxVoices !== undefined && Number.isFinite(options.maxVoices)
        ? Math.floor(options.maxVoices)
        : DEFAULT_MAX_VOICES
    this.maxVoices = Math.max(0, maxRaw)
    this.minGapSec = clampNonNegative(options.minGapSec, DEFAULT_MIN_GAP_SEC)
  }

  /** Attempt to reserve a voice slot for `key` starting at `nowSec`. */
  tryAcquire(key: string, nowSec: number, durationSec: number): boolean {
    if (!Number.isFinite(nowSec) || !Number.isFinite(durationSec)) return false
    if (durationSec < 0 || this.maxVoices <= 0) return false
    this.prune(nowSec)
    const last = this.lastByKey.get(key)
    if (
      last !== undefined &&
      nowSec >= last &&
      nowSec - last < this.minGapSec - 1e-9
    ) {
      return false
    }
    if (this.activeEnds.length >= this.maxVoices) return false
    this.activeEnds.push(nowSec + durationSec)
    this.lastByKey.set(key, nowSec)
    return true
  }

  /** Number of active voices whose end time is strictly after `nowSec`. */
  activeCount(nowSec: number): number {
    if (!Number.isFinite(nowSec)) return this.activeEnds.length
    this.prune(nowSec)
    return this.activeEnds.length
  }

  /** Clear all tracked active voices and per-key cooldowns. */
  reset(): void {
    this.activeEnds = []
    this.lastByKey.clear()
  }

  private prune(nowSec: number): void {
    if (this.activeEnds.length === 0) return
    this.activeEnds = this.activeEnds.filter((endSec) => endSec > nowSec)
  }
}
