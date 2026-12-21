# Rebuild the broadcast arena as a full procedural stadium scene with a GLSL court floor, living crowd, venue haze, and cinematic grade — Implementation Plan

> **Branch:** `feat/20261221-glsl-arena-pass`
> **Base:** `main` @ `3781a00a46195dde5e6a36f49d0fd328d55ab45e`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Evidence Baseline, Arena Foundation, and Procedural Court Floor

- **Goal:** Capture the unmodified arena baseline with a deterministic evidence probe, establish the modular arena/params/pulse foundation and build-contract tests, then ship the lit procedural court floor with refined boundary paint and center emblem.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-9, FR-11, FR-12, FR-13, AC-1, AC-2
- **Touches:** `scripts/ui-regression/arena-evidence.ts`, `scripts/ui-regression/arena-evidence*.test.ts`, `apps/client/src/arena.ts`, `apps/client/src/arena/**`, `apps/client/src/**/*arena*.test.ts`, `conductor/tracks/20261221-glsl-arena-pass/verification/phase-1.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P1.T1: Arena evidence probe and pre-change baseline capture** — covers: FR-13
  - [x] **P1.T1.1: Build deterministic arena evidence probe** — Add `scripts/ui-regression/arena-evidence.ts` (plus small pure helpers/tests as needed to stay within the 16 KB harness cap) using existing evidence/harness helpers and spar actions to capture fixed desktop 1280x800, phone 393x852, and reduced-motion arena views plus idle/impact frame-time, WebGL, console, and failed-request summaries under `.conductor/evidence/20261221-glsl-arena-pass/{baseline,after}` with a versioned JSON schema.
  - [x] **P1.T1.2: Test probe helpers and capture baseline** — Add unit tests for probe summary/report helpers, run the probe against the unmodified arena before any visual code changes, record baseline output paths and observations in `conductor/tracks/20261221-glsl-arena-pass/verification/phase-1.md`, and confirm generated evidence remains ignored by git.
- [x] **P1.T2: Arena module foundation and contract smoke tests** — covers: FR-11, FR-12
  - [x] **P1.T2.1: Add modular arena params, budgets, and pulse math** — Create deterministic palette/seed/geometry-budget helpers and pure ambient/pulse envelope math under `apps/client/src/arena/` with unit tests for ranges, seeds, budget constants, retrigger/cap/decay, and reduced-motion gating; keep `arena.ts` as the public facade without changing exports.
  - [x] **P1.T2.2: Lock buildArena lifecycle contract with smoke tests** — Add arena build tests asserting `buildArena` returns the expected handle/group name, initial hidden state, `setBlend` clamping/toggle behavior that later scales new set pieces, clean `dispose()` removal/disposal, and no leaked children before geometry replacement begins.
- [x] **P1.T3: Lit procedural broadcast court floor** — covers: FR-1, FR-9
  - [x] **P1.T3.1: Implement lit world-space GLSL floor detail** — Create `arena/floor.ts` with deterministic procedural court panels/seams, aggregate grain, subtle scuff/wear, and a soft lit sheen injected into the lit Lambert floor material (`onBeforeCompile` or equivalent), preserving `receiveShadow`/fog/base slate tone, with a distinct shader cache key, cached material ownership, and no textures/assets.
  - [x] **P1.T3.2: Wire and test the floor replacement** — Replace the placeholder floor material/mesh, add tests pinning the material/shader contract and floor footprint/layer, and keep the module under 16 KB raw bytes.
- [x] **P1.T4: Refined court paint and center emblem** — covers: FR-2, FR-9
  - [x] **P1.T4.1: Rebuild boundary frame, trim, and center emblem** — Rewrite boundary paint/trim, center ring/emblem, and court markings as crisp procedural geometry/shaders whose inner boundary footprint exactly matches `ARENA_HALF_X`/`ARENA_HALF_Z` and whose paint/markings stay below the FX decal base (`y < 0.026`) with no z-fighting.
  - [x] **P1.T4.2: Add alignment/layering tests and probe check** — Add tests for boundary footprint, resolver-fence alignment, y-layer ordering, and absence of structural geometry in the painted rectangle; capture a probe frame to verify paint/emblem retain crispness and decal compatibility.

**Result:** verified
**Checkpoint:** f194ae9e
**Evidence:** conductor/tracks/20261221-glsl-arena-pass/verification/phase-1.md

## Phase 2: Major Stadium Rebuild and Living Crowd

- **Goal:** Replace the placeholder wall/tiers/backdrop with the major broadcast-bowl reconstruction, fixtures, roof/backdrop shell, and deterministic multi-tier instanced crowd with shader-driven ambient sway on the shared arena clock.
- **Depends on:** Phase 1
- **Covers:** FR-3, FR-4, FR-5, FR-6, FR-9, FR-10, FR-12, AC-3, AC-4, AC-5
- **Touches:** `apps/client/src/arena.ts`, `apps/client/src/arena/{bowl,shell,crowd,...}.ts`, `apps/client/src/scene.ts`, `apps/client/src/scene/frame.ts`, `apps/client/src/main.ts`, `apps/client/src/**/*arena*.test.ts`, `conductor/tracks/20261221-glsl-arena-pass/verification/phase-2.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P2.T1: Rebuilt stadium bowl, barrier, tiered stands, and fascia** — covers: FR-3, FR-12
  - [x] **P2.T1.1: Build procedural multi-tier stadium geometry** — Implement `arena/bowl.ts` with a barrier/wall treatment, multiple stepped seating tiers/bands, fascia panels/trim, and circulation bands; merge static pieces by material, keep the show-floor apron at/outside the 8.6 radius, keep the painted rectangle free of structure, and stay inside the existing desktop/phone camera/fog envelope.
  - [x] **P2.T1.2: Add clearance, budget, and integration tests** — Add tests for apron/bounds clearance, painted-rectangle exclusion, deterministic construction, merged mesh/drawable limits, blend scaling, and clean disposal; wire the bowl into the facade.
