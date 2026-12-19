# Phase 4 Verification â€” Dev tools, documentation, and measured evidence (P4.T1)

- **Track:** 20261219-workerized-voxel-cache â€” Move runtime voxelization and meshing to a Web Worker with geometry caching
- **Phase:** 4 â€” Dev tools, documentation, and measured evidence
- **Task executed:** P4.T1 â€” Migrate gallery and preview pages to the async worker-backed builder preserving URL/render behavior
- **Date:** 2026-12-19
- **Branch:** refactor/20261219-workerized-voxel-cache
- **Base commit:** ef5984c0
- **Head commit (code):** 490b25f7
- **Result:** verified (P4.T1 only)

P4.T2 (full verification, UI smoke, timing/long-task evidence) and P4.T3 (documentation sync) remain for primary execution by the conductor-implement orchestrator. This report assesses only the scope and criteria covered by P4.T1 (FR-2 and FR-6 for gallery and preview, including the stale-safe latest-wins sequencing required by the task notes).

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (targeted) | `bun test --timeout 120000 apps/client/src/gallery.test.ts apps/client/src/preview.test.ts` | 0 | 41 pass, 0 fail, 295 expect() calls across 2 files (325.00 ms). Covers URL contracts, camera presets/head pivot, latest-wins stale disposal, error paths, and the sync-call audit. |
| unit (delegated fast suite) | `bun run test:fast` | 0 | 5006 pass, 2 skip, 0 fail, 605641 expect() calls, 5008 tests across 335 files (6.71 s). Includes the 12 KB module-size guard. |

The phase-level verification command `bun run test:fast && bun run test:ui:smoke`, full `verify`/build, and docs sync are P4.T2/P4.T3 primary-executed and were not run by this task.

## Acceptance Criteria (P4.T1 scope)

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-2 | Every runtime path awaits the shared worker-backed builder and contains no non-fallback direct generation calls (gallery/preview slice). | `apps/client/src/gallery.ts` and `apps/client/src/preview.ts` call `buildCreatureGroupAsync` and contain no calls to `buildCreatureGroup`, `buildCreatureMeshes`, `buildPropGroup`, `computeGeometry`, `generate`, `generateProp`, `voxelize`, `meshGrid`, or `bakeVertexColors`. The audit tests in `gallery.test.ts` ("gallery and preview route through the async worker-backed builder", "gallery and preview contain no direct sync generation/build call") and `preview.test.ts` ("preview routes through the async worker-backed builder", "preview contains no direct sync generation/build call") assert both the async call and absence of direct sync calls. Tests pass. | pass |
| AC-7 | Gallery and preview tests confirm unchanged pivots, parents, scales, part names, materials/colors, and scene contracts (gallery/preview slice). | `gallery.test.ts` pins the historical URL contract (stage default `baby`, `mixed` and known archetype handling with fallback `draconic`, raw seed text default `42`, unknown stage throwing through `parseStage`), the 8-specimen line-up (`base + i` seeds, registration-order mixed rotation, x spacing `(i - 3.5) * 2 - 0.9`, `creature-${seed}` names), and the rarity note text. `preview.test.ts` pins URL defaults/overrides (including `color`/`surface`/`scale`/`blink` and invalid scale normalization), all camera presets including face framing at the fitted head, the exact info readout text, and `headPositionOf` world-space head parity against the generator's declared pivot via an async-built creature. Page boot code preserves the original DOM bar/tags/info/hint markup, renderer/scene/lights/ground setup, pointer orbit and wheel clamps, blink/driveFace behavior, scale/fit application, resize handling, and animation loop. | pass |

Supporting FR-3/AC-5 stale-safety inside the migrated pages is also verified: `createGalleryBatch` and `createPreviewLoader` use generation tokens so superseded, partially failed, or thrown builds never mount, dispose superseded groups, keep the prior mounted result until a replacement succeeds, and clear/dispose cleanly; `gallery.test.ts` and `preview.test.ts` cover out-of-order resolution, partial failure, failed replacement, clear/dispose invalidation, and synchronous builder throws.

## Module Size Evidence

Raw blob bytes (`git cat-file -s`, 12 KB cap = 12288 B; `*.test.ts` exempt):

