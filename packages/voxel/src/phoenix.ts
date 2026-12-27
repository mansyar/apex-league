import type { CreatureBuild } from "./build"
import type { Dna, Template } from "./schema"
import type { Stage } from "./stage"
import { buildWaveBody, type WaveBodySpec } from "./wave_body"

// Cinder Phoenix archetype: a tall, slow-rising firebird with a high neck,
// wide solar wings, and a long plume tail. Authored on a 56^3 grid (y up, +z
// forward) with the shared wave body plan owning SDF assembly.

export { sampleDna as samplePhoenixDna } from "./sample"

export const PHOENIX_GRID = 56

export const phoenixTemplate: Template = {
  id: "phoenix",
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
      { id: "solar", params: { crestSpread: { min: 0.8, max: 1.25 } } },
      { id: "folded", params: { crestSpread: { min: 0.8, max: 1.25 } } },
    ],
    tail: [
      { id: "plume", params: { tailFlare: { min: 0.8, max: 1.2 } } },
      { id: "sweep", params: { tailFlare: { min: 0.8, max: 1.2 } } },
    ],
  },
  palette: { hue: 18, valueJitter: { min: 0.45, max: 0.62 } },
  rarity: [{ id: "gilded", weight: 32 }],
}

const SPEC: WaveBodySpec = {
  id: "phoenix",
  grid: PHOENIX_GRID,
  hue: phoenixTemplate.palette.hue,
  saturation: 0.72,
  bodyY: 13.4,
  bodyFront: 3.0,
  bodyBack: -3.0,
  bodyRadius: 4.6,
  hipY: 9.2,
  legSpread: 3.2,
  legFront: 3.0,
  legBack: -3.2,
  legRadius: 1.5,
  headScale: 0.95,
  neckRise: 2.4,
  tailReach: 7.2,
  tailRise: 3.4,
  wingSpan: 9.5,
  appendage: "feather",
  appendageNames: ["solarWingLeft", "solarWingRight"],
  juvenileNames: ["emberTuftLeft", "emberTuftRight"],
  championNames: ["sunCrestLeft", "sunCrestRight"],
}

export interface PhoenixBuild extends CreatureBuild {}

export function buildPhoenix(dna: Dna, stage: Stage = "baby"): PhoenixBuild {
  return buildWaveBody(SPEC, dna, stage)
}
