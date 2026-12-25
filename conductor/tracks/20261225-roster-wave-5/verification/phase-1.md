# Phase 1 Verification — Roster Wave 5 (Plant/Electric/Earth Discovery)

- **Track:** `20261225-roster-wave-5` — Roster Wave 5 (Plant/Electric/Earth Discovery)
- **Phase:** 1 — Species data, voxel archetypes, artifacts, and balance gate
- **Date:** 2026-12-25
- **Branch:** `feat/20261225-roster-wave-5`
- **Base commit:** `729d12848868682de88bc37f9a2edf3cf9bae5b5`
- **Head commit:** `729d12848868682de88bc37f9a2edf3cf9bae5b5` (no implementation commits; working tree clean except this report)
- **Result:** **blocked** — spec-level mathematical contradiction between FR-1/FR-3 (fixed elements, fixed kits, globally unique 48/48 branch signatures, own-kit exclusion) and NFR-3/NFR-4 (unchanged shipped sustained-score band `[29.0167, 32.6967]` in `packages/sim/src/battle/species-discovery-balance.test.ts:188`). All three Wave 5 discovery kits score strictly below the unchanged floor `29.0167`.

## Commands and outcomes

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Baseline git check | `pwsh -c "git status --short && git log -n 8 --oneline && Test-Path .codegraph"` | 0 | Branch head at `729d1284`; clean working tree; `.codegraph` absent |
| Sustained-score probe | `bun scratch/check-scores.ts` | 0 | Computed shipped band `[29.0167, 32.6967]` and all 3 Wave 5 kit scores (`loam_badger: 27.8267`, `surge_frog: 28.7667`, `flint_pangolin: 28.7667`) |
| Signature-swap feasibility probe | `bun scratch/check-swaps.ts` | 0 | Proved all 28 two-move exclusions per element and verified minimal swap options across `plant`/`electric`/`earth` |
| Gate line-number check | `Select-String` on `species-discovery-balance.test.ts`, `branches.test.ts`, `bosses.test.ts` | 0 | Confirmed exact locations of unchanged gates (`species-discovery-balance.test.ts:188`, `branches.test.ts:537`, `bosses.test.ts:138`) |
| Phase verification chain | `bun run verify && bun run build && bun run balance && bun run gate:determinism && bun run test:fuzz` | not run | Stopped before source edits per brief rule: "If a product or design decision is required, stop and report blocked." |

## Mathematical Blocker Proof (Owner Decision Required)

In `packages/sim/src/battle/moves.ts`, every one of the 6 elements (`fire`, `plant`, `water`, `electric`, `earth`, `wind`) has exactly **8 catalog moves** with identical `(power, accuracy, cooldown)` tuples whose sustained scores (`strikeDamage(power, 10, 10, type.num, type.den, true) * accuracy / 100 / (1 + cooldown)`) sum to **`40.6967`**:

| Slot | Power | Accuracy | Cooldown | Score | Plant | Electric | Earth |
| --- | ---: | ---: | ---: | ---: | --- | --- | --- |
| light | 10 | 100 | 1 | `5.0000` | `seed_shot` (claimed) | `static_jolt` (**unclaimed**) | `pebble_shot` (**unclaimed**) |
| mid1 | 14 | 99 | 1 | `6.9300` | `thorn_volley` (**unclaimed**) | `volt_dash` (**unclaimed**) | `dust_devil` (**unclaimed**) |
| mid2 | 16 | 88 | 2 | `4.6933` | `spore_burst` (claimed) | `arc_shot` (claimed) | `clay_burst` (claimed) |
| bolt | 17 | 95 | 2 | `5.3833` | `bramble_dart` (claimed) | `storm_bolt` (claimed) | `boulder_toss` (claimed) |
| chip | 12 | 99 | 1 | `5.9400` | `vine_lash` (**unclaimed**) | `ion_dart` (claimed) | `sand_blast` (claimed) |
| heavy | 19 | 100 | 3 | `4.7500` | `root_quake` (claimed) | `gigavolt` (claimed) | `tectonic_slam` (claimed) |
| sig1 | 15 | 80 | 2 | `4.0000` | `thorn_charge` (claimed) | `storm_surge` (claimed) | `quake_stomp` (claimed) |
| sig2 | 12 | 100 | 2 | `4.0000` | `bramble_guard` (claimed) | `ion_wall` (claimed) | `basalt_guard` (claimed) |

The unchanged shipped band gate (`packages/sim/src/battle/species-discovery-balance.test.ts:188`) computes:

- `shipped = [...STARTER_SPECIES, ...REWARD_SPECIES].map((s) => sustainedScore(s.id))`
- **Floor:** **`29.0167`** (`reefclaw`, `cindermoor`)
- **Ceiling:** **`32.6967`** (3 starters, `electric_hound`, `wind_falcon`, `earth_tortoise`)
- Existing 12 discovery kits all score in `[29.0733, 31.0033]`.

