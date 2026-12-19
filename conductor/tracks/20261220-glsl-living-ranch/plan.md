# Elevate the ranch with a GLSL sky, moss ground detail, instanced grass wind, and pollen motes — Implementation Plan

> **Branch:** `feat/20261220-glsl-living-ranch`
> **Base:** `main` @ `e000c50c279282212d44be44d6b1beeae0f66dd9`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Shared Atmosphere Foundation and Custom Sky

- **Goal:** A deterministic shared atmosphere layer owns palette, time, reduced-motion freeze, and a bold custom sky shader with a seamless ranch horizon.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-8, FR-9, FR-10, FR-11; AC-1, AC-7
- **Touches:** `apps/client/src/atmosphere/**`, `apps/client/src/scene-setup.ts`, `apps/client/src/scene.ts`, `apps/client/src/scene/frame.ts`, `scripts/ui-regression/atmosphere-evidence.ts`, `scripts/ui-regression/atmosphere-evidence.test.ts`
- **Verification:** `bun run test:fast && bun run test:ui:smoke`
- **Status:** verified

- [x] **P1.T1: Add atmosphere evidence probe and capture pre-change baseline** — covers: FR-11
- [x] **P1.T2: Build shared atmosphere palette, shader utilities, and time/reduced-motion controller** — covers: FR-8, FR-9
- [x] **P1.T3: Implement bold custom sky shader and ranch horizon/fog seam** — covers: FR-1, FR-2
- [x] **P1.T4: Wire sky/controller into ranch frame, arena cross-fade, and add shader/controller tests** — covers: FR-2, FR-8, FR-9, FR-10

## Phase 2: Custom Stylized Ground, Grounding Shadow, and Lighting/Fog Reskin

- **Goal:** The flat ground is replaced by a rich custom stylized shader with visible creature grounding, and the ranch lighting/fog establishes the new palette mood without altering creature identity, UI, or arena contracts.
- **Depends on:** Phase 1
- **Covers:** FR-3, FR-4, FR-7, FR-10; AC-2, AC-3, AC-6
- **Touches:** `apps/client/src/atmosphere/ground.ts`, `apps/client/src/atmosphere/ground.test.ts`, `apps/client/src/scene-setup.ts`, `apps/client/src/scene.ts`
- **Verification:** `bun run test:fast && bun run test:ui:smoke`
- **Status:** verified

- [x] **P2.T1: Replace flat ground with custom stylized shader and multi-scale world-space moss/terrain detail** — covers: FR-3
- [x] **P2.T2: Preserve visible creature grounding shadow and track creature movement/evolution** — covers: FR-4
- [x] **P2.T3: Retune ranch lighting rig and fog for the new atmosphere while preserving creature palette/AO, UI, and arena contracts** — covers: FR-7, FR-10
- [x] **P2.T4: Add ground/shadow/lighting/horizon-seam regression tests** — covers: FR-3, FR-4, FR-7, FR-10

## Phase 3: Full-Density Instanced Grass and Pollen Motes

- **Goal:** Lush deterministic wind-swept grass clusters frame a clear central clearing and luminous pollen drifts through the ranch at full density on every viewport, with clean arena hiding, disposal, and reduced-motion freeze.
- **Depends on:** Phase 2
- **Covers:** FR-5, FR-6, FR-8, FR-9, FR-10; AC-4, AC-5, AC-7
- **Touches:** `apps/client/src/atmosphere/grass.ts`, `apps/client/src/atmosphere/grass.test.ts`, `apps/client/src/atmosphere/pollen.ts`, `apps/client/src/atmosphere/pollen.test.ts`, `apps/client/src/atmosphere/controller.ts`, `apps/client/src/scene.ts`, `apps/client/src/scene/frame.ts`, `apps/client/src/scene-setup.ts`
- **Verification:** `bun run test:fast && bun run test:ui:smoke`
- **Status:** verified

- [x] **P3.T1: Create deterministic full-density grass cluster placement with a clear central clearing** — covers: FR-5
- [x] **P3.T2: Render instanced grass with vertex-shader wind, palette integration, ranch blend, and disposal** — covers: FR-5, FR-10
- [x] **P3.T3: Implement deterministic luminous pollen/dust motes with drift/shimmer and ranch lifecycle** — covers: FR-6, FR-10
- [x] **P3.T4: Wire live reduced-motion toggles, clamped time, arena hiding, and grass/pollen lifecycle tests** — covers: FR-8, FR-9, FR-10

## Phase 4: Integrated Evidence and Documentation Sync

- **Goal:** The full quality bar is met: integrated regression coverage, final desktop/phone screenshots, before/after frame-time evidence with no hard CI threshold, and docs matching the new atmosphere.
- **Depends on:** Phase 3
- **Covers:** FR-11, FR-12; AC-8, AC-9
- **Touches:** `apps/client/src/atmosphere/**`, `apps/client/src/scene*.test.ts`, `conductor/tracks/20261220-glsl-living-ranch/verification/**`, `README.md`, `conductor/tech-stack.md`, `conductor/workflow.md`, `conductor/product-guidelines.md` (docs primary-executed; phase policy denies `conductor/**`)
- **Verification:** `bun run verify && bun run build && bun run test:ui:smoke`
- **Status:** verified

- [x] **P4.T1: Add final integrated regression safeguards for lighting, arena, UI, and atmosphere invariants** — covers: FR-10, FR-11 (primary-executed)
- [x] **P4.T2: Capture final desktop/phone visual screenshots and before/after frame-time evidence; record results** — covers: FR-11 (primary-executed)
- [x] **P4.T3: Sync docs for shader modules, new palette/atmosphere, creature-lighting impact, and full-density/future-performance note** — covers: FR-12 (primary-executed)

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1–F7 (round 1, verdict BLOCK).
- **Depends on:** Phase 4
- **Covers:** F1, F2, F3, F4, F5, F6, F7
- **Touches:** `apps/client/src/atmosphere/grass.ts`, `apps/client/src/atmosphere/grass.test.ts`, `apps/client/src/atmosphere/ground.ts`, `apps/client/src/atmosphere/ground.test.ts`, `apps/client/src/atmosphere/controller.ts`, `apps/client/src/atmosphere/integration.test.ts`, `apps/client/src/scene.ts`, `scripts/ui-regression/atmosphere-evidence.ts`, `scripts/ui-regression/atmosphere-evidence.test.ts`, `conductor/tracks/20261220-glsl-living-ranch/verification/phase-R1.md` (plus `git rm -r --cached` of `.conductor/evidence/phase-1..4` — untracking only, files stay on disk)
- **Verification:** `bun run test:fast && bun run test:ui:smoke` plus `bun run check` and biome clean on touched files; primary re-runs `bun run verify && bun run build && bun run test:ui:smoke` and re-captures evidence stills
- **Status:** in_progress

- [ ] **R1.T1: Recompute `gl_Position` after grass wind bend; expand real three chunks in test** — covers: F1
- [ ] **R1.T2: Zero-allocation grounding update (scratch placement + helper) with equivalence test** — covers: F2
- [ ] **R1.T3: Untrack force-committed `.conductor/evidence/phase-*`; probe writes repo-relative paths + test** — covers: F3
- [ ] **R1.T4: Use shared blend threshold/predicates in `scene.ts`; rename `inExclusions`; refresh stale comments; cross-check `PILE_POS`** — covers: F4, F5, F6, F7
