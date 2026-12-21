# Add a GLSL elemental FX layer with Fresnel cores, flowing trails, impact rings, and procedural floor decals

> Branch: feat/20261221-glsl-elemental-fx
> Base: main @ 2800536091682ab675d5adf2a7243df5429de99c

## Phase 1: Shader foundation, element grammar, clock, and baseline evidence

- **Goal:** Build reusable inline GLSL FX primitives, cached shader materials, six element modes plus fallback, clock and freeze helpers, and a deterministic browser evidence probe with baseline capture.
- **Depends on:** None
- **Covers:** FR-6, FR-7, FR-9, FR-10
- **Touches:** `apps/client/src/fx/glsl/**` (new), `apps/client/src/fx/fx-data.ts`, `apps/client/src/fx/fx-math.ts`, `apps/client/src/atmosphere/shader-utils.ts` (reuse or shared helpers if needed), `scripts/ui-regression/fx-evidence.ts` (new), `scripts/ui-regression/fx-evidence.test.ts` (new), related unit tests
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 25d0c922
- **Evidence:** conductor/tracks/20261221-glsl-elemental-fx/verification/phase-1.md

- [x] **P1.T1: Shared GLSL FX primitives and cached shader-material factory** — covers: FR-6, FR-9
  - [x] Add deterministic inline GLSL helper modules (Fresnel, flow, ring, pattern utilities) reusing existing atmosphere GLSL helpers where appropriate, with unit tests for pure TS shader and helper logic.
  - [x] Add a cached `ShaderMaterial` factory with explicit ownership and disposal semantics and tests proving cache reuse, correct element and tint uniforms, and no leak on release.
- [x] **P1.T2: Six-element shader grammar and neutral fallback** — covers: FR-6
  - [x] Define shader modes for fire, water, plant, electric, earth, and wind plus a neutral fallback, deriving colors from the existing element and tint pipeline.
  - [x] Add tests for all six element modes, unknown elements, and tinted overrides such as `EARTH_DUST_TINT`.
- [x] **P1.T3: Shader clock and freeze helpers tied to `EffectLoop`** — covers: FR-7
  - [x] Add shared time-update helpers that advance shader time from effect elapsed dt, ignore non-finite or negative dt, and freeze under hit-stop, pause, and reduced motion.
  - [x] Add fake-clock tests covering advance, freeze, resume without snap, and reduced-motion freeze.
- [x] **P1.T4: Deterministic FX evidence probe and pre-change baseline** — covers: FR-10
  - [x] Add `scripts/ui-regression/fx-evidence.ts` following the atmosphere evidence pattern to drive a seeded battle, capture desktop and phone screenshots across FX beats, and sample frame deltas with pure summary tests.
  - [x] Capture pre-change baseline screenshots and frame-time JSON under gitignored `.conductor/evidence/20261221-glsl-elemental-fx/baseline/` and record paths and metrics in phase notes.

## Phase 2: Fresnel projectile cores and flowing trail ribbons

- **Goal:** Replace flat projectile and trail rendering with Fresnel shader cores and shader-driven flowing trails while preserving shot identity and timing.
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-2, FR-7, FR-8, FR-9
- **Touches:** `apps/client/src/fx/projectiles.ts`, `apps/client/src/fx/shot-geometry.ts`, `apps/client/src/fx/shot-spear.ts`, `apps/client/src/fx/trail-ribbon.ts` (new), `apps/client/src/fx/glsl/**`, `apps/client/src/staging-fx.ts`, projectile, shot, move-override, and staging tests and mock battle-effect doubles
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 85f2299d
- **Evidence:** conductor/tracks/20261221-glsl-elemental-fx/verification/phase-2.md

- [x] **P2.T1: Fresnel projectile cores across shot families and move overrides** — covers: FR-1, FR-8
  - [x] Wire per-element Fresnel shader materials into all existing core geometry families and `SHOT_LOOKS` or `MOVE_SHOT_LOOK` overrides without changing arc, size, life, or spread timing.
  - [x] Update and extend projectile and shot tests to pin material mode, override identity, timing behavior, and clean disposal.
- [x] **P2.T2: Flowing shader trails and shader-driven ribbon path** — covers: FR-2, FR-8
  - [x] Add animated flow and trail shader behavior plus a shader-driven ribbon or quad-strip trail option that preserves existing trail family choices and FIFO caps.
  - [x] Add tests for trail animation phase tied to the effect clock, move override selection, and cap and cleanup behavior.
- [x] **P2.T3: Projectile lifecycle, reduced-motion freeze, and test doubles** — covers: FR-7, FR-9
  - [x] Integrate projectile shader resources with `BattleEffects` and staging lifecycle, update mocks, and ensure clear and dispose leave no arena children or shared-material leaks.
  - [x] Add fake-clock and reduced-motion smoke tests for projectile cores and trails freezing under hit-stop, pause, and reduced motion.

## Phase 3: Impact rings, charge orb, and procedural floor decals

- **Goal:** Complete the remaining arena FX families with shader impact rings, a Fresnel charge orb, and element-specific procedural decals.
- **Depends on:** Phase 1, Phase 2
- **Covers:** FR-3, FR-4, FR-5, FR-6, FR-7, FR-9
- **Touches:** `apps/client/src/fx/bursts.ts`, `apps/client/src/fx/charge.ts`, `apps/client/src/fx/decal.ts`, `apps/client/src/fx/glsl/**`, `apps/client/src/staging-fx.ts`, burst, charge, decal, staging, and reduced-motion tests, and mock battle-effect doubles
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 4d3ee0e8
- **Evidence:** conductor/tracks/20261221-glsl-elemental-fx/verification/phase-3.md

