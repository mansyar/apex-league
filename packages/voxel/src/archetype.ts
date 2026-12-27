/**
 * Archetype registry: the any-seed API entry point. Every creature archetype
 * registers its template, grid resolution, and SDF assembly function here, so
 * `generate(archetypeId, seed)` works uniformly for all species.
 */

import { AXOLOTL_GRID, axolotlTemplate, buildAxolotl } from "./axolotl"
import { BADGER_GRID, badgerTemplate, buildBadger } from "./badger"
import { BOAR_GRID, boarTemplate, buildBoar } from "./boar"
import { BOVINE_GRID, bovineTemplate, buildBovine } from "./bovine"
import type { CreatureBuild } from "./build"
import { buildCrab, CRAB_GRID, crabTemplate } from "./crab"
import { buildCub, CUB_GRID, cubTemplate } from "./cub"
import { buildDrake, DRAKE_GRID, drakeTemplate } from "./drake"
import { buildFalcon, FALCON_GRID, falconTemplate } from "./falcon"
import { buildFox, FOX_GRID, foxTemplate } from "./fox"
import { buildFrog, FROG_GRID, frogTemplate } from "./frog"
import { buildFrond, FROND_GRID, frondTemplate } from "./frond"
import { buildGolem, GOLEM_GRID, golemTemplate } from "./golem"
import { buildHeron, HERON_GRID, heronTemplate } from "./heron"
import { buildJerboa, JERBOA_GRID, jerboaTemplate } from "./jerboa"
import { buildLynx, LYNX_GRID, lynxTemplate } from "./lynx"
import { buildMole, MOLE_GRID, moleTemplate } from "./mole"
import { buildMoth, MOTH_GRID, mothTemplate } from "./moth"
import { buildOtter, OTTER_GRID, otterTemplate } from "./otter"
import { buildPangolin, PANGOLIN_GRID, pangolinTemplate } from "./pangolin"
import { buildPhoenix, PHOENIX_GRID, phoenixTemplate } from "./phoenix"
import { buildRay, RAY_GRID, rayTemplate } from "./ray"
import { buildRhino, RHINO_GRID, rhinoTemplate } from "./rhino"
import { sampleDna } from "./sample"
import type { Dna, Template } from "./schema"
import { buildSerpent, SERPENT_GRID, serpentTemplate } from "./serpent"
import { buildSmolder, SMOLDER_GRID, smolderTemplate } from "./smolder"
import { buildSprite, SPRITE_GRID, spriteTemplate } from "./sprite"
import { buildStag, STAG_GRID, stagTemplate } from "./stag"
import { parseStage, type Stage } from "./stage"
import {
  buildStormHound,
  STORM_HOUND_GRID,
  stormHoundTemplate,
} from "./storm_hound"
import { buildTortoise, TORTOISE_GRID, tortoiseTemplate } from "./tortoise"
import { buildWing, WING_GRID, wingTemplate } from "./wing"
import { buildWisp, WISP_GRID, wispTemplate } from "./wisp"

export type { CreatureBuild } from "./build"

export interface ArchetypeDef {
  id: string
  template: Template
  grid: number
  build: (dna: Dna, stage?: Stage) => CreatureBuild
}

