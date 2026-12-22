/**
 * Rarity → creature FX look mapping. Only `gilded` has a look today; every
 * other rarity id (including unknown/future ids and the empty set) is null,
 * which keeps those creatures on the stock Lambert shader program.
 */
export type RgbTuple = readonly [number, number, number]

export interface GildedLook {
  readonly id: string
  readonly glintColor: RgbTuple
  readonly sheenColor: RgbTuple
  readonly edgeColor: RgbTuple
  readonly glintStrength: number
  readonly glintSpeed: number
  readonly glintThreshold: number
  readonly sheenStrength: number
  readonly sheenPower: number
  readonly edgeStrength: number
  readonly edgeWidth: number
}

export const GILDED_LOOK: GildedLook = Object.freeze({
  id: "gilded",
  glintColor: Object.freeze([1, 0.82, 0.42] as const),
  sheenColor: Object.freeze([1, 0.68, 0.28] as const),
  edgeColor: Object.freeze([1, 0.86, 0.55] as const),
  glintStrength: 0.18,
  glintSpeed: 2.2,
  glintThreshold: 0.78,
  sheenStrength: 0.26,
  sheenPower: 3,
  edgeStrength: 0.9,
  edgeWidth: 0.1,
})

export const CREATURE_FX_LOOKS: Readonly<Record<string, GildedLook>> =
  Object.freeze({
    gilded: GILDED_LOOK,
  })

/** Look for a single rarity id; unknown or non-gilded ids return null. */
export function creatureFxLookForRarityId(
  rarity: string | null | undefined,
): GildedLook | null {
  if (typeof rarity !== "string" || rarity.length === 0) return null
  if (!Object.hasOwn(CREATURE_FX_LOOKS, rarity)) {
    return null
  }
  return CREATURE_FX_LOOKS[rarity] ?? null
}

/** Look for DNA rarity tags; the first mapped tag wins. */
export function creatureFxLookForRarity(
  rarities: readonly string[] | null | undefined,
): GildedLook | null {
  if (!rarities) return null
  for (const rarity of rarities) {
    const look = creatureFxLookForRarityId(rarity)
    if (look) return look
  }
  return null
}

/** Pull rarity tags off the assembled rig's `userData.dna` payload. */
export function creatureFxLookForDna(dna: unknown): GildedLook | null {
  if (!dna || typeof dna !== "object" || !("rarity" in dna)) return null
  const rarity: unknown = dna.rarity
  if (!Array.isArray(rarity)) return null
  if (!rarity.every((tag): tag is string => typeof tag === "string")) {
    return null
  }
  return creatureFxLookForRarity(rarity)
}
