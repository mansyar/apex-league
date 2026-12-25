## Summary

Adds **Roster Wave 5** (`loam_badger`, `surge_frog`, `flint_pangolin`), taking Apex League from 21 to **24 species** (4 evenly per element across all 6 elements), closing the final cross-element breeding pairs (**15/15** `RECIPES`), and claiming all remaining unique branch signature moves (**48/48**). Includes dedicated voxel archetypes (`badger`, `frog`, `pangolin`), 21 fuzz shards, 9 new seed-42 artifact pairs (72 total, 63 existing + 5 prop digests byte-identical), and client discoverability verified through the existing derived Handbook and Gallery seams. No `SIM_VERSION`, `SAVE_VERSION` (27), save migration, dependency, or balance-gate changes.

## Track

- **ID:** `20261225-roster-wave-5`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261225-roster-wave-5/spec.md`](conductor/archive/20261225-roster-wave-5/spec.md)
- **Plan:** [`conductor/archive/20261225-roster-wave-5/plan.md`](conductor/archive/20261225-roster-wave-5/plan.md)
- **Review:** [`conductor/archive/20261225-roster-wave-5/review.md`](conductor/archive/20261225-roster-wave-5/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Species data, voxel archetypes, artifacts, and balance gate | Three new discovery lines, 15/15 recipes, 48/48 unique signatures, 3 voxel archetypes, 9 new seed-42 artifact pairs, `README.md` 21 → 24, unchanged 24/24 balance gate | verified | `064f2e30` | Applied owner-approved Option A signature swaps (`loam_badger`↔`fernstag`, `surge_frog`↔`spark_ray`, `flint_pangolin`↔`dune_jerboa`) to stay inside unchanged `[29.0167, 32.6967]` sustained-score band; minimal 4-row existing stat-bound tweaks documented in `verification/phase-1.md` |
| 2: Client discoverability and visual evidence | Pin derived Handbook/Gallery seams, capture `1440×900` / `393×852` / `852×393` screenshots with clean console and no horizontal scroll, re-prove full verification chain | verified | `f76ab683` | 12 screenshots captured under `.conductor/evidence/20261225-roster-wave-5/`; 0 console errors, 0 app warnings, `doc.scrollWidth === doc.clientWidth` |
| R1: Review fixes | Resolve Low comment/test-name hygiene findings `F1`–`F5` | verified | `b5b08237` | Comments and test title only; zero runtime changes |

## Requirements

- [x] `FR-1` — `loam_badger` (`plant`), `surge_frog` (`electric`), `flint_pangolin` (`earth`) in `DISCOVERY_SPECIES` with `available: false` and no `rewardFromTier` (`packages/sim/src/species/discovery.ts`, `species.test.ts`)
- [x] `FR-2` — `15/15` cross-element `RECIPES` (`packages/sim/src/breeding/discovery.ts`, `discovery.test.ts`)
- [x] `FR-3` — 6 new branch forms (`11/22` budget), Option A swaps, `48/48` globally unique element-true signatures (`packages/sim/src/branch-catalog/{discoveries,wave2}.ts`, `branches.test.ts`, `bosses.test.ts`)
- [x] `FR-4` — `badger`, `frog`, `pangolin` voxel archetypes, budgets, `BODY_PROFILES`, choreography (`choreo_wave.ts`), 21 fuzz shards (`packages/voxel/src/`)
- [x] `FR-5` — 9 new seed-42 artifact pairs (`{badger,frog,pangolin}-42*`); 63 existing pairs + 5 prop digests byte-identical (`bun run gate:determinism`)
- [x] `FR-6` — Unchanged balance gate passes `24/24` (`loam_badger 53.8%`, `surge_frog 51.1%`, `flint_pangolin 50.3%`, `capShare 21.6%`, `decisiveShare 94.7%`, `capWinQuality 76.5%`, `medianDuration 32.79s`, `damageBand 49/49`)
- [x] `FR-7` — Derived Handbook/Gallery seams pinned without duplication; `README.md` updated to 24 species (`scripts/doc-truth.test.ts`); `conductor/tech-stack.md` synced
- [x] `FR-8` — 12 screenshots at `1440×900`, `393×852`, `852×393` with zero console errors/app warnings and `scrollWidth === clientWidth`
- [x] `FR-9` / `NFR-1`–`NFR-6` / `AC-1`–`AC-10` — Full invariants, module caps, scope proof, and evidence recorded

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | `0` errors in `2,128` files (`verification/integrated.md`, `verification/phase-R1.md`) |
| lint/format | `bun run lint` (`biome check`) | pass | Exit `0`, `1,351` files, `0` errors |
| unit | `bun test --parallel --timeout 120000` | pass | `5,995 pass`, `2 skip`, `0 fail` at `f76ab683`; `235 pass`, `0 fail` affected re-run at `b5b08237` |
| balance | `bun run balance` | pass | `24/24` ok, all global gates ok, 6/6 bosses ok, `49/49` damage band |
| determinism | `bun run gate:determinism` | pass | `72` creature seed-42 pairs + `5` prop digests match |
| fuzz | `bun run test:fuzz` | pass | `160 pass`, `0 fail` (`129,099 expect()` calls, `156` files) |
| build | `bun run build` | pass | `@apex/client` built cleanly (`510 modules transformed`, `403 ms`) |

## Media

Visuals captured at code head `f76ab683` (no runtime changes in `b5b08237`):

![Handbook Raising desktop showing Loam Badger, Surge Frog, and Flint Pangolin](https://github.com/user-attachments/assets/e698cf23-f3c8-494f-a953-e0838c6779f2)

![Handbook Raising portrait 393px showing clean wrapping and all three Wave 5 rows](https://github.com/user-attachments/assets/2674bf29-c405-43ae-b254-f1ffa76536a1)

![Gallery render of badger archetype (Plant 110 deg)](https://github.com/user-attachments/assets/ec2e3190-3da8-4604-b105-e252e3126708)

![Gallery render of frog archetype (Electric 50 deg)](https://github.com/user-attachments/assets/74cd2d4b-813a-4f89-818a-aa503e66e3dc)

![Gallery render of pangolin archetype (Earth 28 deg)](https://github.com/user-attachments/assets/9b02e568-b3ee-4b7e-8d84-07314d4ebd28)

## Review

- **Verdict:** `PASS`
- **Rounds:** 1 (`PASS WITH FINDINGS` 0C/0H/0M/5L → all 5 fixed in `b5b08237`)
- **Fixed:** 5 Low comment/test-title hygiene findings (`F1`–`F5`)
- **Accepted/deferred:** 0

## Deviations and risks

- **Owner Option A signature swaps (recorded in `spec.md`):** Because all three originally proposed kits scored below the unchanged `[29.0167, 32.6967]` sustained-score floor, one signature per element was swapped with an existing non-boss line (`loam_badger`↔`fernstag`, `surge_frog`↔`spark_ray`, `flint_pangolin`↔`dune_jerboa`). `plant_ox`, bosses `hesse`/`thessa`, move stats, and global gates remained untouched.
- **Minimal existing-row stat-bound adjustments:** `fernstag` `atk: [10, 14]`, `electric_hound` `hp: [159, 171]` (also cleared fresh even-boss `.failing` marker), `reefclaw` `atk: [9, 12]`, `spark_ray` `atk: [16, 19]`. Full rationale in `verification/phase-1.md`.
- **`choreo_wave.ts` split & `benchmark-voxelize.ts` corpus (21 → 24):** Keeps `choreo.ts` (12,020 B) under the 16 KB client cap and keeps `bun run verify` green.
- **Out-of-scope note:** `badger`, `frog`, and `pangolin` reuse the Wave 2 `wave_body.ts` silhouette plan; bespoke silhouettes can be a separate follow-up track.

## Follow-ups

- none (optional future track for bespoke non-`wave_body.ts` silhouettes)

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No save-schema migration, `SIM_VERSION` bump, or dependency change is included, so reverting restores the 21-species roster cleanly with no data migration impact.
