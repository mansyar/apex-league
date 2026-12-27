import type { CreatureBuild } from "./build"
import type { Dna, Template } from "./schema"
import type { Stage } from "./stage"
import { buildWaveBody, type WaveBodySpec } from "./wave_body"

// Reef Serpent archetype: a long, low-slung water coil with reef fins, a
// trailing tail, and a narrow head. Authored on a 56^3 grid (y up, +z forward).

export { sampleDna as sampleSerpentDna } from "./sample"

export const SERPENT_GRID = 56

export const serpentTemplate: Template = {
  id: "serpent",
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
      { id: "reef", params: { crestSpread: { min: 0.8, max: 1.25 } } },
      { id: "tucked", params: { crestSpread: { min: 0.8, max: 1.25 } } },
    ],
    tail: [
      { id: "coil", params: { tailFlare: { min: 0.8, max: 1.2 } } },
      { id: "sweep", params: { tailFlare: { min: 0.8, max: 1.2 } } },
    ],
  },
  palette: { hue: 205, valueJitter: { min: 0.45, max: 0.62 } },
  rarity: [{ id: "gilded", weight: 32 }],
}

const SPEC: WaveBodySpec = {
  id: "serpent",
  grid: SERPENT_GRID,
  hue: serpentTemplate.palette.hue,
  saturation: 0.62,
  bodyY: 10.5,
  bodyFront: 5.4,
  bodyBack: -5.4,
  bodyRadius: 4.1,
  hipY: 8.2,
  legSpread: 2.6,
  legFront: 3.8,
  legBack: -4.2,
  legRadius: 1.25,
  headScale: 0.9,
  neckRise: 1.8,
  tailReach: 8.4,
  tailRise: 1.8,
  wingSpan: 6.0,
  appendage: "plate",
  appendageNames: ["reefFinLeft", "reefFinRight"],
  juvenileNames: ["coralBudLeft", "coralBudRight"],
  championNames: ["tideCrownLeft", "tideCrownRight"],
}

export interface SerpentBuild extends CreatureBuild {}

export function buildSerpent(dna: Dna, stage: Stage = "baby"): SerpentBuild {
  return buildWaveBody(SPEC, dna, stage)
}
