# Add GLSL evolution dissolve/reconstruct and rare-tier cosmetic shimmer overlays - Implementation Plan

> **Branch:** `feat/20261222-glsl-evolution-shimmer`
> **Base:** `main` @ `504d16cb90aa8c82b0617be97b4137ce3e82e15d`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Evidence Probe and Baseline Capture

- **Goal:** Add deterministic creature FX evidence tooling that captures the current growth-evolution and gilded visuals plus frame times on desktop, phone, and reduced-motion states, and record a baseline before any production visual change.
- **Depends on:** none
- **Covers:** FR-8, NFR-5, AC-8
- **Touches:** `scripts/ui-regression/creature-fx-fixture.ts`, `scripts/ui-regression/creature-fx-evidence.ts`, `scripts/ui-regression/creature-fx-evidence.test.ts`, `conductor/tracks/20261222-glsl-evolution-shimmer/verification/phase-1.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P1.T1: Build deterministic evolution/shimmer fixture helper** - covers: FR-8
  - [x] **P1.T1.1: Derive a deterministic gilded growth-ready save variant through the real save writer/loader** - the fixture must expose a gilded active creature with a pending growth evolution (baby or juvenile near the age/mood/cup gate) and remain PII-free, validated, and byte-stable when regenerated.
  - [x] **P1.T1.2: Pin fixture validity and probe constants in unit tests** - assert gilded DNA presence, loader acceptance, deterministic output, and stable schema/viewport/beat constants without launching a browser.
- [x] **P1.T2: Implement the dedicated creature FX evidence probe** - covers: FR-8, NFR-5
  - [x] **P1.T2.1: Capture desktop, phone, and reduced-motion screenshots and frame-time summaries** - cover gilded ranch/arena idle and growth-evolution beats, including WebGL presence, console errors, and failed requests in versioned JSON under gitignored `.conductor/evidence/20261222-glsl-evolution-shimmer/`.
  - [x] **P1.T2.2: Validate the probe on the unmodified production build and keep modules within 16 KB** - confirm baseline artifacts land only in the configured output directory and that the probe works against current behavior before shader changes.
- [x] **P1.T3: Record the baseline and probe runbook** - covers: AC-8
  - [x] **P1.T3.1: Run the probe into `baseline/` and write `verification/phase-1.md`** - record command, base commit, viewport/beat summary, frame-time summary, console/WebGL/request results, and artifact paths.
  - [x] **P1.T3.2: Confirm the baseline captures the existing glow/swap and gilded palette** - verify future after-evidence can meaningfully compare silhouette, color, and timing without treating the baseline as a hard CI threshold.

**Result:** verified
**Checkpoint:** 4fe5be2d
**Evidence:** conductor/tracks/20261222-glsl-evolution-shimmer/verification/phase-1.md

## Phase 2: Creature Shader Foundation and Gilded Shimmer

- **Goal:** Attach a deterministic material-led creature FX layer with a shared shader clock and gilded glint/Fresnel shimmer on the active ranch pet and arena combatants, while non-gilded creatures, stable/gallery/previews, and visual identity remain unchanged.
- **Depends on:** Phase 1
- **Covers:** FR-3, FR-4, FR-5, FR-6, FR-7, NFR-1, NFR-2, NFR-3, NFR-4, NFR-5, NFR-6, AC-3, AC-4, AC-5, AC-6, AC-7
- **Touches:** `apps/client/src/creature-fx/`, `apps/client/src/ranch/state.ts`, `apps/client/src/ranch/mount.ts`, `apps/client/src/roster.ts`, `apps/client/src/scene/frame.ts`, `conductor/tracks/20261222-glsl-evolution-shimmer/verification/phase-2.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P2.T1: Implement deterministic shader primitives and rarity mapping** - covers: FR-3, FR-5, NFR-4
  - [x] **P2.T1.1: Add pure rarity-to-look mapping and procedural GLSL helpers** - map only `gilded` (unknown/non-gilded return null), define voxel-scale deterministic hash, glint, Fresnel sheen, and inert-by-default dissolve/reconstruct uniforms/GLSL chunks with no bitmap assets or randomness.
  - [x] **P2.T1.2: Add unit tests pinning mapping, determinism, and shader program identity** - verify `gilded` behavior, unknown/non-gilded isolation, repeatable seed/hash helpers, distinct program cache keys, and no wall-clock/`Math.random()` in shader progress.
