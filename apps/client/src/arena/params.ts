/**
 * Arena palette, deterministic seeds, and geometry budget: the single
 * source for the broadcast set's colours, seeded variation, and mesh
 * complexity limits so later set pieces share one vocabulary.
 */

/** Formal-competition palette. Lighter cool slate floor, crisp cream paint,
 * mid-dark stands and readable cool-slate crowd silhouettes: bright enough to
 * read as a lit arena and to keep the seating tiers legible, but dark enough
 * that a fighter still separates cleanly from the set. */
export const ARENA_PALETTE = Object.freeze({
  floor: 0x626d7e,
  floorLine: 0xf2ead6,
  floorWear: 0x4b5668,
  trim: 0xd9b36c,
  stand: 0x6d7b96,
  standEmissive: 0x505f7c,
  crowd: 0x7f8dab,
  backdrop: 0x3b465e,
  backdropDeep: 0x2c364b,
  fascia: 0x2d384c,
  fasciaGlow: 0xf3dfb6,
  canopy: 0x252f43,
  truss: 0x5d6b82,
  fixture: 0xf6dfae,
  scoreboard: 0x1b2233,
  walkway: 0x3c485e,
} as const)

export type ArenaPaletteKey = keyof typeof ARENA_PALETTE

/** Read a palette stop by name. */
export function arenaPaletteColor(key: ArenaPaletteKey): number {
  return ARENA_PALETTE[key]
}

/**
 * Lighting rig targets (applied at blend = 1). Fill and rim rise most so
 * shadows open up without flattening the key's modelling; everything stays
 * cooler and more even than the ranch's golden hour. Retune them together
 * — they are one exposure.
 */
export const ARENA_RIG = Object.freeze({
  ambient: Object.freeze({ color: 0x8290a5, intensity: 1.25 }),
  hemi: Object.freeze({ sky: 0xdce6f4, ground: 0x4d5870, intensity: 1.8 }),
  key: Object.freeze({ color: 0xfbfeff, intensity: 3.1 }),
  rim: Object.freeze({ color: 0xcadcf2, intensity: 1.35 }),
} as const)

/** Base deterministic seed for arena layout (crowd, jitter, variation). */
export const ARENA_SEED = 9107

/**
 * Derive a deterministic 32-bit unsigned seed from the base seed and an
 * optional salt (string or number). FNV-1a over the canonical text — stable
 * across platforms and runs, never Math.random.
 */
export function arenaSeed(salt: string | number = 0): number {
  const text = `${ARENA_SEED}:${salt}`
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** Width of the painted boundary line, in world units. */
export const ARENA_BOUNDARY_WIDTH = 0.18

/**
 * Geometry budget for the procedural arena. Every set piece sizes its
 * segments/instances from here so the broadcast scene stays bounded as
 * later phases add detail.
 */
export const ARENA_GEOMETRY_BUDGET = Object.freeze({
  maxDrawCalls: 48,
  maxInstancedCrowd: 512,
  maxInstancedDraws: 6,
  maxCrowdTiers: 4,
  crowdPerTier: 80,
  crowdTierCount: 4,
  floorRadius: 10.4,
  floorSegments: 64,
  wallTubularSegments: 10,
  wallRadialSegments: 64,
  standSegments: 48,
  backdropWidthSegments: 32,
  backdropHeightSegments: 16,
  crowdCapsuleSegments: 6,
  fixtureLightBanks: 12,
  fixtureTrussRibs: 24,
  fixtureScoreboards: 4,
} as const)

/** Total crowd instances the stepped seating bands seat. */
export function arenaCrowdCapacity(): number {
  return (
    ARENA_GEOMETRY_BUDGET.crowdPerTier * ARENA_GEOMETRY_BUDGET.crowdTierCount
  )
}

/** Bowl envelope: apron, barrier, fascia, shell drum and enclosing dome. */
export const ARENA_BOWL = Object.freeze({
  apronRadius: 8.6,
  barrierHeight: 0.58,
  barrierThickness: 0.18,
  fasciaRadius: 14.0,
  fasciaTopY: 4.5,
  shellDrumRadius: 17.2,
  backdropRadius: 21.5,
} as const)

/** One stepped seating band: terraced tread + the crowd's seated radius. */
export interface ArenaSeatingBand {
  readonly index: number
  readonly innerRadius: number
  readonly outerRadius: number
  readonly topY: number
  readonly crowdRadius: number
}

/** Four stepped seating bands rising away from the show floor. */
export const ARENA_SEATING_BANDS: readonly ArenaSeatingBand[] = Object.freeze([
  Object.freeze({
    index: 0,
    innerRadius: 10.4,
    outerRadius: 11.3,
    topY: 1.0,
    crowdRadius: 10.82,
  }),
  Object.freeze({
    index: 1,
    innerRadius: 11.3,
    outerRadius: 12.2,
    topY: 1.85,
    crowdRadius: 11.72,
  }),
  Object.freeze({
    index: 2,
    innerRadius: 12.2,
    outerRadius: 13.1,
    topY: 2.7,
    crowdRadius: 12.62,
  }),
  Object.freeze({
    index: 3,
    innerRadius: 13.1,
    outerRadius: 14.0,
    topY: 3.55,
    crowdRadius: 13.52,
  }),
])

/** Stylized spectator capsule dimensions (total height = 0.66). */
export const ARENA_CROWD_CAPSULE = Object.freeze({
  radius: 0.16,
  length: 0.34,
  height: 0.66,
  halfHeight: 0.33,
} as const)
