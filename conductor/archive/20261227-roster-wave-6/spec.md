# Roster Wave 6 toward 40 species — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

The roster is 24 species (3 starters, 6 ladder reward lines, 15 cross-element
breeding discoveries), with all 15 cross-element recipes and all 48 branch
signature moves claimed. README Phase 3 still names "the wider roster toward 40
species" as the remaining content goal. Wave 6 expands to **30 species (5 per
element)** by introducing a new discovery dimension — same-element mastery
recipes — plus 12 new signature specials, 12 new champion branch forms, and 6
dedicated voxel archetypes, without changing `SAVE_VERSION` (27) or any existing
species row or artifact digest.

## Problem / Motivation

Players have exhausted the 15 cross-element breeding recipes and the 24-species
matchup matrix; the product vision calls for 20–40 original species, and README
Phase 3 explicitly leaves the wider roster open. Adding rows to the existing
recipe or signature tables is impossible without breaking current contracts
(`discovery.test.ts` pins all 15 cross-element pairs; `moves.ts` has exactly 48
specials claimed 48/48 as signatures; `branch-catalog/discoveries.ts` is 11.6 KB
against a 16 KB per-file cap). Wave 6 resolves this by adding a new discovery
rule, a new special block, and split catalogs, while preserving save and
artifact compatibility.

## Goals & Success Metrics

- **Goal:** 30 playable species, 5 per element, each reachable through the
  nursery with a distinct six-move kit and two champion branches.
- **Metric:** 30/30 rows inside unchanged balance bands, 60/60 unique signatures,
  90 determinism pairs, 72 existing GLB+manifest digests and prop digests
  byte-identical, clean `bun run verify && bun run build`, `bun run balance`,
  `bun run test:fuzz`, and three-viewport visual check.

## Scope

### In Scope

- 6 new discovery species (1 per element) with 6 dedicated voxel archetypes and
  18 seed-42 GLB+manifest pairs.
- 6 same-element mastery recipes (pure element lookup, no RNG drift draw),
  bringing the recipe table to 21.
- 12 new element-true specials (48→60) and 12 new champion branch forms
  (30→42 discovery forms), with 60/60 unique signatures.
- Catalog module splits under per-file raw-byte caps, docs/truth-pin updates,
  coach-voice Handbook/UI copy, and full verification gates.

### Out of Scope

- Species 31–40 (deferred to a later wave).
- Matchmaking/ranked Live PvP, async ghost PvP, and audio expansion.
- `SAVE_VERSION` / `SIM_VERSION` bumps, migrations, or `LIVE_PROTOCOL_VERSION`
  changes.
