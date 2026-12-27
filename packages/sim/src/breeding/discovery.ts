/**
 * Breeding discovery (`roster_wave_3`, `roster_wave_4`,
 * `20261225-roster-wave-5`): fixed
 * parent-element recipes evaluated as a pure breed-time lookup. Two retired
 * parents whose primary elements match a recipe reveal the discovery line;
 * every other pairing inherits exactly as before. The lookup reads the parents'
 * elements only, rolls no random stream, and persists nothing: discovery
 * re-derives every time.
 *
 * Wave 6 adds six same-element mastery recipes: any two retired parents of one
 * element reveal that element's mastery line. They share the same pure key
 * lookup (a repeated element key cannot collide with a cross-element key, so
 * the fifteen cross-element recipes keep precedence), and none draws a random
 * stream. The egg's species choices live here too: the parents' species in
 * selection order, then the discovered line when a recipe fires and it is not
 * already listed (a discovered parent breeding true needs no duplicate chip).
 *
 * Pure data and pure functions only — no DOM, no rendering, no I/O.
 */

import type { Element } from "../creature"
import type { RetiredRecord } from "../legacy/lineage"

/** One discovery recipe: the unordered parent-element pair it fires on. */
interface DiscoveryRecipe {
  readonly parents: readonly [Element, Element]
  readonly speciesId: string
}

/**
 * The fifteen fixed cross-element recipes, followed by the six same-element
 * mastery recipes. The table is the whole seam — adding a line is adding a row,
 * never touching the breeding flow.
 */
const RECIPES: readonly DiscoveryRecipe[] = Object.freeze([
  { parents: ["electric", "wind"], speciesId: "voltfox" },
  { parents: ["wind", "water"], speciesId: "galeheron" },
  { parents: ["earth", "fire"], speciesId: "shalemole" },
  { parents: ["fire", "plant"], speciesId: "embercub" },
  { parents: ["plant", "water"], speciesId: "mossboar" },
  { parents: ["fire", "water"], speciesId: "mistkit" },
  { parents: ["earth", "wind"], speciesId: "dune_jerboa" },
  { parents: ["fire", "electric"], speciesId: "spark_ray" },
  { parents: ["plant", "wind"], speciesId: "gale_moth" },
  { parents: ["plant", "electric"], speciesId: "thornvolt" },
  { parents: ["water", "earth"], speciesId: "siltback" },
  { parents: ["fire", "wind"], speciesId: "emberwing" },
  { parents: ["plant", "earth"], speciesId: "loam_badger" },
  { parents: ["water", "electric"], speciesId: "surge_frog" },
  { parents: ["electric", "earth"], speciesId: "flint_pangolin" },
  // Same-element mastery recipes: any two retired parents of one element.
  { parents: ["fire", "fire"], speciesId: "cinder_phoenix" },
  { parents: ["water", "water"], speciesId: "reef_serpent" },
  { parents: ["wind", "wind"], speciesId: "zephyr_lynx" },
  { parents: ["plant", "plant"], speciesId: "bloom_stag" },
  { parents: ["electric", "electric"], speciesId: "thunder_wisp" },
  { parents: ["earth", "earth"], speciesId: "basalt_rhino" },
])

/** The order-independent recipe key: the sorted element pair. */
function recipeKey(a: Element, b: Element): string {
  return [a, b].sort().join("+")
}

const RECIPE_INDEX = new Map(
  RECIPES.map((recipe) => [
    recipeKey(recipe.parents[0], recipe.parents[1]),
    recipe.speciesId,
  ]),
)

/**
 * The species a parent-element pair discovers, or null when no recipe fires.
 * Order-independent: electric+wind and wind+electric read the same. Equal
 * elements match the element's mastery recipe, never a cross-element one.
 */
export function discoverySpeciesForElements(
  a: Element,
  b: Element,
): string | null {
  return RECIPE_INDEX.get(recipeKey(a, b)) ?? null
}

/**
 * The species a retired pair discovers from their primary elements, or null
 * when the pair is not exactly two records or no recipe fires. Reads the
 * recorded elements only — never the creatures, never a random stream.
 */
export function discoverySpeciesForParents(
  parents: readonly RetiredRecord[],
): string | null {
  const [sire, dam] = parents
  if (parents.length !== 2 || !sire || !dam) return null
  return discoverySpeciesForElements(sire.element, dam.element)
}

/**
 * The egg's species choices: both parents' species in selection order, then
 * the discovered line when a recipe fires and it is not already listed. An
 * unlisted pair reads exactly the parents; a same-element pair adds its
 * mastery line while keeping the parent species selectable.
 */
export function speciesOptions(pair: readonly RetiredRecord[]): string[] {
  const options: string[] = []
  for (const record of pair) {
    if (!options.includes(record.speciesId)) options.push(record.speciesId)
  }
  const discovered = discoverySpeciesForParents(pair)
  if (discovered !== null && !options.includes(discovered)) {
    options.push(discovered)
  }
  return options
}
