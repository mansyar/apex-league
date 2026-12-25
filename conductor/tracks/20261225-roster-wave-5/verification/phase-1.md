# Phase 1 Verification — Roster Wave 5 (Plant/Electric/Earth Discovery)

- **Track:** `20261225-roster-wave-5` — Roster Wave 5 (Plant/Electric/Earth Discovery)
- **Phase:** 1 — Species data, voxel archetypes, artifacts, and balance gate
- **Date:** 2026-12-25
- **Branch:** `feat/20261225-roster-wave-5`
- **Base commit:** `afed7ea9ce21d8ae3b863e843cb224d32b10dc8b` (owner Option A decision recorded in `spec.md`)
- **Head commit (verified):** `8d73329a`
- **Result:** **verified** — all three Wave 5 discovery lines (`loam_badger`, `surge_frog`, `flint_pangolin`), 15/15 cross-element recipes, 48/48 globally unique branch signatures (with owner-approved Option A swaps), three voxel archetypes (`badger`, `frog`, `pangolin`), nine new seed-42 artifact pairs (72 total, 63 existing + 5 prop digests byte-identical), updated `README.md` roster count (`21 → 24`), and the full verification chain (`verify && build && balance && gate:determinism && test:fuzz`) all exit 0 at `8d73329a`.

## Commands and outcomes

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Artifact authoring | `bun packages/voxel/scripts/determinism-gate.ts --write-missing` | 0 | Verified all 63 existing seed-42 pairs byte-identical; wrote 9 new `{badger,frog,pangolin}-42*` pairs; 5 prop digests matched |
| Full verification chain | `bun run verify && bun run build && bun run balance && bun run gate:determinism && bun run test:fuzz` | 0 | All five steps green at `8d73329a` (breakdown below) |
| — Typecheck (`verify`) | `bun run check` | 0 | No type errors in 2,128 files across 6 projects (713 ms) |
| — Tests (`verify`) | `bun test --parallel --timeout 120000` | 0 | 5,989 pass, 2 skip, 0 fail, 845,376 `expect()` calls, 5,991 tests / 560 files (88.90 s) |
| — Lint/format (`verify`) | `biome check` | 0 | Checked 1,351 files, 0 errors (pre-existing warnings only) |
| — Build | `bun run build` | 0 | `@apex/client` built in 1.26 s (510 modules transformed) |
| — Balance gate | `bun run balance` | 0 | 24/24 species ok, all global gates ok, all 6 bosses ok, 49/49 moves in damage band |
| — Determinism gate | `bun run gate:determinism` | 0 | 72 creature seed-42 pairs (63 existing + 9 new) byte-identical + 5 prop digests matched |
| — Full fuzz sweep | `bun run test:fuzz` | 0 | 160 pass, 0 fail, 129,099 `expect()` calls, 160 tests / 156 files (21.86 s) |
| Telemetry check | `bun run telemetry` | 0 | 14/14 bounds ok on 24-species stride-13/offset-3 walk; 0 zero-commit fights |
| Fixture audit | `bun packages/sim/scripts/fixture-audit.ts` | 0 | Measured cells A `11/36970/31`, B `15/41400/27`, C `7/32440/35`, D `6/32220/36` |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `ALL_SPECIES.length === 24` (4 per element); 3 new IDs/names/elements/archetypes/temperaments/kits in `DISCOVERY_SPECIES`, `available: false`, no `rewardFromTier` | `packages/sim/src/species/discovery.ts`, `packages/sim/src/species.test.ts`; Option A swaps applied cleanly | verified |
| AC-2 | `RECIPES.length === 15` (15/15 unordered cross-element pairs); both parent orders; no same-element/collisions; `speciesOptions` appends once | `packages/sim/src/breeding/discovery.ts`, `packages/sim/src/breeding/discovery.test.ts` | verified |
| AC-3 | 6 new branch forms (11/22 budget); 48/48 globally unique, element-true, absent from own kit | `packages/sim/src/branch-catalog/{discoveries,wave2}.ts`, `branches.test.ts`, `bosses.test.ts`, `species-discovery-balance.test.ts` (shipped band `[29.0167, 32.6967]` untouched) | verified |
| AC-4 | `badger`, `frog`, `pangolin` registered, exported, budgeted, body-profiled, choreographed, fuzz-sharded | `packages/voxel/src/{badger,frog,pangolin,wave_body,archetype,budgets,index}.ts`, `packages/sim/src/species.ts`, `apps/client/src/choreo_wave.ts`, 21 new shards under `packages/voxel/src/fuzz/`, `wave_archetypes.test.ts`, `wave_body.probe.test.ts` | verified |
| AC-5 | 9 new seed-42 artifact pairs (`{badger,frog,pangolin}-42*`); 63 existing pairs + 5 prop digests byte-identical | Table below; `bun run gate:determinism` exit 0 | verified |
| AC-6 | `bun run balance` 24/24 ok, unchanged gates/thresholds/fences, baseline-15 pacing debt pin intact | Figures and minimal stat-bound rationale below; `pacing.test.ts` excludes all wave-1/2/5 discovery IDs | verified |
| AC-9 | `bun run verify && bun run build && bun run balance && bun run gate:determinism && bun run test:fuzz` exit 0 at final head | `task-323` exit 0 at `8d73329a` | verified |
| AC-10 | Scope proof; `SIM_VERSION`, `SAVE_VERSION` (27), manifests, gates, fences, pacing debt pin untouched | `git diff --name-only afed7ea9..HEAD`; zero manifest/lockfile/schema/gate changes (3 minor deviations recorded below) | verified |

