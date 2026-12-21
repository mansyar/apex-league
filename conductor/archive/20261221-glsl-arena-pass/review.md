# Review: Rebuild the broadcast arena as a full procedural stadium scene with a GLSL court floor, living crowd, venue haze, and cinematic grade

- **Track:** `20261221-glsl-arena-pass`
- **Type:** `feature`
- **Branch:** `t3/implement-glsl-arena-pass` (tower-authorized T3 branch; metadata retains `feat/20261221-glsl-arena-pass`)
- **Range:** `3781a00a46195dde5e6a36f49d0fd328d55ab45e..390fe4da` (large review: per-phase diffs + cross-phase; `conductor/` excluded from code review)
- **Date:** `2026-12-21T05:20:00Z`
- **Verdict:** `PASS` (round 1: PASS WITH FINDINGS; all findings fixed in Phase R1, delta round 2 PASS)

## Summary

Track `20261221-glsl-arena-pass` cleanly rebuilds the broadcast arena into a modular, texture-free procedural stadium across nine modules in `apps/client/src/arena/` behind the preserved `arena.ts` facade. All four phases and cross-phase integration checks meet the core functional, readability, budget, reduced-motion, hidden-tab, disposal, and visual-evidence contracts with zero new dependencies, zero asset/manifest additions, untouched element hues/HUD/camera/FX contracts, and all non-test modules under the 16 KB raw cap. No Critical or High defects were found. Three Medium defensive/lifecycle edge cases (`NaN` blend handling on `arena.setBlend`, post-disposal/non-finite-pulse guards on `ArenaGrade`, and initial visibility/post-disposal guards on `createArenaHaze`) plus two Low documentation/naming nits were assigned to Phase R1 under strict mode.

Round 2 delta re-review (`6b0b9f69..8f876f6c` and state commit `b2057716`) confirmed all five findings resolved with regression coverage and no new findings: `arena.setBlend` settles non-finite input to `0`; `ArenaGrade` ignores post-dispose calls and resets non-finite `uPulse` to `0`; `createArenaHaze` starts hidden and ignores post-dispose calls; `tech-stack.md` accurately distinguishes alpha-blended shell from additive cones/motes; and cone shader falloff identifiers match `ConeGeometry` `uv.y`. Verdict is `PASS`.

## Verification