- [x] **P2.T2: Layered backdrop/roof shell and broadcast fixtures** — covers: FR-4, FR-9, FR-12
  - [x] **P2.T2.1: Rebuild backdrop/shell and visible fixtures** — Replace the flat dome with a layered backdrop/roof rib/canopy/fascia silhouette and add visible procedural broadcast fixtures (light banks, truss/ribs, emissive fascia/trim, scoreboard-like frames) using merged/instanced geometry and warm cream/amber accents against cool slate/blue with no branding/textures/sky seams.
  - [x] **P2.T2.2: Test palette, ownership, and lighting compatibility** — Add tests for palette/identity constants, fixture structure and drawable budget, single-owner material/geometry disposal, and lighting/fixture intensity behavior through `setBlend` without degrading floor/fighter readability.
- [x] **P2.T3: Deterministic multi-tier instanced crowd** — covers: FR-5, FR-12
  - [x] **P2.T3.1: Build seeded crowd placement and instancing** — Implement `arena/crowd.ts` to place a bounded target of roughly 320 stylized spectators across multiple seating bands (clear of the show floor/apron and architecture) in one or a few `InstancedMesh` draws with seeded per-instance placement, scale, tint, facing, and phase variation uploaded once.
  - [x] **P2.T3.2: Add determinism, clearance, and budget tests** — Add tests confirming identical output across two builds, seating-band bounds/clearance, at most the allowed InstancedMesh count, no per-spectator meshes, and cached crowd material ownership.
- [x] **P2.T4: Ambient crowd shader sway and shared arena time hook** — covers: FR-6, FR-10, FR-12
  - [x] **P2.T4.1: Add shader-driven crowd sway and additive time update** — Add vertex-shader ambient sway/bob driven by a uniform arena time/seed/amplitude; extend `ArenaHandle` additively with a small update hook and wire it to the existing shared frame/atmosphere clock (no new RAF/timers), with reduced-motion freeze and hidden-tab pause/resume semantics.
  - [x] **P2.T4.2: Test timing/reduced-motion and preserve wiring contracts** — Add tests for frozen time under reduced motion, no-snap pause/resume, deterministic shader parameters, no per-frame allocations, and existing scene/swap/app/staging behavior; keep any wiring changes minimal.

**Result:** verified
**Checkpoint:** 5226764f
**Evidence:** conductor/tracks/20261221-glsl-arena-pass/verification/phase-2.md

## Phase 3: Venue Haze, Arena Reactions, and Cinematic Grade