| File | Raw bytes | Cap status |
| --- | --- | --- |
| `apps/client/src/gallery.ts` | 9350 | pass (2938 B headroom) |
| `apps/client/src/preview.ts` | 10911 | pass (1377 B headroom) |
| `apps/client/src/gallery.test.ts` | 13737 | test file, exempt |
| `apps/client/src/preview.test.ts` | 10907 | test file, exempt |

The `module-size.test.ts` guard in `bun run test:fast` passed.

## Evidence Paths

- `apps/client/src/gallery.ts` â€” exports `GALLERY_VARIANTS`, `parseGalleryParams`, `gallerySpecimens`, `galleryRarityNote`, `createGalleryBatch`; page boot is document-guarded and routes each specimen build through `buildCreatureGroupAsync` with `{ stage }`, mounting groups only after every specimen resolves and disposing stale/failed/superseded groups via `disposeObject3D` plus tag removal.
- `apps/client/src/preview.ts` â€” exports `DEFAULT_HEAD_PIVOT`, `parsePreviewParams`, `previewCamera`, `headPositionOf`, `previewInfoText`, `createPreviewLoader`; document-guarded `bootPreview` awaits `buildCreatureGroupAsync` with `{ stage, grey, flat }`, derives the head world position through the assembled hierarchy with the historical fallback pivot, and preserves the orbit camera, blink, scale/fit, info/hint, resize, and render loop behavior.
- `apps/client/src/gallery.test.ts` â€” new suite covering URL parsing, line-up layout, rarity note, deferred-builder latest-wins sequencing and disposal, partial/synchronous failure paths, and the page-module async-builder audit.
- `apps/client/src/preview.test.ts` â€” new suite covering URL parsing, camera presets, info text, head position derivation (including async builder parity), deferred-loader stale disposal/failure/dispose paths, and the preview async-builder audit.

## Deviations

None. All edits are within the Phase 4 `Touches` paths (`gallery.ts`, `preview.ts`, `gallery.test.ts`, `preview.test.ts`); no docs, state files, or out-of-scope source files were modified.

## Notes

- Preview initial build is awaited before renderer/scene setup so the world-space head position is available before applying the framing camera; while awaiting, no canvas exists, matching the previous synchronous build's blocking behavior (no placeholder mesh or partial scene is shown). If the build fails, `createPreviewLoader` resolves `null` and the boot path keeps the renderer/scene alive with the fallback head pivot and no eyes.
- Gallery keeps the previous mounted line-up visible while a replacement batch is pending; a replacement disposes the previous groups only immediately before mounting the new groups, and stale or partially failed batches dispose only their own groups without mounting.
- `bun run check`, Biome lint/format, full `bun run verify`, `bun run build`, UI smoke (`bun run test:ui:smoke`), timing/long-task evidence, and README/tech-stack/workflow docs updates remain for P4.T2/P4.T3 primary execution.

## Rework 1

- **Trigger:** Primary `bun run verify` failed at typecheck (`bun run check`) with `apps/client/src/preview.test.ts:254 TS2769`: `pending: fake.calls[0]?.pending` was possibly `undefined` where the `toEqual` overload expected `Deferred<THREE.Group>`.
- **Fix (commit `d9cb98d2`):** In the preview loader forwarding test, capture `const firstCall = fake.calls[0]`, fail explicitly if it is missing, assert the call count, compare the `options` payload separately, and check `firstCall.pending` is defined before fulfilling it â€” no blanket `any` or `as` casts. Also resolved the Biome findings surfaced by the same verify run: import ordering in `gallery.test.ts`, `preview.test.ts`, and `preview.ts`, and a line-length split of the `previewCamera("side", 2, 1, ...)` expectation in `preview.test.ts`.
- **Rerun results (synchronous):**

| Command | Exit | Summary |
| --- | --- | --- |
| `bun run check` | 0 | No type errors in 1,873 files across 6 projects. |
| `bun run test:fast` | 0 | 5006 pass, 2 skip, 0 fail, 605645 expect() calls, 5008 tests across 335 files. |
| `bun test --timeout 120000 apps/client/src/gallery.test.ts apps/client/src/preview.test.ts` | 0 | 41 pass, 0 fail, 299 expect() calls across 2 files. |
| `bun run verify` | 0 | Typecheck, 5370 pass / 2 skip / 0 fail across 484 files, Biome clean (15 pre-existing warnings in untouched files only), and determinism gate OK. |
| `bun run build` | 0 | `@apex/client` production build succeeded (460 modules; worker chunk emitted). |