Freshness check confirmed `git diff --stat 0b617fda..HEAD -- . ':!conductor'` is empty (no non-conductor files changed after Phase 4 primary verification on `0b617fda` / `07dfe9ed`). Results reused from `verification/integrated.md` and `verification/phase-4.md`, supplemented by direct read-only inspection of diffs, Three.js runtime uniform aliasing, module byte sizes, gitignore status, and Phase 4 vs. baseline screenshots.

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| Static (typecheck) | `bun check --no-script` (via `bun run verify`) | PASS (exit 0) - 0 type errors in 2,012 files / 6 projects | `verification/integrated.md`, `verification/phase-4.md` |
| Static (lint/format) | `biome check` (via `bun run verify`) | PASS (exit 0) - 0 errors, 25 pre-existing unrelated warnings | `verification/integrated.md`, `verification/phase-4.md` |
| Static (build) | `bun run build` | PASS (exit 0) - `@apex/client` 499 modules built cleanly | `verification/integrated.md`, `verification/phase-4.md` |
| Unit / integration | `bun test --parallel --timeout 120000` (via `bun run verify`) | PASS (exit 0) - 5,780 pass / 2 skip / 0 fail across 525 files (759,307 assertions); targeted arena 100/100 across 13 files; module-size + harness 20/20 | `verification/integrated.md`, `verification/phase-4.md` |
| Determinism | `bun run gate:determinism` (via `bun run verify`) | PASS (exit 0) - all 63 species/prop checks OK | `verification/integrated.md` |
| Visual / evidence | `bun scripts/ui-regression/arena-evidence.ts --out .conductor/evidence/20261221-glsl-arena-pass/phase-4` | PASS (exit 0) - 4 cells (`desktop`, `phone`, `desktop-reduced`, `phone-reduced`) x idle/impact, 120 frames/beat, WebGL true, 0 console errors, 0 failed requests; screenshots inspected directly | `verification/phase-4.md`, gitignored `.conductor/evidence/20261221-glsl-arena-pass/{baseline,phase-4}/` |
| Review spot-checks | Read-only `git diff`, module byte-size check, gitignore check, runtime `ShaderMaterial` uniform aliasing check | PASS - max non-test module `haze.ts` 13,209 B / `arena-evidence.ts` 12,757 B (all <= 16,384 B); `element.ts` & manifests untouched; `.conductor/evidence/...` ignored | Reviewer inspection on HEAD `390fe4da` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | `arena/floor.ts`, `arena.ts` | `arena-floor.test.ts`, `verification/phase-1.md`, Phase 4 screenshots | covered |
| FR-2 | `arena/paint.ts`, `arena.ts` | `arena-paint.test.ts`, `verification/phase-1.md`, Phase 4 screenshots | covered |
| FR-3 | `arena/bowl.ts`, `arena/params.ts`, `arena.ts` | `arena-bowl.test.ts`, `arena-paint.test.ts`, `verification/phase-2.md` | covered |
| FR-4 | `arena/shell.ts`, `arena/params.ts`, `arena.ts` | `arena-shell.test.ts`, `verification/phase-2.md` | covered |
| FR-5 | `arena/crowd.ts`, `arena/params.ts`, `arena.ts` | `arena-crowd.test.ts`, `arena-hardening.test.ts`, `verification/phase-2.md` | covered |
| FR-6 | `arena/crowd.ts`, `arena/pulse.ts`, `arena.ts`, `staging.ts`, `app/arena.ts` | `arena-pulse.test.ts`, `arena-pulse-wiring.test.ts`, `arena-timing.test.ts`, `verification/phase-3.md` | covered |
| FR-7 | `arena/haze.ts`, `arena.ts` | `arena-haze.test.ts`, `verification/phase-3.md`, Phase 4 screenshots (standalone init visibility nit in F3) | covered |
| FR-8 | `arena/grade.ts`, `scene-setup.ts`, `scene.ts`, `scene/frame.ts` | `arena-grade.test.ts`, `verification/phase-3.md`, Phase 4 screenshots (post-disposal / `NaN` pulse edge in F2) | covered |
| FR-9 | `arena/params.ts`, `floor.ts`, `paint.ts`, `bowl.ts`, `shell.ts`, `grade.ts` | `arena-params.test.ts`, `arena-shell.test.ts`, `element.ts` untouched, Phase 4 screenshots | covered |
| FR-10 | `arena.ts`, `scene/frame.ts`, `crowd.ts`, `haze.ts`, `grade.ts`, `pulse.ts` | `arena-timing.test.ts`, `arena-pulse.test.ts`, `arena-hardening.test.ts` | covered |
| FR-11 | `arena.ts`, `scene/types.ts`, `scene.ts`, `scene/frame.ts`, `main.ts` | `arena-build.test.ts`, `arena-hardening.test.ts` (`setBlend(NaN)` edge in F1; standalone post-dispose guards in F2, F3) | covered (F1-F3 resolved in R1) |
| FR-12 | All `apps/client/src/arena*.ts` and `scripts/ui-regression/arena-evidence.ts` | `module-size.test.ts` (client + harness), `arena-hardening.test.ts`, `verification/phase-4.md` | covered |
| FR-13 | `arena-evidence.ts`, `conductor/tech-stack.md`, `conductor/product-guidelines.md` | `arena-evidence.test.ts`, `verification/phase-1.md`-`phase-4.md`, gitignore check (wording nit F4) | covered |
| NFR-1 | Merged Lathe pieces, 6 instanced draws, reused uniforms/materials, 0 per-frame allocations | `arena-hardening.test.ts`, `arena-timing.test.ts`, `arena-haze.test.ts`, before/after table in `verification/phase-4.md` | covered |
| NFR-2 | Tuned neutral slate court/stands/crowd palette, soft vignette (`0.30`), untouched `ui/element.ts` and DOM/HUD | Phase 4 desktop/phone/reduced screenshots, `arena-params.test.ts`, `arena-paint.test.ts` | covered |
| NFR-3 | Seeded FNV-1a `arenaSeed(9107)` + `makeRng` across crowd/haze; frozen shader/budget constants | 13 arena test files (100 tests) + `arena-evidence.test.ts` | covered |
| NFR-4 | 9 focused modules under `apps/client/src/arena/` + facade `arena.ts`; 0 new deps | `module-size.test.ts` (20/20 pass), manifest pin test in `arena-hardening.test.ts` | covered |
| NFR-5 | `attachArenaGrade` fail-closed catch, `renderSceneFrame` runtime fallback, idempotent disposal & swap checks | `arena-grade.test.ts`, `arena-hardening.test.ts` (edge guards in F1-F3) | covered (F1-F3 resolved in R1) |
| NFR-6 | Gitignored `.conductor/evidence/20261221-glsl-arena-pass/`, dated docs in `tech-stack.md` & `product-guidelines.md` | `git status --ignored`, `verification/phase-4.md` (minor blending note in F4) | covered |
| AC-1 | `arena/floor.ts`, `arena.ts` | `arena-floor.test.ts`, Phase 1 & Phase 4 probe JSON/PNGs | covered |
| AC-2 | `arena/paint.ts` | `arena-paint.test.ts`, Phase 1 & Phase 4 screenshots | covered |
| AC-3 | `arena/bowl.ts` | `arena-bowl.test.ts`, Phase 2 & Phase 4 desktop/phone screenshots | covered |
| AC-4 | `arena/shell.ts`, `arena/params.ts` | `arena-shell.test.ts`, `arena-hardening.test.ts` | covered |
| AC-5 | `arena/crowd.ts` | `arena-crowd.test.ts`, `arena-hardening.test.ts` | covered |
| AC-6 | `arena/pulse.ts`, `crowd.ts`, `arena.ts`, `staging.ts`, `app/arena.ts` | `arena-pulse.test.ts`, `arena-pulse-wiring.test.ts`, `verification/phase-3.md` | covered |
| AC-7 | `arena/haze.ts`, `arena.ts` | `arena-haze.test.ts`, `verification/phase-3.md`, Phase 4 screenshots | covered |
| AC-8 | `arena/grade.ts`, `scene-setup.ts`, `scene.ts`, `scene/frame.ts` | `arena-grade.test.ts`, Phase 3 & Phase 4 screenshots | covered |
| AC-9 | `arena/params.ts`, `arena/grade.ts` | Phase 4 screenshots inspected (`desktop`, `phone`, `reduced`), `ui/element.ts` untouched | covered |
| AC-10 | `arena.ts`, `scene/frame.ts`, `crowd.ts`, `haze.ts`, `grade.ts` | `arena-timing.test.ts`, `arena-hardening.test.ts` | covered |
| AC-11 | `arena.ts`, `scene/frame.ts` | `arena-build.test.ts`, `arena-grade.test.ts`, `arena-hardening.test.ts` (edge guards in F1-F3) | covered |
| AC-12 | All arena + harness modules | `bun run verify && bun run build` (exit 0), module-size tests (20/20), `arena-hardening.test.ts`, `verification/phase-4.md` | covered |
| AC-13 | `arena-evidence.ts`, `tech-stack.md`, `product-guidelines.md` | `arena-evidence.test.ts`, `verification/phase-4.md`, gitignore check | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- **F1 - `arena.setBlend(NaN)` poisons blend-derived rig, glow, and fog values** - *Resolved in Phase R1 (8f876f6c)*
  - **File:** `apps/client/src/arena.ts:173`
  - **What:** `handle.setBlend(k)` computes `Math.min(1, Math.max(0, k))` without `Number.isFinite(k)`.
  - **Why:** `NaN` propagates into `blendValue`, all four rig light intensities, all fixture/trim emissive intensities via `applyPulse()`, and `scene.fog` color/near/far. Sibling blend setters (`haze.ts`, `grade.ts`, `atmosphere/controller.ts`) all guard finiteness.
  - **Fix:** `const blend = Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 0`.
  - **Requirement:** FR-11, NFR-5, AC-11.
  - **Test gap:** Assert in `arena-build.test.ts` that `handle.setBlend(Number.NaN)` hides the group, zeroes all light/glow intensities, and leaves `scene.fog` finite at ranch values (`near = 16`, `far = 30`).

