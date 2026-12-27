# Roster Wave 6 toward 40 species — Implementation Plan

> **Branch:** `feat/20261227-roster-wave-6`
> **Base:** `main` @ `b6ff97bc86937a43b78cf7ffcf412aac77a17297`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Sim catalog, specials, and same-element mastery recipes

- **Goal:** 30 species (5 per element), 60 specials, 21 recipes; nursery-only same-element mastery with no RNG drift and `SAVE_VERSION` 27.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-4, AC-1, AC-2, AC-4
- **Touches:** `packages/sim/src/species/discovery.ts`, `packages/sim/src/species/discovery-wave6.ts`, `packages/sim/src/species/catalog.ts`, `packages/sim/src/battle/moves.ts`, `packages/sim/src/breeding/discovery.ts`, `packages/sim/src/breeding/*.test.ts`, `packages/sim/src/roster-wave-4.sweep.test.ts`
- **Verification:** `bun test packages/sim/src/breeding packages/sim/src/battle/moves.test.ts packages/sim/src/roster-wave-4.sweep.test.ts && bun run check && bun run lint`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 1ff17e49
- **Evidence:** conductor/tracks/20261227-roster-wave-6/verification/phase-1.md

- [x] **P1.T1: Append 12 element-true specials (48→60)** — covers: FR-4
  - [x] **P1.T1.1:** Add one 14/99/1 and one 15/80/2 special per element after the existing 48; assert first-48 ID order unchanged
- [x] **P1.T2: Add 6 discovery species with split catalog** — covers: FR-1
  - [x] **P1.T2.1:** Create `species/discovery-wave6.ts` with the approved 6 identities, temperaments, stat envelopes, and re-export from `discovery.ts`
  - [x] **P1.T2.2:** Compose distinct six-move kits within element vocabulary (excluding own signatures) that clear the unchanged sustained-score band
  - [x] **P1.T2.3:** Update catalog/sweep assertions to 30 species, 5 per element, no `rewardFromTier`, `SAVE_VERSION` 27
- [x] **P1.T3: Add 6 same-element mastery recipes** — covers: FR-2
  - [x] **P1.T3.1:** Pure order-independent element lookup in `breeding/discovery.ts`, cross-element precedence, `speciesOptions` includes discovery
  - [x] **P1.T3.2:** Update `breeding/discovery.test.ts` and `breeding.test.ts` for 21 recipes, both parent orders, and unchanged drift RNG stream

## Phase 2: Branch catalog and 30/30 balance

- **Goal:** 42 discovery branch forms (12 new), 60/60 unique signatures, all 30 rows inside unchanged balance bands.
- **Depends on:** Phase 1
- **Covers:** FR-3, NFR-1, AC-3, AC-6
- **Touches:** `packages/sim/src/branch-catalog/discoveries.ts`, `packages/sim/src/branch-catalog/discoveries-wave6.ts`, `packages/sim/src/battle/continuous/balance-report.test.ts`, `scripts/balance.ts`
- **Verification:** `bun run balance && bun test packages/sim/src/branch-catalog && bun run check`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** d30b8760
- **Evidence:** conductor/tracks/20261227-roster-wave-6/verification/phase-2.md

- [x] **P2.T1: Add 12 champion branch forms** — covers: FR-3
  - [x] **P2.T1.1:** Two forms per new species (offense/defense) on 11 juvenile / 22 champion budgets with approved signatures and element accent hues
  - [x] **P2.T1.2:** Split into `discoveries-wave6.ts`, re-export, and assert 60/60 unique signatures plus own-kit exclusion
- [x] **P2.T2: Verify 30/30 under unchanged gates** — covers: NFR-1
  - [x] **P2.T2.1:** Run `bun run balance`; tune only the 6 new stat bounds/kit compositions inside authored envelopes
  - [x] **P2.T2.2:** Update balance-report expectations to 30 rows / 90 pairs without changing threshold constants

## Phase 3: Voxel archetypes, deterministic artifacts, and caps

- **Goal:** 6 dedicated archetypes + 18 seed-42 GLB+manifest pairs; 72 existing pair and prop digests byte-identical; 90 determinism pairs; caps green.
- **Depends on:** Phase 2
- **Covers:** FR-5, NFR-2, NFR-3, AC-5
- **Touches:** `packages/voxel/src/archetype.ts`, `packages/voxel/src/index.ts`, `packages/voxel/src/phoenix.ts`, `packages/voxel/src/serpent.ts`, `packages/voxel/src/lynx.ts`, `packages/voxel/src/stag.ts`, `packages/voxel/src/wisp.ts`, `packages/voxel/src/rhino.ts`, `artifacts/**`, `apps/client/src/art/**`
- **Verification:** `bun run gate:determinism && bun run test:fuzz && bun test packages/voxel/src/module-size.test.ts`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** ebc6578e
- **Evidence:** conductor/tracks/20261227-roster-wave-6/verification/phase-3.md

- [x] **P3.T1: Author 6 voxel archetypes** — covers: FR-5
  - [x] **P3.T1.1:** Voxel sources, grids, budgets, body profiles, choreography, and proportion entries within the 24 KB per-file cap
  - [x] **P3.T1.2:** Register in `archetype.ts`/`index.ts` and add archetype unit tests
- [x] **P3.T2: Generate 18 seed-42 GLB+manifest pairs** — covers: FR-5, NFR-2
  - [x] **P3.T2.1:** Emit `<archetype>-42{,-juvenile,-champion}.glb` + `.manifest.json` and wire client manifest registry
  - [x] **P3.T2.2:** Assert 72 existing pair + prop digests byte-identical and gate covers 90 pairs
- [x] **P3.T3: Enforce caps and fuzz hygiene** — covers: NFR-3
  - [x] **P3.T3.1:** Run `bun run test:fuzz` and `module-size.test.ts`; split any file approaching a cap

## Phase 4: Docs, UI copy, and integrated verification

- **Goal:** README roster 30, coach-voice mastery copy, updated truth pins, and full gate + three-viewport visual evidence.
- **Depends on:** Phase 3
- **Covers:** FR-6, NFR-4, AC-6, AC-7
- **Touches:** `README.md`, `apps/client/src/**`, `scripts/doc-truth.test.ts`, `conductor/tracks/20261227-roster-wave-6/verification/`
- **Verification:** `bun run verify && bun run build && bun run balance && bun run test:ui:smoke`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 9bb9e88c
- **Evidence:** conductor/tracks/20261227-roster-wave-6/verification/phase-4.md

- [x] **P4.T1: Update docs and truth pins** — covers: FR-6
  - [x] **P4.T1.1:** Update README Phase 3 roster to 30 and describe same-element mastery; keep `SAVE_VERSION` 27 in README and `docs/save-schema.md`
  - [x] **P4.T1.2:** Add ≤2-sentence coach-voice Handbook/UI copy with non-color cues; update `scripts/doc-truth.test.ts` for 30 species / 60 signatures
- [x] **P4.T2: Record integrated verification and visuals** — covers: NFR-4, AC-6, AC-7
  - [x] **P4.T2.1:** Run full gate + `bun run test:fuzz` and capture 1440×900, 393×852, 852×393 visuals with clean console and no occlusion

<!--
Review fixes are appended by `conductor-review` as:

## Phase R1: Review Fixes

- **Goal:** Resolve review findings ...
- **Depends on:** Phase 4
- **Covers:** review findings
- **Touches:** ...
- **Verification:** ...
- **Status:** pending

- [ ] **R1.T1: Resolve <finding ID>** - covers: <finding ID>
-->
