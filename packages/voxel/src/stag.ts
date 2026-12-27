import type { CreatureBuild } from "./build"
import type { Dna, Template } from "./schema"
import type { Stage } from "./stage"
import { buildWaveBody, type WaveBodySpec } from "./wave_body"

// Bloom Stag archetype: a tall plant grazer with a long neck, broad leaf
// antlers, and a short petal tail. Authored on a 56^3 grid (y up, +z forward).

export { sampleDna as sampleStagDna } from "./sample"

export const STAG_GRID = 56

export const stagTemplate: Template = {
  id: "stag",
  version: 1,
  proportions: {
    bodyLength: { min: 0.85, max: 1.15 },
    bodyGirth: { min: 0.85, max: 1.1 },
    legLength: { min: 0.8, max: 1.15 },
    neckLength: { min: 0.72, max: 1.1 },
    neckThickness: { min: 0.85, max: 1.2 },
    headSize: { min: 0.85, max: 1.15 },
  },
  styles: {
    crest: [
      { id: "antler", params: { crestSpread: { min: 0.8, max: 1.25 } } },
      { id: "budding", params: { crestSpread: { min: 0.8, max: 1.25 } } },
    ],
    tail: [
      { id: "petal", params: { tailFlare: { min: 0.8, max: 1.2 } } },
      { id: "stub", params: { tailFlare: { min: 0.8, max: 1.2 } } },
    ],
  },
  palette: { hue: 110, valueJitter: { min: 0.45, max: 0.62 } },
  rarity: [{ id: "gilded", weight: 32 }],
}

const SPEC: WaveBodySpec = {
  id: "stag",
  grid: STAG_GRID,
  hue: stagTemplate.palette.hue,
  saturation: 0.64,
  bodyY: 13.4,
  bodyFront: 3.8,
  bodyBack: -3.8,
  bodyRadius: 4.8,
  hipY: 9.8,
  legSpread: 3.4,
  legFront: 3.8,
  legBack: -4.0,
  legRadius: 1.6,
  headScale: 1.0,
  neckRise: 3.2,
  tailReach: 4.6,
  tailRise: 2.4,
  wingSpan: 8.6,
  appendage: "leaf",
  appendageNames: ["bloomAntlerLeft", "bloomAntlerRight"],
  juvenileNames: ["petalBudLeft", "petalBudRight"],
  championNames: ["canopyCrownLeft", "canopyCrownRight"],
}

export interface StagBuild extends CreatureBuild {}

export function buildStag(dna: Dna, stage: Stage = "baby"): StagBuild {
  return buildWaveBody(SPEC, dna, stage)
}
