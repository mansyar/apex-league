# Roster Wave 5 (Plant/Electric/Earth Discovery) — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Roster Wave 5 adds three original breeding-discovery species to the deployed
Apex League slice — **Loam Badger** (`loam_badger`, `plant`, archetype
`badger`), **Surge Frog** (`surge_frog`, `electric`, archetype `frog`), and
**Flint Pangolin** (`flint_pangolin`, `earth`, archetype `pangolin`) — taking
the roster from 21 to **24 species** (4 evenly per element across all 6
elements). It closes the final three unused cross-element pairs in `RECIPES`
(12 → 15/15) and claims the final six unclaimed specials in the 48-move
catalog (42 → 48/48 unique branch signatures). Each line ships with a
dedicated voxel archetype, deterministic seed-42 artifacts, full lifecycle
parity, and client discoverability through the existing Handbook and Gallery
seams. No save-schema, `SIM_VERSION`, or dependency changes (`SAVE_VERSION`
stays 27).

## Problem / Motivation

The product vision targets 20–40 original species in three-stage branching
evolution trees. Currently 21 species exist, with an element imbalance: Fire,
Water, and Wind each have 4 species while Plant, Electric, and Earth have 3.
That leaves exactly 3 unused cross-element breeding pairs (`plant+earth`,
`water+electric`, `electric+earth`) and exactly 6 unclaimed branch signature
moves (2 each in Plant, Electric, and Earth). Completing this wave balances
every element at 4 species and exhausts both matrices without altering the
simulation or save contract.

## Goals & Success Metrics

- **Goal:** ship three new breeding-discovery lines to reach a balanced
  24-species roster (4 per element) with 15/15 cross-element recipes and
  48/48 unique branch signatures, preserving all correctness and balance
  guarantees.
- **Metric:** `ALL_SPECIES.length === 24` (4 per element); `RECIPES.length ===
  15`; 48/48 unique branch signatures; `bun run verify && bun run build`,
  `bun run balance` (24/24 ok, unchanged gates), `bun run gate:determinism`
  (72 creature pairs + prop digests byte-identical), and `bun run test:fuzz`
  all exit 0; desktop (`1440×900`), portrait (`393×852`), and landscape
  (`852×393`) captures show zero console errors/warnings and no horizontal
  scroll.

## Scope

### In Scope

- Three new discovery species in `DISCOVERY_SPECIES` (`available: false`, no
  `rewardFromTier`):
  - `loam_badger` / **Loam Badger** / primary `plant` / archetype `badger` /
    recipe `plant + earth` / role bulky bruiser (`slow`) / signatures
    `thorn_volley`, `vine_lash` / kit `seed_shot`, `spore_burst`,
    `bramble_dart`, `root_quake`, `thorn_charge`, `bramble_guard`.
  - `surge_frog` / **Surge Frog** / primary `electric` / archetype `frog` /
    recipe `water + electric` / role nimble trickster (`obedient`) /
    signatures `static_jolt`, `volt_dash` / kit `arc_shot`, `storm_bolt`,
    `ion_dart`, `gigavolt`, `storm_surge`, `ion_wall`.
  - `flint_pangolin` / **Flint Pangolin** / primary `earth` / archetype
    `pangolin` / recipe `electric + earth` / role sturdy striker (`rush`) /
    signatures `pebble_shot`, `dust_devil` / kit `clay_burst`, `boulder_toss`,
    `sand_blast`, `tectonic_slam`, `quake_stomp`, `basalt_guard`.
- Three fixed, order-independent breeding recipes added to the frozen
  `RECIPES` table (`plant+earth`, `water+electric`, `electric+earth`), with no
  same-element recipes and no collisions with the 12 existing pairs.
- Six new branch forms (2 per new species: offense + defense, 11 juvenile /
  22 champion effective-stat budget) claiming the final 6 unclaimed specials
  in the 48-move catalog.