## Owner Option A signature swaps applied

Resolved the sustained-score contradiction against the unchanged shipped band `[29.0167, 32.6967]` (`species-discovery-balance.test.ts:188`), keeping 48/48 unique signatures, 4 species per element, 15/15 recipes, move stats, `plant_ox`, and bosses `hesse`/`thessa` definitions untouched:

1. **Plant (`loam_badger` ↔ `fernstag`):** `loam_badger` claims/excludes `thorn_volley` + `root_quake` (`29.0167`), kit swaps `vine_lash` in / `root_quake` out; `fernstag` swaps `root_quake` in / `vine_lash` out, `frond_lasher` signature `root_quake` → `vine_lash` (`30.0633`).
2. **Electric (`surge_frog` ↔ `spark_ray`):** `surge_frog` claims/excludes `volt_dash` + `arc_shot` (`29.0733`), kit swaps `static_jolt` in / `arc_shot` out; `spark_ray` swaps `arc_shot` in / `static_jolt` out, `charge_anchor` signature `arc_shot` → `static_jolt` (`29.7567`).
3. **Earth (`flint_pangolin` ↔ `dune_jerboa`):** `flint_pangolin` claims/excludes `dust_devil` + `clay_burst` (`29.0733`), kit swaps `pebble_shot` in / `clay_burst` out; `dune_jerboa` swaps `clay_burst` in / `pebble_shot` out, `dune_burrower` signature `clay_burst` → `pebble_shot` (`29.7567`).

## Balance gate figures (`bun run balance`, exit 0)

- **Matrix:** 24 species, 552 ordered pairings × 4 seeds = 2,208 fights (ko 1,727, time 476, draw 4), 184 games per species, 24 doctrine fights, 288 boss fights (48 per boss).
- **New Wave 5 species (tuned within authored niche roles):**
  - `loam_badger`: **53.8%** (99/184, 182 distinct, se 3.7%) — bounds `{ hp: [152, 160], atk: [10, 12], def: [11, 13], spd: [6, 8] }`
  - `surge_frog`: **51.1%** (94/184, 170 distinct, se 3.8%) — bounds `{ hp: [142, 164], atk: [13, 16], def: [7, 10], spd: [13, 16] }`
  - `flint_pangolin`: **50.3%** (92/184, 177 distinct, se 3.8%) — bounds `{ hp: [144, 162], atk: [11, 13], def: [10, 12], spd: [8, 10] }`
- **Minimal existing-row stat-bound-only adjustments (owner-approved exception; all other 17 existing species untouched):**

| Species | Before (`hp`/`atk`/`def`/`spd`) | After | Before rate | After rate | Rationale |
| --- | --- | --- | ---: | ---: | --- |
| `fernstag` | `[161,190]/[8,12]/[8,11]/[11,15]` | `atk: [10, 14]` (+2 ATK) | 27.2% (FAIL) | **46.2%** (ok) | Option A placed `cd 3` `root_quake` in active slot 2 (`slice(0,4)`) |
| `electric_hound` | `[165,177]/[10,16]/[4,10]/[12,16]` | `hp: [159, 171]` (-6 HP) | 59.0% (FAIL) | **54.6%** (ok) | Keeps `atk[1]=16` extremal starter pin intact; also closes the fresh even-boss leak (`species-electric.balance.test.ts`) |
| `reefclaw` | `[157,186]/[8,11]/[8,12]/[4,7]` | `atk: [9, 12]` (+1 ATK) | 42.4% (FAIL) | **52.7%** (ok) | Restores statistical band after 21 → 24 widening |
| `spark_ray` | `[150,164]/[17,20]/[8,11]/[15,16]` | `atk: [16, 19]` (-1 ATK) | 58.2% (FAIL) | **52.7%** (ok) | Cools edge row back inside statistical band after 21 → 24 widening |

