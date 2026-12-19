# Move runtime voxelization and meshing to a Web Worker with geometry caching

## Overview

Run the full deterministic `@apex/voxel` geometry pipeline in a dedicated Web Worker and let the main thread assemble Three.js objects from transferable mesh data with a bounded LRU cache. All runtime creature and prop generation paths consume the shared async builder; the synchronous pipeline remains as a parity reference and fallback.

## Problem / Motivation

Runtime creature and prop generation currently runs `generate`/`generateProp`, `voxelize`, and `meshGrid` synchronously on the main thread. Large meshes block input, animation, and rendering on client boot, ranch rebuilds, evolution, arena casts, and prop dressing. Moving pure compute off-thread removes main-thread stalls without changing deterministic output or the visual contract.

## Goals & Success Metrics

- Main-thread runtime generation work is performed in a worker when available; synchronous work is limited to parity tests and the documented fallback.
- Representative creature and prop meshes are byte-identical when produced by worker or synchronous pipelines.
- Cache hits skip worker work; repeated in-flight requests coalesce; cache size stays bounded by a configurable LRU (default 64).
- No visual or interaction contracts change, and no new dependency is added.
- Verification records measured sync-vs-worker timings and desktop/phone long-task evidence without a brittle timing threshold.

## Scope

**In scope**
- Worker broker/protocol seam and pure geometry payload contract.
- Async adaptation of every runtime generation path (ranch, evolution, arena, dressing/props, gallery, preview).
- Bounded geometry cache, in-flight deduplication, stale-result protection, and worker disposal.
- Worker-unavailable/error fallback with one concise warning and identical geometry.
- Tests, performance/long-task evidence, and relevant docs updates.

**Out of scope**
- Changing geometry output, visual design, or determinism baselines.
- Runtime GLB adoption.
- Save, simulation, server, or backend behavior changes.
- Placeholder UI while loading.
- RM-31 module-cap/CSS/harness refactor.
- RM-24 broad repository cleanup.
- Roster or content expansion.

## Functional Requirements

| ID | Requirement |
| --- | --- |
| FR-1 | A dedicated module Web Worker runs the full deterministic geometry pipeline and returns transferable plain mesh data plus assembly metadata; main-thread code assembles Three.js geometry/materials/pivots without running voxel generation when the worker is available. |
| FR-2 | Ranch mount and evolution, arena casts, prop/dressing scenery, gallery, and preview use the shared async worker-backed geometry builder. Non-fallback runtime modules do not call `generate`, `generateProp`, `voxelize`, or `meshGrid` synchronously. |
| FR-3 | Rapid target changes are stale-safe: newer requests supersede older in-flight results, superseded scene objects are disposed, and no mismatched asset is mounted. |
| FR-4 | Geometry results are cached in a bounded LRU keyed by asset kind, archetype/prop id, seed, stage, and grid parameters. Identical in-flight requests coalesce; cache hits invoke no worker work; capacity is injectable for tests with a default of 64 entries. |
| FR-5 | When Workers are unavailable, fail to start, error, or return a malformed response, generation falls back to the synchronous pipeline with identical geometry and emits one concise warning per client session. |
| FR-6 | Visual and interaction contracts remain intact: pivots, parents, scales, part names, materials/colors, and scene behavior do not change; no placeholder mesh is shown. |
| FR-7 | Verification covers parity, cache/LRU, coalescing, stale races, fallback, affected scene tests, full `verify`/build, UI smoke, and before/after timing plus desktop/phone long-task evidence. |
| FR-8 | Documentation accurately describes the runtime worker/cache architecture and the continued role of committed GLBs as determinism baselines. |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | With the Worker available, main-thread runtime code does not compute voxel geometry; only cheap assembly runs on the main thread. |
| NFR-2 | Geometry output remains deterministic and byte-identical between worker and synchronous paths. |
| NFR-3 | Core logic is testable through pure/injectable seams without a browser Worker, and real Worker behavior is verified through build/UI evidence. |
| NFR-4 | Buffers are transferred where possible; cache eviction never invalidates mounted geometry and leaves no leaked objects/listeners/workers. |
| NFR-5 | No new runtime dependency is added; Vite dev and production worker bundling works; new modules stay within the 12 KB raw-byte module cap. |
| NFR-6 | No unhandled promise rejections or console spam; fallback/shutdown paths are clean. |

