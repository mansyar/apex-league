/**
 * Same-element mastery discoveries (`20261227-roster-wave-6`): six nursery-only
 * lines, one per element, reached by retiring two parents of that element.
 * Their kits reuse the element's existing eight-move vocabulary in a distinct
 * six-row composition inside the shipped sustained-score band; their own two
 * branch signatures (`solar_flare`/`ashfall`, etc.) stay exclusive to their
 * champion branch forms.
 *
 * Pure data only — no DOM, no rendering, no I/O.
 */

import type { SpeciesDef } from "./types"

/** The six mastery discovery species, in mastery-recipe order. */
export const WAVE6_DISCOVERY_SPECIES: readonly SpeciesDef[] = Object.freeze([
  {
    id: "cinder_phoenix",
    archetypeId: "phoenix",
    displayName: "Cinder Phoenix",
    element: "fire",
    flavor:
      "A slow-rising firebird whose wingbeat turns yesterday's coals into daylight.",
    available: false,
    kit: [
      "spark",
      "flame_charge",
      "cinder_shot",
      "blaze_bolt",
      "pyre_lance",
      "cinder_dive",
    ],
    temperament: "slow",
    statBounds: { hp: [172, 176], atk: [10, 12], def: [12, 12], spd: [6, 8] },
  },
  {
    id: "reef_serpent",
    archetypeId: "serpent",
    displayName: "Reef Serpent",
    element: "water",
    flavor:
      "A patient reef-coiled serpent that pulls the tide in before it strikes.",
    available: false,
    kit: [
      "bubble",
      "tide_shot",
      "foam_volley",
      "splash_bolt",
      "maelstrom",
      "riptide_rush",
    ],
    temperament: "slow",
    statBounds: { hp: [172, 188], atk: [10, 13], def: [11, 14], spd: [6, 7] },
  },
  {
    id: "zephyr_lynx",
    archetypeId: "lynx",
    displayName: "Zephyr Lynx",
    element: "wind",
    flavor: "A cloud-footed lynx that listens for the gust before it leaps.",
    available: false,
    kit: [
      "gust",
      "feather_dart",
      "gale_cutter",
      "sky_bolt",
      "hurricane_spiral",
      "cyclone_dive",
    ],
    temperament: "obedient",
    statBounds: { hp: [150, 164], atk: [12, 13], def: [7, 8], spd: [12, 15] },
  },
  {
    id: "bloom_stag",
    archetypeId: "stag",
    displayName: "Bloom Stag",
    element: "plant",
    flavor:
      "A broad-antlered stag whose quiet footsteps leave a trail of petals.",
    available: false,
    kit: [
      "seed_shot",
      "thorn_volley",
      "spore_burst",
      "bramble_dart",
      "root_quake",
      "thorn_charge",
    ],
    temperament: "slow",
    statBounds: { hp: [154, 173], atk: [9, 12], def: [12, 13], spd: [7, 9] },
  },
  {
    id: "thunder_wisp",
    archetypeId: "wisp",
    displayName: "Thunder Wisp",
    element: "electric",
    flavor:
      "A bright little storm-light that hums along the ground before it snaps.",
    available: false,
    kit: [
      "static_jolt",
      "volt_dash",
      "arc_shot",
      "storm_bolt",
      "gigavolt",
      "storm_surge",
    ],
    temperament: "obedient",
    statBounds: { hp: [138, 139], atk: [13, 15], def: [7, 10], spd: [12, 15] },
  },
  {
    id: "basalt_rhino",
    archetypeId: "rhino",
    displayName: "Basalt Rhino",
    element: "earth",
    flavor:
      "A stone-plated charger that tests the ground with its horn before the rush.",
    available: false,
    kit: [
      "pebble_shot",
      "dust_devil",
      "clay_burst",
      "boulder_toss",
      "tectonic_slam",
      "quake_stomp",
    ],
    temperament: "rush",
    statBounds: { hp: [152, 153], atk: [10, 13], def: [11, 14], spd: [8, 10] },
  },
])
