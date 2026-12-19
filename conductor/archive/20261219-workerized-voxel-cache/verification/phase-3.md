# Phase 3 Verification — Worker-backed ranch, arena, and dressing runtime

- **Track:** 20261219-workerized-voxel-cache — Move runtime voxelization and meshing to a Web Worker with geometry caching
- **Phase:** 3 — Worker-backed ranch, arena, and dressing runtime
- **Date:** 2026-12-19
- **Branch:** refactor/20261219-workerized-voxel-cache
- **Base commit:** 84857d68
- **Head commit (code):** 97297d51
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| typecheck | `bun run check` | 0 | No type errors in 1,869 files across 6 projects. |
| unit | `bun run test:fast && bun test --timeout 120000 apps/client/src/roster.test.ts` | 0 | Fast suite: 4965 pass, 2 skip, 0 fail (605346 expect() calls, 4967 tests across 333 files, 6.63s). `roster.test.ts`: 11 pass, 0 fail (136 expect() calls, 4.20s). Module-size guard included and green. |
| unit | `bun test --timeout 120000 apps/client/src/scene-logic/framing.test.ts` | 0 | 25 pass, 0 fail (8884 expect() calls, 1 file, 965ms). Confirms the async `buildSpot` update in the framing suite excluded from `test:fast`. |
| lint/format | `bun run lint` | 0 | Biome checked 1,159 files with no errors; 15 pre-existing warnings in untouched `apps/client/src/battleUI.test.ts` and `scripts/deploy/workflow.test.ts`. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-2 | Tests and code audit confirm every runtime path (ranch mount/evolution, arena cast, props/dressing, gallery, preview) awaits the shared worker-backed builder and contains no non-fallback direct generation calls. | `roster.test.ts` ("no direct synchronous generation in runtime modules (AC-7)") scans non-test runtime files under `ranch/`, `scene/`, `scene.ts`, `roster.ts`, `staging.ts`, and `app/scene-sync.ts` for direct sync builder/generator calls and asserts async builders are used. `ranch/mount.test.ts`, `roster.test.ts`, `scene-sync.test.ts`, `ranch/motion.test.ts`, and `ranch/frame.test.ts` exercise the async paths. Gallery/preview remain Phase 4 scope. | pass |
| AC-5 | Out-of-order worker replies resolve latest-wins; superseded results/scene objects are disposed and produce no unhandled rejections. | Latest-wins tokens cover ranch mounts/dispose, arena casts (`buildSpotPair`/`staging.cast`), dressing `setProps`/`setFedToday`, and `scene-sync` sync sequencing. Tests resolve newer requests before older ones, assert stale groups are disposed without mounting, assert old mounted rigs stay until replacement resolves, and assert failed/cancelled rebuilds resolve cleanly. | pass |
| AC-7 | Ranch mount/evolution, arena cast, prop dressing, gallery, and preview tests confirm unchanged pivots, parents, scales, part names, materials/colors, and scene contracts. | `ranch/mount.test.ts` compares async ranch rigs against the sync builder's part names, pivots, scales, materials/colors, shadow flags, `userData.dna`, and group scale. `roster.test.ts` compares `buildSpot` against the sync rig contract including branch tint and asserts scene positioning/radius/height feed. Existing `ranch/motion.test.ts` and `ranch/frame.test.ts` evolution, scale-journey, and callback laws pass; `face-arena.test.ts` and `framing.test.ts` pass on async `buildSpot`. | pass |

## Covered Requirements

- FR-2: Ranch mount/rebuild and evolution swaps, arena cast pairs, prop/dressing scenery, `scene.setCreature/setProps/setFedToday`, and `scene-sync` now call `buildCreatureGroupAsync`/`buildPropGroupAsync`; no runtime module in the audited set directly calls `generate`, `generateProp`, `voxelize`, `meshGrid`, `buildCreatureGroup`, `buildPropGroup`, `buildCreatureMeshes`, or `computeGeometry` outside the builder/broker fallback modules.
- FR-3: Per-mount latest-wins tokens prevent superseded async completions from mounting or tapping into live state; superseded and cancelled results dispose their geometries/materials and keep the previously mounted object until the replacement resolves.
- FR-6: Visual-contract parity tests pin pivots, parents, scales, part names, materials/colors, `userData.dna`, shadow flags, branch tint, and scene placement; no placeholder mesh is mounted while a request is in flight.
- NFR-2: Async-vs-sync parity assertions confirm the worker-backed builders preserve deterministic geometry/assembly contracts; Phase 1/2 tests continue to pin byte-identical buffers.
- NFR-4: Stale arena pairs, scenery/foodPile groups, and superseded ranch rigs are disposed through `disposeFighter`/`disposeGroup`/`disposeObject3D`; tests count disposed fixture objects and verify the mounted scene contains only the winning result.
- NFR-6: Pending async builders catch cancellation/failure and resolve cleanly; tests cover failed and superseded rebuilds with no unhandled rejections.

