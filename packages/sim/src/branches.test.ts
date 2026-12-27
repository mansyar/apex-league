/**
 * Branch catalog and training-derived lean (branching_evolution_20261020):
 * two champion forms per starter, earned from how the creature was trained.
 */

import { describe, expect, test } from "bun:test"

import { CATALOG } from "./battle/moves"
import {
  BRANCHES,
  type BranchDef,
  branchesForSpecies,
  branchLean,
  CHAMPION_STAT_BOOST,
  type Creature,
  type CreatureStats,
  createCreature,
  EVOLUTION_STAT_BOOST,
  getBranch,
  getSpecies,
  LEGACY_BRANCH,
  LEGACY_CHAMPION_BOOST,
  LEGACY_JUVENILE_BOOST,
  STARTER_SPECIES,
} from "./index"

/** Effective-stat weight: HP counts double, the other three once each. */
function boostTotal(boost: CreatureStats): number {
  return boost.hp * 2 + boost.atk + boost.def + boost.spd
}

interface BranchContract {
  id: string
  speciesId: string
  label: string
  favors: readonly string[]
  juvenileBoost: CreatureStats
  championBoost: CreatureStats
  signatureMove: string
  accentHue: number
}

/** The frozen FR-1 table: ids, numbers, and signatures cannot drift. */
const CONTRACT: readonly BranchContract[] = [
  {
    id: "cinder_courser",
    speciesId: "fire_drake",
    label: "Cinder Courser",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 5, atk: 7, def: 3, spd: 2 },
    signatureMove: "cinder_dive",
    accentHue: 30,
  },
  {
    id: "pyre_warden",
    speciesId: "fire_drake",
    label: "Pyre Warden",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 2, def: 6, spd: 0 },
    signatureMove: "pyre_wall",
    accentHue: 6,
  },
  {
    id: "thorn_ram",
    speciesId: "plant_ox",
    label: "Thorn Ram",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 5, atk: 5, def: 3, spd: 4 },
    signatureMove: "thorn_charge",
    accentHue: 122,
  },
  {
    id: "bramble_bulwark",
    speciesId: "plant_ox",
    label: "Bramble Bulwark",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 3, def: 5, spd: 0 },
    signatureMove: "bramble_guard",
    accentHue: 98,
  },
  {
    id: "riptide_runner",
    speciesId: "water_axolotl",
    label: "Riptide Runner",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 5, atk: 5, def: 4, spd: 3 },
    signatureMove: "riptide_rush",
    accentHue: 217,
  },
  {
    id: "reef_keeper",
    speciesId: "water_axolotl",
    label: "Reef Keeper",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 3, def: 5, spd: 0 },
    signatureMove: "tide_aegis",
    accentHue: 193,
  },
  {
    id: "storm_courser",
    speciesId: "electric_hound",
    label: "Storm Courser",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 4, spd: 3 },
    signatureMove: "storm_surge",
    accentHue: 62,
  },
  {
    id: "tempest_warden",
    speciesId: "electric_hound",
    label: "Tempest Warden",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 6, atk: 3, def: 7, spd: 0 },
    signatureMove: "ion_wall",
    accentHue: 38,
  },
  {
    id: "landslide_ram",
    speciesId: "earth_tortoise",
    label: "Landslide Ram",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 6, atk: 6, def: 3, spd: 1 },
    signatureMove: "quake_stomp",
    accentHue: 40,
  },
  {
    id: "rampart_keeper",
    speciesId: "earth_tortoise",
    label: "Rampart Keeper",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 2, def: 6, spd: 0 },
    signatureMove: "basalt_guard",
    accentHue: 16,
  },
  {
    id: "squall_diver",
    speciesId: "wind_falcon",
    label: "Squall Diver",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 3, spd: 4 },
    signatureMove: "cyclone_dive",
    accentHue: 177,
  },
  {
    id: "aerie_warden",
    speciesId: "wind_falcon",
    label: "Aerie Warden",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 3, def: 5, spd: 0 },
    signatureMove: "zephyr_veil",
    accentHue: 153,
  },
  {
    id: "frond_lasher",
    speciesId: "fernstag",
    label: "Frond Lasher",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 6, def: 3, spd: 5 },
    signatureMove: "vine_lash",
    accentHue: 140,
  },
  {
    id: "spore_warden",
    speciesId: "fernstag",
    label: "Spore Warden",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 3, def: 5, spd: 0 },
    signatureMove: "spore_burst",
    accentHue: 105,
  },
  {
    id: "whirlpool_claw",
    speciesId: "reefclaw",
    label: "Whirlpool Claw",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 5, atk: 6, def: 3, spd: 3 },
    signatureMove: "maelstrom",
    accentHue: 200,
  },
  {
    id: "tide_sentinel",
    speciesId: "reefclaw",
    label: "Tide Sentinel",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 2, def: 6, spd: 0 },
    signatureMove: "tide_shot",
    accentHue: 230,
  },
  {
    id: "pyre_colossus",
    speciesId: "cindermoor",
    label: "Pyre Colossus",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 5, atk: 7, def: 3, spd: 2 },
    signatureMove: "pyre_lance",
    accentHue: 12,
  },
  {
    id: "ember_bank",
    speciesId: "cindermoor",
    label: "Ember Bank",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 6, atk: 3, def: 7, spd: 0 },
    signatureMove: "flame_charge",
    accentHue: 2,
  },
  {
    id: "arc_courser",
    speciesId: "voltfox",
    label: "Arc Courser",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 4, spd: 3 },
    signatureMove: "gigavolt",
    accentHue: 55,
  },
  {
    id: "galvanic_warden",
    speciesId: "voltfox",
    label: "Galvanic Warden",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 6, atk: 3, def: 7, spd: 0 },
    signatureMove: "storm_bolt",
    accentHue: 45,
  },
  {
    id: "reed_diver",
    speciesId: "galeheron",
    label: "Reed Diver",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 3, spd: 4 },
    signatureMove: "hurricane_spiral",
    accentHue: 170,
  },
  {
    id: "marsh_warden",
    speciesId: "galeheron",
    label: "Marsh Warden",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 3, def: 5, spd: 0 },
    signatureMove: "sky_bolt",
    accentHue: 160,
  },
  {
    id: "slate_ram",
    speciesId: "shalemole",
    label: "Slate Ram",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 6, atk: 6, def: 3, spd: 1 },
    signatureMove: "tectonic_slam",
    accentHue: 33,
  },
  {
    id: "shale_keeper",
    speciesId: "shalemole",
    label: "Shale Keeper",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 2, def: 6, spd: 0 },
    signatureMove: "boulder_toss",
    accentHue: 23,
  },
  {
    id: "ember_rusher",
    speciesId: "embercub",
    label: "Ember Rusher",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 4, spd: 3 },
    signatureMove: "cinder_shot",
    accentHue: 26,
  },
  {
    id: "soot_warden",
    speciesId: "embercub",
    label: "Soot Warden",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 6, atk: 3, def: 7, spd: 0 },
    signatureMove: "spark",
    accentHue: 8,
  },
  {
    id: "briar_charger",
    speciesId: "mossboar",
    label: "Briar Charger",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 3, spd: 4 },
    signatureMove: "bramble_dart",
    accentHue: 115,
  },
  {
    id: "moss_warden",
    speciesId: "mossboar",
    label: "Moss Warden",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 3, def: 5, spd: 0 },
    signatureMove: "seed_shot",
    accentHue: 100,
  },
  {
    id: "mist_courser",
    speciesId: "mistkit",
    label: "Mist Courser",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 6, atk: 6, def: 3, spd: 1 },
    signatureMove: "splash_bolt",
    accentHue: 210,
  },
  {
    id: "foam_warden",
    speciesId: "mistkit",
    label: "Foam Warden",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 2, def: 6, spd: 0 },
    signatureMove: "bubble",
    accentHue: 222,
  },
  {
    id: "dune_sprinter",
    speciesId: "dune_jerboa",
    label: "Dune Sprinter",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 4, spd: 3 },
    signatureMove: "sand_blast",
    accentHue: 38,
  },
  {
    id: "dune_burrower",
    speciesId: "dune_jerboa",
    label: "Dune Burrower",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 2, def: 6, spd: 0 },
    signatureMove: "pebble_shot",
    accentHue: 28,
  },
  {
    id: "arc_glider",
    speciesId: "spark_ray",
    label: "Arc Glider",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 6, atk: 6, def: 3, spd: 1 },
    signatureMove: "ion_dart",
    accentHue: 60,
  },
  {
    id: "charge_anchor",
    speciesId: "spark_ray",
    label: "Charge Anchor",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 6, atk: 3, def: 7, spd: 0 },
    signatureMove: "static_jolt",
    accentHue: 42,
  },
  {
    id: "gale_dancer",
    speciesId: "gale_moth",
    label: "Gale Dancer",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 3, spd: 4 },
    signatureMove: "gale_cutter",
    accentHue: 165,
  },
  {
    id: "moth_veilward",
    speciesId: "gale_moth",
    label: "Moth Veilward",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 3, def: 5, spd: 0 },
    signatureMove: "feather_dart",
    accentHue: 155,
  },
  {
    id: "thorn_darter",
    speciesId: "thornvolt",
    label: "Thorn Darter",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 3, spd: 4 },
    signatureMove: "gust",
    accentHue: 118,
  },
  {
    id: "bramble_warden",
    speciesId: "thornvolt",
    label: "Bramble Warden",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 3, def: 5, spd: 0 },
    signatureMove: "talon_slash",
    accentHue: 105,
  },
  {
    id: "silt_lancer",
    speciesId: "siltback",
    label: "Silt Lancer",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 6, atk: 6, def: 3, spd: 1 },
    signatureMove: "foam_volley",
    accentHue: 212,
  },
  {
    id: "silt_bulwark",
    speciesId: "siltback",
    label: "Silt Bulwark",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 2, def: 6, spd: 0 },
    signatureMove: "mist_spray",
    accentHue: 200,
  },
  {
    id: "cinder_glider",
    speciesId: "emberwing",
    label: "Cinder Glider",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 4, spd: 3 },
    signatureMove: "blaze_bolt",
    accentHue: 24,
  },
  {
    id: "ash_veilward",
    speciesId: "emberwing",
    label: "Ash Veilward",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 6, atk: 3, def: 7, spd: 0 },
    signatureMove: "flare_dart",
    accentHue: 12,
  },
  {
    id: "loam_mauler",
    speciesId: "loam_badger",
    label: "Loam Mauler",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 6, atk: 6, def: 3, spd: 1 },
    signatureMove: "thorn_volley",
    accentHue: 120,
  },
  {
    id: "loam_bulwark",
    speciesId: "loam_badger",
    label: "Loam Bulwark",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 2, def: 6, spd: 0 },
    signatureMove: "root_quake",
    accentHue: 100,
  },
  {
    id: "surge_leaper",
    speciesId: "surge_frog",
    label: "Surge Leaper",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 3, spd: 4 },
    signatureMove: "volt_dash",
    accentHue: 58,
  },
  {
    id: "surge_coil",
    speciesId: "surge_frog",
    label: "Surge Coil",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 6, atk: 3, def: 7, spd: 0 },
    signatureMove: "arc_shot",
    accentHue: 44,
  },
  {
    id: "flint_roller",
    speciesId: "flint_pangolin",
    label: "Flint Roller",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 4, spd: 3 },
    signatureMove: "dust_devil",
    accentHue: 36,
  },
  {
    id: "flint_shell",
    speciesId: "flint_pangolin",
    label: "Flint Shell",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 2, def: 6, spd: 0 },
    signatureMove: "clay_burst",
    accentHue: 22,
  },
  // Wave 6 same-element mastery branches
  {
    id: "sunrise_courser",
    speciesId: "cinder_phoenix",
    label: "Sunrise Courser",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 3, spd: 4 },
    signatureMove: "ashfall",
    accentHue: 30,
  },
  {
    id: "solar_keeper",
    speciesId: "cinder_phoenix",
    label: "Solar Keeper",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 3, def: 5, spd: 0 },
    signatureMove: "solar_flare",
    accentHue: 14,
  },
  {
    id: "tide_coiler",
    speciesId: "reef_serpent",
    label: "Tide Coiler",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 6, atk: 6, def: 3, spd: 1 },
    signatureMove: "abyssal_pull",
    accentHue: 205,
  },
  {
    id: "reef_bulwark",
    speciesId: "reef_serpent",
    label: "Reef Bulwark",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 2, def: 6, spd: 0 },
    signatureMove: "coral_surge",
    accentHue: 190,
  },
  {
    id: "cloud_dancer",
    speciesId: "zephyr_lynx",
    label: "Cloud Dancer",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 3, spd: 4 },
    signatureMove: "squall_cut",
    accentHue: 175,
  },
  {
    id: "sky_sentinel",
    speciesId: "zephyr_lynx",
    label: "Sky Sentinel",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 6, atk: 3, def: 7, spd: 0 },
    signatureMove: "cloud_step",
    accentHue: 160,
  },
  {
    id: "petal_charger",
    speciesId: "bloom_stag",
    label: "Petal Charger",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 6, atk: 6, def: 3, spd: 1 },
    signatureMove: "canopy_wake",
    accentHue: 125,
  },
  {
    id: "grove_warden",
    speciesId: "bloom_stag",
    label: "Grove Warden",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 2, def: 6, spd: 0 },
    signatureMove: "petal_barrage",
    accentHue: 105,
  },
  {
    id: "arc_darter",
    speciesId: "thunder_wisp",
    label: "Arc Darter",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 3, spd: 4 },
    signatureMove: "thunder_clap",
    accentHue: 58,
  },
  {
    id: "storm_anchor",
    speciesId: "thunder_wisp",
    label: "Storm Anchor",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 6, atk: 3, def: 7, spd: 0 },
    signatureMove: "chain_arc",
    accentHue: 45,
  },
  {
    id: "crag_charger",
    speciesId: "basalt_rhino",
    label: "Crag Charger",
    favors: ["atk", "spd"],
    juvenileBoost: { hp: 2, atk: 4, def: 1, spd: 2 },
    championBoost: { hp: 4, atk: 7, def: 4, spd: 3 },
    signatureMove: "bedrock_roar",
    accentHue: 36,
  },
  {
    id: "stone_bulwark",
    speciesId: "basalt_rhino",
    label: "Stone Bulwark",
    favors: ["hp", "def"],
    juvenileBoost: { hp: 3, atk: 2, def: 3, spd: 0 },
    championBoost: { hp: 7, atk: 2, def: 6, spd: 0 },
    signatureMove: "crag_roll",
    accentHue: 24,
  },
]

