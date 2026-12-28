# Fix Arena Visibility, FX Scale, Camera Framing, and Mobile Battle HUD Collisions — Implementation Plan

> **Branch:** `fix/20261229-arena-visibility-camera-hud-fix`
> **Base:** `main` @ `d7e93d96`

## Phase 1 — Visual rescue: scrim, bloom, FX scale, HUD layout

- **Goal:** Resolve P0-1..3 so fighters, FX, and HUD read cleanly across desktop and both phone orientations.
- **Depends on:** None
- **Covers:** FR-1, FR-2, FR-3 · AC-1, AC-2, AC-4 · NFR-1
- **Touches:** `apps/client/src/cup-frame.css`, `spar.css`, `battle-hud.css`, `cup-battle.css`, `base.css`, `live/live.css`, `scene-setup.ts`, `arena/paint.ts`, `fx/fx-data.ts`, `fx/bursts.ts`, `fx/projectiles.ts`, `fx/charge.ts`, `move-fx/looks.ts`, `tell-scale.ts`
- **Verification:** `bun run check && bun run lint && bun test apps/client/src/fx apps/client/src/arena && bun scripts/ui-regression/arena-evidence.ts --out <dir>`
- **Status:** `verified`

<!--
- **Result:** verified
- **Checkpoint:** e4d99752
- **Evidence:** `verification/phase-1.md`
-->

- [x] **P1.T1: Remove 62% dark scrim from Cup/Spar overlays and retune bloom threshold/strength + court-paint luminance** — covers: FR-1
- [x] **P1.T2: Derive `SHOT_ORIGIN_Y`, `SHOT_TARGET_Y`, `PROJECTILE_RADIUS`, `PROJECTILE_ARC` from `MM_TO_WORLD` fighter body scale** — covers: FR-2
- [x] **P1.T3: Cap `flashShell` radius ≤0.42 world units with soft falloff and clip telegraph wedges inside the painted court** — covers: FR-2
- [x] **P1.T4: Build non-overlapping bottom HUD dock/controls lane for Spar and Cup (including log-open and `.cup-boss-intro` clearance)** — covers: FR-3
- [x] **P1.T5: Enforce ≥44 px touch targets for Cup, landscape Spar, Gear, and Live fighting controls, plus ≥11 px minimum HUD type** — covers: FR-3
- [x] **P1.T6: Capture before/after desktop, 393×852, 852×393, and reduced-motion evidence verifying AC-1/AC-2/AC-4** — covers: FR-1, FR-2, FR-3

<!--
## Phase R1 Review Fixes
- **Status:** `pending`
-->

## Phase 2 — Camera readability & anti-clipping

- **Goal:** Resolve P1-1 and P2-2 so all three cameras frame fighters legibly with distinct smooth grammars and no clinch interpenetration.
- **Depends on:** Phase 1
- **Covers:** FR-4 · AC-3 · NFR-3
- **Touches:** `apps/client/src/camera/presets.ts`, `camera/rig.ts`, `scene-logic/framing.ts`, `swap.ts`, `pose-track.ts`, `dense-playback.ts`, `fighter-driver.ts`, `arena/params.ts`, `arena/bowl.ts`, `arena/shell.ts`, `arena/crowd.ts`, `scene/frame.ts`
- **Verification:** `bun test apps/client/src/camera apps/client/src/scene-logic apps/client/src/arena && bun scripts/ui-regression/spectator-evidence.ts`
- **Status:** `verified`

<!--
- **Result:** verified
- **Checkpoint:** 36990aaa
- **Evidence:** `verification/phase-2.md`
-->

- [x] **P2.T1: Tighten Spectator camera and bowl apron/canopy proportions so fighters reach ≥75 px desktop / ≥55 px phone with upper stands visible** — covers: FR-4
- [x] **P2.T2: Restore eased Cinematic director glide (`azimuthDelta`/`elevationDelta`/`KO_ORBIT_SWEEP`, bounded shake) and smooth elevated Broadcast tracking** — covers: FR-4
- [x] **P2.T3: Enforce post-offset XZ separation ≥`(owned.bodyRadius + rival.bodyRadius) * 1.05` inside court bounds** — covers: FR-4
- [x] **P2.T4: Activate arena camera mode and composer from frame 1 of `swap.enterArena()` (remove 700 ms snap)** — covers: FR-4
- [x] **P2.T5: Upgrade crowd silhouette to merged two-part head+torso instancing within one draw call** — covers: FR-4

<!--
## Phase R1 Review Fixes
- **Status:** `pending`
-->

## Phase 3 — Reduced motion, clock integrity, announcer voice, critique doc

