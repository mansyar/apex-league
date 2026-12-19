# Phase 2 Verification — Async creature and prop builders

- **Track:** 20261219-workerized-voxel-cache — Move runtime voxelization and meshing to a Web Worker with geometry caching
- **Phase:** 2 — Async creature and prop builders
- **Date:** 2026-12-19
- **Branch:** refactor/20261219-workerized-voxel-cache
- **Base commit:** 5dcb2dc7
- **Head commit (code):** 8f98a043
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| typecheck | `bun run check` | 0 | No type errors in 1,868 files across 6 projects. |
| unit | `bun run test:fast && bun test --timeout 120000 apps/client/src/creature.test.ts apps/client/src/prop.test.ts` | 0 | Fast suite: 4961 pass, 2 skip, 0 fail (605299 expect() calls, 4963 tests across 332 files, 6.24s). Targeted builder suites: 17 pass, 0 fail (23697 expect() calls, 2 files, 5.94s): `creature.test.ts` 12 pass, `prop.test.ts` 5 pass. |
| lint/format | `bun run format apps/client/src/creature.ts apps/client/src/prop.ts apps/client/src/creature.test.ts apps/client/src/prop.test.ts` | 0 | Biome check --write: 4 files checked, no remaining diagnostics after initial import/format fixes. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Representative species across stages and representative props produce byte-identical mesh data and assembly metadata from worker and synchronous pipelines. | `apps/client/src/creature.test.ts` compares `buildCreatureGroupAsync` against `buildCreatureGroup` for draconic seed 42 (baby/juvenile/champion) and axolotl seed 7 (champion): group scale, `userData.dna`, mesh names/order, pivot positions, parent chains, shadow flags, Lambert material mode/colors, and byte equality of position/normal/color attributes and index buffers. `apps/client/src/prop.test.ts` compares `buildPropGroupAsync` against `buildPropGroup` for tuft 11, broadleafTree 3301, foodPile 3301, and rock 2201 with the same geometry/material/shadow/scale assertions. | pass |
| AC-7 | Ranch mount/evolution, arena cast, prop dressing, gallery, and preview tests confirm unchanged pivots, parents, scales, part names, materials/colors, and scene contracts. | Phase 2 keeps the synchronous builder contract intact and does not migrate callers (Phase 3/4 scope). Builder-level parity tests assert unchanged pivots, parent chains, group/mesh scale, part names, Lambert materials/colors, prop shadow flags, creature `userData.dna`, and prop group name. Existing caller suites remain green in `bun run test:fast`. | pass |

## Covered Requirements

- FR-1: `buildCreatureGroupAsync` and `buildPropGroupAsync` request geometry through the shared broker, then assemble Three.js groups on the main thread from the worker payload without calling `generate`/`generateProp`/`voxelize`/`meshGrid` when the broker has a worker.
- FR-6: Assembly shares the synchronous group assembly path in `creature.ts` and mirrors prop material/scale/shadow setup in `prop.ts`, preserving pivots, parents, scales, part names, materials/colors, and `userData.dna`.
- NFR-2: Async-vs-sync tests assert byte-identical geometry attributes/index buffers and matching assembly metadata across representative species/stages and props.
- NFR-4: `geometryFromPart` copies every payload buffer per mounted object (new typed arrays and an `Array.from` index array). A cache-hit test mutates/fills the first group's buffers and disposes its geometry/materials, then verifies a second cached build still matches the synchronous output.

## Evidence Paths

- `apps/client/src/creature.ts` — sync builders preserved; shared payload-driven assembly; `buildCreatureGroupAsync`; lazy shared broker seam (`geometryBrokerFor`), request-id allocator, `geometryFromPart` buffer cloning. Raw size: 8,988 bytes (cap 12,288).
- `apps/client/src/prop.ts` — sync `buildPropGroup` preserved; `buildPropGroupAsync` preserving group name, scale, colors, and cast/receive shadow flags. Raw size: 2,430 bytes (cap 12,288).
- `apps/client/src/creature.test.ts` — async parity across species/stages, grey/flat material modes, cache buffer isolation, worker-unavailable fallback, invalid-input rejection, cancellation, and lazy shared-broker seam. Raw size: 15,655 bytes (tests exempt from module cap).
- `apps/client/src/prop.test.ts` — async parity across prop registry, name/scale/color/shadow preservation, cache buffer isolation, worker-unavailable fallback, invalid-input rejection, and cancellation. Raw size: 9,045 bytes (tests exempt from module cap).

## Deviations

None. All code and tests are within the phase Touches. No `apps/client/src/voxel/**` files were modified, and no runtime callers were migrated.

## Notes

- Kept synchronous `buildCreatureMeshes`, `buildCreatureGroup`, and `buildPropGroup` intact for fallback, parity references, and non-runtime tooling. Sync `buildCreatureGroup` now delegates to the shared assembly helper so sync and async paths cannot drift.
- Added `buildCreatureGroupAsync(archetype, seed, options?)` and `buildPropGroupAsync(propId, seed, options?)`. Options accept `stage`, `grid`, `grey`/`flat` (creature), and an injectable `broker` or `brokerOptions` test seam. With no seam, both builders share one module-level lazily created `GeometryBroker` in `creature.ts`, giving creature and prop requests a shared cache.
- Worker unavailable/factory failure uses the broker's existing one-warning synchronous fallback. Invalid archetype/prop/seed/stage/grid reject cleanly via broker validation; cancellation rejects with `GeometryRequestCancelledError`.
- Test note: under `bun test` (v1.4.5), attaching `expect(pendingPromise).rejects...` to a still-pending promise before `broker.cancel` spun CPU indefinitely. Cancellation tests instead attach an explicit `.then(ok, err)` outcome promise before cancelling, then assert `GeometryRequestCancelledError` after awaiting, avoiding the runner hang.
- Verification ran synchronously in the foreground. Full `bun run verify` and production build were not required by the Phase 2 brief and remain for primary verification / later phases; `bun run check` and changed-file Biome checks passed.

## Primary verification

Primary (conductor-implement orchestrator) independent verification on head 9af61114 (before squash):

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| guard | python phase_guard.py --track 20261219-workerized-voxel-cache --phase 2 | 0 | ok=true, working tree clean, no state/secret violations, no outside-Touches files, squash_guard.can_squash=true |
| unit | un run test:fast | 0 | 4961 pass / 2 skip / 0 fail (332 files) |
| targeted | un test --timeout 120000 apps/client/src/creature.test.ts apps/client/src/prop.test.ts | 0 | 17 pass / 0 fail |
| verify | un run verify | 0 | check clean (1,868 files); 5321 pass / 2 skip / 0 fail (481 files); biome 15 pre-existing warnings in untouched files; determinism gate OK |
| build | un run build | 0 | Vite production build OK; worker chunk emitted (dist/assets/worker-*.js) |

No rework required for Phase 2.