export const archetypes: Record<string, ArchetypeDef> = {
  draconic: {
    id: "draconic",
    template: drakeTemplate,
    grid: DRAKE_GRID,
    build: buildDrake,
  },
  bovine: {
    id: "bovine",
    template: bovineTemplate,
    grid: BOVINE_GRID,
    build: buildBovine,
  },
  axolotl: {
    id: "axolotl",
    template: axolotlTemplate,
    grid: AXOLOTL_GRID,
    build: buildAxolotl,
  },
  storm_hound: {
    id: "storm_hound",
    template: stormHoundTemplate,
    grid: STORM_HOUND_GRID,
    build: buildStormHound,
  },
  falcon: {
    id: "falcon",
    template: falconTemplate,
    grid: FALCON_GRID,
    build: buildFalcon,
  },
  tortoise: {
    id: "tortoise",
    template: tortoiseTemplate,
    grid: TORTOISE_GRID,
    build: buildTortoise,
  },
  frond: {
    id: "frond",
    template: frondTemplate,
    grid: FROND_GRID,
    build: buildFrond,
  },
  crab: {
    id: "crab",
    template: crabTemplate,
    grid: CRAB_GRID,
    build: buildCrab,
  },
  smolder: {
    id: "smolder",
    template: smolderTemplate,
    grid: SMOLDER_GRID,
    build: buildSmolder,
  },
  fox: {
    id: "fox",
    template: foxTemplate,
    grid: FOX_GRID,
    build: buildFox,
  },
  heron: {
    id: "heron",
    template: heronTemplate,
    grid: HERON_GRID,
    build: buildHeron,
  },
  mole: {
    id: "mole",
    template: moleTemplate,
    grid: MOLE_GRID,
    build: buildMole,
  },
  cub: {
    id: "cub",
    template: cubTemplate,
    grid: CUB_GRID,
    build: buildCub,
  },
  boar: {
    id: "boar",
    template: boarTemplate,
    grid: BOAR_GRID,
    build: buildBoar,
  },
  otter: {
    id: "otter",
    template: otterTemplate,
    grid: OTTER_GRID,
    build: buildOtter,
  },
  jerboa: {
    id: "jerboa",
    template: jerboaTemplate,
    grid: JERBOA_GRID,
    build: buildJerboa,
  },
  ray: {
    id: "ray",
    template: rayTemplate,
    grid: RAY_GRID,
    build: buildRay,
  },
  moth: {
    id: "moth",
    template: mothTemplate,
    grid: MOTH_GRID,
    build: buildMoth,
  },
  sprite: {
    id: "sprite",
    template: spriteTemplate,
    grid: SPRITE_GRID,
    build: buildSprite,
  },
  golem: {
    id: "golem",
    template: golemTemplate,
    grid: GOLEM_GRID,
    build: buildGolem,
  },
  wing: {
    id: "wing",
    template: wingTemplate,
    grid: WING_GRID,
    build: buildWing,
  },
  badger: {
    id: "badger",
    template: badgerTemplate,
    grid: BADGER_GRID,
    build: buildBadger,
  },
  frog: {
    id: "frog",
    template: frogTemplate,
    grid: FROG_GRID,
    build: buildFrog,
  },
  pangolin: {
    id: "pangolin",
    template: pangolinTemplate,
    grid: PANGOLIN_GRID,
    build: buildPangolin,
  },
  phoenix: {
    id: "phoenix",
    template: phoenixTemplate,
    grid: PHOENIX_GRID,
    build: buildPhoenix,
  },
  serpent: {
    id: "serpent",
    template: serpentTemplate,
    grid: SERPENT_GRID,
    build: buildSerpent,
  },
  lynx: {
    id: "lynx",
    template: lynxTemplate,
    grid: LYNX_GRID,
    build: buildLynx,
  },
  stag: {
    id: "stag",
    template: stagTemplate,
    grid: STAG_GRID,
    build: buildStag,
  },
  wisp: {
    id: "wisp",
    template: wispTemplate,
    grid: WISP_GRID,
    build: buildWisp,
  },
  rhino: {
    id: "rhino",
    template: rhinoTemplate,
    grid: RHINO_GRID,
    build: buildRhino,
  },
}

export interface Generated {
  dna: Dna
  build: CreatureBuild
  def: ArchetypeDef
}

/**
 * Sample DNA for the archetype at `seed` and assemble its SDF parts.
 * `stage` selects the life-stage variant (default "baby" — byte-identical
 * to the committed artifacts). The DNA itself is stage-independent: the
 * same seed always describes the same individual, only its maturity
 * presentation changes.
 */
export function generate(
  archetypeId: string,
  seed: number,
  stage: Stage = "baby",
): Generated {
  const def = archetypes[archetypeId]
  if (!def) {
    throw new Error(
      `unknown archetype "${archetypeId}" - known: ${Object.keys(archetypes).join(", ")}`,
    )
  }
  const validated = parseStage(stage)
  const dna = sampleDna(def.template, seed)
  return { dna, build: def.build(dna, validated), def }
}
