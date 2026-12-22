## Summary

Adds GLSL growth-evolution dissolve/reconstruct (procedural voxel erosion with a Fresnel edge) and a gilded-only cosmetic shimmer (subtle glint plus warm Fresnel sheen) to creature rendering. Effects are injected into existing `MeshLambertMaterial`s with no new assets, textures, dependencies, or overlay meshes, and preserve the existing ceremony timing, reduced-motion instant swap, send-off exclusion, and ranch/arena lifecycle. Includes a deterministic evidence probe with before/after desktop, phone, and reduced-motion captures plus docs sync.

## Track

- **ID:** `20261222-glsl-evolution-shimmer`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261222-glsl-evolution-shimmer/spec.md`](conductor/archive/20261222-glsl-evolution-shimmer/spec.md)
- **Plan:** [`conductor/archive/20261222-glsl-evolution-shimmer/plan.md`](conductor/archive/20261222-glsl-evolution-shimmer/plan.md)
- **Review:** [`conductor/archive/20261222-glsl-evolution-shimmer/review.md`](conductor/archive/20261222-glsl-evolution-shimmer/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Evidence Probe and Baseline Capture | Build deterministic creature-FX evidence probe and capture baseline | verified | `4fe5be2d` | Baseline under `.conductor/evidence/20261222-glsl-evolution-shimmer/baseline/` (desktop/phone/reduced x 6 beats) |
| 2: Creature Shader Foundation and Gilded Shimmer | Rarity map, procedural GLSL, Lambert injection, shared clock, ranch/arena attachment | verified | `7f10bbf7` | Non-gilded fixture probe added as a documented probe-only deviation |
| 3: Growth Evolution Dissolve and Reconstruct | Monotonic progress, explicit growth/send-off kind, pure envelope, ranch wiring | verified | `66c345ae` | Dissolve-only non-gilded seam; send-off unchanged; optional `kind` threaded through ranch/scene types |
| 4: Integration Audit, After Evidence, and Docs Sync | Lifecycle audit, final after evidence, docs sync | verified | `df31aa1b` | Material disposal `needsUpdate`, shared clock reset on frame dispose, docs updated |
| R1: Review Fixes | Resolve review findings F1-F4 | verified | `9a035382` | Probe readiness/reduced-arena capture, dissolve-aware shadow depth material, inward voxel bias, guideline wording |

## Requirements

- [x] `FR-1` - Growth evolution dissolve-out/reconstruct-in with Fresnel edge; send-off unchanged (`apps/client/src/ranch/evolution-fx.ts`, `apps/client/src/creature-fx/glsl.ts`, tests)
- [x] `FR-2` - Async rebuild envelope covers slow/superseded/failed/cancelled handoff without stuck callbacks/uniforms (`apps/client/src/ranch/evolution-fx.ts`, `apps/client/src/ranch/frame.ts`, `apps/client/src/ranch/evolution-fx.test.ts`)
- [x] `FR-3` - `gilded` only maps to glint + warm Fresnel sheen; non-gilded unchanged (`apps/client/src/creature-fx/looks.ts`, `apps/client/src/creature-fx/glsl.ts`, tests)
- [x] `FR-4` - Shimmer applies to active ranch pet and both arena sides; previews/gallery static (`apps/client/src/ranch/mount.ts`, `apps/client/src/roster.ts`, tests)
- [x] `FR-5` - Lambert `onBeforeCompile` injection preserves vertex colors/tint/hit-flash/shadows/fog; depth material mirrors dissolve for shadows (`apps/client/src/creature-fx/material.ts`, tests)
- [x] `FR-6` - Shared atmosphere clock, hidden-tab freeze, dt clamping, reduced-motion static sheen + instant swap (`apps/client/src/creature-fx/clock.ts`, `apps/client/src/scene/frame.ts`, tests)
- [x] `FR-7` - Deterministic helpers, lifecycle disposal, no per-frame allocations/state growth (`apps/client/src/creature-fx/material.ts`, `apps/client/src/ranch/api.ts`, `apps/client/src/roster.ts`, tests)
- [x] `FR-8` - Dedicated evidence probe for desktop/phone/reduced cells and docs sync (`scripts/ui-regression/creature-fx-evidence.ts`, `conductor/tech-stack.md`, `conductor/product-guidelines.md`)
- [x] `NFR-1` - Bounded GPU/uniforms/cached programs, no new dependencies/textures/assets; frame times recorded as diagnostics
- [x] `NFR-2` - Silhouette, vertex colors, branch tint, hit-flash, shadow/fog preserved; subtle shimmer
- [x] `NFR-3` - Reduced motion freezes time/progress, instant swap, static sheen, no new shake/flash
- [x] `NFR-4` - Pure unit-testable helpers; no wall-clock/`Math.random()` in shader progress
- [x] `NFR-5` - All non-test touched/added modules <= 16 KB raw bytes (`module-size.test.ts` passes; largest changed `creature-fx-evidence.ts` 15,535 B)
- [x] `NFR-6` - Failed/superseded rebuilds, day straddle, clear, arena clear and teardown reset state without leaks/stranded callbacks
- [x] `AC-1` - Both growth transitions dissolve/reconstruct; graduation send-off no dissolve (`apps/client/src/ranch/evolution-fx.test.ts`, `apps/client/src/ranch/frame.test.ts`)
- [x] `AC-2` - Timing/swap/`onDone` preserved; late/superseded/failed rebuild and `clearEvolution` recover (`apps/client/src/scene-logic/evolution.test.ts`, ranch tests)
- [x] `AC-3` - Rarity map unit tests cover `gilded`, unknown/non-gilded isolation (`apps/client/src/creature-fx/looks.test.ts`)
- [x] `AC-4` - Ranch and arena both sides gilded/non-gilded coverage; stable/gallery/preview untouched (`apps/client/src/roster-fx.test.ts`, `apps/client/src/ranch/creature-fx.test.ts`)
- [x] `AC-5` - Material tests preserve colors/tint/hit-flash/shadows/fog with no extra meshes/textures/assets (`apps/client/src/creature-fx/material.test.ts`)
- [x] `AC-6` - Clock/reduced-motion tests cover freeze, dt clamp, instant swap, static sheen (`apps/client/src/creature-fx/clock.test.ts`, `apps/client/src/scene/frame.test.ts`)
- [x] `AC-7` - Lifecycle/determinism tests cover replacement, arena clear, settle/cancel, teardown, repeated runs (`apps/client/src/ranch/creature-fx.test.ts`, `apps/client/src/creature-fx/material.test.ts`, `apps/client/src/roster-fx.test.ts`)
- [x] `AC-8` - Evidence probe before/after captures, docs sync, `bun run verify && bun run build`, module-size tests pass (`verification/integrated.md`)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `bun run verify && bun run build` (`bun run check --no-script`, `biome check`) | pass | 2,078 files across 6 projects; Biome 0 errors (25 pre-existing warnings) — `conductor/archive/20261222-glsl-evolution-shimmer/verification/integrated.md` |
| unit | `bun run verify && bun run build` (`bun test --parallel --timeout 120000`) | pass | 5,866 pass / 2 skip / 0 fail across 534 files (5,868 tests, 762,592 expects) |
| determinism | `bun run verify && bun run build` (`bun run gate:determinism`) | pass | 63 species/probe pairs + 5 prop digests byte-identical |
| build | `bun run verify && bun run build` (`bun run build`) | pass | `@apex/client` production build: 505 modules (chunk-size warning only) |
| visual | `bun scripts/ui-regression/creature-fx-evidence.ts --out .conductor/evidence/20261222-glsl-evolution-shimmer/after` and `bun scripts/ui-regression/creature-fx-nongilded-evidence.ts --out .conductor/evidence/20261222-glsl-evolution-shimmer/after-non-gilded` | pass | 4 viewports x 6 beats each for gilded and non-gilded; WebGL present, 0 console errors, 0 failed requests; baseline preserved |

## Media

Gilded and non-gilded creature FX flow captured from the branch at `9a035382` (desktop ranch idle, growth evolution glow/peak/swap/settled, live arena, and reduced-motion live arena; frame times are diagnostic only):

![Creature FX evolution and gilded shimmer flow](https://github.com/user-attachments/assets/6d3fda50-ce6d-4765-95f9-5adc1956f00a)

## Review

- **Verdict:** `PASS`
- **Rounds:** 2 (round 1 `PASS WITH FINDINGS` — 2 Medium + 2 Low; all fixed in Phase R1 `9a035382`, delta re-review `PASS`)
- **Fixed:** 4 findings (F1-F4)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- Phase 2 added a small deterministic non-gilded fixture probe (`scripts/ui-regression/creature-fx-nongilded-evidence.ts` plus fixture helpers) to prove non-gilded isolation; probe-only, no runtime impact.
- Phase 3 threaded an optional `kind?: "growth" | "send-off"` through `ranch/types.ts`, `scene/types.ts`, and `scene.ts` so graduation send-off reuses the ceremony without dissolve; callers updated in `app/hud-screen.ts` and `app/screens.ts`.
- Phase 4 added one minimal test in `apps/client/src/scene/frame.test.ts` for shared clock reset on frame dispose.
- Phase R1 added the probe readiness DOM signal (`#app[data-ranch-ready="true"]`) and extracted `scripts/ui-regression/creature-fx-capture.ts` to keep the evidence module <= 16 KB; the dissolve-aware `MeshDepthMaterial` is per-rig and restored/disposed with the handle.
- Frame-time evidence is SwiftShader diagnostics only, not a CI performance gate. No new runtime dependencies, textures, or bitmap assets.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No save-schema, data migration, or feature-flag rollback notes: all effects are visual-only and live on the branch.