- Three dedicated voxel archetypes (`badger`, `frog`, `pangolin`) with
  templates, grids, exports, proportion budgets, `BODY_PROFILES` rows,
  choreography entries, fuzz boundary/budget/determinism shards, and 9 new
  seed-42 GLB + manifest pairs (preserving all 63 existing pairs
  byte-identically).
- Client discoverability through the existing derived Handbook and Gallery
  seams (no duplicated client-side recipe table or hardcoded species list),
  plus updating the `README.md` roster count (`21 → 24`) to satisfy
  `scripts/doc-truth.test.ts` and syncing `conductor/tech-stack.md` in doc
  sync.
- Desktop `1440×900`, portrait `393×852`, and landscape `852×393` visual
  evidence of the changed surfaces with zero console errors/warnings and no
  horizontal scroll.
- Committed phase verification reports recording exact commands, counts,
  balance figures, artifact hashes, and screenshot paths.

### Out of Scope

- Any change to `SIM_VERSION`, `SAVE_VERSION` (stays 27), save migrations,
  dependency manifests, balance gate thresholds, cap-share/decisive/cap-quality
  fences, or the D‑1 pacing debt pin.
- Broad retuning of existing species stat bounds. Per owner decision, a
  narrowly scoped exception permits the minimum evidence-demonstrated
  stat-bound-only adjustment on existing rows if needed to pass 24/24 with
  unchanged gates, thresholds, fences, and assertions.