## Acceptance Criteria

| ID | Acceptance criterion | Covers |
| --- | --- | --- |
| AC-1 | Representative species across stages and representative props produce byte-identical mesh data and assembly metadata from worker and synchronous pipelines. | FR-1, NFR-2 |
| AC-2 | Tests and code audit confirm every runtime path (ranch mount/evolution, arena cast, props/dressing, gallery, preview) awaits the shared worker-backed builder and contains no non-fallback direct generation calls. | FR-1, FR-2 |
| AC-3 | A cold request executes off-thread; a cache hit performs zero worker work; concurrent identical requests coalesce into one worker invocation. | FR-4, NFR-1 |
| AC-4 | Default and injected cache capacities enforce LRU eviction; evicted entries recompute on demand without invalidating mounted geometry. | FR-4, NFR-4 |
| AC-5 | Out-of-order worker replies resolve latest-wins; superseded results/scene objects are disposed and produce no unhandled rejections. | FR-3, NFR-4, NFR-6 |
| AC-6 | Worker unavailable, constructor failure, runtime error, and malformed responses fall back to synchronous geometry with one concise warning. | FR-5, NFR-6 |
| AC-7 | Ranch mount/evolution, arena cast, prop dressing, gallery, and preview tests confirm unchanged pivots, parents, scales, part names, materials/colors, and scene contracts. | FR-6 |
| AC-8 | Static checks, lint, fast tests, full `verify`, production build, and desktop/phone UI smoke pass with no console errors or unhandled rejections. | FR-7, NFR-5, NFR-6 |
| AC-9 | Evidence records sync-vs-worker timings and desktop/phone long-task behavior demonstrating off-main-thread generation without a brittle CI timing threshold. | FR-7, NFR-1 |
| AC-10 | Docs reflect worker/cache behavior and GLB baseline role; module caps pass; no dependency is added. | FR-8, NFR-5 |

## Edge Cases

- Unknown archetype/prop id, invalid seed/stage/grid, or invalid cache capacity rejects cleanly without poisoning the cache.
- Requests differing only by stage or grid remain distinct; cache keys cannot collide across asset kinds.
- Rapid evolution swaps, roster changes, gallery changes, or teardown while a request is pending discard stale results safely.
- Out-of-order replies and eviction while a request is pending do not corrupt cache entries or mounted geometry.
- Cached/mounted outputs remain safe when a consumer disposes its own materials/geometry.
- Worker module load failure/CSP restrictions, `postMessage` failure, crash, or malformed payload triggers the single documented fallback warning.
- Test environments without global `Worker` exercise the fallback seam deterministically.
- Vite dev and production builds resolve the worker bundle correctly.

## Dependencies

- No new dependencies or external services. Uses existing `@apex/voxel`, `@apex/sim`, Three.js/Vite client stack, and `bun:test`.
- Related roadmap item RM-29; critique finding #6 in `docs/reviews/2026-12-18-antigravity-neon-critique.md`.

## Open Questions & Assumptions

- Async first paint is acceptable without placeholders; callers serialize transitions and await or ignore the builder promise as appropriate, with stale protection handled by the builder/scene boundary.
- The default LRU capacity is 64 entries, with an internal injection seam for tests.
- Synchronous builders remain available for fallback, parity tests, and non-runtime tooling.
- Fallback warning is emitted once per client session.
- Committed GLBs stay tracked as determinism baselines and are not replaced by this track.

## References

- `docs/reviews/2026-12-18-antigravity-neon-critique.md` (finding #6)
- `conductor/workflow.md`
- `conductor/tech-stack.md`
- `apps/client/src/creature.ts`, `apps/client/src/prop.ts`, `apps/client/src/ranch/**`, `apps/client/src/scene/**`, `apps/client/src/staging.ts`, `apps/client/src/roster.ts`, `apps/client/src/gallery.ts`, `apps/client/src/preview.ts`
