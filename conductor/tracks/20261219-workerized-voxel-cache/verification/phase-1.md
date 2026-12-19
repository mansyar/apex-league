# Phase 1 Verification — Worker geometry pipeline, cache, broker, and fallback

- **Track:** 20261219-workerized-voxel-cache — Move runtime voxelization and meshing to a Web Worker with geometry caching
- **Phase:** 1 — Worker geometry pipeline, cache, broker, and fallback
- **Date:** 2026-12-19
- **Branch:** refactor/20261219-workerized-voxel-cache
- **Base commit:** 27d76405
- **Head commit (code):** 61bcd901
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| setup | `bun install --frozen-lockfile` | 0 | Installed workspace dependencies in the fresh worktree (83 packages, lockfile unchanged) so the verification suite could resolve `three`, `vite`, `elysia`, `drizzle-orm`, and `@apex/voxel`. |
| unit | `bun run test:fast` | 0 | 4956 pass, 2 skip, 0 fail; 605093 expect() calls across 4958 tests in 331 files (6.85s). Includes the new `apps/client/src/voxel/*.test.ts` suites. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Representative species across stages and representative props produce byte-identical mesh data and assembly metadata from worker and synchronous pipelines. | `apps/client/src/voxel/compute.test.ts`: parity of `handleGeometryMessage` worker handler and synchronous `computeGeometry` over draconic baby/juvenile/champion seed 42, water axolotl champion seed 7, and props tuft seed 11, broadleafTree seed 3301, foodPile seed 3301; plus parity against legacy `buildCreatureMeshes` / prop mesh output for draconic seed 42 and tuft seed 11. | pass |
| AC-3 | A cold request executes off-thread; a cache hit performs zero worker work; concurrent identical requests coalesce into one worker invocation. | `apps/client/src/voxel/broker.test.ts`: cold request invokes the injected worker once; second identical request resolves from cache with no additional worker post; concurrent identical requests share one worker invocation and result. `apps/client/src/voxel/broker.ts` caches by `geometryCacheKey` and coalesces in-flight flights. | pass |
| AC-4 | Default and injected cache capacities enforce LRU eviction; evicted entries recompute on demand without invalidating mounted geometry. | `apps/client/src/voxel/broker.test.ts`: default capacity 64 LRU order (256 requests capped at 64, oldest evicted), injected capacity-2 LRU eviction and recompute, cache hits refresh recency; eviction removes cache entries only and does not mutate already-returned payload buffers. | pass |
| AC-6 | Worker unavailable, constructor failure, runtime error, and malformed responses fall back to synchronous geometry with one concise warning. | `apps/client/src/voxel/broker.test.ts`: fallback on `Worker` undefined, worker factory/constructor throw, worker `error` event, and malformed worker response; each falls back to synchronous `computeGeometry` with identical geometry and emits exactly one `GEOMETRY_FALLBACK_WARNING` via the injectable logger. | pass |

## Covered Requirements

- FR-1: `protocol.ts` defines the request/response payload contract; `compute.ts` is the shared pure geometry pipeline; `worker.ts` / `worker-handler.ts` run the module worker with transferable buffers; `broker.ts` exposes the main-thread async seam.
- FR-4: `broker.ts` provides the bounded LRU (`DEFAULT_GEOMETRY_CACHE_CAPACITY = 64`, injectable capacity), cache-hit short-circuit, in-flight dedupe, and validates cache keys by kind/asset/seed/stage/grid.
- FR-5: fallback detection for unavailable workers, constructor errors, runtime errors, and malformed responses with a one-per-session warning latch and byte-identical synchronous geometry.
- NFR-1: when the worker is available the broker invokes only the worker transport on the main thread; synchronous compute is confined to fallback and tests.
- NFR-2: parity tests cover worker-handler vs synchronous compute and legacy sync pipeline outputs.
- NFR-3: injectable worker factory/transport and logger allow broker behavior to be tested without a browser Worker.
- NFR-4: `payloadTransferables` transfers typed-array buffers; cache eviction is Map deletion only; `dispose()` terminates the worker, clears listeners and cache, rejects pending requests, and preserves returned payloads.
- NFR-6: cancellation/stale guards reject/ignore superseded requests without unhandled rejections; fallback warnings are latched once; `dispose()` is idempotent.