- New move mechanics or effects.
- Boss-pairing refreshes.
- Starter, reward, or gift acquisition paths for the new species.
- Ghost, leaderboard, or Live PvP changes.
- Physical hardware device-lab verification (`RM-2`).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Add `loam_badger`, `surge_frog`, and `flint_pangolin` to `DISCOVERY_SPECIES` with the fixed IDs, display names, primary elements, archetype IDs, temperaments, six-move kits, and authored stat envelopes above. Each stays `available: false` and has no `rewardFromTier`. | must |
| FR-2 | Add the three unordered element recipes `plant+earth -> loam_badger`, `water+electric -> surge_frog`, and `electric+earth -> flint_pangolin` to the frozen `RECIPES` table. Lookup remains order-independent, same-element pairs never match, no collisions occur, and `speciesOptions` appends each discovered line once (15/15 cross-element pairs covered). | must |
| FR-3 | Add two branch forms per new species to the branch catalog using the established 11 juvenile / 22 champion effective-stat budget. The six signature moves must be the exact remaining element-true specials (`thorn_volley`/`vine_lash`, `static_jolt`/`volt_dash`, `pebble_shot`/`dust_devil`), absent from each species' own kit, and globally unique across all 48 branch forms. | must |
| FR-4 | Register `badger`, `frog`, and `pangolin` as voxel archetypes with templates, grids, exports, proportion budgets, `BODY_PROFILES` rows, choreography entries, and boundary/budget/determinism fuzz shards. | must |
| FR-5 | Author nine new seed-42 artifact pairs (three archetypes × baby/juvenile/champion) through the documented determinism writer, leaving all 63 existing artifact pairs and prop digests byte-identical. | must |
| FR-6 | Clear the unchanged balance gate at 24/24 species. Tuning may adjust the three new species' stat bounds within their authored envelopes and, under the owner-approved exception, apply the minimum evidence-demonstrated stat-bound-only tweak to existing rows needed to keep every row inside its statistical band. No global gate, threshold, fence, or assertion may change. The pacing debt test and its diagnostic population must continue to measure the original 15-species roster. | must |
| FR-7 | Expose all three new recipes and species through the existing Handbook and Gallery derived seams without a duplicated client recipe table or hardcoded species list; update `README.md` roster count (`21 → 24`) so `scripts/doc-truth.test.ts` stays green. | must |
| FR-8 | Capture visual evidence at desktop `1440×900`, portrait `393×852`, and landscape `852×393` showing the new recipes/creatures, with zero console errors or warnings and no horizontal scroll (`scrollWidth == clientWidth`). | must |
| FR-9 | Keep all changes within approved sim, voxel, artifact, client, doc, and Conductor evidence paths; re-prove `verify`, `build`, `balance`, `gate:determinism`, and `test:fuzz` exit 0 at the final head. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | `SIM_VERSION` and `SAVE_VERSION` (27) stay unchanged; all 63 existing artifact pairs and prop digests remain byte-identical; no new dependencies. |
| NFR-2 | Module-size caps hold: `apps/client/src`, `packages/sim/src`, `scripts/ui-regression`, and client CSS at or under 16 KB raw bytes; `apps/server/src` and the five client voxel-worker modules at or under 12 KB; `packages/voxel/src` at or under 24 KB. |
| NFR-3 | No balance-gate weakening, fence moves, dependency additions, save-schema migrations, or pacing debt-pin modifications. |
| NFR-4 | New kits remain inside the shipped sustained-score band and every move stays inside the shipped damage band. |
| NFR-5 | UX Principle 8 holds at `393×852` and `852×393` (no horizontal scroll, no occluded controls, readable text, clean console); element hue contract honored (Plant 110°, Electric 50°, Earth 28°); gilded rarity remains cosmetic-only. |
| NFR-6 | Verification evidence records exact commands, counts, balance figures, artifact hashes, screenshot paths, and any minimal existing-row stat-bound tweak rationale. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `ALL_SPECIES.length === 24` with exactly 4 species per element across all 6 elements; the three new IDs, names, elements, archetypes, temperaments, kits, and envelopes are present in `DISCOVERY_SPECIES` with `available: false` and no `rewardFromTier`. | FR-1 |
| AC-2 | `RECIPES.length === 15` (all 15 unordered cross-element pairs covered); all three new recipes resolve in both parent orders; no same-element pair matches; no collisions; `speciesOptions` adds each discovered line once. | FR-2 |
| AC-3 | Six new branch forms exist (11/22 budget); all 48 branch signatures are globally unique, element-true, and absent from their own species' kit. | FR-3 |
| AC-4 | `badger`, `frog`, and `pangolin` are registered, exported, budgeted, body-profiled, choreographed, and covered by fuzz shards; all proportion, boundary, budget, and determinism fuzz tests pass. | FR-4 |
| AC-5 | Nine new seed-42 artifact pairs are committed (`{badger,frog,pangolin}-42*`); `bun run gate:determinism` reports all 72 pairs and prop digests byte-identical with the 63 existing pairs unchanged. | FR-5 |
| AC-6 | `bun run balance` reports 24/24 species ok with all global gates ok, no waivers, unchanged thresholds/fences/assertions, only minimal evidence-demonstrated existing-row stat-bound adjustments if needed, and the baseline-15 pacing debt pin intact. | FR-6 |
| AC-7 | Handbook and Gallery derive and render the three new recipes/archetypes without duplicated recipe tables or hardcoded species lists; `scripts/doc-truth.test.ts` passes with `README.md` documenting 24 species. | FR-7 |
| AC-8 | Desktop `1440×900`, portrait `393×852`, and landscape `852×393` screenshots exist; console shows zero errors/warnings; `scrollWidth == clientWidth` at `393px` and `852px`. | FR-8 |
| AC-9 | `bun run verify && bun run build`, `bun run balance`, `bun run gate:determinism`, and `bun run test:fuzz` all exit 0 at the final head. | FR-9 |
| AC-10 | Scope proof confirms only approved paths changed and `SIM_VERSION`, `SAVE_VERSION`, dependency manifests, balance gates, fences, and pacing debt pin are untouched. | FR-9, NFR-3 |

## Edge Cases

