import type { CreatureBuild } from "./build"
import type { Dna, Template } from "./schema"
import type { Stage } from "./stage"
import { buildWaveBody, type WaveBodySpec } from "./wave_body"

// Basalt Rhino archetype: a heavy, low-set earth charger with a broad barrel,
// pillar legs, basalt plates, and a blunt horned head. Authored on a 56^3 grid
// (y up, +z forward).

export { sampleDna as sampleRhinoDna } from "./sample"

export const RHINO_GRID = 56

export const rhinoTemplate: Template = {
  id: "rhino",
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
      { id: "plate", params: { crestSpread: { min: 0.8, max: 1.25 } } },
      { id: "ridge", params: { crestSpread: { min: 0.8, max: 1.25 } } },
    ],
    tail: [
      { id: "club", params: { tailFlare: { min: 0.8, max: 1.2 } } },
      { id: "stub", params: { tailFlare: { min: 0.8, max: 1.2 } } },
    ],
  },
  palette: { hue: 28, valueJitter: { min: 0.45, max: 0.62 } },
  rarity: [{ id: "gilded", weight: 32 }],
}

const SPEC: WaveBodySpec = {
  id: "rhino",
  grid: RHINO_GRID,
  hue: rhinoTemplate.palette.hue,
  saturation: 0.58,
  bodyY: 12.0,
  bodyFront: 4.0,
  bodyBack: -4.0,
  bodyRadius: 5.8,
  hipY: 8.4,
  legSpread: 4.2,
  legFront: 3.8,
  legBack: -4.0,
  legRadius: 2.1,
  headScale: 1.1,
  neckRise: 0.9,
  tailReach: 4.8,
  tailRise: 1.4,
  wingSpan: 7.0,
  appendage: "plate",
  appendageNames: ["basaltPlateLeft", "basaltPlateRight"],
  juvenileNames: ["cragBudLeft", "cragBudRight"],
  championNames: ["bedrockCrownLeft", "bedrockCrownRight"],
}

export interface RhinoBuild extends CreatureBuild {}

export function buildRhino(dna: Dna, stage: Stage = "baby"): RhinoBuild {
  return buildWaveBody(SPEC, dna, stage)
}