- [x] **P2.T2: Inject creature Lambert materials and drive the shared clock** - covers: FR-4, FR-5, FR-6, FR-7
  - [x] **P2.T2.1: Add Lambert `onBeforeCompile` injection and opt-in attachment seams** - preserve vertex colors, branch tint, palette/emissive, hit-flash restore, lighting, shadows, and fog; attach shimmer to the active ranch rig and arena combatants on both sides only, leave stable/gallery/previews untouched, and expose a per-rig handle for later dissolve control without per-frame traversal.
  - [x] **P2.T2.2: Connect the shared clock and reduced-motion freeze in `scene/frame.ts`** - update shared shader time/reduced uniforms from the atmosphere clock, keep hidden-tab pause frozen, ensure reduced motion produces a static gilded sheen without twinkle, and keep non-gilded materials on their original program.
- [x] **P2.T3: Verify shimmer coverage, material preservation, and lifecycle** - covers: FR-3, FR-4, FR-5, FR-6, FR-7, AC-3, AC-4, AC-5, AC-6, AC-7
  - [x] **P2.T3.1: Add ranch/arena/material/clock tests** - cover both arena sides, non-gilded and preview/gallery non-attachment, branch tint and hit-flash color restore, shared-clock freeze/hidden-tab, disposal, and updated test doubles.
  - [x] **P2.T3.2: Capture interim shimmer evidence and record `verification/phase-2.md`** - run the probe for gilded and non-gilded desktop/phone/reduced cases, confirm no console/request/WebGL failures, and keep all new modules and the evidence probe <=16 KB.

**Result:** verified
**Checkpoint:** 7f10bbf7
**Evidence:** conductor/tracks/20261222-glsl-evolution-shimmer/verification/phase-2.md

## Phase 3: Growth Evolution Dissolve and Reconstruct

- **Goal:** Add procedural voxel dissolve-out and reconstruct-in around both growth evolution transitions with a Fresnel edge, preserving existing ceremony timing, swap, callbacks, reduced-motion instant swap, interruption safety, and leaving graduation send-off unchanged.
- **Depends on:** Phase 2
- **Covers:** FR-1, FR-2, FR-6, FR-7, NFR-1, NFR-2, NFR-3, NFR-4, NFR-5, NFR-6, AC-1, AC-2, AC-6, AC-7
- **Touches:** `apps/client/src/scene-logic/evolution.ts`, `apps/client/src/scene-logic/evolution.test.ts`, `apps/client/src/ranch/evolution-fx.ts`, `apps/client/src/ranch/evolution-fx.test.ts`, `apps/client/src/ranch/state.ts`, `apps/client/src/ranch/frame.ts`, `apps/client/src/ranch/frame.test.ts`, `apps/client/src/ranch/api.ts`, `apps/client/src/ranch/mount.ts`, `apps/client/src/app/hud-screen.ts`, `apps/client/src/app/screens.ts`, `apps/client/src/creature-fx/`, `conductor/tracks/20261222-glsl-evolution-shimmer/verification/phase-3.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P3.T1: Expose ceremony progress and add pure evolution FX helpers** - covers: FR-1, FR-2
  - [x] **P3.T1.1: Expose monotonic phase progress and an explicit growth-vs-send-off signal without changing timing** - preserve walk/glow/settle durations, swap frame, `onDone`, and reduced-motion instant swap; extend `scene-logic/evolution.test.ts` to pin unchanged behavior and new progress values.
  - [x] **P3.T1.2: Implement pure evolution dissolve/reconstruct envelope state** - drive dissolve-out across glow to the swap, reconstruct-in after incoming mount, and inert reset after settle/cancel/dispose; unit-test both baby-to-juvenile and juvenile-to-champion paths plus reduced motion.
- [x] **P3.T2: Wire dissolve/reconstruct into the ranch rig lifecycle** - covers: FR-1, FR-2, FR-6, FR-7
  - [x] **P3.T2.1: Integrate FX state with `RanchState`, `startEvolution`/`clearEvolution`, `ranch/frame.ts`, and mount** - attach dissolve capability to ranch rigs, drive uniforms from the frame loop with no per-frame allocations, reconstruct the incoming rig when it mounts, and keep graduation send-off on the unchanged path.
  - [x] **P3.T2.2: Handle async and interruption edges without stranding callbacks or uniforms** - cover late/superseded/failed rebuilds, `clearEvolution`, day straddle, hidden-tab resume, and reduced-motion toggles by resetting or completing FX state so the current rig remains visible or reveals cleanly and `onDone` still fires.
- [x] **P3.T3: Test the ceremony handoff and capture evolution evidence** - covers: FR-1, FR-2, FR-6, AC-1, AC-2, AC-6, AC-7
  - [x] **P3.T3.1: Add ranch state/frame tests for both growth transitions and recovery paths** - cover swap/mount handoff, send-off exclusion, rebuild failure/supersede/clear/day straddle, reduced motion, repeated ceremonies, and no stuck uniforms or test-double breakage.
  - [x] **P3.T3.2: Capture growth-evolution probe beats and record `verification/phase-3.md`** - run desktop/phone/reduced captures, record screenshots/results/paths, confirm no new assets/dependencies, and keep modules <=16 KB.

**Result:** verified
**Checkpoint:** 66c345ae
**Evidence:** conductor/tracks/20261222-glsl-evolution-shimmer/verification/phase-3.md

## Phase 4: Integration Audit, After Evidence, and Docs Sync

- **Goal:** Prove the combined creature FX layer across ranch, arena, and evolution is leak-free and within performance/readability budgets, capture final before/after desktop/phone/reduced evidence, and sync documentation.
- **Depends on:** Phase 3
- **Covers:** FR-6, FR-7, FR-8, NFR-1, NFR-2, NFR-3, NFR-4, NFR-5, NFR-6, AC-5, AC-6, AC-7, AC-8
- **Touches:** `apps/client/src/creature-fx/`, `apps/client/src/ranch/`, `apps/client/src/roster.ts`, `apps/client/src/scene/frame.ts`, `scripts/ui-regression/creature-fx-evidence.ts`, `conductor/tech-stack.md`, `conductor/product-guidelines.md`, `conductor/tracks/20261222-glsl-evolution-shimmer/verification/phase-4.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P4.T1: Audit lifecycle, allocation, and structural budgets** - covers: FR-7, NFR-1, NFR-6
  - [x] **P4.T1.1: Audit all touched materials, rigs, uniforms, and failure paths** - cover disposal, program cache keys, shared time/reduced uniforms, per-frame allocations, arena clear/teardown, both-arena-sides gilded, hit-flash/branch-tint interaction, and repeated evolution cycles; fix any gaps and add regression tests.
  - [x] **P4.T1.2: Verify 16 KB module caps and dependency/asset constraints** - run module-size tests and confirm no new runtime dependencies, textures, bitmap assets, or per-frame scene-graph searches were introduced.