- **F2 - `ArenaGrade` mutates after dispose and leaves stale `uPulse` on non-finite pulse input** - *Resolved in Phase R1 (8f876f6c)*
  - **File:** `apps/client/src/arena/grade.ts:176-190`
  - **What:** `setBlend()` and `update()` do not check `if (disposed) return`, and `update(time, false, NaN)` leaves the previous `uPulse` value instead of settling to `0`.
  - **Why:** Calling `setBlend(1)` on a disposed `ArenaGrade` re-enables the pass, inconsistent with `arena.ts` and `dispose()` setting `pass.enabled = false`. A non-finite pulse can stick the vignette/highlight pulse lift, inconsistent with crowd pulse handling.
  - **Fix:** Guard both methods with `if (disposed) return`; in `update`, write `uniforms.uPulse.value = reducedMotion || !Number.isFinite(pulseEnergy) ? 0 : Math.min(1, Math.max(0, pulseEnergy))`.
  - **Requirement:** FR-8, FR-11, NFR-5, AC-8.
  - **Test gap:** Extend `arena-grade.test.ts` to assert `grade.update(t, false, Number.NaN)` resets `uPulse` to `0` and that `setBlend(1)`/`update(...)` after dispose leave `pass.enabled === false` and uniforms unchanged.

- **F3 - Standalone haze starts visible and mutates after dispose** - *Resolved in Phase R1 (8f876f6c)*
  - **File:** `apps/client/src/arena/haze.ts:381-418`
  - **What:** `createArenaHaze()` returns `shell`, `cones`, `motes` with default `visible === true` despite `uBlend === 0`, and `setBlend()`/`update()` lack `if (disposed) return`.
  - **Why:** `buildArena()` hides the parent group, but `createArenaHaze()` is exported; standalone use submits three hidden-shader draw calls until first `setBlend`, and post-dispose calls still mutate visible/uniforms. Existing test title says "haze start hidden" but does not assert visibility.
  - **Fix:** Add `if (disposed) return` guards to `setBlend` and `update`, call `haze.setBlend(0)` before returning (matching `grade.ts`), and return `haze`.
  - **Requirement:** FR-7, FR-11, NFR-5, AC-7.
  - **Test gap:** In `arena-haze.test.ts`, assert `expect(object.visible).toBe(false)` immediately after `createArenaHaze()`, and assert `setBlend(1)`/`update(5)` after `dispose()` are no-ops.

