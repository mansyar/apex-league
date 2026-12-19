# Move runtime voxelization and meshing to a Web Worker with geometry caching - Implementation Plan

**Branch:** `refactor/20261219-workerized-voxel-cache`
**Base:** `main` @ `820a222c1e1640a5a0b23d6824e50ae1556b75bb`

## Phase 1: Worker geometry pipeline, cache, broker, and fallback

- **Goal:** Implement the pure worker/fallback geometry pipeline, transferable payload contract, worker entry, and main-thread broker with a 64-entry LRU, in-flight dedupe, cancellation/stale guards, fallback detection, and lifecycle cleanup. Unit tests prove parity and behavior.
- **Depends on:** none
- **Covers:** FR-1, FR-4, FR-5, NFR-1, NFR-2, NFR-3, NFR-4, NFR-6, AC-1, AC-3, AC-4, AC-6
- **Touches:** `apps/client/src/voxel/**`
- **Verification:** `bun run test:fast`
- **Status:** verified
**Result:** verified
**Checkpoint:** c2cf9284
**Evidence:** conductor/tracks/20261219-workerized-voxel-cache/verification/phase-1.md

- [x] **P1.T1: Define the geometry request/response protocol and shared pure compute module for worker and fallback** — covers: FR-1, FR-4
- [x] **P1.T2: Implement the module Worker entry and main-thread broker with LRU cache, in-flight dedupe, request cancellation, transferables, worker error detection, one-warning sync fallback, and dispose lifecycle** — covers: FR-1, FR-4, FR-5, NFR-1, NFR-3, NFR-4, NFR-6
- [x] **P1.T3: Add unit tests for byte parity, cache hits and LRU eviction, coalescing, stale/cancel behavior, fallback on unavailable/constructor/error/malformed worker, and module cap** — covers: FR-1, FR-4, FR-5, NFR-2, NFR-6

## Phase 2: Async creature and prop builders

- **Goal:** Expose worker-backed async creature and prop group builders that assemble Three.js groups from transferable payloads while preserving current geometry, pivots, parents, scales, part names, materials/colors, and synchronous parity/fallback paths.
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-6, NFR-2, NFR-4, AC-1, AC-7
- **Touches:** `apps/client/src/creature.ts`, `apps/client/src/prop.ts`, `apps/client/src/creature.test.ts`, `apps/client/src/prop.test.ts`
- **Verification:** `bun run test:fast && bun test --timeout 120000 apps/client/src/creature.test.ts apps/client/src/prop.test.ts`
- **Status:** verified
**Result:** verified
**Checkpoint:** 96d21264
**Evidence:** conductor/tracks/20261219-workerized-voxel-cache/verification/phase-2.md

- [x] **P2.T1: Add worker-backed async creature group assembly preserving the current rig/part/material contract and sync fallback** — covers: FR-1, FR-6
- [x] **P2.T2: Add worker-backed async prop group assembly preserving colors, scale, and shadow settings** — covers: FR-1, FR-6
- [x] **P2.T3: Add async creature/prop parity, metadata, material, and error-path tests** — covers: NFR-2, NFR-4

## Phase 3: Migrate runtime paths with stale-safe async sequencing

- **Goal:** Migrate ranch mount/evolution, arena casts, and prop dressing to the shared worker-backed builders with latest-wins sequencing and disposal of superseded objects. Runtime modules contain no direct synchronous generation calls outside fallback.
- **Depends on:** Phase 2
- **Covers:** FR-2, FR-3, FR-6, NFR-2, NFR-4, NFR-6, AC-2, AC-5, AC-7
- **Touches:** `apps/client/src/roster.ts`, `apps/client/src/roster.test.ts`, `apps/client/src/staging.ts`, `apps/client/src/ranch/**`, `apps/client/src/scene.ts`, `apps/client/src/scene/types.ts`, `apps/client/src/scene/dressing.ts`, `apps/client/src/app/scene-sync.ts`, `apps/client/src/app/scene-sync.test.ts`
- **Verification:** `bun run test:fast && bun test --timeout 120000 apps/client/src/roster.test.ts`
- **Status:** verified
**Result:** verified
**Checkpoint:** c55c9875
**Evidence:** conductor/tracks/20261219-workerized-voxel-cache/verification/phase-3.md

- [x] **P3.T1: Sequence ranch rebuild/evolution async swaps with stale-result disposal and updated RanchMotion contracts** — covers: FR-2, FR-3, FR-6
- [x] **P3.T2: Migrate arena cast and prop/dressing generation to worker-backed async builders with latest-wins stale protection** — covers: FR-2, FR-3, FR-6
- [x] **P3.T3: Add stale-race, disposal, visual-contract, and no-direct-generation audit tests; update affected scene tests** — covers: NFR-2, NFR-4, NFR-6

## Phase 4: Dev tools, documentation, and measured evidence

- **Goal:** Migrate gallery and preview to the worker-backed builder, verify all checks/builds/UI smoke and evidence, and sync docs with the implemented runtime cache/worker behavior.
- **Depends on:** Phase 3
- **Covers:** FR-2, FR-7, FR-8, NFR-1, NFR-5, AC-2, AC-8, AC-9, AC-10
- **Touches:** `apps/client/src/gallery.ts`, `apps/client/src/preview.ts`, `apps/client/src/gallery.test.ts`, `apps/client/src/preview.test.ts`, `README.md`, `conductor/tech-stack.md`, `conductor/workflow.md`
- **Verification:** `bun run test:fast && bun run test:ui:smoke`
- **Status:** verified
**Result:** verified (P4.T2/T3 primary-executed; docs commit 80a5614a)
**Checkpoint:** 69396d99
**Evidence:** conductor/tracks/20261219-workerized-voxel-cache/verification/phase-4.md

- [x] **P4.T1: Migrate gallery and preview pages to the async worker-backed builder preserving URL/render behavior** — covers: FR-2, FR-6
- [x] **P4.T2: Primary-executed full verification, UI smoke, runtime direct-generation audit, and before/after timing with desktop/phone long-task evidence** — covers: FR-7, NFR-1
- [x] **P4.T3: Primary-executed docs sync for worker/cache architecture and GLB baseline role; verify module-size caps and no new dependency** — covers: FR-8, NFR-5
