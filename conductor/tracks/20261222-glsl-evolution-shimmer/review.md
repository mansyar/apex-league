# Review: Add GLSL evolution dissolve/reconstruct and rare-tier cosmetic shimmer overlays

- **Track:** `20261222-glsl-evolution-shimmer`
- **Type:** `feature`
- **Branch:** `t3/glsl-evolution-shimmer` (tower-authorized T3 worktree branch; metadata retains `feat/20261222-glsl-evolution-shimmer`)
- **Range:** `504d16cb90aa8c82b0617be97b4137ce3e82e15d..2e0cd082c41b02cb5497bff0ccb0e4e798a5a925`
- **Date:** `2026-12-22T06:35:00Z` (round 1); delta re-review `2026-12-22T07:10:00Z`
- **Verdict:** `PASS`

## Summary

Large diff (32 non-conductor files at round 1, +4357/-20 across four phase
checkpoints: `4fe5be2d`, `7f10bbf7`, `66c345ae`, `df31aa1b`) reviewed per phase
plus cross-phase integration and after-evidence PNGs. Round 1 found 2 Medium
and 2 Low defects (no Critical/High), all fixed at root cause in Phase R1
(`9a035382`, evidence `verification/phase-R1.md`). Delta re-review round 2
confirmed F1–F4 fixed with populated after-evidence captures, matching shadow
erosion, inward-normal voxel bias, corrected guideline wording, and no new
findings. Final verdict: `PASS`.

## Verification

Freshness reuse was confirmed for the round-1 review
(`git diff --name-only df31aa1b..HEAD -- . ':!conductor'` and
`2e0cd082..HEAD` were empty). After Phase R1 fixes (`9a035382`), the primary
agent re-ran the full configured verification and recaptured after evidence.

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `bun run check` / `biome check` | pass | `verification/phase-R1.md`, `integrated.md`: types OK (2,078 files, 6 projects), Biome 0 errors (25 pre-existing warnings) |
| unit | `bun test --parallel --timeout 120000` | pass | 5,866 pass / 2 skip / 0 fail across 534 files (5,868 tests, 762,592 expects) |
| determinism | `bun run gate:determinism` | pass | 63 species/probe pairs + 5 props byte-identical |
| build | `bun run build` | pass | `@apex/client` 505 modules exit 0 |
| visual | `creature-fx-evidence.ts` / `creature-fx-nongilded-evidence.ts` | pass | recaptured `after/` and `after-non-gilded/` each 25 files (JSON + 24 PNGs), WebGL present, 0 console errors, 0 failed requests; populated ranch, live reduced arena without Victory stamp, eroded shadow |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | Phase 3 / P3.T1.1, P3.T1.2, P3.T2.1 | `scene-logic/evolution.ts`, `ranch/evolution-fx.ts`, `creature-fx/material.ts`, tests | covered (see F2 for shadow pass while dissolved) |
| FR-2 | Phase 3 / P3.T1.2, P3.T2.1, P3.T2.2 | `ranch/evolution-fx.ts`, `ranch/mount.ts`, `ranch/frame.ts`, `ranch/api.ts`, tests | covered |
| FR-3 | Phase 2 / P2.T1.1, P2.T1.2 | `creature-fx/looks.ts`, tests | covered |
| FR-4 | Phase 2 / P2.T2.1, P2.T3.1 | `ranch/mount.ts`, `roster.ts`, tests | covered |
| FR-5 | Phase 2 / P2.T1.1, P2.T2.1; Phase 3 / P3.T2.1 | `creature-fx/material.ts`, tests | covered |
| FR-6 | Phase 2 / P2.T2.2; Phase 3 / P3.T1.2, P3.T2.2; Phase 4 / P4.T1.1 | `creature-fx/clock.ts`, `scene/frame.ts`, `ranch/api.ts`, tests | covered |
| FR-7 | Phase 2 / P2.T1.1, P2.T2.1; Phase 3 / P3.T2.1, P3.T3.1; Phase 4 / P4.T1.1 | `creature-fx/material.ts`, `ranch/mount.ts`, `ranch/api.ts`, `roster.ts`, `scene/frame.ts`, tests | covered |
| FR-8 | Phase 1 / P1.T1-T3; Phase 2 / P2.T3.2; Phase 4 / P4.T2-T3; Phase R1 / R1.T1, R1.T4 | evidence scripts, `conductor/tech-stack.md`, `conductor/product-guidelines.md` | covered |
| NFR-1 | Phase 2 / P2.T1-T2; Phase 3 / P3.T2; Phase 4 / P4.T1-T2 | no new deps/assets/textures; distinct program cache keys | covered |
| NFR-2 | Phase 2 / P2.T1-T2; Phase 3 / P3.T1-T2; Phase R1 / R1.T2, R1.T3 | material/shadow tests; visual checks | covered |
| NFR-3 | Phase 2 / P2.T2.2; Phase 3 / P3.T2.2; Phase 4 / P4.T1.1 | clock/frame/evolution tests | covered |
| NFR-4 | Phase 2 / P2.T1.1-T1.2; Phase 3 / P3.T1.2 | `creature-fx/glsl.test.ts`, `ranch/evolution-fx.test.ts` | covered |
| NFR-5 | Phase 1 / P1.T2.2; Phase 4 / P4.T1.2 | raw-byte scan: all 21 non-test changed/added modules <= 16,384 B | covered |
| NFR-6 | Phase 3 / P3.T2.2; Phase 4 / P4.T1.1 | ranch/roster/material/scene tests | covered |
| AC-1 | Phase 3 / P3.T1-T3 | evolution/evolution-fx/frame tests; after PNGs | covered |
| AC-2 | Phase 3 / P3.T1-T3 | evolution/frame tests | covered |
| AC-3 | Phase 2 / P2.T1 | looks/material tests | covered |
| AC-4 | Phase 2 / P2.T2-T3 | ranch/roster tests | covered |
| AC-5 | Phase 2 / P2.T1-T3; Phase 4 / P4.T1 | material/roster tests | covered |
| AC-6 | Phase 2 / P2.T2-T3; Phase 3 / P3.T2-T3; Phase 4 / P4.T1 | clock/frame/evolution tests | covered |
| AC-7 | Phase 2 / P2.T3; Phase 3 / P3.T3; Phase 4 / P4.T1 | ranch/roster/material/scene tests | covered |
| AC-8 | Phase 1 / P1.T3; Phase 4 / P4.T2-T3; Phase R1 / R1.T1, R1.T4 | evidence artifacts, verify/build, docs | covered |

