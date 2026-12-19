# Phase 4 Verification — Dev tools, documentation, and measured evidence (P4.T1)

- **Track:** 20261219-workerized-voxel-cache — Move runtime voxelization and meshing to a Web Worker with geometry caching
- **Phase:** 4 — Dev tools, documentation, and measured evidence
- **Task executed:** P4.T1 — Migrate gallery and preview pages to the async worker-backed builder preserving URL/render behavior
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

- `apps/client/src/gallery.ts` — exports `GALLERY_VARIANTS`, `parseGalleryParams`, `gallerySpecimens`, `galleryRarityNote`, `createGalleryBatch`; page boot is document-guarded and routes each specimen build through `buildCreatureGroupAsync` with `{ stage }`, mounting groups only after every specimen resolves and disposing stale/failed/superseded groups via `disposeObject3D` plus tag removal.
- `apps/client/src/preview.ts` — exports `DEFAULT_HEAD_PIVOT`, `parsePreviewParams`, `previewCamera`, `headPositionOf`, `previewInfoText`, `createPreviewLoader`; document-guarded `bootPreview` awaits `buildCreatureGroupAsync` with `{ stage, grey, flat }`, derives the head world position through the assembled hierarchy with the historical fallback pivot, and preserves the orbit camera, blink, scale/fit, info/hint, resize, and render loop behavior.
- `apps/client/src/gallery.test.ts` — new suite covering URL parsing, line-up layout, rarity note, deferred-builder latest-wins sequencing and disposal, partial/synchronous failure paths, and the page-module async-builder audit.
- `apps/client/src/preview.test.ts` — new suite covering URL parsing, camera presets, info text, head position derivation (including async builder parity), deferred-loader stale disposal/failure/dispose paths, and the preview async-builder audit.

## Deviations

None. All edits are within the Phase 4 `Touches` paths (`gallery.ts`, `preview.ts`, `gallery.test.ts`, `preview.test.ts`); no docs, state files, or out-of-scope source files were modified.

## Notes

- Preview initial build is awaited before renderer/scene setup so the world-space head position is available before applying the framing camera; while awaiting, no canvas exists, matching the previous synchronous build's blocking behavior (no placeholder mesh or partial scene is shown). If the build fails, `createPreviewLoader` resolves `null` and the boot path keeps the renderer/scene alive with the fallback head pivot and no eyes.
- Gallery keeps the previous mounted line-up visible while a replacement batch is pending; a replacement disposes the previous groups only immediately before mounting the new groups, and stale or partially failed batches dispose only their own groups without mounting.
- `bun run check`, Biome lint/format, full `bun run verify`, `bun run build`, UI smoke (`bun run test:ui:smoke`), timing/long-task evidence, and README/tech-stack/workflow docs updates remain for P4.T2/P4.T3 primary execution.

## Rework 1

- **Trigger:** Primary `bun run verify` failed at typecheck (`bun run check`) with `apps/client/src/preview.test.ts:254 TS2769`: `pending: fake.calls[0]?.pending` was possibly `undefined` where the `toEqual` overload expected `Deferred<THREE.Group>`.
- **Fix (commit `d9cb98d2`):** In the preview loader forwarding test, capture `const firstCall = fake.calls[0]`, fail explicitly if it is missing, assert the call count, compare the `options` payload separately, and check `firstCall.pending` is defined before fulfilling it — no blanket `any` or `as` casts. Also resolved the Biome findings surfaced by the same verify run: import ordering in `gallery.test.ts`, `preview.test.ts`, and `preview.ts`, and a line-length split of the `previewCamera("side", 2, 1, ...)` expectation in `preview.test.ts`.
- **Rerun results (synchronous):**

| Command | Exit | Summary |
| --- | --- | --- |
| `bun run check` | 0 | No type errors in 1,873 files across 6 projects. |
| `bun run test:fast` | 0 | 5006 pass, 2 skip, 0 fail, 605645 expect() calls, 5008 tests across 335 files. |
| `bun test --timeout 120000 apps/client/src/gallery.test.ts apps/client/src/preview.test.ts` | 0 | 41 pass, 0 fail, 299 expect() calls across 2 files. |
| `bun run verify` | 0 | Typecheck, 5370 pass / 2 skip / 0 fail across 484 files, Biome clean (15 pre-existing warnings in untouched files only), and determinism gate OK. |
| `bun run build` | 0 | `@apex/client` production build succeeded (460 modules; worker chunk emitted). |

- **Status after rework:** verified.