### Low

- **F4 - Tech-stack haze blending description overstates additive layers** - *Resolved in Phase R1 (8f876f6c)*
  - **File:** `conductor/tech-stack.md:143`
  - **What:** Note states `haze is three texture-free additive shader layers (shell, light cones, motes)`.
  - **Why:** `arena-haze-shell` uses `THREE.NormalBlending`; only cones and motes use `THREE.AdditiveBlending`.
  - **Fix:** Reword to `haze is three texture-free shader layers (alpha-blended haze shell plus additive light cones and motes)`.
  - **Requirement:** FR-13, NFR-6.
  - **Test gap:** None (documentation only).

- **F5 - Cone shader top/bottom soft falloff variables are swapped by name** - *Resolved in Phase R1 (8f876f6c)*
  - **File:** `apps/client/src/arena/haze.ts:112-113`
  - **What:** `softTop = smoothstep(0.0, 0.2, vConeHeight)` and `softBottom = 1.0 - smoothstep(0.72, 1.0, vConeHeight)` have inverted names relative to `ConeGeometry` `uv.y` (`0` = base, `1` = apex).
  - **Why:** Output is unaffected because both ends fade, but inverted names could mislead future shader tuning.
  - **Fix:** Rename `softTop` to `softBottom` and `softBottom` to `softTop`.
  - **Requirement:** Code style (`general.md` readability).
  - **Test gap:** None (shader semantics unchanged).

