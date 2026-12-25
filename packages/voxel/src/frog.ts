import type { CreatureBuild } from "./build"
import type { Dna, Template } from "./schema"
import type { Stage } from "./stage"
import { buildWaveBody, type WaveBodySpec } from "./wave_body"

// Surge Frog archetype: a compact, nimble electric hopper with a broad head,
// wide splayed limbs, crackling side fins, and a whipped spark tail. Authored
// on a 56^3 grid (y up, +z forward); the shared wave body plan owns the SDF
// assembly and per-stage invariants.

export { sampleDna as sampleFrogDna } from "./sample"

export const FROG_GRID = 56

export const frogTemplate: Template = {
  id: "frog",
  version: 1,
  proportions: {
    bodyLength: { min: 0.85, max: 1.15 },
    bodyGirth: { min: 0.8, max: 1.1 },
    legLength: { min: 0.82, max: 1.2 },
    neckLength: { min: 0.72, max: 1.12 },
    neckThickness: { min: 0.8, max: 1.15 },
    headSize: { min: 0.9, max: 1.2 },
  },
  styles: {
    crest: [
      { id: "frill", params: { crestSpread: { min: 0.8, max: 1.3 } } },
      { id: "tucked", params: { crestSpread: { min: 0.8, max: 1.3 } } },
    ],
    tail: [
      { id: "spark", params: { tailFlare: { min: 0.75, max: 1.25 } } },
      { id: "curl", params: { tailFlare: { min: 0.75, max: 1.25 } } },
    ],
  },
  palette: { hue: 50, valueJitter: { min: 0.45, max: 0.62 } },
  rarity: [{ id: "gilded", weight: 32 }],
}

const SPEC: WaveBodySpec = {
  id: "frog",
  grid: FROG_GRID,
  hue: frogTemplate.palette.hue,
  saturation: 0.84,
  bodyY: 11.8,
  bodyFront: 2.8,
  bodyBack: -2.8,
  bodyRadius: 4.5,
  hipY: 8.6,
  legSpread: 3.6,
  legFront: 3.2,
  legBack: -3.4,
  legRadius: 1.35,
  headScale: 1.12,
  neckRise: 1.1,
  tailReach: 4.8,
  tailRise: 2.6,
  wingSpan: 8,
  appendage: "leaf",
  appendageNames: ["surgeFinLeft", "surgeFinRight"],
  juvenileNames: ["voltBudLeft", "voltBudRight"],
  championNames: ["arcCrestLeft", "arcCrestRight"],
}

export interface FrogBuild extends CreatureBuild {}

export function buildFrog(dna: Dna, stage: Stage = "baby"): FrogBuild {
  return buildWaveBody(SPEC, dna, stage)
}
