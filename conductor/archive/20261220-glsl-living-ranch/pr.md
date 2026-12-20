## Summary

Elevates the ranch scene with a bold custom GLSL sky (solar glow, drifting fbm clouds, horizon haze, dither), a stylized moss/earth ground shader with a creature-tracking contact shadow, deterministic full-density instanced grass with vertex-shader wind, and drifting pollen motes — all driven by one reduced-motion-aware clock. Arena visuals, UI, element hues, and creature vertex colors/AO are unchanged; the ranch lighting/fog rig is retuned around the existing horizon color.

## Track

- **ID:** `20261220-glsl-living-ranch`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261220-glsl-living-ranch/spec.md`](conductor/archive/20261220-glsl-living-ranch/spec.md)
- **Plan:** [`conductor/archive/20261220-glsl-living-ranch/plan.md`](conductor/archive/20261220-glsl-living-ranch/plan.md)
- **Review:** [`conductor/archive/20261220-glsl-living-ranch/review.md`](conductor/archive/20261220-glsl-living-ranch/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Shared Atmosphere Foundation and Custom Sky | palette/shader utils, controller clock, sky shader, horizon seam, evidence probe | verified | `df38500a` | sky uniforms display-space so rim matches fog exactly |
| 2: Custom Ground, Creature Grounding, and Ranch Lighting/Fog Reskin | lit moss ground, contact blob, retuned ranch rig | verified | `efd51ff3` | Lambert `onBeforeCompile`, `NoToneMapping` kept |
| 3: Full-Density Grass and Pollen Atmosphere | 3,200 instanced tufts + 900 motes, wind/drift/shimmer, lifecycle | verified | `e997baf7` | fixed density on every viewport (approved direction) |
| 4: Integrated Evidence and Documentation Sync | cross-module safeguards, final evidence, docs | verified | `43e913cd` | caught `setSkyTime(NaN)` bug; biome/type debt fixed |
| R1: Review Fixes (round 1) | F1 dead grass wind, F2 per-frame allocs, F3 evidence hygiene, F4–F7 | verified | `6f81d600` | `gl_Position` recompute; zero-alloc grounding; evidence untracked |

## Requirements

- [x] `FR-1`–`FR-12`, `NFR-1`–`NFR-6`, `AC-1`–`AC-9` covered (see spec + review.md requirements tables; FR-5/FR-8/FR-11 closed in round 2 after R1)
- [x] 12 KB client module cap honored (largest: `grass.ts` 11,679 B); no new dependencies

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit/integration | `bun run verify` (`bun test --parallel`) | pass — 5,461 pass / 2 skip / 0 fail | `conductor/archive/20261220-glsl-living-ranch/verification/phase-R1.md` |
| typecheck | `bun run check` | pass — 0 errors, 1,897 files | phase-R1.md |
| lint | `biome check` (in verify) | pass — 0 errors (15 pre-existing warnings in untouched base files) | phase-4.md |
| build | `bun run build` | pass | integrated.md |
| determinism | `bun run gate:determinism` | pass — byte-identical regenerations | integrated.md |
| visual/UI | `bun run test:ui:smoke` + atmosphere probe | pass — 3/3 cells, a11y 138 pairs, 0 console errors | phase-R1.md (screenshots local under `.conductor/evidence/phase-R1/after/`) |

## Media

![Ranch living atmosphere — GLSL sky, moss ground, full-density grass, pollen motes, grounded creature](https://github.com/user-attachments/assets/9b88564c-17a2-46f0-a80c-00d4c88e6bb8)

Desktop ranch screenshot captured at code commit `6f81d600` (client code identical at PR head; only `conductor/**` state commits since). Shows the ember horizon seam, violet-rose sky, grass ring with clear central footprint, and the creature grounded in the clearing.

## Review

- **Verdict:** `APPROVE`
- **Rounds:** 2 (round 1 BLOCK → Phase R1 fixes → round 2 delta APPROVE)
- **Fixed:** 7 findings (F1 High, F2/F3 Medium, F4–F7 Low)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- Grass/pollen instances render at fixed full density (3,200 tufts / 900 motes) on every viewport incl. phone — approved creative direction; frame-time evidence is SwiftShader software-raster only (desktop mean ~109 ms, phone ~58 ms headless), so real-GPU performance is unverified on hardware. The layer is two draw calls; a future perf pass can measure on device.
- Sky uniforms carry display-space colors so the dome rim displays exactly `RANCH_SKY` and matches fogged ground; numeric horizon constant unchanged, arena untouched.
- `scene/frame.ts` grass/pollen/sky host fields are optional+guarded (lightweight hosts unchanged); `scene.ts` always passes them.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No migrations, feature flags, or data changes: ranch-only presentation code under `apps/client/src/atmosphere/` plus wiring in `scene-setup.ts`/`scene.ts`/`scene/frame.ts`; revert restores the prior gradient sky and flat ground.