## Evidence Paths

- `apps/client/src/voxel/protocol.ts`
- `apps/client/src/voxel/compute.ts`
- `apps/client/src/voxel/worker-handler.ts`
- `apps/client/src/voxel/worker.ts`
- `apps/client/src/voxel/broker.ts`
- `apps/client/src/voxel/compute.test.ts`
- `apps/client/src/voxel/broker.test.ts`
- `apps/client/src/voxel/module-cap.test.ts`
- `apps/client/src/voxel/module-cap.test.ts` enforces the 12,288-byte module cap for every non-test `.ts` file in `apps/client/src/voxel/`.

## Deviations

None. All code and tests are inside `apps/client/src/voxel/**`. The only non-code write is this phase evidence file.

## Notes

- The first `bun run test:fast` run in the fresh worktree failed with missing workspace packages (`three`, `drizzle-orm`, `elysia`, `vite`, `@apex/voxel`) because `node_modules` had not been installed in the worktree. Running the configured setup command `bun install --frozen-lockfile` restored dependencies with no lockfile change; the verification command then passed cleanly.
- No caller migration was performed in this phase; `creature.ts` and `prop.ts` remain untouched for Phase 2 as required.
- No real browser Worker was exercised; worker entry behavior is covered through the pure `handleGeometryMessage` seam and the injectable broker transport, with Vite worker bundling to be verified in later phases.

## Rework 1

Addressed primary verification findings: two TypeScript errors in the new tests when running `bun run check` (`broker.test.ts` stub payload `dna: {}` widened to `{}` instead of `Dna | PropDna`; `compute.test.ts` index array too wide to include `Float64Array`) and Biome import/format diagnostics in the new voxel modules encountered by `bun run verify`.

Changes:
- `apps/client/src/voxel/broker.test.ts`: `echoPayload` now builds a minimal valid `Dna` or `PropDna` stub matching the request kind; added explicit typed imports and Biome import/format fixes.
- `apps/client/src/voxel/compute.test.ts`: narrowed the legacy index array via `instanceof Uint16Array || instanceof Uint32Array` and included `Uint16Array | Uint32Array` in the return type; import order fix.
- `apps/client/src/voxel/protocol.ts`, `worker-handler.ts`, `broker.ts`: Biome import ordering and formatting fixes only.

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| typecheck | `bun run check` | 0 | No type errors in 1,867 files across 6 projects. |
| unit | `bun run test:fast` | 0 | 4956 pass, 2 skip, 0 fail; 605093 expect() calls across 4958 tests in 331 files (6.51s). |
| verify | `bun run verify` | 0 | Typecheck passed; full tests 5309 pass, 2 skip, 0 fail across 480 files; Biome checked 1157 files (15 pre-existing warnings); determinism gate OK for all species and props. |
| build | `bun run build` | 0 | `@apex/client` Vite production build succeeded (457 modules, built in 304ms). |

## Primary verification

Primary (conductor-implement orchestrator) independent verification on head 63146bb1 (before squash):

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| guard | python phase_guard.py --track 20261219-workerized-voxel-cache --phase 1 | 0 | ok=true, working tree clean, no state/secret violations, no outside-Touches files, squash_guard.can_squash=true |
| unit | un run test:fast | 0 | 4956 pass / 2 skip / 0 fail (331 files) |
| verify | un run verify | 0 | check clean (1,867 files); 5309 pass / 2 skip / 0 fail (480 files); biome 15 pre-existing warnings in untouched files; determinism gate OK |
| build | un run build | 0 | Vite production build OK (worker entry not yet imported by app; bundling verified in later phases/UI smoke) |

First primary erify_phase run failed typecheck with 2 errors in the new test files; rework attempt 1 fixed them (typed Dna/PropDna stubs, narrowed index arrays). Re-verification above passes on the reworked tree.
