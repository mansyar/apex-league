## Summary

Rebuilds the battle arena from a flat placeholder set into a complete procedural broadcast stadium: a lit GLSL slate court floor with painted markings, a multi-tier bowl and layered roof/shell with broadcast fixtures, a deterministic 320-spectator living crowd, venue haze/light cones/motes, and an arena-only cinematic split-tone grade. All geometry/shaders are asset-free and dependency-free, with reduced-motion, hidden-tab, disposal, fallback, structural-budget, and evidence-probe coverage.

## Track

- **ID:** `20261221-glsl-arena-pass`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261221-glsl-arena-pass/spec.md`](conductor/archive/20261221-glsl-arena-pass/spec.md)
- **Plan:** [`conductor/archive/20261221-glsl-arena-pass/plan.md`](conductor/archive/20261221-glsl-arena-pass/plan.md)
- **Review:** [`conductor/archive/20261221-glsl-arena-pass/review.md`](conductor/archive/20261221-glsl-arena-pass/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Evidence Baseline, Arena Foundation, and Procedural Court Floor | Capture baseline, rebuild GLSL floor and painted markings, add evidence probe foundation | verified | `f194ae9e` | Baseline captured before visual edits; geometry helpers and probe schema `arena-evidence/v1`; 12 tasks |
| 2: Major Stadium Rebuild and Living Crowd | Rebuild bowl, roof/shell/fixtures, deterministic instanced living crowd, shared clock wiring | verified | `5226764f` | Additive `SceneHandle.attachArena?`/`ArenaFrameSink` in `scene/types.ts`; 12 tasks |
| 3: Venue Haze, Arena Reactions, and Cinematic Grade | Add haze/light cones/motes, pulse reactions gated to big-hit/KO, arena-only grade pass | verified | `c09674cc` | Additive `ArenaFrameSink.pulseEnergy?()`; 9 tasks |
| 4: Hardening, After Evidence, and Documentation Sync | Lifecycle/fallback hardening, structural/allocation audits, readability tuning, dated docs | verified | `0b617fda` | Palette/vignette readability tuning; idempotent disposal; 12 tasks |
| R1: Review Fixes | Resolve round-1 findings F1-F5 under strict review | verified | `8f876f6c` | Finite `setBlend`, grade dispose/NaN guards, haze initial visibility/dispose guards, shader naming, doc wording |

## Requirements

- [x] `FR-1` - Lit procedural GLSL slate court floor with panels/seams, grain, wear, sheen, shadow reception (`apps/client/src/arena/arena-floor.test.ts`)
- [x] `FR-2` - Painted boundary footprint aligned to `ARENA_HALF_X`/`ARENA_HALF_Z` and refined emblem below decal stack (`arena-paint.test.ts`)
- [x] `FR-3` - Multi-tier low-poly stadium bowl with fascia/barrier and show-floor clearance (`arena-bowl.test.ts`)
- [x] `FR-4` - Layered roof/backdrop shell and visible broadcast fixtures (`arena-shell.test.ts`)
- [x] `FR-5` - Deterministic ~320-spectator multi-tier single-draw instanced crowd (`arena-crowd.test.ts`)
- [x] `FR-6` - Ambient crowd sway plus big-hit/KO-only crowd/fixture pulse with reduced-motion suppression (`arena-pulse.test.ts`, `arena-pulse-wiring.test.ts`)
- [x] `FR-7` - Tuned arena fog, alpha-blended haze shell, additive light cones/motes driven by shared arena clock (`arena-haze.test.ts`)
- [x] `FR-8` - Arena-only teal/amber split-tone post grade with blend/time/pulse uniforms and fallback (`arena-grade.test.ts`)
- [x] `FR-9` - Preserved neutral-floor/creature readability and untouched canonical element hues/glyphs (`apps/client/src/ui/element.ts` unchanged; Phase 4 screenshots)
- [x] `FR-10` - Shared-clock reduced-motion freeze, hidden-tab `dt=0` resume, instant swaps, no new shake/flash (`arena-timing.test.ts`, `arena-hardening.test.ts`)
- [x] `FR-11` - Preserved `buildArena(scene): ArenaHandle`, `arena.group`, `setBlend`, `dispose`; additive hooks only; idempotent disposal (`arena-build.test.ts`, `arena-hardening.test.ts`, `arena-grade.test.ts`)
- [x] `FR-12` - Procedural budget: no new deps/assets/textures, merged/instanced draws, no per-frame allocations, non-test modules <= 16 KB (`module-size.test.ts`, `arena-hardening.test.ts`)
- [x] `FR-13` - Deterministic arena evidence probe plus dated `tech-stack.md` and `product-guidelines.md` notes (`scripts/ui-regression/arena-evidence.test.ts`, `verification/phase-4.md`)
- [x] `NFR-1` - Bounded performance and recorded before/after desktop+phone frame times without CI threshold (`verification/phase-4.md`, `verification/integrated.md`)
- [x] `NFR-2` - Readability/accessibility preserved under palette, haze, and grade (`arena-params.test.ts`, Phase 4 screenshots)
- [x] `NFR-3` - Seeded determinism and pure-math/lifecycle tests across 13 arena test files
- [x] `NFR-4` - Modular arena seams under 16 KB, no new runtime/dev dependencies
- [x] `NFR-5` - Composer/runtime fallback, context/hidden-tab/swap/dispose resilience (`arena-grade.test.ts`, `arena-hardening.test.ts`, Phase R1 guards)
- [x] `NFR-6` - Gitignored evidence under `.conductor/evidence/20261221-glsl-arena-pass/`; truthful dated docs
- [x] `AC-1` - GLSL court floor and clean shader compile/console in evidence (`verification/phase-1.md`)
- [x] `AC-2` - Boundary alignment, decal-safe layering, crisp emblem and markings (`verification/phase-1.md`)
- [x] `AC-3` - Rebuilt bowl with no intrusion on show floor/apron and readable desktop/phone framing (`verification/phase-2.md`)
- [x] `AC-4` - Procedural roof/shell/fixtures within drawable budget and warm/cool identity (`verification/phase-2.md`)
- [x] `AC-5` - Deterministic instanced crowd near 320 target across seating bands (`verification/phase-2.md`)
- [x] `AC-6` - Big-hit/KO-only bounded pulse, reduced-motion suppression, decay/retrigger tests (`verification/phase-3.md`)
- [x] `AC-7` - Time-driven haze/fog/cones/motes with readability and disposal coverage (`verification/phase-3.md`, `phase-R1.md`)
- [x] `AC-8` - Arena-only grade pass with split-tone/contrast/vignette/grain and fallback (`verification/phase-3.md`, `phase-R1.md`)
- [x] `AC-9` - Visual review confirms readable fighters/FX/decals and canonical hues unchanged (`verification/phase-4.md`)
- [x] `AC-10` - Reduced-motion, hidden-tab, pulse suppression, instant swaps, no shake/flash (`verification/phase-4.md`)
- [x] `AC-11` - Preserved arena contracts, repeated disposal cleanliness, fallback/swap tests (`verification/phase-4.md`, `phase-R1.md`)
- [x] `AC-12` - `bun run verify && bun run build` pass, module caps, manifest/asset checks, structural/allocation guards, frame-time tables (`verification/phase-4.md`, `phase-R1.md`)
- [x] `AC-13` - Dedicated evidence probe, gitignored paths, verification summaries, dated docs (`verification/phase-4.md`, `phase-R1.md`)

## Verification

Post-review integrated verification after Phase R1 (HEAD `c4b5a451`, non-conductor tree identical to `8f876f6c`):

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static (typecheck) | `bun check --no-script` via `bun run verify` | pass - 0 type errors in 2,012 files / 6 projects | `conductor/archive/20261221-glsl-arena-pass/verification/integrated.md` |
| unit/integration | `bun test --parallel --timeout 120000` via `bun run verify` | pass - 5,783 pass / 2 skip / 0 fail across 525 files (759,357 assertions) | `verification/integrated.md`, `verification/phase-R1.md` |
| lint/format | `biome check` via `bun run verify` | pass - 0 errors / 25 pre-existing unrelated warnings | `verification/integrated.md` |
| determinism | `bun run gate:determinism` via `bun run verify` | pass - all 63 checks OK | `verification/integrated.md` |
| build | `bun run build` | pass - `@apex/client` 499 modules | `verification/integrated.md` |
| visual/evidence | `bun scripts/ui-regression/arena-evidence.ts --out .conductor/evidence/20261221-glsl-arena-pass/post-review` | pass - 4 cells x idle/impact, 120 frames/beat, WebGL true, 0 console errors, 0 failed requests; desktop idle 158.47 ms mean / phone idle 71.80 ms mean | `verification/integrated.md` |

## Media

Screenshots captured by the deterministic `arena-evidence.ts` probe at commit `1ed8c4ef` (non-conductor tree identical to the PR head):

- ![Desktop idle arena](https://github.com/user-attachments/assets/6920efa0-6540-42b0-b8c2-6f6f51914cbe) - desktop 1280x800 idle: procedural court floor, stadium bowl, crowd, roof fixtures, haze, and grade.
- ![Desktop impact pulse](https://github.com/user-attachments/assets/c75b4976-e530-4896-9331-8d493b68e7a9) - desktop big-hit pulse: restrained crowd/fixture lift.
- ![Phone idle arena](https://github.com/user-attachments/assets/9f298cd0-da1b-4072-b7a6-4ec2fb69b732) - phone 393x852 idle framing with readable HUD and arena.

## Review

- **Verdict:** `PASS` (round 1 PASS WITH FINDINGS; round 2 delta PASS)
- **Rounds:** 2 (1 fix round, 1 delta re-review)
- **Fixed:** 5 findings (3 Medium, 2 Low)
- **Accepted/deferred:** 0 (strict mode; no deferrals)

## Deviations and risks

- Added minimal additive types/hooks outside nominal Touches: `SceneHandle.attachArena?` / `ArenaFrameSink` in `apps/client/src/scene/types.ts` (Phase 2) and `ArenaFrameSink.pulseEnergy?()` (Phase 3). Existing call sites/stubs remain compatible.
- `metadata.json` line endings were normalized to LF to satisfy the existing Biome check; no content difference.
- Phase 2/3 guard runs flagged brace-glob module paths due unexpanded glob expansion; all flagged files were explicitly within Touches and independently reviewed.
- No new dependencies/assets/textures/branding; `apps/client/src/ui/element.ts`, HUD/DOM/camera/gameplay/combat FX contracts untouched.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No migrations, persistence changes, or feature flags; revert restores the previous placeholder arena and removes the additive arena modules/grade hooks.
