import type { CreatureBuild } from "./build"
import type { Dna, Template } from "./schema"
import type { Stage } from "./stage"
import { buildWaveBody, type WaveBodySpec } from "./wave_body"

// Zephyr Lynx archetype: a lithe, long-legged wind runner with a cloud ruff,
// tufted ears, and an upright tail. Authored on a 56^3 grid (y up, +z forward).

export { sampleDna as sampleLynxDna } from "./sample"

export const LYNX_GRID = 56

export const lynxTemplate: Template = {
  id: "lynx",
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
      { id: "ruff", params: { crestSpread: { min: 0.8, max: 1.25 } } },
      { id: "sleek", params: { crestSpread: { min: 0.8, max: 1.25 } } },
    ],
    tail: [
      { id: "plume", params: { tailFlare: { min: 0.8, max: 1.2 } } },
      { id: "whip", params: { tailFlare: { min: 0.8, max: 1.2 } } },
    ],
  },
  palette: { hue: 165, valueJitter: { min: 0.45, max: 0.62 } },
  rarity: [{ id: "gilded", weight: 32 }],
}

const SPEC: WaveBodySpec = {
  id: "lynx",
  grid: LYNX_GRID,
  hue: lynxTemplate.palette.hue,
  saturation: 0.6,
  bodyY: 13.0,
  bodyFront: 3.6,
  bodyBack: -3.6,
  bodyRadius: 4.3,
  hipY: 10.8,
  legSpread: 3.1,
  legFront: 3.6,
  legBack: -3.8,
  legRadius: 1.5,
  headScale: 1.02,
  neckRise: 2.0,
  tailReach: 5.8,
  tailRise: 3.0,
  wingSpan: 6.4,
  appendage: "feather",
  appendageNames: ["cloudRuffLeft", "cloudRuffRight"],
  juvenileNames: ["gustTuftLeft", "gustTuftRight"],
  championNames: ["squallCrestLeft", "squallCrestRight"],
}

export interface LynxBuild extends CreatureBuild {}

export function buildLynx(dna: Dna, stage: Stage = "baby"): LynxBuild {
  return buildWaveBody(SPEC, dna, stage)
}