describe("branch catalog", () => {
  test("holds exactly the sixty contracted branches", () => {
    expect(BRANCHES.length).toBe(60)
    expect(BRANCHES.map((branch) => branch.id)).toEqual(
      CONTRACT.map((row) => row.id),
    )
  })

  test("every branch carries its pinned identity, lean, and boosts", () => {
    for (const row of CONTRACT) {
      const branch = getBranch(row.id)
      if (!branch) throw new Error(`branch missing: ${row.id}`)
      expect(branch.speciesId).toBe(row.speciesId)
      expect(branch.label).toBe(row.label)
      expect([...branch.favors].join(",")).toBe([...row.favors].join(","))
      expect(branch.juvenileBoost).toEqual(row.juvenileBoost)
      expect(branch.championBoost).toEqual(row.championBoost)
      expect(branch.signatureMove).toBe(row.signatureMove)
      expect(branch.accentHue).toBe(row.accentHue)
      expect(branch.line.trim().length).toBeGreaterThan(0)
    }
  })

  test("gives every shipped starter exactly two real branches", () => {
    for (const species of STARTER_SPECIES) {
      if (!species.available) continue
      const branches = branchesForSpecies(species.id)
      expect(branches.length, species.id).toBe(2)
      expect(new Set(branches.map((branch) => branch.id)).size).toBe(2)
      for (const branch of branches) {
        expect(branch.speciesId).toBe(species.id)
        expect(branch.signatureMove).not.toBeNull()
      }
    }
  })

  test("ids are unique across the catalog and legacy", () => {
    const ids = [...BRANCHES.map((branch) => branch.id), LEGACY_BRANCH.id]
    expect(new Set(ids).size).toBe(ids.length)
  })

  test("legacy is synthetic and never returned by a species lookup", () => {
    expect(LEGACY_BRANCH.id).toBe("legacy")
    expect(LEGACY_BRANCH.signatureMove).toBeNull()
    for (const species of STARTER_SPECIES) {
      const ids = branchesForSpecies(species.id).map((branch) => branch.id)
      expect(ids).not.toContain("legacy")
    }
    expect(branchesForSpecies("legacy")).toEqual([])
    expect(branchesForSpecies("no_such_species")).toEqual([])
    expect(getBranch("legacy")).toBe(LEGACY_BRANCH)
  })

  test("unknown branch ids return undefined", () => {
    expect(getBranch("no_such_branch")).toBeUndefined()
    expect(getBranch("")).toBeUndefined()
  })

  test("every signature is a catalog special of its species' element", () => {
    for (const branch of BRANCHES) {
      const signature = branch.signatureMove
      if (!signature) throw new Error(`branch has no signature: ${branch.id}`)
      const move = CATALOG.find((entry) => entry.id === signature)
      if (!move) throw new Error(`signature not in catalog: ${signature}`)
      const species = getSpecies(branch.speciesId ?? "")
      if (!species) throw new Error(`branch species missing: ${branch.id}`)
      expect(move.element).toBe(species.element)
      expect(species.kit).not.toContain(signature)
    }
    const signatures = BRANCHES.map((branch) => branch.signatureMove)
    expect(new Set(signatures).size).toBe(BRANCHES.length)
  })
})

