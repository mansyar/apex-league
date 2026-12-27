import type { CreatureBuild } from "./build"
import type { Dna, Template } from "./schema"
import type { Stage } from "./stage"
import { buildWaveBody, type WaveBodySpec } from "./wave_body"

// Thunder Wisp archetype: a small, bright electric floater with a high neck,
// slim legs, and a high-reaching discharge tail. Authored on a 56^3 grid
// (y up, +z forward).

export { sampleDna as sampleWispDna } from "./sample"

export const WISP_GRID = 56

export const wispTemplate: Template = {
  id: "wisp",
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
      { id: "arc", params: { crestSpread: { min: 0.8, max: 1.25 } } },
      { id: "quiet", params: { crestSpread: { min: 0.8, max: 1.25 } } },
    ],
    tail: [
      { id: "spark", params: { tailFlare: { min: 0.8, max: 1.2 } } },
      { id: "thread", params: { tailFlare: { min: 0.8, max: 1.2 } } },
    ],
  },
  palette: { hue: 50, valueJitter: { min: 0.45, max: 0.62 } },
  rarity: [{ id: "gilded", weight: 32 }],
}

const SPEC: WaveBodySpec = {
  id: "wisp",
  grid: WISP_GRID,
  hue: wispTemplate.palette.hue,
  saturation: 0.76,
  bodyY: 12.0,
  bodyFront: 2.4,
  bodyBack: -2.4,
  bodyRadius: 4.0,
  hipY: 8.6,
  legSpread: 2.4,
  legFront: 2.4,
  legBack: -2.6,
  legRadius: 1.2,
  headScale: 0.95,
  neckRise: 2.6,
  tailReach: 5.2,
  tailRise: 3.8,
  wingSpan: 7.2,
  appendage: "feather",
  appendageNames: ["arcWispLeft", "arcWispRight"],
  juvenileNames: ["sparkBudLeft", "sparkBudRight"],
  championNames: ["thunderCrestLeft", "thunderCrestRight"],
}

export interface WispBuild extends CreatureBuild {}

export function buildWisp(dna: Dna, stage: Stage = "baby"): WispBuild {
  return buildWaveBody(SPEC, dna, stage)
}
