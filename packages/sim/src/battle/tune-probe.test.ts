import { describe, expect, test } from "bun:test"
import { getSpecies } from "../species/catalog"

// Roster Wave 2 and Wave 5 pin the authored stat envelopes chosen by the
// balance search, including the owner-approved existing-bound retunes. The
// envelopes are deliberately narrow: the matrix measures each species at its
// midpoint, so drifting a bound can push a record outside its statistical band.
const ENVELOPES = {
  thornvolt: { hp: [145, 155], atk: [14, 16], def: [8, 10], spd: [14, 16] },
  siltback: { hp: [160, 190], atk: [12, 15], def: [12, 15], spd: [6, 9] },
  emberwing: { hp: [135, 165], atk: [15, 18], def: [6, 9], spd: [13, 16] },
  voltfox: { hp: [144, 174], atk: [9, 12], def: [6, 9], spd: [10, 14] },
  embercub: { hp: [152, 181], atk: [9, 13], def: [8, 11], spd: [8, 11] },
  loam_badger: { hp: [152, 160], atk: [10, 12], def: [11, 13], spd: [6, 8] },
  surge_frog: { hp: [142, 164], atk: [13, 16], def: [7, 10], spd: [13, 16] },
  flint_pangolin: {
    hp: [144, 162],
    atk: [11, 13],
    def: [10, 12],
    spd: [8, 10],
  },
  fernstag: { hp: [161, 190], atk: [10, 14], def: [8, 11], spd: [11, 15] },
  electric_hound: {
    hp: [159, 171],
    atk: [10, 16],
    def: [4, 10],
    spd: [12, 16],
  },
  reefclaw: { hp: [157, 186], atk: [9, 12], def: [8, 12], spd: [4, 7] },
  spark_ray: { hp: [150, 164], atk: [16, 19], def: [8, 11], spd: [15, 16] },
} as const

describe("Roster Wave 2 and Wave 5 authored stat envelopes", () => {
  for (const [id, bounds] of Object.entries(ENVELOPES)) {
    test(`${id} keeps its authored bounds`, () => {
      expect(getSpecies(id)?.statBounds).toEqual(bounds)
    })
  }
})
