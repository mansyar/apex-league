# Review: Roster Wave 5 (Plant/Electric/Earth Discovery)

- **Track:** `20261225-roster-wave-5`
- **Type:** `feature`
- **Branch:** `feat/20261225-roster-wave-5`
- **Range:** `a14a5d4085ace49909a50f1d485e87f5688d4ac1..b5b08237` (code heads: `f76ab683`, comment-only R1 fixes: `b5b08237`)
- **Date:** `2026-12-25T05:38:00Z`
- **Verdict:** `PASS`

## Summary

Track `20261225-roster-wave-5` delivers `loam_badger` (`plant`/`badger`/`slow`), `surge_frog` (`electric`/`frog`/`obedient`), and `flint_pangolin` (`earth`/`pangolin`/`rush`), completes the 15/15 cross-element recipe table, claims all 48/48 globally unique element-true branch signatures (applying the owner-approved 2026-12-25 Option A swaps across `loam_badger`↔`fernstag`, `surge_frog`↔`spark_ray`, and `flint_pangolin`↔`dune_jerboa`), registers the `badger`, `frog`, and `pangolin` voxel archetypes with 21 fuzz shards and 9 verified seed-42 artifact pairs (72 total, 63 existing byte-identical), and surfaces all three lines through the existing derived Handbook and Gallery seams. Round 1 returned `PASS WITH FINDINGS` with zero Critical, High, or Medium findings and five Low comment/doc-hygiene findings (`F1`–`F5`). All five Low findings were fixed directly in `b5b08237` and re-verified (`check`, `lint`, 235 affected tests, `build`). Primary host `git diff` directly confirmed `AC-10` (`biome.json`, `package.json`, `bun.lock`, `packages/sim/src/save/**`, `packages/sim/src/battle/version.ts`, `packages/sim/src/cup/ghost.ts`, `docs/save-schema.md`, and all 63 pre-existing artifact pairs untouched).

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | `0` type errors in `2,128` files (`verification/integrated.md`, `verification/phase-R1.md`) |
| lint/format | `bun run lint` (`biome check`) | pass | Exit `0`, `1,351` files checked, `0` errors (`verification/integrated.md`, `verification/phase-R1.md`) |
| unit | `bun test --parallel --timeout 120000` (full) + targeted R1 re-run | pass | `5,995 pass`, `2 skip`, `0 fail` at `f76ab683`; `235 pass`, `0 fail` at `b5b08237` |
| balance | `bun run balance` | pass | `24/24` ok (`loam_badger 53.8%`, `surge_frog 51.1%`, `flint_pangolin 50.3%`, `capShare 21.6%`, `decisiveShare 94.7%`, `capWinQuality 76.5%`, `medianDuration 32.79s`, `durationP05 16.36s`, `damageBand 49/49`) |
| determinism | `bun run gate:determinism` | pass | `72` creature seed-42 pairs (`63` existing + `9` new) + `5` prop digests match |
| fuzz | `bun run test:fuzz` | pass | `160 pass`, `0 fail` (`129,099 expect()` calls, `156` files) |
| build | `bun run build` | pass | `@apex/client` built cleanly (`510 modules transformed`, `403 ms`) |
| visual | 12 Playwright PNGs under `.conductor/evidence/20261225-roster-wave-5/` | pass | `1440×900`, `393×852`, `852×393` Handbook + Gallery; `0` console errors, `0` app warnings, `doc.scrollWidth === doc.clientWidth` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `packages/sim/src/species/discovery.ts`, `species.test.ts` | covered |
| FR-2 | P1.T1 | `packages/sim/src/breeding/discovery.ts`, `discovery.test.ts` | covered |
| FR-3 | P1.T1 | `packages/sim/src/branch-catalog/{discoveries,wave2}.ts`, `branches.test.ts`, `bosses.test.ts` | covered |
| FR-4 | P1.T2 | `packages/voxel/src/{badger,frog,pangolin,wave_body,archetype,budgets,index}.ts`, `apps/client/src/choreo_wave.ts`, 21 fuzz shards | covered |
| FR-5 | P1.T3 | `artifacts/{badger,frog,pangolin}-42*`, `bun run gate:determinism` | covered |
| FR-6 | P1.T3 | `bun run balance` (24/24 ok, unchanged gates), `pacing.test.ts`, `tune-probe.test.ts` | covered |
| FR-7 | P2.T1 | `handbook.test.ts`, `gallery.test.ts`, `README.md:381`, `scripts/doc-truth.test.ts` | covered |
| FR-8 | P2.T2 | 12 PNGs under `.conductor/evidence/20261225-roster-wave-5/` | covered |
| FR-9 | P1.T3, P2.T3 | `verification/integrated.md`, `verification/phase-R1.md` | covered |
| NFR-1 | P1.T1–P1.T3 | `SIM_VERSION = 4`, `SAVE_VERSION = 27`, `docs/save-schema.md`, zero manifest diff | covered |
| NFR-2 | P1.T1–P2.T1 | Module-size cap suites inside `bun run verify` | covered |
| NFR-3 | P1.T3 | Unchanged balance gates/fences/debt pin; two `.failing` markers cleared strictly | covered |
| NFR-4 | P1.T1, P1.T3 | `species-discovery-balance.test.ts`, `moves-band.test.ts` | covered |
| NFR-5 | P2.T2 | Canonical hues (`110°`, `50°`, `28°`), clean wrapping, `scrollWidth === clientWidth`, gilded cosmetic-only | covered |
| NFR-6 | P1.T3, P2.T2 | `verification/phase-1.md`, `verification/phase-2.md`, `verification/integrated.md` | covered |
| AC-1 | P1.T1 | `species.test.ts` (24 total, 4 per element) | covered |
| AC-2 | P1.T1 | `breeding/discovery.test.ts` (15/15 recipes) | covered |
| AC-3 | P1.T1 | `branches.test.ts`, `bosses.test.ts` (48/48 unique signatures, 11/22 budget) | covered |
| AC-4 | P1.T2 | `wave_archetypes.test.ts`, `wave_body.probe.test.ts`, 21 fuzz shards | covered |
| AC-5 | P1.T3 | `bun run gate:determinism` (72 pairs + 5 prop digests) | covered |
| AC-6 | P1.T3 | `bun run balance` (24/24 ok, minimal 4-row rationale in `phase-1.md`) | covered |
| AC-7 | P2.T1 | `handbook.test.ts`, `gallery.test.ts`, `scripts/doc-truth.test.ts` | covered |
| AC-8 | P2.T2 | 12 screenshots verified on disk and spot-checked visually | covered |
| AC-9 | P2.T3 | `verification/integrated.md` | covered |
| AC-10 | P1.T3, P2.T3 | Primary host `git diff --name-status a14a5d40..HEAD` on protected files and existing `artifacts/` returned empty | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- none

