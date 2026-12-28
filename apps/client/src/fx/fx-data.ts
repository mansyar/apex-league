/**
 * Shared effect data (pure registry): the scale constants, the
 * element-flavored burst physics (FR7), and the small param derivations
 * every visual subsystem reads. Kept data-only so the golden pins in
 * `fx-data.test.ts` travel with any future rebalance.
 *
 * FX dimensions are derived from the same `MM_TO_WORLD` mapping and authored
 * body height that size the fighters on stage (FR-2), so shots leave the
 * mouth line and bursts stay proportional to the body they strike.
 */

import { bodyProfileOf, MM_TO_WORLD } from "../arena-scale"

/** Authored standing height of the default body, in sim millimetres. */
const DEFAULT_BODY_HEIGHT_MM = bodyProfileOf(undefined).heightMm

/** Shared radius for shot cores, trail puffs, bursts, and the charge orb. */
export const PROJECTILE_RADIUS = 100 * MM_TO_WORLD

/** Hard ceiling on an expanding burst flash shell, in world units (AC-2). */
export const FLASH_SHELL_MAX_RADIUS = 525 * MM_TO_WORLD

/** How long a victim's cells flash white, in ms. */
export const FLASH_MS = 180

/** Launch height: half the standing body height (the thrower's mouth line). */
export const SHOT_ORIGIN_Y = DEFAULT_BODY_HEIGHT_MM * 0.5 * MM_TO_WORLD

/** Landing height: the victim's chest line (also the burst base). */
export const SHOT_TARGET_Y = DEFAULT_BODY_HEIGHT_MM * 0.4 * MM_TO_WORLD

/**
 * Element-flavored fragment physics (FR7): fire embers are buoyant and
 * rise while flickering, water droplets fall heavy and fast, plant motes
 * float on a sideways drift, electric sparks jitter with an erratic sway,
 * earth grit tumbles down heavy with no drift, and wind streaks ride out
 * on a wide lateral draught. Anything else keeps the neutral scatter.
 */
const ELEMENT_BURST: Record<string, { gravity: number; sway: number }> = {
  fire: { gravity: -2.2, sway: 0.5 },
  water: { gravity: 10, sway: 0 },
  plant: { gravity: 1.8, sway: 1.0 },
  electric: { gravity: -1, sway: 1.6 },
  earth: { gravity: 14, sway: 0 },
  wind: { gravity: 1.2, sway: 1.4 },
}

/** Neutral scatter for elements with no flavor entry. */
const NEUTRAL_BURST = { gravity: 7, sway: 0 }

/** Burst physics for an element, falling back to the neutral scatter. */
export function burstPhysics(element: string | undefined): {
  gravity: number
  sway: number
} {
  return ELEMENT_BURST[element ?? ""] ?? NEUTRAL_BURST
}

/**
 * Floor-mark shape per element (FR-6): water leaves a foam ring, wind a
 * gust ring, and electric a scorched halo — the outline elements. Fire,
 * earth, and plant burn solid discs (scorch, rubble, seedbed).
 */
const DECAL_RINGS: ReadonlySet<string> = new Set(["water", "wind", "electric"])

/** Whether an element's floor mark reads as a ring rather than a disc. */
export function decalRing(element: string | undefined): boolean {
  return DECAL_RINGS.has(element ?? "")
}

/** Floor-mark radius: grows with the blow's strength, hard-capped. */
export function decalRadius(strength: number): number {
  return Math.min(0.36, PROJECTILE_RADIUS + strength * 0.012)
}

/** Trail segment radius: tapers toward the tail with a visibility floor. */
export function trailRadius(size: number, index: number): number {
  return Math.max(
    PROJECTILE_RADIUS * 0.2,
    PROJECTILE_RADIUS * (size - (index + 1) * 0.15),
  )
}

/** Trail segment opacity: fades along the tail. */
export function trailOpacity(index: number): number {
  return 0.55 - index * 0.1
}

/** Most floor marks kept alive at once (FIFO). */
export const DECAL_MAX = 6

/** How long a floor mark lingers, in ms. */
export const DECAL_LIFE_MS = 1800