describe("branch budgets", () => {
  test("every juvenile boost totals 11, HP counted double", () => {
    for (const branch of [...BRANCHES, LEGACY_BRANCH]) {
      expect(boostTotal(branch.juvenileBoost), branch.id).toBe(11)
    }
  })

  test("every cumulative champion boost totals 22, HP counted double", () => {
    for (const branch of [...BRANCHES, LEGACY_BRANCH]) {
      expect(boostTotal(branch.championBoost), branch.id).toBe(22)
    }
  })

  test("legacy is the pinned pre-v19 boost pair", () => {
    expect(LEGACY_JUVENILE_BOOST).toEqual({ hp: 3, atk: 2, def: 2, spd: 1 })
    expect(LEGACY_CHAMPION_BOOST).toEqual({ hp: 6, atk: 4, def: 4, spd: 2 })
    expect(LEGACY_BRANCH.juvenileBoost).toBe(LEGACY_JUVENILE_BOOST)
    expect(LEGACY_BRANCH.championBoost).toBe(LEGACY_CHAMPION_BOOST)
  })

  test("the public evolution constants are the same legacy literals", () => {
    expect(EVOLUTION_STAT_BOOST).toBe(LEGACY_JUVENILE_BOOST)
    expect(CHAMPION_STAT_BOOST).toBe(LEGACY_CHAMPION_BOOST)
  })
})