## Findings

Round 1 findings below were all resolved in Phase R1 (`9a035382`,
`verification/phase-R1.md`); delta re-review round 2 confirmed each fixed with
no new findings (focused tests 41 pass / 0 fail; primary full
`bun run verify && bun run build` exit 0; evidence PNGs inspected; all touched
non-test modules <= 16,384 B).

### Critical

- none

### High

- none

### Medium

- **F1 — After-evidence captures empty clearing on ranch-idle (all cells) and Victory stamp on desktop-reduced arena-idle**
  - **File:** `scripts/ui-regression/creature-fx-evidence.ts:226`
  - **What:** `waitForRanchBoot` returns as soon as `!state.bootPlate && state.canvas !== null && state.hudStack` without waiting for the async workerized creature rig and props to mount, then captures `ranch-idle` after a fixed 600ms sleep. After-evidence PNGs show an empty clearing with no creature or props in all four `ranch-idle` cells (and phone `evolution-glow`), plus desktop-reduced `arena-idle` captures the `Victory — Fixture Gilt` stamp.
  - **Why:** After-evidence cannot visually verify gilded shimmer or static reduced-motion sheen as claimed (FR-8 / AC-8).
  - **Fix:** Wait for the async creature rig/props to finish mounting (mounted-rig signal or rendered clearing check) plus a frame before capturing `ranch-idle` and advancing day. For reduced-motion `arena-idle`, capture a live arena view without the Victory overlay (for example use the replay/pause controls before screenshotting). Re-run the probe into `after/` and `after-non-gilded/` and spot-check PNGs.
  - **Requirement:** FR-8, AC-8
  - **Test gap:** No probe-side check detects that the creature rig and props are mounted before screenshotting `ranch-idle` or that the arena is live (no Victory stamp).

