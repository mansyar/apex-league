/**
 * Arena palette, deterministic seeds, and geometry budget: the single
 * source for the broadcast set's colours, seeded variation, and mesh
 * complexity limits so later set pieces share one vocabulary.
 */

/** Formal-competition palette. Lighter cool slate floor, crisp cream paint,
 * mid-dark stands and near-black crowd silhouettes: bright enough to read
 * as a lit arena, but not so bright that a fighter disappears into it. */
export const ARENA_PALETTE = Object.freeze({
  floor: 0x626d7e,
  floorLine: 0xf2ead6,
  floorWear: 0x4b5668,
  trim: 0xd9b36c,
  stand: 0x454d5e,
  standEmissive: 0x384058,
  crowd: 0x171b28,
  backdrop: 0x3b465e,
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
  maxCrowdTiers: 4,
  crowdPerTier: 44,
  crowdTierCount: 2,
  floorRadius: 10.4,
  floorSegments: 64,
  wallTubularSegments: 10,
  wallRadialSegments: 64,
  standSegments: 48,
  backdropWidthSegments: 32,
  backdropHeightSegments: 16,
  crowdCapsuleSegments: 6,
} as const)

/** Total crowd instances the two upper tiers seat. */
export function arenaCrowdCapacity(): number {
  return (
    ARENA_GEOMETRY_BUDGET.crowdPerTier * ARENA_GEOMETRY_BUDGET.crowdTierCount
  )
}
