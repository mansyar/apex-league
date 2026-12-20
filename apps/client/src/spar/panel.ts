/**
 * The spar screen build (spar_modules split, Espresso Trailkeeper Phase 4):
 * public facade over `panel-parts.ts`, keeping the existing import surface
 * (`buildSparPanel`, `SparSetupSeam`, `SparPanelSetupRefs`, `sparChipState`,
 * `syncSparChip`) unchanged for spar.ts and the panel tests.
 */
export {
  buildSparPanel,
  type RuleChoice,
  type SparPanelSetupRefs,
  type SparSetupSeam,
  sparChipState,
  syncSparChip,
} from "./panel-parts"
export type { SparPanelRefs } from "./types"