- **Goal:** Add the procedural venue haze/light cones/motes, big-hit/KO crowd-and-fixture energy pulse, and arena-only cinematic split-tone post grade with fallback and reduced-motion compliance.
- **Depends on:** Phase 2
- **Covers:** FR-6, FR-7, FR-8, FR-9, FR-10, FR-11, FR-12, AC-6, AC-7, AC-8
- **Touches:** `apps/client/src/arena.ts`, `apps/client/src/arena/{haze,grade,pulse,...}.ts`, `apps/client/src/scene-setup.ts`, `apps/client/src/scene.ts`, `apps/client/src/scene/frame.ts`, `apps/client/src/swap.ts`, `apps/client/src/staging.ts`, `apps/client/src/app/arena.ts`, `apps/client/src/main.ts`, `apps/client/src/**/*arena*.test.ts`, `conductor/tracks/20261221-glsl-arena-pass/verification/phase-3.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P3.T1: Venue haze shells, light cones, and drifting motes** — covers: FR-7, FR-10, FR-12
  - [x] **P3.T1.1: Implement procedural venue atmosphere** — Add `arena/haze.ts` with tuned arena fog contribution, low-alpha procedural haze shells/light cones near fixtures/tiers, and sparse seeded drifting motes driven by the shared arena clock; integrate visibility/blend and keep opacity/depth bounded so fighters, paint, decals, and FX stay readable with no textures/assets.
  - [x] **P3.T1.2: Add atmosphere determinism/freeze/lifecycle tests** — Test deterministic placement, uniform/time behavior, reduced-motion freeze, arena-blend visibility, disposal/ownership, and absence of per-frame allocations or new dependencies.
- [x] **P3.T2: Big-hit/KO crowd and fixture energy pulse** — covers: FR-6, FR-10, FR-11
  - [x] **P3.T2.1: Finish pulse envelope and shader response** — Complete the pure pulse envelope/retrigger cap/decay helpers and shader uniforms for a restrained crowd energy ripple plus fixture/trim brightness lift; integrate pulse decay into the arena update hook with no timers or per-frame allocations.
  - [x] **P3.T2.2: Wire and test big-hit/KO-only reactions** — Wire the existing big-hit callback plus KO-significant playback signal through minimal additive arena/app/staging hooks, ensuring routine hits do not pulse, reduced motion suppresses pulses/flaring, rapid overlaps stay bounded, and existing test doubles/tests remain green.
- [x] **P3.T3: Arena-only cinematic split-tone post grade** — covers: FR-8, FR-10, FR-11, FR-12
  - [x] **P3.T3.1: Implement custom ShaderPass grade** — Add `arena/grade.ts` with teal/amber split-tone (cool shadows, warm highlights), gentle contrast/saturation lift, deeper soft vignette, and very fine deterministic grain; insert it after bloom in the existing composer with an independent safe fallback so bloom/plain rendering survive grade failure or composer absence.
  - [x] **P3.T3.2: Wire grade blend/time/reduced motion and test fallback** — Wire arena blend, clock time, and pulse state into grade uniforms through additive scene/frame/swap paths; add tests for uniform math, arena-only activation/fade, frozen time under reduced motion, disposal, and composer-null/runtime-failure fallback.

**Result:** verified
**Checkpoint:** c09674cc
**Evidence:** conductor/tracks/20261221-glsl-arena-pass/verification/phase-3.md

## Phase 4: Hardening, After Evidence, and Documentation Sync

- **Goal:** Harden lifecycle/fallback/budgets and edge cases, capture after evidence, compare frame times and readability against baseline, tune if needed, and synchronize project docs with the delivered arena architecture and visual rules.
- **Depends on:** Phase 3
- **Covers:** FR-9, FR-10, FR-11, FR-12, FR-13, NFR-1, NFR-2, NFR-3, NFR-4, NFR-5, NFR-6, AC-9, AC-10, AC-11, AC-12, AC-13
- **Touches:** `apps/client/src/arena*`, `apps/client/src/**/*arena*.test.ts`, `scripts/ui-regression/arena-evidence*.ts`, `scripts/ui-regression/*arena*test.ts`, `conductor/tech-stack.md`, `conductor/product-guidelines.md`, `conductor/tracks/20261221-glsl-arena-pass/verification/phase-4.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P4.T1: Lifecycle, fallback, and edge-case hardening** — covers: FR-11, NFR-5
  - [x] **P4.T1.1: Audit ownership, disposal, and fallback paths** — Verify every arena geometry/material/fixture/crowd/haze/grade/light is disposed exactly once, detached from the scene/group, and safe under repeated create/dispose, interrupted/repeated swap, context loss/restore, and composer null/runtime failure; fix leaks or double-disposal.
  - [x] **P4.T1.2: Test motion/time/overlap edge cases** — Cover reduced-motion toggle, hidden-tab pause/resume, dt clamping, rapid/overlapping big-hit/KO pulses, and no added shake/flash behavior; ensure no leftover listeners/timers and keep existing swap/app/staging tests passing.
- [x] **P4.T2: Structural budgets, module caps, and allocation audit** — covers: FR-12, NFR-1, NFR-3, NFR-4
  - [x] **P4.T2.1: Complete structural budget and manifest checks** — Add/pin tests for crowd InstancedMesh count/target bounds, seating/geometry clearances, merged/instanced set-piece drawable budget, and absence of new dependencies/assets/manifest changes; verify every non-test client and harness module is at or under 16 KB raw bytes.
  - [x] **P4.T2.2: Audit per-frame allocations and shader work** — Inspect arena update/pulse/grade/render hooks for per-frame allocations, repeated uniform object creation, or redundant work; fix findings and add regression guards.
- [x] **P4.T3: After evidence, frame-time comparison, and readability review** — covers: FR-13, FR-9, NFR-2, NFR-3, NFR-6
  - [x] **P4.T3.1: Capture after state and compare against baseline** — Run the arena evidence probe for desktop 1280x800, phone 393x852, and reduced-motion views plus idle/impact frame-time summaries, compare after vs baseline, and review screenshots for bowl coherence, floor/decals, haze, cinematic split-tone, crowd life, and fighter/FX readability.
  - [x] **P4.T3.2: Tune, recapture, and record evidence summary** — If review finds coherence/readability issues, tune palette/opacity/grade/crowd values and recapture; record paths, frame-time summaries, and visual observations in `verification/phase-4.md` and confirm generated evidence remains untracked.
- [x] **P4.T4: Documentation sync and consistency pass** — covers: FR-13, NFR-6
  - [x] **P4.T4.1: Sync architecture and visual guidelines** — Update `conductor/tech-stack.md` with a dated note on arena module seams, procedural floor/crowd/haze/grade architecture, fallback behavior, and the arena evidence probe; update `conductor/product-guidelines.md` with the rebuilt broadcast-bowl visual rules, cinematic split-tone guardrails, and reduced-motion behavior.
  - [x] **P4.T4.2: Reconcile touched comments and exports** — Verify comments/docs touched by the change accurately describe the new geometry/shader/grade paths and public exports remain compatible; avoid unrelated cleanup outside this track.

**Result:** verified
**Checkpoint:** 0b617fda
**Evidence:** conductor/tracks/20261221-glsl-arena-pass/verification/phase-4.md

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3, F4, F5.
- **Depends on:** Phase 4
- **Covers:** F1, F2, F3, F4, F5 (FR-7, FR-8, FR-11, FR-13; NFR-5, NFR-6; AC-7, AC-8, AC-11)
- **Touches:** `apps/client/src/arena.ts`, `apps/client/src/arena/grade.ts`, `apps/client/src/arena/haze.ts`, `apps/client/src/arena/arena-build.test.ts`, `apps/client/src/arena/arena-grade.test.ts`, `apps/client/src/arena/arena-haze.test.ts`, `conductor/tech-stack.md`, `conductor/tracks/20261221-glsl-arena-pass/verification/phase-R1.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **R1.T1: Resolve F1** - covers: F1 (FR-11, NFR-5, AC-11)
- [x] **R1.T2: Resolve F2** - covers: F2 (FR-8, FR-11, NFR-5, AC-8)
- [x] **R1.T3: Resolve F3** - covers: F3 (FR-7, FR-11, NFR-5, AC-7)
- [x] **R1.T4: Resolve F4** - covers: F4 (FR-13, NFR-6)
- [x] **R1.T5: Resolve F5** - covers: F5 (code style readability)