- **Mirror / same-element pairs:** must never match any recipe.
- **New × new crosses:** element-level recipes fire consistently (e.g., `loam_badger` × `surge_frog` is `plant+electric -> thornvolt`).
- **Module-size headroom:** `packages/sim/src/branch-catalog/discoveries.ts` is currently ~9.4 KB; adding six forms may keep it under 16 KB or merit splitting into a wave submodule rather than requesting any cap change.
- **Balance-matrix widening:** if moving from 21 to 24 pushes an existing edge row out of band, tune the three new species first; only if no in-envelope solution exists, apply the minimum evidence-demonstrated stat-bound-only tweak to affected existing rows and record the justification in `verification/phase-1.md`.
- **Pacing debt pin:** keep excluding all wave-1, wave-2, and wave-5 discovery IDs from the diagnostic baseline-15 population as needed so the original 15-species measurement remains intact.
- **Test wall-clock headroom:** if any heavy 24-species test needs extra timeout headroom, adjust timeout only — never assertions, seeds, fixtures, budgets, or gates.
- **Mobile gallery/handbook layout:** ensure no horizontal overflow at `393×852` or `852×393` when displaying 24 species / 15 recipes.

## Dependencies

- **Tracks:** none (builds on merged `main`).
- **External:** none.

## Open Questions & Assumptions

- **Owner decision (2026-12-25, Option A — sustained-score blocker resolution):** Because all three originally assigned Wave 5 kits scored strictly below the unchanged shipped sustained-score floor (`29.0167`) while keeping 48/48 unique signatures and own-kit exclusion (`loam_badger: 27.8267`, `surge_frog: 28.7667`, `flint_pangolin: 28.7667`), the owner approved reassigning one branch signature per element with an existing non-boss line so the unchanged `[29.0167, 32.6967]` gate, 48/48 global signature uniqueness, 4 species per element, 15/15 recipes, move stats, `plant_ox`, and bosses `hesse`/`thessa` all remain intact (without renumbering any FR/NFR/AC IDs, matching Wave 2 precedent):
  1. **Plant (`loam_badger` ↔ `fernstag`):** `loam_badger` claims `thorn_volley` + `root_quake` (excludes them; sustained score **`29.0167`**; kit swaps `vine_lash` in and `root_quake` out); `fernstag` swaps `root_quake` in and `vine_lash` out (excludes `vine_lash` + `spore_burst`; sustained score **`30.0633`**).
  2. **Electric (`surge_frog` ↔ `spark_ray`):** `surge_frog` claims `volt_dash` + `arc_shot` (excludes them; sustained score **`29.0733`**; kit swaps `static_jolt` in and `arc_shot` out); `spark_ray` swaps `arc_shot` in and `static_jolt` out (excludes `static_jolt` + `ion_dart`; sustained score **`29.7567`**).
  3. **Earth (`flint_pangolin` ↔ `dune_jerboa`):** `flint_pangolin` claims `dust_devil` + `clay_burst` (excludes them; sustained score **`29.0733`**; kit swaps `pebble_shot` in and `clay_burst` out); `dune_jerboa` swaps `clay_burst` in and `pebble_shot` out (excludes `pebble_shot` + `sand_blast`; sustained score **`29.7567`**).
  Affected species/branch/bosses expected `sharedSignatures` tests may be updated accordingly.
- **Assumption:** owner approved display names, slugs, archetypes, temperaments, exact 6-move kits/signatures (superseded only by the Option A swaps above), balance-tuning exception, and standard Wave 2 contract during the spec interview.
- **Assumption:** exact numeric stat spreads within each species' niche role are finalized during Phase 1 against the balance probe.
- **Assumption:** `RM-2` hardware device-lab verification remains a separate, human-only track.

## References

- `conductor/archive/20261118-roster-wave-2/spec.md` — proven additive Wave 2 contract.
- `packages/sim/src/species/discovery.ts` — discovery species catalog.
- `packages/sim/src/breeding/discovery.ts` — frozen `RECIPES` table.
- `packages/sim/src/branch-catalog/discoveries.ts` — discovery branch forms.
- `packages/sim/src/battle/moves.ts` — 48-move catalog.
- `scripts/doc-truth.test.ts` — living doc guard enforcing `README.md` roster count.
- `conductor/product.md`, `conductor/product-guidelines.md`, `conductor/tech-stack.md`.