- [x] **P4.T2: Capture final after evidence and compare against baseline** - covers: FR-8, NFR-1, NFR-2, NFR-3, AC-8
  - [x] **P4.T2.1: Run the probe into `after/` for all desktop, phone, and reduced-motion cells** - capture gilded ranch/arena both sides and growth-evolution beats; compare screenshots and frame-time JSON against the phase-1 baseline and inspect readability, hue/tint preservation, and static reduced-motion sheen.
  - [x] **P4.T2.2: Record before/after results in `verification/phase-4.md`** - include frame-time summaries, artifact paths, console/WebGL/failed-request results, and any tuning outcome with no hard CI frame threshold.
- [x] **P4.T3: Sync docs and run final acceptance** - covers: FR-8, NFR-5, AC-8
  - [x] **P4.T3.1: Update `conductor/tech-stack.md` and `conductor/product-guidelines.md`** - document the creature FX material/shader seam, growth-evolution dissolve/reconstruct, gilded shimmer coverage, shared clock/freeze, reduced-motion behavior, and readability rules.
  - [x] **P4.T3.2: Run `bun run verify && bun run build` and confirm coverage** - record the final acceptance result, verify all FR/NFR/AC coverage, and confirm no out-of-scope changes.

**Result:** verified
**Checkpoint:** df31aa1b
**Evidence:** conductor/tracks/20261222-glsl-evolution-shimmer/verification/phase-4.md

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3, F4 from round 1.
- **Depends on:** Phase 4
- **Covers:** F1, F2, F3, F4
- **Touches:** `apps/client/src/creature-fx/`, `apps/client/src/ranch/`, `apps/client/src/main.ts`, `apps/client/src/scene-sync.ts`, `apps/client/src/app/`, `scripts/ui-regression/creature-fx-evidence.ts`, `scripts/ui-regression/creature-fx-evidence.test.ts`, `scripts/ui-regression/creature-fx-fixture.ts`, `scripts/ui-regression/creature-fx-nongilded-evidence.ts`, `conductor/product-guidelines.md`, `conductor/tracks/20261222-glsl-evolution-shimmer/verification/phase-R1.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **R1.T1: Resolve F1 evidence capture reliability** - covers: F1
- [x] **R1.T2: Resolve F2 mismatch between dissolve and shadow pass** - covers: F2
- [x] **R1.T3: Resolve F3 interior bias for voxel hash** - covers: F3
- [x] **R1.T4: Resolve F4 product guidelines hit-stop wording** - covers: F4

**Result:** verified
**Checkpoint:** 9a035382
**Evidence:** conductor/tracks/20261222-glsl-evolution-shimmer/verification/phase-R1.md
