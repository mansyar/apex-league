## Summary

Roster Wave 6 expands Apex League from 24 to **30 species (5 per element)** by introducing same-element mastery breeding: six new nursery-only lines, six dedicated voxel archetypes with 18 seed-42 GLB+manifest pairs, 12 appended element-true specials (48→60), and 12 champion branch forms (60/60 unique signatures). `SAVE_VERSION` (27), `LIVE_PROTOCOL_VERSION` (2), all 72 existing artifact digests, and every balance gate threshold are unchanged; no existing species row was re-tuned.

## Track

- **ID:** `20261227-roster-wave-6`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261227-roster-wave-6/spec.md`](conductor/archive/20261227-roster-wave-6/spec.md)
- **Plan:** [`conductor/archive/20261227-roster-wave-6/plan.md`](conductor/archive/20261227-roster-wave-6/plan.md)
- **Review:** [`conductor/archive/20261227-roster-wave-6/review.md`](conductor/archive/20261227-roster-wave-6/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Sim catalog, specials, and same-element mastery recipes | 30 species (5/element), 60 specials, 21 recipes; nursery-only mastery with no RNG drift | verified | `1ff17e49` | New kits score 30.757 inside the unchanged sustained-score band `[29.0167%, 32.6967%]`; first 48 specials keep their order |
| 2: Branch catalog and 30/30 balance | 42 discovery branch forms (12 new), 60/60 unique signatures, 30/30 rows inside unchanged bands | verified | `d30b8760` | Only observed-value diagnostic pins re-baselined; no threshold moved |
| 3: Voxel archetypes, deterministic artifacts, and caps | 6 dedicated archetypes + 18 seed-42 GLB+manifest pairs; 72 existing pairs byte-identical; 90 determinism pairs | verified | `ebc6578e` | 42 new fuzz shards, 12-knob choreography profiles, client artifact-manifest registry |
| 4: Docs, UI copy, and integrated verification | README roster 30, coach-voice mastery copy with non-color cues, three-viewport visual evidence | verified | `9bb9e88c` | 15/15 UI regression cells pass with zero console errors / appWarnings |

## Requirements

- [x] `FR-1` — 6 nursery-only species, distinct six-move kits, element-true moves, authored stat envelopes (`packages/sim/src/species/discovery-wave6.ts`, `species.test.ts`)
- [x] `FR-2` — 6 same-element mastery recipes, pure order-independent lookup, no RNG drift, 15 cross-element recipes unchanged and taking precedence (`packages/sim/src/breeding/discovery.ts`, `breeding/discovery.test.ts`)
- [x] `FR-3` — 12 champion branch forms, 11/22 boost budgets, 60/60 unique signatures, own-kit exclusion (`packages/sim/src/branch-catalog/discoveries-wave6.ts`, `branches.test.ts`)
- [x] `FR-4` — 48→60 specials appended, first 48 order preserved, sustained-score band unchanged (`packages/sim/src/battle/moves.ts`, `frames.ts`, `moves.test.ts`, `frames.test.ts`)
- [x] `FR-5` — 6 voxel archetypes, 18 new seed-42 GLB+manifest pairs, 72 existing pairs + prop digests byte-identical, module caps green (`packages/voxel/src/`, `artifacts/`, `apps/client/src/art/manifests.ts`, `gate:determinism`)
- [x] `FR-6` — README roster 30, doc-truth pins, ≤2-sentence coach-voice Handbook/UI copy with non-color cues (`README.md`, `apps/client/src/handbook/discovery.ts`, `scripts/doc-truth.test.ts`)
- [x] `NFR-1` — 30/30 species rows inside unchanged balance bands (`bun run balance`)
- [x] `NFR-2` — 90 determinism pairs, `SAVE_VERSION` 27, `LIVE_PROTOCOL_VERSION` 2 unchanged
- [x] `NFR-3` — raw-byte module caps (sim/client/UI-harness/CSS 16 KB, voxel 24 KB, server 12 KB)
- [x] `NFR-4` — 1440×900, 393×852, 852×393 captures clean, no horizontal scroll/occlusion
- [x] `AC-1` through `AC-7` — all covered; see `review.md` requirements table

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| full gate | `bun run verify` | pass | 6,190 pass, 2 skip, 0 fail (609 files), typecheck, Biome, 90 determinism pairs + props |
| build | `bun run build` | pass | production client build |
| balance | `bun run balance` | pass | 30/30 species ok; 3,480 matrix fights; unchanged thresholds |
| fuzz | `bun run test:fuzz` | pass | 202 pass, 0 fail |
| doc truth | `bun test scripts/doc-truth.test.ts` | pass | 49 pass |
| visual | `bun run test:ui:pr` + `bun run test:ui:mature` | pass | 15/15 cells across all three viewports, 0 console errors / appWarnings |
| integrated | `conductor/archive/20261227-roster-wave-6/verification/integrated.md` | pass | all gates summarized |

## Media

Coach's Handbook Raising page at `5278ebf3`, showing the two-sentence badge cue and the six same-element mastery recipe rows:

![Handbook breeding discoveries tip](https://github.com/user-attachments/assets/d19883e5-681e-4788-9325-69bc4aebeb5f)

![Handbook same-element mastery recipes](https://github.com/user-attachments/assets/7774188e-1a38-444c-9660-f718c4ba4f44)

## Review

- **Verdict:** `PASS`
- **Rounds:** 1
- **Fixed:** 1 Low finding (stale umbrella module headers, Phase R1)
- **Accepted/deferred:** 0

## Deviations and risks

- Six new species' stat bounds were tuned within the spec-approved envelopes so the widened 30-species matrix stays inside unchanged win-rate bounds; no existing species row was re-tuned.
- `wind_falcon`'s identity test lists two authored Wave 6 co-frail/co-light exceptions (`zephyr_lynx`, `thunder_wisp`) so no species sits below its defense ceiling or at/below its HP midpoint; the falcon keeps its speed and defense ceilings.
- Diagnostic telemetry/balance observed-value pins were re-baselined for 30 species with every threshold constant unchanged; the knockout-majority debt marker was removed as its own comment directs once the majority returned.
- Docs/UI truth pins were updated alongside Phase 1–2 work so `bun run verify` stayed green at every phase acceptance; recorded in phase evidence.
- `apps/client/src/art/manifests.ts` was added as the client artifact-manifest registry; committed GLBs remain determinism baselines and the runtime renderer stays procedural.

## Follow-ups

- none (species 31–40 deferred per spec)

## Rollback

```bash
git revert --no-edit -m 1 <merge-commit>
```

No save migration, schema change, or feature flag was introduced; `SAVE_VERSION` remains 27 and committed artifacts remain byte-identical for the 72 pre-existing pairs.