Because **FR-3** claims the final 6 unclaimed specials (`thorn_volley`/`vine_lash`, `static_jolt`/`volt_dash`, `pebble_shot`/`dust_devil`), requires own-kit exclusion, and enforces **48/48 global signature uniqueness** (`branches.test.ts:537`, `bosses.test.ts:138`), **FR-1** uniquely forces all three Wave 5 kits — and **all three** fail the unchanged floor `29.0167` (**NFR-4**):

| Species | Element | Forced excluded signatures | Forced 6-move kit | Sustained score | Delta vs floor `29.0167` |
| --- | --- | --- | --- | ---: | ---: |
| `loam_badger` | `plant` | `thorn_volley` (`6.9300`) + `vine_lash` (`5.9400`) | `seed_shot`, `spore_burst`, `bramble_dart`, `root_quake`, `thorn_charge`, `bramble_guard` | **`27.8267`** | **`-1.1900` (FAIL)** |
| `surge_frog` | `electric` | `static_jolt` (`5.0000`) + `volt_dash` (`6.9300`) | `arc_shot`, `storm_bolt`, `ion_dart`, `gigavolt`, `storm_surge`, `ion_wall` | **`28.7667`** | **`-0.2500` (FAIL)** |
| `flint_pangolin` | `earth` | `pebble_shot` (`5.0000`) + `dust_devil` (`6.9300`) | `clay_burst`, `boulder_toss`, `sand_blast`, `tectonic_slam`, `quake_stomp`, `basalt_guard` | **`28.7667`** | **`-0.2500` (FAIL)** |

This is the exact same structural impossibility that blocked Roster Wave 2 Phase 1 (`conductor/archive/20261118-roster-wave-2/verification/phase-1.md`, `## Acceptance blocker (owner decision required)`), where `thornvolt` (`plant`, excluding `thorn_volley` + `vine_lash`) scored `27.8267 < 29.0167`. In Wave 2, the owner resolved it by changing `thornvolt` from `plant` to `wind` (which still had `gust` + `talon_slash` unclaimed → `29.7567`). In Wave 5, **no spare element exists**: `fire`, `water`, and `wind` already have 4 species and 8/8 claimed moves each, and Wave 5 claims the final 6/48 moves.

### Concrete Owner Decision Options

Three mutually exclusive ways to resolve the contradiction:

1. **Option A — Reassign existing branch signatures within `plant`, `electric`, and `earth` (preserves `[29.0167, 32.6967]` gate source, 48/48 global uniqueness, 4 species per element, 15/15 recipes, and all move stats):**
   - For **any** element, only 3 of 28 two-move exclusions fall below `29.0167`: `mid1 + chip` (`27.8267`), `mid1 + bolt` (`28.3833`), and `mid1 + light` (`28.7667`).
   - **Electric** (discovery-only swap, no starter/reward touched): swap `volt_dash` with `arc_shot` (from `spark_ray`) → `surge_frog` (`volt_dash`/`arc_shot`: **`29.0733`**), `spark_ray` (`static_jolt`/`ion_dart`: **`29.7567`**); *or* swap with `voltfox` → `surge_frog` (`volt_dash`/`gigavolt`: **`29.0167`**), `voltfox` (`static_jolt`/`storm_bolt`: **`30.3133`**).
   - **Earth** (discovery-only swap, no starter/reward touched): swap `dust_devil` with `clay_burst` (from `dune_jerboa`) → `flint_pangolin` (`dust_devil`/`clay_burst`: **`29.0733`**), `dune_jerboa` (`pebble_shot`/`sand_blast`: **`29.7567`**); *or* swap with `shalemole` → `flint_pangolin` (`dust_devil`/`tectonic_slam`: **`29.0167`**), `shalemole` (`pebble_shot`/`boulder_toss`: **`30.3133`**).
   - **Plant** (cannot be solved by swapping with `mossboar` alone — `thorn_volley + seed_shot = 28.7667` and `thorn_volley + bramble_dart = 28.3833` both fail; requires swapping one signature with **`fernstag`**, a reward line with no boss, OR `plant_ox`, a starter with bosses `hesse` and `thessa`): swap `thorn_volley` with `spore_burst` or `root_quake` on `fernstag` → `loam_badger` (`thorn_volley`/`root_quake`: **`29.0167`**), `fernstag` (`vine_lash`/`spore_burst`: **`30.0633`**). Note: this keeps the shipped band `[29.0167, 32.6967]` unchanged, keeps `plant_ox` and bosses untouched, and updates `fernstag`'s kit/signatures (`species.test.ts`, `branches.test.ts`, `branch-catalog/`).

2. **Option B — Relax/redefine the sustained-score gate or allow cross-species signature sharing:**
   - Either widen the `species-discovery-balance.test.ts` sustained-score band source (explicitly forbidden by NFR-3 and previously rejected in Wave 2), **or** relax the global 48/48 uniqueness requirement in `branches.test.ts:537` and `bosses.test.ts:138` (explicitly forbidden by FR-3 and NFR-3).