- **Goal:** Resolve P1-3, P1-4, and persist Neon's critique and resolution plan in the repo.
- **Depends on:** Phase 1
- **Covers:** FR-5, FR-6, FR-8 · AC-5, AC-6
- **Touches:** `apps/client/src/staging.ts`, `dense-playback.ts`, `dense-runner.ts`, `scene/frame.ts`, `battleHud.ts`, `battleHudParts.ts`, `battle-hud.css`, `docs/reviews/2026-12-29-antigravity-neon-arena-critique.md`
- **Verification:** `bun test apps/client/src/staging.test.ts apps/client/src/scene/frame.test.ts apps/client/src/dense-playback.test.ts && bun run check && bun run lint`
- **Status:** `verified`

<!--
- **Result:** verified
- **Checkpoint:** 6d972b71
- **Evidence:** `verification/phase-3.md`
-->

- [x] **P3.T1: Pass `pref: () => motionPref` into `createDenseStage` and prove `reduced-flash.ts` fires on reduced-motion dense replay** — covers: FR-6
- [x] **P3.T2: Pause/resume `driveRaf` and `actionRaf` in `staging.setPaused`, including hidden-tab pause** — covers: FR-6
- [x] **P3.T3: Clamp `dense-runner` `dt` and hold atmosphere/arena/creature-FX shader clocks during `hitStop`** — covers: FR-6
- [x] **P3.T4: Filter 120 ms movement filler from clobbering impact callouts and allow 2-line mobile announcer wrap** — covers: FR-5
- [x] **P3.T5: Drive VS rangefinder bidirectionally from live stream fighter distance** — covers: FR-5
- [x] **P3.T6: Commit condensed Neon critique, scorecard, findings, and phased resolution plan with evidence paths** — covers: FR-8

<!--
## Phase R1 Review Fixes
- **Status:** `pending`
-->

## Phase 4 — Regression guards & integrated verification

- **Goal:** Resolve P2-3 and prove all ACs, caps, determinism, and visual gates.
- **Depends on:** Phases 1, 2, 3
- **Covers:** FR-7 · AC-7, AC-8 · NFR-1..4
- **Touches:** `scripts/ui-regression/spar-probe.ts`, `run-cell-spar.ts`, `arena-evidence.test.ts`, `apps/client/src/fx/fx-data.test.ts`, `conductor/archive/` (on completion)
- **Verification:** `bun run verify && bun run build && bun run test:ui:pr && bun scripts/ui-regression/arena-evidence.ts --out <dir>`
- **Status:** `verified`

<!--
- **Result:** verified
- **Checkpoint:** 5a0a85d2
- **Evidence:** `verification/phase-4.md`, `verification/integrated.md`
-->

- [x] **P4.T1: Add bounding-box collision assertions for `.battle-hud-lower`, `.spar-chips`, `.cup-battle-chips`, `.cup-boss-intro`, `.hud-rail`, `.battle-plate-*` across all required viewports** — covers: FR-7
- [x] **P4.T2: Add ≥44 px touch-target assertions for both mobile orientations and Cup battle controls** — covers: FR-7
- [x] **P4.T3: Add unit FX-proportionality guard tying `SHOT_ORIGIN_Y`/`PROJECTILE_RADIUS` to `MM_TO_WORLD`** — covers: FR-7
- [x] **P4.T4: Run full gate (`bun run verify && bun run build && bun run test:ui:pr`) and record evidence + module sizes; sync docs and archive track** — covers: AC-8

<!--
## Phase R1 Review Fixes
- **Goal:** Resolve strict-review findings F1–F4 (plus plan checkbox sync) so strict review passes.
- **Depends on:** Phase 4
- **Covers:** F1–F4, FR-3, FR-4, FR-7, AC-3, AC-4, AC-7, AC-8
- **Verification:** `bun run verify && bun run build && bun run test:ui:pr && bun scripts/ui-regression/arena-evidence.ts --out <dir>`
- **Status:** `verified`

- [x] **R1.T1: Propagate rendered `bodyRadius` into `separateStagePair` at all production callers with clinch regression tests** (F1)
- [x] **R1.T2: Measure mid-glide camera crop guard from interpolated `camera.position` with unit test** (F2)
- [x] **R1.T3: Wire live Cup overlay collision and ≥44 px target probes into the PR-tier UI regression** (F3)
- [x] **R1.T4: Dispose indexed `crowd.ts` source geometries after `toNonIndexed()`** (F4)

- **Result:** verified
- **Checkpoint:** 1487b2bf
- **Evidence:** `review.md`, `verification/integrated.md`
-->
