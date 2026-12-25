import type { CreatureBuild } from "./build"
import type { Dna, Template } from "./schema"
import type { Stage } from "./stage"
import { buildWaveBody, type WaveBodySpec } from "./wave_body"

// Loam Badger archetype: a broad-shouldered, low-slung plant bruiser with a
// thick barrel, pillar legs, moss-mantled flanks, and a stubby leaf tail.
// Authored on a 56^3 grid (y up, +z forward); the shared wave body plan owns
// the SDF assembly and per-stage invariants.

export { sampleDna as sampleBadgerDna } from "./sample"

export const BADGER_GRID = 56

export const badgerTemplate: Template = {
  id: "badger",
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
      { id: "mantle", params: { crestSpread: { min: 0.8, max: 1.25 } } },
      { id: "tucked", params: { crestSpread: { min: 0.8, max: 1.25 } } },
    ],
    tail: [
      { id: "wedge", params: { tailFlare: { min: 0.8, max: 1.2 } } },
      { id: "stub", params: { tailFlare: { min: 0.8, max: 1.2 } } },
    ],
  },
  palette: { hue: 110, valueJitter: { min: 0.45, max: 0.62 } },
  rarity: [{ id: "gilded", weight: 32 }],
}

const SPEC: WaveBodySpec = {
  id: "badger",
  grid: BADGER_GRID,
  hue: badgerTemplate.palette.hue,
  saturation: 0.66,
  bodyY: 12.2,
  bodyFront: 3.3,
  bodyBack: -3.3,
  bodyRadius: 5.2,
  hipY: 8.8,
  legSpread: 3.8,
  legFront: 3.5,
  legBack: -3.7,
  legRadius: 1.85,
  headScale: 1,
  neckRise: 1.4,
  tailReach: 5.4,
  tailRise: 2.2,
  wingSpan: 7.4,
  appendage: "leaf",
  appendageNames: ["loamMantleLeft", "loamMantleRight"],
  juvenileNames: ["rootTuftLeft", "rootTuftRight"],
  championNames: ["thornCrownLeft", "thornCrownRight"],
}

export interface BadgerBuild extends CreatureBuild {}

export function buildBadger(dna: Dna, stage: Stage = "baby"): BadgerBuild {
  return buildWaveBody(SPEC, dna, stage)
}
