# Deterministic FX, Trail Ribbons, and Wave-6 Move FX Completeness — Implementation Plan

> **Branch:** `chore/20261230-deterministic-fx`
> **Base:** `main` @ `6d660a038de4b34431a0bcd831d779eacd8ccebc`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Deterministic Bursts, Shake & Roster Idle Phase

- **Goal:** Replace remaining `Math.random()` calls in `bursts.ts`,
  `camera/shake.ts`, and `roster.ts` with pure deterministic seeded
  hashes/counters, covered by determinism unit tests and source audits.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, AC-1, AC-2, AC-3, NFR-2, NFR-3
- **Touches:** `apps/client/src/fx/bursts.ts`, `apps/client/src/fx/bursts.test.ts`, `apps/client/src/camera/shake.ts`, `apps/client/src/camera/shake.test.ts`, `apps/client/src/roster.ts`, `apps/client/src/roster.test.ts`
- **Verification:** `bun test apps/client/src/fx/bursts.test.ts apps/client/src/camera/shake.test.ts apps/client/src/roster.test.ts && bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 33cfc2f1
- **Evidence:** conductor/tracks/20261230-deterministic-fx/verification/phase-1.md

- [x] **P1.T1: Make burst fragment scatter and sway phase deterministic** — covers: FR-1
  - [x] **P1.T1.1: Add failing determinism & no-`Math.random` audit tests in `apps/client/src/fx/bursts.test.ts`**
  - [x] **P1.T1.2: Replace `Math.random()` in `apps/client/src/fx/bursts.ts` with a pure deterministic hash/counter reset on `disposeAll()`**
- [x] **P1.T2: Make camera shake phase deterministic** — covers: FR-2
  - [x] **P1.T2.1: Create `apps/client/src/camera/shake.test.ts` with determinism, reset, and no-`Math.random` audit tests**
  - [x] **P1.T2.2: Replace `Math.random()` in `apps/client/src/camera/shake.ts` with a pure deterministic phase counter reset on `clear()`**
- [x] **P1.T3: Make combatant idle phase deterministic** — covers: FR-3
  - [x] **P1.T3.1: Add determinism & no-`Math.random` audit tests in `apps/client/src/roster.test.ts`**
  - [x] **P1.T3.2: Replace `Math.random()` in `apps/client/src/roster.ts` with `phaseHash(HOME_X * away, 0, info.seed)`**

## Phase 2: Camera-Facing Trail Ribbon Orientation

- **Goal:** Orient projectile trail ribbons perpendicular to both flight tangent
  and camera ray (with vertical XY fallback and zero per-frame allocations) and
  wire `viewPosition` from the active arena camera.
- **Depends on:** none
- **Covers:** FR-4, FR-5, AC-4, NFR-1, NFR-2, NFR-3
- **Touches:** `apps/client/src/fx/trail-ribbon.ts`, `apps/client/src/fx/trail-ribbon.test.ts`, `apps/client/src/fx/projectiles.ts`, `apps/client/src/fx/projectiles.test.ts`, `apps/client/src/staging-fx.ts`, `apps/client/src/staging.ts`, `apps/client/src/main.ts`
- **Verification:** `bun test apps/client/src/fx/trail-ribbon.test.ts apps/client/src/fx/projectiles.test.ts && bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** e908c8be
- **Evidence:** conductor/tracks/20261230-deterministic-fx/verification/phase-2.md

- [x] **P2.T1: Add camera-facing billboard orientation with fallback to `trail-ribbon.ts`** — covers: FR-4
  - [x] **P2.T1.1: Add tests for elevated camera (`+Y/+Z` over `+X`), Z-axis shot (`+X` side camera), collinear/zero-dir fallback, and omitted `cameraPos` legacy XY parity in `apps/client/src/fx/trail-ribbon.test.ts`**
  - [x] **P2.T1.2: Implement tangent × view-ray billboard orientation with hoisted scratch vectors in `apps/client/src/fx/trail-ribbon.ts`**
- [x] **P2.T2: Wire optional `viewPosition` getter from arena camera to projectile ribbons** — covers: FR-5
  - [x] **P2.T2.1: Thread `viewPosition?: () => THREE.Vector3` through `projectiles.ts`, `staging-fx.ts`, `staging.ts`, and `main.ts`, adding a `projectiles.test.ts` assertion and verifying visually under Spectator and Broadcast views**

## Phase 3: Wave-6 Mastery `MOVE_FX` Rows & `CATALOG` Completeness Guard

- **Goal:** Author bespoke `MOVE_FX` rows for all 12 Wave-6 mastery moves and
  add a `CATALOG`↔`MOVE_FX` completeness guard (60/60 specials + `basic`)
  without modifying any of the 48+1 baseline rows.
- **Depends on:** none
- **Covers:** FR-6, FR-7, AC-5, NFR-1, NFR-3
- **Touches:** `apps/client/src/move-fx/moves/fire.ts`, `apps/client/src/move-fx/moves/plant.ts`, `apps/client/src/move-fx/moves/water.ts`, `apps/client/src/move-fx/moves/electric.ts`, `apps/client/src/move-fx/moves/earth.ts`, `apps/client/src/move-fx/moves/wind.ts`, `apps/client/src/move-fx/moves.ts`, `apps/client/src/move-fx.test.ts`
- **Verification:** `bun test apps/client/src/move-fx.test.ts apps/client/src/move-fx/moves/fallback.test.ts apps/client/src/movelab/catalog.test.ts && bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** be8dcd0a
- **Evidence:** conductor/tracks/20261230-deterministic-fx/verification/phase-3.md

- [x] **P3.T1: Add failing `CATALOG`↔`MOVE_FX` completeness guard** — covers: FR-7
  - [x] **P3.T1.1: Assert every move in `CATALOG` (60/60) has a bespoke row in `MOVE_FX` distinct from `DEFAULT_FX` and its element fallback body in `apps/client/src/move-fx.test.ts`**
- [x] **P3.T2: Author Fire, Plant, and Water Wave-6 mastery rows** — covers: FR-6
  - [x] **P3.T2.1: Add `solar_flare` and `ashfall` to `apps/client/src/move-fx/moves/fire.ts`**
  - [x] **P3.T2.2: Add `petal_barrage` and `canopy_wake` to `apps/client/src/move-fx/moves/plant.ts`**
  - [x] **P3.T2.3: Add `coral_surge` and `abyssal_pull` to `apps/client/src/move-fx/moves/water.ts`**
- [x] **P3.T3: Author Electric, Earth, and Wind Wave-6 mastery rows & sync comment** — covers: FR-6, FR-7
  - [x] **P3.T3.1: Add `chain_arc` and `thunder_clap` to `apps/client/src/move-fx/moves/electric.ts`**
  - [x] **P3.T3.2: Add `crag_roll` and `bedrock_roar` to `apps/client/src/move-fx/moves/earth.ts`**
  - [x] **P3.T3.3: Add `cloud_step` and `squall_cut` to `apps/client/src/move-fx/moves/wind.ts` and update `apps/client/src/move-fx/moves.ts` comment from 48 to 60 catalog specials**
