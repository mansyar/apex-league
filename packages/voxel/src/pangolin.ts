import type { CreatureBuild } from "./build"
import type { Dna, Template } from "./schema"
import type { Stage } from "./stage"
import { buildWaveBody, type WaveBodySpec } from "./wave_body"

// Flint Pangolin archetype: a sturdy earth striker with layered shoulder
// plates, a low armored barrel, thick legs, and a heavy plated tail. Authored
// on a 56^3 grid (y up, +z forward); the shared wave body plan owns the SDF
// assembly and per-stage invariants.

export { sampleDna as samplePangolinDna } from "./sample"

export const PANGOLIN_GRID = 56

export const pangolinTemplate: Template = {
  id: "pangolin",
  version: 1,
  proportions: {
    bodyLength: { min: 0.85, max: 1.15 },
    bodyGirth: { min: 0.84, max: 1.1 },
    legLength: { min: 0.8, max: 1.18 },
    neckLength: { min: 0.72, max: 1.14 },
    neckThickness: { min: 0.84, max: 1.18 },
    headSize: { min: 0.85, max: 1.15 },
  },
  styles: {
    crest: [
      { id: "plate", params: { crestSpread: { min: 0.8, max: 1.25 } } },
      { id: "tucked", params: { crestSpread: { min: 0.8, max: 1.25 } } },
    ],
    tail: [
      { id: "slab", params: { tailFlare: { min: 0.8, max: 1.25 } } },
      { id: "ridge", params: { tailFlare: { min: 0.8, max: 1.25 } } },
    ],
  },
  palette: { hue: 28, valueJitter: { min: 0.45, max: 0.62 } },
  rarity: [{ id: "gilded", weight: 32 }],
}

const SPEC: WaveBodySpec = {
  id: "pangolin",
  grid: PANGOLIN_GRID,
  hue: pangolinTemplate.palette.hue,
  saturation: 0.72,
  bodyY: 12.6,
  bodyFront: 3.1,
  bodyBack: -3.1,
  bodyRadius: 5,
  hipY: 9,
  legSpread: 3.6,
  legFront: 3.4,
  legBack: -3.6,
  legRadius: 1.75,
  headScale: 0.96,
  neckRise: 1.6,
  tailReach: 7,
  tailRise: 2.8,
  wingSpan: 7.8,
  appendage: "plate",
  appendageNames: ["flintPlateLeft", "flintPlateRight"],
  juvenileNames: ["shaleScaleLeft", "shaleScaleRight"],
  championNames: ["ridgeCrownLeft", "ridgeCrownRight"],
}

export interface PangolinBuild extends CreatureBuild {}

export function buildPangolin(dna: Dna, stage: Stage = "baby"): PangolinBuild {
  return buildWaveBody(SPEC, dna, stage)
}