- **Global gates (all unchanged, all ok):**
  - `capShare`: **21.6%** (476/2,208 ≤ 33.3%)
  - `decisiveShare`: **94.7%** (2,091/2,208 ≥ 66.7%)
  - `capWinQuality`: **76.5%** (364/476 ≥ 66.7%)
  - `medianDuration`: **32.79 s** (inside 25.00 s..45.00 s)
  - `durationP05`: **16.36 s** (min 6.22 s, bound ≥ 8.00 s)
  - `damageBand`: **49/49** moves inside 4%..12% of the 189 pool
- **Bosses (all ok, 0 < wins < 48):** `koda` 21/48 (43.8%), `hesse` 9/48 (18.8%), `marlow` 23/48 (47.9%), `delmar` 19/48 (39.6%), `fenn` 24/48 (50.0%), `thessa` 27/48 (56.3%).
- **Design-band misses (diagnostic only, inside statistical bounds):** `fire_drake` 56.8%, `plant_ox` 44.0%, `voltfox` 55.7%, `shalemole` 42.9%.
- **Cleared `.failing` debt markers (strict assertions now pass):**
  - `packages/sim/src/battle/species-roster.balance.test.ts` — `every boss is grindable at the training cap`
  - `packages/sim/src/species-electric.balance.test.ts` — `a fresh hound never beats an even-element boss`

## Artifact hash summary

- **63 existing seed-42 creature pairs:** byte-identical (`git status` / `git diff` clean for all 63 pre-existing pairs; verified by both `determinism-gate.ts --write-missing` and `bun run gate:determinism`).
- **5 prop seed-42 digests:** matched (`tuft tris 100, bush tris 462, broadleafTree tris 1264, rock tris 52, foodPile tris 232`).
- **9 new Wave 5 seed-42 pairs (all verified byte-identical):**

| Artifact manifest | `glbHash` | Bytes | Tris | Status |
| --- | --- | ---: | ---: | --- |
| `badger-42.manifest.json` | `9371a57802ee09c44abf45a1237a2fed93fd6bbcf60b714571a826a474d20920` | 129,060 | 1,862 | written, byte-identical |
| `badger-42-juvenile.manifest.json` | `2c25981830e9f93e2f3aa24be1e2d8604e51e8b4a4e60bad54d6f269ed973daa` | 135,660 | 1,938 | written, byte-identical |
| `badger-42-champion.manifest.json` | `4024002fdc0f04442591ef8bbfb937714f211da7795e3731e460e9af590d9fba` | 139,228 | 1,966 | written, byte-identical |
| `frog-42.manifest.json` | `95f214d8eed7a3536bcbce3b3f72972819900f991805fe1ca10b4786e43bd4b2` | 117,660 | 1,680 | written, byte-identical |
| `frog-42-juvenile.manifest.json` | `1ae7fe28916b8d492133a82d7d6256612402b891165724c5a2f08804ca825936` | 122,192 | 1,722 | written, byte-identical |
| `frog-42-champion.manifest.json` | `a24984cb74f632769939428d53071c3824762b86b2fbc48d956d2a13811d68b7` | 130,840 | 1,828 | written, byte-identical |
| `pangolin-42.manifest.json` | `9faeeed7e70e21850a327a57a2b662d52a1344cce43012b4cb21a67fb49941b0` | 116,548 | 1,664 | written, byte-identical |
| `pangolin-42-juvenile.manifest.json` | `6cf5738f598a7357ced14d96456e245730487b4e4054a6f3083357217b1c401f` | 121,636 | 1,712 | written, byte-identical |
| `pangolin-42-champion.manifest.json` | `7526130f3dd37d31822643452e1088d68c76f409b58427f8b6e21b3cb494e806` | 128,464 | 1,790 | written, byte-identical |

## Commits & Evidence paths

- `0600ed69` — `feat(sim): add loam_badger, surge_frog, flint_pangolin with Option A swaps` (P1.T1)
- `3d4ea533` — `feat(voxel): add badger, frog, pangolin archetypes, choreo, and fuzz shards` (P1.T2)
- `513d37b9` — `assets(roster): add wave-5 artifacts, update README count, and pin 24-species gates` (P1.T3)
- `89447167` — `fix(sim,voxel): restore electric_hound atk ceiling, clear boss debt pins, and bump voxelize corpus to 24`
- `94cf5810` — `test(sim): pin 24-species smoke min duration after electric_hound HP tweak`
- `8d73329a` — `style(sim): format tune-probe.test.ts for Biome`
- This report: `conductor/tracks/20261225-roster-wave-5/verification/phase-1.md`
- Full verification log: `C:\Users\Ansyar\.t3\userdata\providers\antigravity\ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32\antigravity-acp\brain\bb78543d-eef3-4824-a4b0-219337e1eb05\.system_generated\tasks\task-323.log`