describe("branchLean", () => {
  /** A creature with hand-set rolled and trained stats. */
  function leanCreature(
    speciesId: string,
    stats: CreatureStats,
    trained: CreatureStats,
  ): Creature {
    const base = createCreature(speciesId, 42)
    return { ...base, stats, trained }
  }

  /** Neutral rolled stats: the trained profile is the only signal. */
  const EVEN_STATS: CreatureStats = { hp: 12, atk: 4, def: 4, spd: 4 }

  function speciesOf(id: string) {
    const species = getSpecies(id)
    if (!species) throw new Error(`species missing: ${id}`)
    return species
  }

  test("a power-and-sprint baby leans offense for every starter", () => {
    const expected = {
      fire_drake: "cinder_courser",
      plant_ox: "thorn_ram",
      water_axolotl: "riptide_runner",
    } as const
    for (const [speciesId, branchId] of Object.entries(expected)) {
      const creature = leanCreature(speciesId, EVEN_STATS, {
        hp: 0,
        atk: 3,
        def: 0,
        spd: 2,
      })
      const lean = branchLean(creature, speciesOf(speciesId))
      expect(lean.branch.id, speciesId).toBe(branchId)
      expect(lean.source).toBe("trained")
    }
  })

  test("an endurance-and-ring baby leans defense for every starter", () => {
    const expected = {
      fire_drake: "pyre_warden",
      plant_ox: "bramble_bulwark",
      water_axolotl: "reef_keeper",
    } as const
    for (const [speciesId, branchId] of Object.entries(expected)) {
      const creature = leanCreature(speciesId, EVEN_STATS, {
        hp: 3,
        atk: 0,
        def: 2,
        spd: 0,
      })
      const lean = branchLean(creature, speciesOf(speciesId))
      expect(lean.branch.id, speciesId).toBe(branchId)
      expect(lean.source).toBe("trained")
    }
  })

  test("equal pairs fall through to the highest single trained stat", () => {
    // atk+spd = 4 and hp+def = 4; SPD alone holds the maximum 4, so the
    // offense side wins even though the rolled stats are defense-heavy.
    const creature = leanCreature(
      "fire_drake",
      { hp: 90, atk: 2, def: 30, spd: 3 },
      { hp: 1, atk: 0, def: 3, spd: 4 },
    )
    const lean = branchLean(creature, speciesOf("fire_drake"))
    expect(lean.branch.id).toBe("cinder_courser")
    expect(lean.source).toBe("trained")
  })

  test("an even trained split is decided by effective stats", () => {
    // All four trained values tie, so steps 1-2 continue; the rolled HP
    // makes the defense pair strictly larger once HP is weighted double.
    const creature = leanCreature(
      "fire_drake",
      { hp: 10, atk: 3, def: 3, spd: 3 },
      { hp: 2, atk: 2, def: 2, spd: 2 },
    )
    const lean = branchLean(creature, speciesOf("fire_drake"))
    expect(lean.branch.id).toBe("pyre_warden")
    expect(lean.source).toBe("nature")
  })

  test("zero training falls through to nature", () => {
    const creature = leanCreature(
      "fire_drake",
      { hp: 80, atk: 10, def: 8, spd: 8 },
      { hp: 0, atk: 0, def: 0, spd: 0 },
    )
    const lean = branchLean(creature, speciesOf("fire_drake"))
    expect(lean.branch.id).toBe("pyre_warden")
    expect(lean.source).toBe("nature")
  })

  test("a fully even profile falls back to species catalog order", () => {
    const creature = leanCreature(
      "fire_drake",
      { hp: 5, atk: 5, def: 5, spd: 5 },
      { hp: 0, atk: 0, def: 0, spd: 0 },
    )
    const first = branchesForSpecies("fire_drake")[0]
    if (!first) throw new Error("fire_drake has no branches")
    const lean = branchLean(creature, speciesOf("fire_drake"))
    expect(lean.branch.id).toBe(first.id)
    expect(lean.source).toBe("nature")
  })

  test("repeated calls return the same branch and source", () => {
    const creature = leanCreature(
      "water_axolotl",
      { hp: 9, atk: 4, def: 4, spd: 4 },
      { hp: 2, atk: 1, def: 2, spd: 1 },
    )
    const species = speciesOf("water_axolotl")
    const results = Array.from({ length: 5 }, () =>
      branchLean(creature, species),
    )
    const first = results[0]
    if (!first) throw new Error("no lean results")
    for (const lean of results) {
      expect(lean.branch.id).toBe(first.branch.id)
      expect(lean.source).toBe(first.source)
    }
  })

  test("is pure — the creature is never mutated", () => {
    const creature = leanCreature("fire_drake", EVEN_STATS, {
      hp: 1,
      atk: 2,
      def: 1,
      spd: 2,
    })
    const snapshot = structuredClone(creature)
    branchLean(creature, speciesOf("fire_drake"))
    expect(creature).toEqual(snapshot)
  })

  test("the lean always answers with one of that species' branches", () => {
    for (const species of STARTER_SPECIES) {
      const creature = leanCreature(species.id, EVEN_STATS, {
        hp: 3,
        atk: 2,
        def: 1,
        spd: 0,
      })
      const lean: { branch: BranchDef } = branchLean(creature, species)
      const ids = branchesForSpecies(species.id).map((branch) => branch.id)
      expect(ids).toContain(lean.branch.id)
    }
  })
})