## Evidence Paths

- `apps/client/src/ranch/types.ts`, `apps/client/src/ranch/state.ts`, `apps/client/src/ranch/mount.ts`, `apps/client/src/ranch/api.ts`, `apps/client/src/ranch/frame.ts` — async ranch rebuild/evolution with latest-wins token, pending rebuild promise, broker seam, stale result disposal, and unchanged rig assembly/visual contract.
- `apps/client/src/roster.ts` — async `buildSpot`, `CastPair`/`buildSpotPair` latest-wins helper, broker seam, unchanged measurement/scene placement contracts.
- `apps/client/src/staging.ts` — async latest-wins `cast` with stale pair disposal and drive startup on winning pair; optional broker seam.
- `apps/client/src/scene/dressing.ts` — async scenery scatter/landmark and food-pile builds with token protection, stale/teardown disposal, preserved RNG order, sway registration, and visibility blending.
- `apps/client/src/scene.ts`, `apps/client/src/scene/types.ts` — async scene builder handles and dressing disposal.
- `apps/client/src/app/scene-sync.ts` — latest-wins async sync sequencing so stale creature completions cannot issue superseded prop scatters.
- `apps/client/src/ranch/mount.test.ts` — async mount visual contract, stale rebuild disposal/identity preservation, `dispose` cancellation, failed rebuild resolution.
- `apps/client/src/roster.test.ts` — async `buildSpot` tests, sync visual-contract parity, arena cast latest-wins disposal, dressing scatter/teardown stale disposal, source audit for direct synchronous generation.
- `apps/client/src/app/scene-sync.test.ts` — async sync sequencing; superseded sync completion issues no stale prop scatter.
- `apps/client/src/ranch/motion.test.ts`, `apps/client/src/ranch/frame.test.ts` — async evolution rebuild settlement while preserving scale journey, callback, and identity laws.
- `apps/client/src/face-arena.test.ts`, `apps/client/src/scene-logic/framing.test.ts` — async setup updates for `buildSpot` signature.

## Deviations

- `apps/client/src/face-arena.test.ts` — outside Touches; updated top-level cast construction to `await Promise.all(...)` because shared `buildSpot` now returns a promise and this suite runs in `test:fast`.
- `apps/client/src/scene-logic/framing.test.ts` — outside Touches; updated `measuredRig`/top-level cast setup to await async `buildSpot` so the full suite remains valid.

No other files outside Touches were changed. `plan.md`, `spec.md`, `metadata.json`, `tracks.md`, `conductor/index.md`, product docs, `review.md`, and `pr.md` were not modified. Gallery/preview remain untouched for Phase 4.

## Notes

- `buildSpot` now returns `Promise<Combatant>`; `createStaging` accepts an optional `broker` test seam and `cast` returns `Promise<void>` while existing callers that ignore the return value remain compatible. `SceneHandle.setCreature/setProps/setFedToday` and `createSceneSync.syncScene` likewise return promises.
- Evolution swap frames latch the target `archetypeId`/`currentStage` when the swap fires and start the async rebuild; the old rig remains mounted until the replacement resolves, preserving the scale journey, callback timing, and identity-latch tests.
- Dressing scatter preserves RNG consumption order for 16 tufts, 5 bushes, and 5 landmarks; stale scatter and teardown results are disposed and never registered as sway props.
- `staging.ts` stays under the 12 KB module cap by keeping the arena pair radii/callback assembly in `roster.ts`; the module-size test passed in the fast suite.
- Full `bun run verify` and production `bun run build` remain for primary phase acceptance; this phase ran the brief's verification command plus `bun run check`, `bun run lint`, and the excluded-but-changed framing suite synchronously in the foreground.

## Primary verification

Primary (conductor-implement orchestrator) independent verification on head e336c05a (before squash):

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| guard | python phase_guard.py --track 20261219-workerized-voxel-cache --phase 3 | 0 | ok=true, working tree clean, no state/secret violations, squash_guard.can_squash=true; outside_touches = apps/client/src/face-arena.test.ts, apps/client/src/scene-logic/framing.test.ts (accepted deviations below) |
| unit | un run test:fast | 0 | 4965 pass / 2 skip / 0 fail (333 files) |
| targeted | un test --timeout 120000 apps/client/src/roster.test.ts | 0 | 11 pass / 0 fail |
| verify | un run verify | 0 | check clean (1,869 files); 5329 pass / 2 skip / 0 fail (482 files); biome 15 pre-existing warnings in untouched files; determinism gate OK |
| build | un run build | 0 | Vite production build OK; worker chunk emitted |

Accepted deviations (recorded by subagent, minimal and test-only): pps/client/src/face-arena.test.ts and pps/client/src/scene-logic/framing.test.ts await the now-async uildSpot in top-level cast setup so the test:fast suites stay valid. No runtime behavior change outside Touches.

No rework required for Phase 3.