## Deviations

1. `apps/client/src/choreo_wave.ts` — appended `badger`, `frog`, and `pangolin` profiles here instead of `apps/client/src/choreo.ts` to keep `choreo.ts` (12,020 B) untouched under the 16 KB client cap, mirroring Wave 2's exact split.
2. `packages/voxel/scripts/benchmark-voxelize.ts` & `packages/voxel/scripts/benchmark-voxelize.test.ts` — bumped fixed benchmark corpus from 21 → 24 archetypes (63 → 72 cases) so `bun run verify` passes with the 3 new registered archetypes.
3. `packages/sim/src/species-electric.balance.test.ts` — removed `.failing` marker because `electric_hound` HP `[159, 171]` cleared the fresh even-boss assertion (strict check now passes).

## Notes

- **Telemetry walk at 24 species:** `packages/sim/scripts/battle-telemetry.ts` switched from stride 11 + mirror exchange (`PAIRINGS = 42`, `21 × 2 = 42`) to stride 13 + offset 3 (`gcd(13, 24) = 1`, zero mirrors naturally, zero zero-commit fights, all 24 species covered 1–2× per side). Per-species coverage assertions in `telemetry.test.ts` and `telemetry-probe.test.ts` updated from `>= 2` (impossible for 24 species in 42 pairings) to `>= 1`; all 14 `BOUNDS` and `PAIRINGS = 42` remain unchanged.
- **Module size caps:** all cap tests passed inside `bun run verify` (`branch-catalog/discoveries.ts` stayed comfortably under 16 KB; `wave_body.ts` and new archetype files stayed well under 24 KB).
- **Unchanged contracts:** `SIM_VERSION`, `SAVE_VERSION` (27), save migrations, dependency manifests, `biome.json`, balance gate thresholds, cap/decisive/cap-quality fences, and the D-1 baseline-15 pacing debt pin remain untouched.

## Primary verification

- **Squashed checkpoint:** `064f2e30` (`afed7ea9..8d73329a`, 77 files changed, zero state/secret violations).
- **Deviations reviewed & accepted:**
  - `apps/client/src/choreo_wave.ts` (keeps `choreo.ts` under 16 KB client cap).
  - `packages/sim/src/species.test.ts` (pins 24 species and Option A kit/signature swaps).
  - `packages/sim/src/species-electric.balance.test.ts` (removes `.failing` marker; `electric_hound` HP `[159, 171]` now strictly passes).
  - `packages/voxel/scripts/benchmark-voxelize.ts` & `benchmark-voxelize.test.ts` (corpus bumped 21 → 24 archetypes / 63 → 72 cases).
- **Scope guard:** `git diff --name-only afed7ea9..HEAD -- package.json bun.lock biome.json packages/sim/src/save packages/sim/src/battle/version.ts` returned empty; `git diff --name-status afed7ea9..HEAD -- artifacts | Select-String -NotMatch '^A\s'` returned empty (all 63 existing pairs untouched).
- **Independent full verification command:** `bun run verify && bun run build && bun run balance && bun run gate:determinism && bun run test:fuzz`
  - **Exit code:** `0`
  - **Typecheck:** `0` errors in 2,128 files across 6 projects (`696.36 ms`)
  - **Tests:** `5,989 pass`, `2 skip`, `0 fail` (`5,991 tests` across `560 files`, `87.27 s`)
  - **Lint/format:** Biome checked `1,351 files` (`1,024 ms`), `0` errors
  - **Build:** `@apex/client` built cleanly (`510 modules transformed`)
  - **Balance:** `24/24` ok (`loam_badger 53.8%`, `surge_frog 51.1%`, `flint_pangolin 50.3%`, `capShare 21.6%`, `decisiveShare 94.7%`, `capWinQuality 76.5%`, `medianDuration 32.79s`, `durationP05 16.36s`, `damageBand 49/49`)
  - **Determinism:** `72` creature seed-42 pairs + `5` prop digests matched
  - **Fuzz:** `160 pass`, `0 fail`, `129,099 expect()` calls (`156 files`, `22.53 s`)
- **Result:** accepted as **verified**.