## Overrides

- none

## Plan compliance

Compliant for Phases 1-4. All 4 phases in `plan.md` are marked `verified` with recorded `Result`, `Checkpoint` (`f194ae9e`, `5226764f`, `c09674cc`, `0b617fda`), and `Evidence` (`phase-1.md`-`phase-4.md`). All 45/45 tasks are `[x]` and implemented. Phase 1 diff (`739f218a..f194ae9e`) is within Touches; Phase 2 (`f194ae9e..5226764f`) is within Touches except accepted deviation `apps/client/src/scene/types.ts` (additive `SceneHandle.attachArena`/`ArenaFrameSink`) and no-content LF restore of `metadata.json`; Phase 3 (`5226764f..c09674cc`) is within Touches except accepted additive `ArenaFrameSink.pulseEnergy?()` in `scene/types.ts`; Phase 4 (`c09674cc..0b617fda`) is within Touches including the two documentation files required by P4.T4.1. Constraints verified: no new dependencies/assets/textures/branding; `apps/client/src/ui/element.ts` untouched; no HUD/DOM/camera/gameplay/combat FX behavior changes; facade exports preserved; all non-test modules <= 16 KB (`haze.ts` 13,209 B, `arena-evidence.ts` 12,757 B, all others <= 8,644 B); evidence remains gitignored under `.conductor/`.

## Out of scope

- `apps/client/src/scene.ts:210` (`setRanchBlend` pre-existing `Math.min(1, Math.max(0, k))` without `Number.isFinite`, unchanged by this track).
- `apps/client/src/swap.ts` enter-dissolve ordering (keeping `cameraRig.mode() === "ranch"` until `finish()` so `UnrealBloomPass` does not leak onto the ranch during entry; explicitly preserved out of scope).
- Pre-existing 25 Biome warnings in unrelated files.
- Minor swapped AC-6/AC-7 description text in conductor prose (`verification/integrated.md:45-46`; `phase-3.md` is accurate; note corrected in post-review sync if touched).

## Debt

- none - strict mode requires all findings fixed in Phase R1; `review.issues.enabled` is false and no deferrals are accepted.

## Doc sync

`updated` (post-review, 2026-12-21) - Phase R1 corrected `conductor/tech-stack.md` haze blending wording (F4) in `8f876f6c`; `review.md` updated with round-2 delta PASS and `metadata.json` `doc_sync` set to `updated`. `conductor/spec.md`, `conductor/product.md`, and `conductor/product-guidelines.md` state no arena contracts contradicted by this track (arena architecture/visual rules were already dated in Phase 4 `0b617fda`), so no additional product-doc changes were needed. Final `doc_sync: complete` is set in the completion (archive) commit.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | PASS WITH FINDINGS | 0 | 0 | 3 | 2 | 0 (F1-F5 assigned to Phase R1) |
| 2 | PASS | 0 | 0 | 0 | 0 | 5 (F1-F5 fixed in Phase R1, `8f876f6c`; delta re-review of `6b0b9f69..8f876f6c` + `b2057716` confirmed all resolved, no new findings) |