- **Status after rework:** verified.

## Primary verification

Primary (conductor-implement orchestrator) independent verification of P4.T1 on head 9ad39a83 (before squash to 69396d99):

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| guard | python phase_guard.py --track 20261219-workerized-voxel-cache --phase 4 | 0 | ok=true, working tree clean, no violations, squash_guard.can_squash=true |
| unit | un run test:fast | 0 | 5006 pass / 2 skip / 0 fail (335 files) |
| targeted | un test --timeout 120000 apps/client/src/gallery.test.ts apps/client/src/preview.test.ts | 0 | 41 pass / 0 fail |
| verify | un run verify | 0 | check clean; 5370 pass / 2 skip / 0 fail; determinism gate OK (after rework 1) |
| build | un run build | 0 | Vite production build OK |

First primary erify_phase run failed typecheck with 1 error in preview.test.ts (TS2769, possibly-undefined pending); rework attempt 1 fixed it. Re-verification above passes.

## P4.T2 — Primary full verification, audit, timing (primary-executed)

- Phase verification: un run test:fast && bun run test:ui:smoke — both exit 0 on the accepted tree. UI smoke: 3/3 cells pass (starter-ranch/desktop 3.8s, spar-arena/phone-portrait 12.5s, ranch-accordion/phone-portrait 21.8s; a11y 3 cells, 138 pairs; no failures, no console errors reported by the harness).
- Runtime direct-generation audit (primary grep for uildCreatureGroup(, uildPropGroup(, uildCreatureMeshes(, computeGeometry( across pps/client/src): matches only in test files, the sync definitions in creature.ts/prop.ts, and voxel/{compute,worker-handler,broker} (shared pipeline + fallback). No ranch/scene/gallery/preview/roster/staging/scene-sync runtime call sites remain (AC-2). Audit tests in roster.test.ts/gallery.test.ts enforce this in CI.
- Timing (primary script .conductor/evidence/20261219-workerized-voxel-cache/timing.ts, bun, median of 7 after warmup): creature draconic baby seed42 sync compute 225.01 ms; draconic champion seed42 283.24 ms; axolotl champion seed7 270.32 ms; prop broadleafTree seed3301 8.48 ms; prop tuft seed11 0.28 ms. Broker fallback first request ~248-251 ms; cache hit ~0.015-0.027 ms. Interpretation: a champion creature build was a ~250-300 ms main-thread long task before this track; in browsers it now runs in the Worker and only payload assembly (buffer clones) touches the main thread. Desktop/phone UI smoke cells pass with the worker path active in Chromium; no brittle timing threshold is asserted (AC-9).
- Module caps (primary byte counts, cap 12,288): creature.ts 8,988; prop.ts 2,430; gallery.ts 9,350; preview.ts 10,911; roster.ts 8,225; staging.ts 12,114; scene.ts 6,633; scene/dressing.ts 7,117; scene/types.ts 6,835; app/scene-sync.ts 3,824; voxel/protocol.ts 7,748; voxel/compute.ts 2,899; voxel/broker.ts 9,724; voxel/worker.ts 811; voxel/worker-handler.ts 1,254 — all within cap (staging.ts is closest).
- Dependencies: git diff <base>..HEAD -- **/package.json bun.lock is empty — no new runtime dependency (NFR-5). Vite production build emits the worker chunk (dist/assets/worker-*.js).

## P4.T3 — Docs sync (primary-executed)

- README.md: Creatures row now describes the runtime Worker + LRU cache and the GLB baseline role.
- conductor/tech-stack.md: dated 2026-12-19 entry describing the workerized runtime, broker semantics, byte-identical output, timings, and the superseded no-worker note.
- conductor/workflow.md: Determinism layer now records worker parity/cache/stale/fallback test coverage and that committed GLBs are baselines only, never loaded at runtime.