3. **Option C — Rebalance move `(power, accuracy, cooldown)` stats in `packages/sim/src/battle/moves.ts`:**
   - Out of scope per spec ("New move mechanics or effects" / unchanged move ladder & damage band); would also perturb the 21-species balance baseline, `moves-band.test.ts`, and replay behavior.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `ALL_SPECIES.length === 24` (4 per element); Wave 5 discovery specs present | Blocked by spec contradiction between FR-1/FR-3 and NFR-3/NFR-4 | blocked |
| AC-2 | `RECIPES.length === 15` (15/15 cross-element pairs) | Not applied pending owner decision on Wave 5 kits/signatures | blocked |
| AC-3 | 6 new branch forms; 48/48 globally unique signatures; element-true & absent from kit | Mathematically incompatible with NFR-4 (`27.8267`, `28.7667`, `28.7667` < `29.0167`) | blocked |
| AC-4 | `badger`, `frog`, `pangolin` voxel archetypes, profiles, choreo, fuzz shards | Not started; stopped on P1.T1 blocker | blocked |
| AC-5 | 9 new seed-42 artifact pairs; 63 existing pairs + prop digests unchanged | All 63 existing pairs remain untouched on disk (`git status` clean for `artifacts/`); 0 new pairs written | blocked |
| AC-6 | `bun run balance` 24/24 ok, unchanged gates/thresholds/fences | Not run — blocked before edits | blocked |
| AC-9 | Full verification chain exit 0 | Not run — blocked before edits | blocked |
| AC-10 | Scope proof; `SIM_VERSION`, `SAVE_VERSION`, manifests, gates, debt pin untouched | Confirmed: zero source/test/artifact/manifest files modified | blocked |

## Artifact hash summary

- Existing 63 seed-42 creature artifact pairs and prop digests: **untouched** (zero edits under `artifacts/`).
- New Wave 5 pairs (`{badger,frog,pangolin}-42*`): **none written** (stopped at P1.T1 spec blocker).

## Balance gate figures

- Not run (blocked before source edits).

## Evidence paths

- This report: `conductor/tracks/20261225-roster-wave-5/verification/phase-1.md`
- Scratch analysis scripts (in agent artifact scratch dir):
  - `C:/Users/Ansyar/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/antigravity-acp/brain/bb78543d-eef3-4824-a4b0-219337e1eb05/scratch/check-scores.ts`
  - `C:/Users/Ansyar/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/antigravity-acp/brain/bb78543d-eef3-4824-a4b0-219337e1eb05/scratch/check-swaps.ts`
- Prior Wave 2 precedent: `conductor/archive/20261118-roster-wave-2/verification/phase-1.md`

## Deviations

- None. No files outside this evidence file were created or modified.

## Notes

- Non-blocking observations confirmed while reading Phase 1 inputs:
  - `packages/sim/src/branch-catalog/discoveries.ts` is currently `9,379` bytes; adding 6 branch forms will keep it comfortably under the `16 KB` sim module cap.
  - `packages/sim/src/battle/continuous/telemetry.test.ts` and `packages/sim/scripts/battle-telemetry.ts`: `gcd(11, 24) = 1`, so stride-11 away coverage works cleanly at 24 species once the spec contradiction is resolved.
  - `packages/sim/src/bosses.ts`: `hesse` (`plant_ox`) wields `thorn_volley` and `vine_lash`; `thessa` (`plant_ox`) wields `thorn_volley`. If Option A is chosen using `fernstag` (not `plant_ox`), `bosses.test.ts` only needs its expected `sharedSignatures` table updated to reflect the final signature ownership.
  - `packages/sim/src/species.test.ts` keeps `earth_tortoise` as the tallest HP ceiling and slowest speed, and `wind_falcon` as fastest speed (tied only by `dune_jerboa`) and lowest DEF ceiling — keep those extremal pins in mind when tuning the three new species' stat envelopes.

## Primary verification

- Independently verified `sustainedScore` arithmetic directly against `packages/sim/src/battle/moves.ts` (`bun -e`), confirming:
  - Element total: `40.6967`
  - Forced `loam_badger` (`plant`, excluding `thorn_volley` + `vine_lash`): `27.8267` (`-1.1900` below `29.0167`)
  - Forced `surge_frog` (`electric`, excluding `static_jolt` + `volt_dash`): `28.7667` (`-0.2500` below `29.0167`)
  - Forced `flint_pangolin` (`earth`, excluding `pebble_shot` + `dust_devil`): `28.7667` (`-0.2500` below `29.0167`)
  - Shipped floor (`cindermoor`/`reefclaw`, excluding `mid1` + `heavy`): `29.0167`
  - Option A swaps verified: `fernstag` (`29.0167` / `30.0633`), `spark_ray` (`29.0733` / `29.7567`), `dune_jerboa` (`29.0733` / `29.7567`)
- Confirmed `species-discovery-balance.test.ts:188`, `branches.test.ts:537`, and `bosses.test.ts:138` enforce the exact cited invariants.
- Confirmed `git status --short` shows only `conductor/tracks/20261225-roster-wave-5/verification/` untracked; zero source, test, manifest, or artifact files modified.
- Result accepted as **blocked** pending owner/tower spec decision.