- **F2 — Dissolved creature keeps casting a full solid silhouette shadow**
  - **File:** `apps/client/src/creature-fx/material.ts:105`
  - **What:** Dissolve/reconstruct `discard` is injected only into the `MeshLambertMaterial` fragment shader, while `apps/client/src/ranch/mount.ts:110` keeps `obj.castShadow = true`. Three.js shadow maps use default `MeshDepthMaterial`, so `discard` never runs in the shadow pass; after-evidence evolution-peak/swap PNGs show a crisp intact black creature silhouette shadow on the ground with no visible body.
  - **Why:** A solid floating shadow remains after the outgoing rig dissolves, breaking visual continuity and FR-1 / NFR-2 readability.
  - **Fix:** Attach a matching `customDepthMaterial` (`THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })`) injected with the same voxel `discard` and restored/disposed in the dissolve handle, or toggle `castShadow = false` at near-full erosion and restore on reset/dispose. Add a unit test verifying shadow-pass erosion or `castShadow` restoration.
  - **Requirement:** FR-1, NFR-2
  - **Test gap:** No test covers shadow-pass erosion or `castShadow` behavior at full dissolve.

### Low

- **F3 — Voxel hash calls `floor()` directly on integer face-boundary coordinates**
  - **File:** `apps/client/src/creature-fx/glsl.ts:14`
  - **What:** `CREATURE_FX_VERTEX_INJECTION` records `vCreatureFxLocal = transformed;`, and `creatureFxVoxelHash` computes `floor(localPos)`. Voxel faces at exact integer grid planes can straddle cell boundaries due to interpolation, causing subtle sub-voxel noise speckling on flat faces.
  - **Why:** Mild visual artifact against clean voxel-scale noise language.
  - **Fix:** Bias slightly inward along the face normal (`vCreatureFxLocal = transformed - objectNormal * 0.01;`) using `objectNormal` in scope after `#include <beginnormal_vertex>`. Add a GLSL test asserting the inward normal bias.
  - **Requirement:** FR-1, NFR-2
  - **Test gap:** Existing GLSL tests do not assert the inward normal bias.

- **F4 — `product-guidelines.md` inaccurately states creature FX shader time freezes on hit-stop**
  - **File:** `conductor/product-guidelines.md:80`
  - **What:** Line 80 says shader time "freezes with reduced motion, hit-stop, or hidden-tab pause". In reality `scene/frame.ts:126` feeds `setCreatureFxClock(atmosphereTime, reduced)` solely from `atmosphere.update(dt, reduced)`; `HitStop` (`fx/loop.ts:20`) is wired only to elemental battle FX and never pauses `AtmosphereController` or `creature-fx/clock.ts`.
  - **Why:** Documentation mismatch with actual behavior (`tech-stack.md` correctly omits hit-stop).
  - **Fix:** Remove `hit-stop,` from `conductor/product-guidelines.md:80` so it reads "freezes with reduced motion or hidden-tab pause".
  - **Requirement:** FR-8, AC-8
  - **Test gap:** Documentation-only; no test needed.

## Overrides

- none

## Plan compliance

All 4 phases (Phase 1..4) have Result=verified, Checkpoint SHAs (`4fe5be2d`, `7f10bbf7`, `66c345ae`, `df31aa1b`), and committed verification reports plus `integrated.md` (`2e0cd082`). All 36 tasks are marked `[x]` and implemented; no silent drops. Final diff stays within union of phase Touches plus documented accepted deviations: `scripts/ui-regression/creature-fx-nongilded-evidence.ts` + non-gilded fixture helpers (Phase 2), optional `kind?: EvolutionKind` threading in `ranch/types.ts` + `scene/types.ts` + `scene.ts` and updated `ranch/creature-fx.test.ts` (Phase 3), and `apps/client/src/scene/frame.test.ts` dispose regression (Phase 4). `conductor/tech-stack.md` and `conductor/product-guidelines.md` were explicitly inside Phase 4 Touches.

## Out of scope

- none

## Debt

- none

## Doc sync

`updated` — `conductor/tech-stack.md` note refreshed after R1 to document the
dissolve-aware custom depth shadow material, inward-normal voxel bias,
`#app[data-ranch-ready="true"]` probe readiness signal, reduced-motion
replay/pause capture helper, and current evidence module sizes.
`conductor/product-guidelines.md` hit-stop wording was corrected in Phase R1
(`9a035382`).

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 2 | 2 | 0 |
| 2 | PASS | 0 | 0 | 0 | 0 | 4 |