- Any re-tuning or signature churn to the existing 24 species.
- Reviewer-policy changes and the physical mobile hardware device-lab pass.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Register the 6 new species in the sim catalog (5 per element), nursery-only (`available: false`, no `rewardFromTier`), with distinct six-move kits, element-true moves, and authored stat envelopes. | must |
| FR-2 | Add 6 same-element mastery recipes as a pure, order-independent element lookup (any two retired parents of that element → that element's new line), with **no RNG drift draw**; parent species remain selectable egg chips; all 15 existing cross-element recipes are unchanged and take precedence. | must |
| FR-3 | Add 12 champion branch forms (2 per new line, one offense and one defense, on the 11 juvenile / 22 champion boost budgets) with 60/60 globally unique signatures and own-kit exclusion. | must |
| FR-4 | Extend the move catalog 48→60 specials (12 element-true additions), preserving existing special order and the unchanged sustained-score band. | must |
| FR-5 | Add 6 dedicated voxel archetypes and 18 new seed-42 GLB+manifest pairs; keep all 72 existing pairs and prop digests byte-identical; split oversized catalogs into wave6 submodules within module caps. | must |
| FR-6 | Update README roster count to 30, doc-truth/roster-sweep assertions, and ≤2-sentence coach-voice Handbook/UI copy for same-element mastery (never color alone as the carrier). | must |

### Approved Identities

Each new species' kit is composed of six element-true specials from the
existing 8-per-element vocabulary (distinct sorted set from every sibling line;
its own two signatures excluded). The 12 new specials follow existing special
stat lines (one 14/99/1 and one 15/80/2 per element) and are appended after the
existing 48 so every pre-existing kit prefix stays byte-identical.

| Element | Species ID | Name | Archetype | Temperament | Stat bounds (hp / atk / def / spd) | 2 new signatures |
| --- | --- | --- | --- | --- | --- | --- |
| fire | `cinder_phoenix` | Cinder Phoenix | `phoenix` | slow | 148–176 / 9–12 / 9–12 / 6–9 | `solar_flare`, `ashfall` |
| water | `reef_serpent` | Reef Serpent | `serpent` | slow | 158–188 / 10–13 / 11–14 / 6–9 | `coral_surge`, `abyssal_pull` |
| wind | `zephyr_lynx` | Zephyr Lynx | `lynx` | obedient | 140–164 / 12–15 / 7–10 / 12–15 | `cloud_step`, `squall_cut` |
| plant | `bloom_stag` | Bloom Stag | `stag` | slow | 154–184 / 9–12 / 12–15 / 6–9 | `petal_barrage`, `canopy_wake` |
| electric | `thunder_wisp` | Thunder Wisp | `wisp` | obedient | 138–162 / 12–15 / 7–10 / 12–15 | `chain_arc`, `thunder_clap` |
| earth | `basalt_rhino` | Basalt Rhino | `rhino` | rush | 152–180 / 10–13 / 11–14 / 7–10 | `crag_roll`, `bedrock_roar` |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Unchanged balance gates (sustained-score band `[29.0167%, 32.6967%]`, win-rate band, distinct-floor) hold for 30/30 rows; no existing-row tuning. |
| NFR-2 | Unchanged determinism gate passes for 90 pairs; `SAVE_VERSION` stays 27 and `LIVE_PROTOCOL_VERSION` stays 2; all 72 existing artifact digests and prop digests byte-identical. |
| NFR-3 | Raw-byte module caps hold (sim / client / UI-harness / CSS per-file 16 KB, voxel 24 KB, server 12 KB). |
| NFR-4 | Visual captures at 1440×900, 393×852, and 852×393 show new nursery/branch surfaces with no horizontal scroll, no occlusion, clean console, and reduced-motion respect. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `ALL_SPECIES.length === 30`, 5 per element, 6 identity rows present, no `rewardFromTier`, `SAVE_VERSION === 27`, `LIVE_PROTOCOL_VERSION === 2`. | FR-1 |
| AC-2 | All 6 same-element pairs resolve to the specified species in both parent orders; `speciesOptions` returns parents + discovery; drift RNG is not consumed; 15 cross-element recipes unchanged. | FR-2 |
| AC-3 | `DISCOVERY_BRANCHES` has 42 forms; 60/60 unique signatures; no species carries its own signature in its kit; 11/22 boost budgets hold. | FR-3 |
| AC-4 | `CATALOG` has 60 specials with first 48 IDs unchanged in order; 12 new specials within existing stat lines; kit sorted sets distinct per element; sustained-score constants unchanged. | FR-4 |
| AC-5 | 18 new GLB+manifest pairs; 72 existing pairs and prop digests byte-identical; `bun run gate:determinism` (90 pairs) and `bun run test:fuzz` pass; module caps pass. | FR-5 |
| AC-6 | `bun run verify && bun run build` and `bun run balance` (30/30 ok) pass; `scripts/doc-truth.test.ts` pins README roster 30 and unchanged save version. | FR-6, NFR-1, NFR-3 |
| AC-7 | Three-viewport visual captures pass with zero console/page errors and no occlusion or horizontal scroll. | FR-6, NFR-4 |

## Edge Cases

- Two distinct same-element parents of any stage (including two discovery-line
  parents) produce the same mastery species with no random draw and an unchanged
  drift RNG stream.
- Cross-element parents still use the existing 15-recipe lookup first; a
  discovery-line parent from Wave 6 never overrides a cross-element pair.
- Existing version-27 saves with 24-species egg options load unchanged; new
  recipe options appear only when both retired parents share an element.
- Catalog splits (`discoveries-wave6.ts`, `discovery-wave6.ts`, voxel wave6
  modules) stay under per-file caps and preserve public exports.

## Dependencies

- **Tracks:** none
- **External:** none

## Open Questions & Assumptions

- **Assumption:** Phase 1 may recompose the 6 proposed kits within each element's
  existing special vocabulary (excluding the new signatures) to clear the
  unchanged sustained-score gate, and may finalize branch labels/flavor in coach
  voice; the 6 identities, archetypes, temperaments, and 12 signature IDs above
  are fixed.
- **Assumption:** Wave 6 concludes at 30 species; the remaining 10 toward 40
  are deferred to a later wave.

## References

- [Roster Wave 5 specification](/D:/Projects/battle-pets/conductor/archive/20261225-roster-wave-5/spec.md)
- [README.md roadmap](/D:/Projects/battle-pets/README.md:400)
- [conductor/product.md](/D:/Projects/battle-pets/conductor/product.md)
- [scripts/doc-truth.test.ts](/D:/Projects/battle-pets/scripts/doc-truth.test.ts)