### Low (all resolved in `b5b08237`)

- **F1 (resolved)** — `packages/sim/scripts/battle-telemetry.ts:649`, `packages/sim/src/battle/continuous/telemetry.test.ts:204`: updated stale `stride-11` comment to `stride-13/offset-3` and `5/42 (11.9%)` to `6/42 (14.3%)` at 24 species.
- **F2 (resolved)** — `packages/voxel/src/wave_body.ts:2,276`, `apps/client/src/choreo_wave.ts:2`: updated module headers to include Wave 5 (`badger`, `frog`, `pangolin`) and generalized `"fan"` crest comment to non-tucked crest styles.
- **F3 (resolved)** — `packages/sim/src/species/discovery.ts:2`, `packages/sim/src/breeding/discovery.ts:2`, `packages/sim/src/branch-catalog/discoveries.ts:2`: updated headers to reference `20261225-roster-wave-5` and `fifteen locked species`.
- **F4 (resolved)** — `packages/sim/src/battle/species-discovery-boss.balance.test.ts:2`, `packages/sim/src/species.test.ts:805`: updated comment from `nine` to `twelve` discovery lines and appended `wave_5` to `describe` title.
- **F5 (resolved)** — `packages/sim/src/breeding/discovery.test.ts:369`: renamed test title from `stays at v25` to `stays at v27` matching `expect(SAVE_VERSION).toBe(27)`.

## Overrides

- none

## Plan compliance

- Phase 1 (`064f2e30`, `verification/phase-1.md`): `verified` — all 3 tasks / 6 subtasks complete.
- Phase 2 (`f76ab683`, `verification/phase-2.md`): `verified` — all 3 tasks / 5 subtasks complete.
- Integrated verification (`e8d678b6`, `verification/integrated.md`): `pass`.
- Phase R1 (`b5b08237`, `verification/phase-R1.md`): `verified` — comment/doc hygiene fixes only.
- Primary host `git diff` fulfilled reviewer `needs`: `biome.json`, `package.json`, `bun.lock`, `packages/sim/src/save/**`, `packages/sim/src/battle/version.ts`, `packages/sim/src/cup/ghost.ts`, `docs/save-schema.md`, and all 63 pre-existing artifact pairs have zero diff against `a14a5d40`.

## Out of scope

- **Shared `wave_body.ts` silhouette:** `badger`, `frog`, and `pangolin` reuse the Wave 2 quadruped body plan (`sprite`, `golem`, `wing`). Bespoke silhouettes can be tracked as a separate follow-up track if desired.
- **Pre-existing Gallery portrait (`393×852`) `#app` clipping:** dev-only Gallery lays 8 specimens horizontally inside `#app` (`overflow-x: hidden`) while `document.documentElement.scrollWidth === 393`; pre-existing from Waves 1 & 2.
- **Pre-existing `.failing` debt markers:** untouched remaining markers in `species-electric.balance.test.ts`, `species-roster.balance.test.ts`, `species-balance.test.ts`, `branch-balance.test.ts`, and `pacing.test.ts`.

## Debt

- none

## Doc sync

`updated` — `conductor/tech-stack.md` synced at `8e41b86e` (24 species, 15 breeding-discovery lines, 15/15 recipes, 48/48 unique branch signatures); `README.md:381` updated in Phase 1 (`064f2e30`). No contract changed during R1 comment fixes.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 0 | 5 | 5 (`b5b08237` → `PASS`) |
