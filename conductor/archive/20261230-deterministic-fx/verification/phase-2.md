# Phase 2 Verification — Camera-Facing Trail Ribbon Orientation

- **Track:** `20261230-deterministic-fx` — Deterministic FX, Trail Ribbons, and Wave-6 Move FX Completeness
- **Phase:** 2 — Camera-Facing Trail Ribbon Orientation
- **Date:** 2026-12-29
- **Branch:** `chore/20261230-deterministic-fx`
- **Base commit:** `ff5ab6f8bc8d8b857bc8121fefdee1919ec59d19`
- **Head commit:** `718d198d`
- **Task commits:** `744045a7` (P2.T1), `718d198d` (P2.T2)
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit | `bun test apps/client/src/fx/trail-ribbon.test.ts apps/client/src/fx/projectiles.test.ts` | 0 | 27 pass, 0 fail (558 expect() calls, 90 ms) |
| static | `bun run check` (via `bun run verify`) | 0 | No type errors in 2,232 files across 6 projects (709 ms) |
| unit | `bun test --parallel --timeout 120000` (via `bun run verify`) | 0 | 6,249 pass, 0 fail, 1,008,096 expect() calls across 613 files (110.70 s) |
| static | `biome check` (via `bun run verify`) | 0 | Checked 1,434 files in 1,031 ms; no fixes applied |
| determinism | `bun run gate:determinism` (via `bun run verify`) | 0 | All seed-42 GLBs and 5 prop regeneration digests byte-identical |
| static | `bun run build` | 0 | `@apex/client` built cleanly in 488 ms (523 modules transformed) |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-4 | Elevated camera (`(0, 8, 6)` over `+X` shot) and side camera (`(4, 1, 0)` over `+Z` shot) orient ribbon cross-sections orthogonal to both flight tangent and view ray with full `2 * width` span; collinear/vertical/zero-dir fallbacks emit finite non-NaN positions and normals; omitting `cameraPos` preserves exact legacy XY coordinates even after a billboarded update; vertex/index counts remain `TRAIL_RIBBON_SAMPLES * 2` and `(TRAIL_RIBBON_SAMPLES - 1) * 12`; `viewPosition` is wired from active arena camera to `ribbon.update()` on spawn and every frame. | `apps/client/src/fx/trail-ribbon.test.ts`, `apps/client/src/fx/projectiles.test.ts`, `744045a7`, `718d198d` | pass |
| NFR-1 | All touched non-test client TS modules stay ≤ 16 KB raw bytes. | `trail-ribbon.ts` 6,472 B; `projectiles.ts` 9,349 B; `staging-fx.ts` 5,622 B; `staging.ts` 14,424 B; `scene/types.ts` 7,711 B; `scene.ts` 10,718 B; `main.ts` 12,538 B; `module-size.test.ts` passed inside `bun run verify`. | pass |
| NFR-2 | Zero per-frame heap allocations added in `trail-ribbon.ts` or `projectiles.ts`. | Module-level hoisted scratch `THREE.Vector3` instances (`sampleCenter`, `tangent`, `toCam`, `side`, `normal`) in `trail-ribbon.ts`; `scene.cameraPosition` returns borrowed `camera.position` reference directly. | pass |
| NFR-3 | Frozen boundaries (`packages/sim/**`, `packages/voxel/**`, `apps/server/**`) remain untouched; `bun run gate:determinism` passes byte-identically. | `git diff --stat ff5ab6f8bc8d8b857bc8121fefdee1919ec59d19 -- packages/sim packages/voxel apps/server` is empty; determinism gate exited 0. | pass |

## Evidence Paths

- `conductor/tracks/20261230-deterministic-fx/verification/phase-2.md`
- Commits: `744045a7` (`P2.T1`), `718d198d` (`P2.T2`)

## Deviations

- Added optional `readonly cameraPosition?: () => THREE.Vector3` to `SceneHandle` in `apps/client/src/scene/types.ts` (+2 lines) and implemented `cameraPosition: () => camera.position` in `apps/client/src/scene.ts` (+1 line). Both files are outside the phase's `Touches` list, but `SceneHandle` did not expose the active `camera.position`, so this minimal optional getter was required to thread `viewPosition` from `main.ts` without allocating or breaking existing `SceneHandle` stubs.

## Notes

- Browser visual verification (Spectator and Broadcast screenshots plus console check) was intentionally skipped in this subagent per the phase brief; the primary agent will run the visual verification layer during acceptance/integrated verification.
- TDD order followed: failing tests added to `trail-ribbon.test.ts` and `projectiles.test.ts` and verified red (4 failed, 23 passed) before implementing `trail-ribbon.ts` and wiring `viewPosition`.

## Primary verification

- **Targeted tests:** `bun test apps/client/src/fx/trail-ribbon.test.ts apps/client/src/fx/projectiles.test.ts` — exit `0` (27 pass, 0 fail, 558 expect() calls, 85ms)
- **Typecheck:** `bun run check` — exit `0` (0 type errors in 2,232 files across 6 projects)
- **Lint/format:** `bun run lint` — exit `0` (1,434 files checked, 0 errors, 25 pre-existing warnings)
- **Build:** `bun run build` — exit `0` (523 modules transformed, 497ms)
- **Frozen boundaries:** `git diff ff5ab6f8..HEAD -- packages/sim packages/voxel apps/server` — empty
- **Accepted deviation:** `apps/client/src/scene/types.ts` (+2 lines) and `apps/client/src/scene.ts` (+1 line) add optional `cameraPosition?: () => THREE.Vector3` returning the borrowed `camera.position` reference so `main.ts` stays allocation-free.
- **Result:** accepted (analytical `shotArc` derivative confirmed against `fx-math.ts`, hoisted scratch vectors, exact legacy XY fallback)