- [x] **P3.T1: Shader impact rings in the burst layer** — covers: FR-3
  - [x] Add procedural GLSL ring presentation honoring authored `ring`, grounded, tint, and life styles and `BURST_MAX`, with reduced-motion suppression intact.
  - [x] Add tests for ring material mode, style and life behavior, cap eviction, reduced suppression, and disposal.
- [x] **P3.T2: Fresnel charge orb shader** — covers: FR-5
  - [x] Replace the charge orb basic material with a cached Fresnel shader or aura preserving set, clear, and caster-follow behavior and reduced-motion skip.
  - [x] Add charge tests covering caster follow, scale updates, freeze under pause and hit-stop, reduced skip, and disposal.
- [x] **P3.T3: Procedural GLSL floor decals** — covers: FR-4, FR-6
  - [x] Replace flat decal materials with procedural six-element and fallback shader patterns and deterministic per-spawn seed variation, with no textures and no added assets.
  - [x] Preserve `DECAL_MAX=6`, `DECAL_LIFE_MS=1800`, stacking, pop and fade, reduced skip, and disposal; add lifecycle, freeze, and cleanup tests.

## Phase 4: Integration audit, visual and frame-time evidence, and docs sync

- **Goal:** Verify all FX layers behave as one bounded system, capture post-change browser evidence and frame-time comparisons, and sync required documentation.
- **Depends on:** Phase 2, Phase 3
- **Covers:** FR-7, FR-8, FR-9, FR-10
- **Touches:** `apps/client/src/fx/**`, `apps/client/src/staging-fx.ts`, affected client tests and mocks, `scripts/ui-regression/fx-evidence.ts`, `scripts/ui-regression/README.md` (if probe is documented), `conductor/tech-stack.md`, `conductor/product-guidelines.md` (if a visual rule is added), `conductor/tracks/20261221-glsl-elemental-fx/verification/phase-4.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 45c79531
- **Evidence:** conductor/tracks/20261221-glsl-elemental-fx/verification/phase-4.md

- [x] **P4.T1: Cross-layer lifecycle, clock, and reduced-motion integration audit** — covers: FR-7, FR-8, FR-9
  - [x] Add cross-layer fake-clock tests for hit-stop, hidden-tab pause, reduced motion, cap saturation, and repeated spawn and clear cycles across cores, trails, rings, orb, and decals; fix any leaks or snap issues.
  - [x] Confirm all shot identities, caps, and timing remain intact, update remaining mocks, and ensure module-size and dependency constraints hold.
- [x] **P4.T2: Post-change visual and frame-time evidence and documentation sync** — covers: FR-10
  - [x] Capture desktop and phone post-change screenshots for all six elements plus fallback, cores, trails, rings, decals, and reduced motion; record frame-time mean, p50, p95, and max before and after in gitignored `.conductor/evidence/` with zero console errors.
  - [x] Write the phase verification summary referencing gitignored evidence paths and non-performance and visual conclusions, and sync `conductor/tech-stack.md` plus any new visual rule in `conductor/product-guidelines.md`.

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1-F7 (round 1, verdict BLOCK).
- **Depends on:** Phase 4
- **Covers:** F1, F2, F3, F4, F5, F6, F7
- **Touches:** `apps/client/src/fx/**`, `apps/client/src/staging-fx.ts`, `apps/client/src/staging-fx.test.ts`, `scripts/ui-regression/fx-evidence.ts`, `scripts/ui-regression/fx-evidence.test.ts`, `conductor/tracks/20261221-glsl-elemental-fx/verification/phase-R1.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** b4a30e79
- **Evidence:** conductor/tracks/20261221-glsl-elemental-fx/verification/phase-R1.md

- [x] **R1.T1: Fix core shader 3D alpha cutout** - covers: F1
  - [x] Remove the 2D UV `fxDiscMask` multiplier from `KIND_BODIES.core`, derive core alpha from Fresnel/opacity, and update `shaders.test.ts` to guard against 2D UV alpha cutouts on 3D core meshes.
- [x] **R1.T2: Prevent live ring material aliasing and progress overwrites** - covers: F2
  - [x] Track each ring burst's seed slot and choose a slot in `0..FX_SEED_VARIANTS-1` not held by any live burst before acquiring the ring material; add a mixed-lifetime/out-of-order expiry regression test in `bursts.test.ts`.
- [x] **R1.T3: Separate neutral cache keys by fallback color** - covers: F3
  - [x] Include the resolved neutral base color or distinguish `undefined` vs unknown element in `fxMaterialKey` so neutral fallback colors cannot collide; add a cache-separation test in `material-factory.test.ts`.
- [x] **R1.T4: Retain cached materials across sequential spawns within a fight** - covers: F4
  - [x] Change `FxMaterialCache.release` to decrement refs without disposing, keep `releaseAll()` as full teardown, separate charge per-shot `clear()` from layer `disposeAll()` (called by `staging-fx.ts`), and update lifecycle tests to prove reuse across sequential spawns and full disposal on teardown.
- [x] **R1.T5: Eliminate per-frame clock option allocations** - covers: F5
  - [x] Export constant clock option objects from `clock.ts` (including shared empty default), use them in projectiles/bursts/charge/decal step callbacks, and add a test guarding the constant options/zero-allocation contract.
- [x] **R1.T6: Rename evidence global and pin frame-time seed** - covers: F6, F7
  - [x] Rename `__fxRealNow` to style-compliant `fxRealNow` in `fx-evidence.ts` and pass `fxSeedDateNow(1)` in `captureFxCell`; update `fx-evidence.test.ts` to cover the pinned frame-time seed.
