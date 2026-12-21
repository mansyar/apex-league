# Phase 3 Verification - Venue Haze, Arena Reactions, and Cinematic Grade

- **Track:** 20261221-glsl-arena-pass - Rebuild the broadcast arena as a full procedural stadium scene with a GLSL court floor, living crowd, venue haze, and cinematic grade
- **Phase:** 3 - Venue Haze, Arena Reactions, and Cinematic Grade
- **Date:** 2026-12-21
- **Branch:** `t3/implement-glsl-arena-pass`
- **Base commit:** `9a557f65`
- **Head commit (verified):** `ab0d9bdf` (this verification report is committed separately after the verification run)
- **Result:** verified

## Tasks Completed

| Task | Summary | Commit |
| --- | --- | --- |
| P3.T1.1 | Added `arena/haze.ts`: texture-free low-alpha haze shell, 6 instanced warm fixture light cones and 96 seeded drifting motes on the shared arena clock; tuned fog constants (`ARENA_FOG_NEAR = 21`, `ARENA_FOG_FAR = 43`) re-exported by `arena.ts`; opacity/depth/render-order bounded and blended with arena visibility. | `753ebb57` |
| P3.T1.2 | Added `arena/arena-haze.test.ts`: deterministic mote/cone placement, seeded radius/height/painted-rect bounds, shader uniform/time/freeze behavior, blend clamping + visibility threshold, fog/haze facade integration, texture-free/opacity/depth checks, unique ownership + one-shot disposal (including `Points`), and stable refs/no per-frame allocations. | `753ebb57` |
| P3.T2.1 | Extended `arena/pulse.ts` with big-hit/KO mapping helpers and glow-lift constant; added `uArenaPulse` crowd shader uniform + restrained vertex ripple/fragment lift in `arena/crowd.ts`; `arena.ts` now decays the bounded pulse envelope on update, drives crowd pulse and fixture/trim glow lift, and exposes additive `pulse`/`pulseEnergy`. | `753ebb57` |
| P3.T2.2 | Wired the existing big-hit callback (mapped to restrained pulse strength) and a new optional `setKoHandler` staging signal gated to non-instant full-motion KO terminal steps; `app/arena.ts` routes both to the arena pulse while reduced motion suppresses pulses/flaring; routine hits never pulse; existing test doubles remain compatible. Added `arena/arena-pulse-wiring.test.ts`. | `753ebb57` |
| P3.T3.1 | Added `arena/grade.ts`: custom `ShaderPass` with teal-shadows/amber-highlights split-tone, gentle contrast/saturation lift, deeper soft vignette and fine deterministic quantized grain; initial disabled pass, clamp/fade blend, reduced-motion freeze, idempotent disposal, and `attachArenaGrade` independent fallback for null composer/factory/addPass failures. Inserted after bloom in `scene-setup.ts` with its own safe fallback. | `ab0d9bdf` |
| P3.T3.2 | Wired arena blend (`scene.setRanchBlend` inverse), shared clock/reduced motion and pulse energy into the grade via additive `scene.ts`/`scene/frame.ts` hooks; `renderSceneFrame` centralizes composer/grade runtime-failure fallback to plain rendering. Added `arena/arena-grade.test.ts` for uniform math, arena-only activation/fade, frozen reduced time, disposal, composer-null and runtime-failure fallback. | `ab0d9bdf` |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Targeted arena tests | `bun test apps/client/src/arena/arena-haze.test.ts apps/client/src/arena/arena-pulse-wiring.test.ts apps/client/src/arena/arena-grade.test.ts apps/client/src/arena/arena-pulse.test.ts apps/client/src/arena/arena-timing.test.ts apps/client/src/arena/arena-build.test.ts apps/client/src/arena/arena-shell.test.ts apps/client/src/arena/arena-paint.test.ts apps/client/src/arena/arena-crowd.test.ts` | 0 | 68 pass, 0 fail across 9 arena test files (13,770 assertions); 27 new tests in the 3 new files. |
| Module size | `bun test apps/client/src/module-size.test.ts` | 0 | 5 pass, 0 fail; all non-test modules <= 16 KB raw bytes. |
| Full verification + build | `bun run verify && bun run build` | 0 | `bun check --no-script`: 0 type errors in 2,011 files across 6 projects. `bun test --parallel`: 5,768 pass / 2 skip / 0 fail across 524 files (5,770 tests, 756,394 assertions, 134.89s). `biome check`: 0 errors / 25 pre-existing unrelated warnings. Determinism gate OK for all species/props. `@apex/client` production build succeeded (499 modules, built in 2.22s). |
| Visual evidence probe | `bun scripts/ui-regression/arena-evidence.ts --out .conductor/evidence/20261221-glsl-arena-pass/phase-3` | 0 | Captured 4 cells (desktop, phone, desktop-reduced, phone-reduced) with idle/impact beats; 120 sampled frames per beat; all cells WebGL available, 0 console errors, 0 failed requests. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-6 | Idle evidence shows ambient crowd/haze motion; big-hit/KO-significant moments trigger a bounded crowd/fixture pulse, routine hits do not, reduced motion suppresses/freezes it, and unit tests cover pulse decay/retrigger and gating. | `arena/pulse.ts` keeps bounded envelope/retrigger/decay math and adds `bigHitPulseStrength` (0.42..0.70 for the existing big-hit camera punch range, 0 for non-positive/non-finite) plus `ARENA_PULSE_KO_STRENGTH = 0.85`; `arena/crowd.ts` adds `uArenaPulse` ripple + fragment brightness lift; `arena.ts` applies pulse energy to crowd and fixture/trim emissive (`base * blend * (1 + energy * 0.42)`) and decays on arena clock; `staging.ts` adds optional `setKoHandler` + pure `shouldTriggerArenaKoPulse` gated to `kind === "down" && ko === true && !instant && motionPref === "full"` (routine hits and reduced motion never fire); `app/arena.ts` wires the existing big-hit callback and KO handler to `arena.pulse`, skipping reduced motion. `arena-pulse.test.ts` and `arena-pulse-wiring.test.ts` cover retrigger cap, linear decay/freeze, reduced zeroing, mapping/gating, routine-step rejection, rapid-overlap cap, bounded glow, ref stability/no per-frame allocations. Phase 3 idle screenshots show active haze/crowd; all 4 cells report 0 console errors. | pass |
| AC-7 | Venue haze/fog/light-cone/motes are present, time-driven from the shared arena clock, visibly add broadcast atmosphere without masking fighters/paint/decals in desktop/phone evidence, and are fully disposed with the arena. | `arena/haze.ts` builds a texture-free low-alpha shell (`shellOpacity 0.16`, depthWrite false), 6 instanced warm light cones (`coneOpacity 0.085`) and 96 seeded additive motes (`moteOpacity 0.36`, dist/point-size fade); `arena.ts` re-exports tuned fog `ARENA_FOG_NEAR = 21` / `ARENA_FOG_FAR = 43`, adds haze objects directly to `group`, drives `update(time, reduced)` from the shared arena clock and `setBlend` visibility/intensity; `dispose` frees haze meshes via group traversal and the Points cloud explicitly. `arena-haze.test.ts` covers deterministic placement/seed, bounds outside painted rect, freeze/non-finite handling, blend threshold/clamp, texture-free shader sources/opacity/depth bounds, fog/arena integration, unique ownership and one-shot geometry/material disposal. Desktop/phone and reduced screenshots (`phase-3/arena-desktop-idle.png`, `phase-3/arena-phone-idle.png`, plus impact/reduced beats) show atmospheric haze with fighters, floor paint/decals and HUD clearly readable; all cells WebGL available, 0 console errors, 0 failed requests. | pass |
| AC-8 | Composer includes an arena-only custom grade pass with teal/amber split-tone, contrast/saturation lift, vignette, and fine grain; it activates/fades only for arena and tests cover blend/uniform updates and fallback when composer is absent. | `arena/grade.ts` implements the custom `ShaderPass` (`ARENA_GRADE_SHADER_KEY = "arena-grade-v1"`) with frozen `ARENA_GRADE` teal shadow / amber highlight tint vectors, contrast `0.085`, saturation `0.12`, vignette `0.36` (+ pulse lift `0.05`), grain `0.014` quantized at 24 fps; starts disabled at blend 0, enables only above `0.001` and crossfades `uBlend`; `scene-setup.ts` inserts `attachArenaGrade(composer)` after bloom with independent catch; `scene.ts` drives `setBlend(1 - ranchBlend)`; `scene/frame.ts` updates `uTime`/reduced freeze/`uPulse` from arena sink and drops/disposes grade with plain-renderer fallback on composer absence/failure. `arena-grade.test.ts` covers constants/uniform math, blend clamp/fade, reduced time freeze/pulse suppression, idempotent disposal, `attachArenaGrade` null/failing factory/failing addPass fallback (bloom chain untouched), and `renderSceneFrame` ranch/arena/composer-null/runtime-failure fallback. Phase 3 desktop/phone screenshots show the graded arena look with readable silhouettes/HUD and 0 console errors. | pass |

## Evidence Paths

All generated evidence is under gitignored `.conductor/evidence/20261221-glsl-arena-pass/phase-3/` (nothing tracked):

- `.conductor/evidence/20261221-glsl-arena-pass/phase-3/arena-evidence.json`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-3/arena-desktop-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-3/arena-desktop-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-3/arena-desktop-reduced-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-3/arena-desktop-reduced-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-3/arena-phone-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-3/arena-phone-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-3/arena-phone-reduced-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-3/arena-phone-reduced-impact.png`

### Probe Results (schema `arena-evidence/v1`, 120 frames per beat)

| Cell | Idle mean / p95 (ms) | Impact mean / p95 (ms) | WebGL | Console errors | Failed requests |
| --- | --- | --- | --- | --- | --- |
| desktop (1280x800) | 188.88 / 216.70 | 170.27 / 200.00 | true | 0 | 0 |
| phone (393x852) | 72.36 / 83.40 | 69.30 / 83.40 | true | 0 | 0 |
| desktop-reduced (1280x800) | 194.58 / 216.70 | 211.80 / 233.30 | true | 0 | 0 |
| phone-reduced (393x852) | 81.11 / 83.50 | 81.11 / 83.40 | true | 0 | 0 |

Headless probe renderer is SwiftShader software WebGL; absolute frame times vary between runs and no hard CI threshold is applied. Desktop console recorded 4 non-error browser messages (0 errors, 0 app warnings); the other cells recorded 0 messages; all cells had 0 failed requests. `webgl.canvasPresent` and `webgl.webglAvailable` are true in all 4 cells.

## Deviations

- `apps/client/src/scene/types.ts`: extended `ArenaFrameSink` with optional `pulseEnergy?(): number` so `scene/frame.ts` can feed bounded pulse energy into the grade uniform without changing required members or existing test stubs; minimal additive change outside the explicitly listed Touches (`scene.ts`, `scene/frame.ts`, `main.ts`). This follows the Phase 2 precedent for `attachArena` in the same file.
- Evidence harness `scripts/ui-regression/arena-evidence.ts` was not modified; the existing probe was run as-is for Phase 3 (its formal harness touch remains Phase 4), so no harness deviation was needed.
- Task commits were grouped into two coherent code commits (`753ebb57` for P3.T1 + P3.T2, `ab0d9bdf` for P3.T3) because the arena facade, staging and app wiring touch shared files across the haze and pulse tasks; the verification report is committed separately.

## Notes

- No textures, assets, branding, dependencies, or lockfile changes were added. All non-test client modules remain <= 16 KB raw bytes: `arena/haze.ts` 13,209 B; `arena/grade.ts` 7,222 B; `arena/crowd.ts` 8,644 B; `arena.ts` 7,990 B; `scene/frame.ts` 7,911 B; `scene-setup.ts` 9,134 B; `scene.ts` 10,563 B; `staging.ts` 13,168 B. `module-size.test.ts` passes.
- `apps/client/src/ui/element.ts` is untouched; HUD/DOM styling, camera framing/gameplay and combat FX were not changed. The existing `hit-vignette` and camera shake paths were preserved; no new shake/flash, timers or RAF loops were added.
- `ArenaHandle` and `buildArena` remain backward compatible: `group.name === "arena"`, initial hidden state, `setBlend` clamping/fog/light cross-fade and `dispose` removal behavior all stay; only additive `pulse`/`pulseEnergy` methods were added. `scene-setup.ts` `RanchSetup` gained additive `grade: ArenaGrade | null`; `staging.ts` gained optional `setKoHandler?` and pure `shouldTriggerArenaKoPulse`; `app/arena.ts` gained optional `arena?: ArenaPulseTarget` so stubs may omit it.
- Shader program cache keys stay distinct (`arena-floor-lambert-v1`, `arena-crowd-lambert-v2`, `arena-grade-v1`); existing `arena-crowd-lambert-v1` key was superseded by the additive fragment pulse lift. Existing `arena-shell.test.ts` still finds exactly 5 `arenaGlow` materials (haze uses custom shaders, not `arenaGlow`), all arena meshes remain inside budget (`<= 48` meshes, `<= 6` instanced draws with haze cones as the sixth) and outside the painted rectangle.
- Biome reports 25 pre-existing unrelated warnings (CSS specificity, workflow test template strings, unused `battleUI.test.ts` variable, `biome.json` ignore pattern); 0 errors.

## Primary verification

- **Date:** 2026-12-21
- **Branch:** `t3/implement-glsl-arena-pass`
- **Phase base:** `9a557f65`
- **Verified phase head:** `f60a6831` (reported phase commits `753ebb57`, `ab0d9bdf`, `f60a6831`)
- **Guard:** `phase_guard.py --track 20261221-glsl-arena-pass --phase 3 --reported-commits 753ebb57,ab0d9bdf,f60a6831` returned `ok: true`: clean working tree, no forbidden state or secret violations, all three commits reported, `can_squash: true`. The unexpanded brace glob in the plan (`arena/{haze,grade,pulse,...}.ts`) makes the guard list `arena/{haze,grade,pulse}.ts` as outside touches; those paths match the glob. `apps/client/src/scene/types.ts` was accepted as the documented minimal additive deviation (`ArenaFrameSink.pulseEnergy?()` for grade pulse energy, consistent with Phase 2's additive `attachArena` hook).
- **Independent command:** `bun run verify && bun run build` — **exit 0**.
  - `bun check --no-script`: no type errors in 2,011 files across 6 projects.
  - `bun test --parallel --timeout 120000`: 5,768 pass / 2 skip / 0 fail across 524 files (5,770 tests, 756,394 assertions, 150.49s).
  - `biome check`: 0 errors / 25 pre-existing warnings; no new warnings from arena changes.
  - Determinism gate: OK for all 63 species/prop checks.
  - `@apex/client` production build: 499 modules transformed, built in 766ms, exit 0 (chunk-size warning only).
- **Evidence verified:** `.conductor/evidence/20261221-glsl-arena-pass/phase-3/arena-evidence.json` (schema `arena-evidence/v1`, 120 frames per beat) reports all four cells (desktop 1280x800, phone 393x852, desktop-reduced, phone-reduced) with `webglAvailable: true`, `canvasPresent: true`, 0 console errors, 0 app warnings, and 0 failed requests. Desktop idle mean 188.88ms / p95 216.70ms; desktop impact 170.27 / 200.00ms; phone idle 72.36 / 83.40ms; phone impact 69.30 / 83.40ms; reduced desktop 194.58 / 216.70ms idle and 211.80 / 233.30ms impact; reduced phone 81.11 / 83.50ms idle and 81.11 / 83.40ms impact. Software WebGL (SwiftShader) frame times are captured as evidence with no hard CI threshold, as specified.
- **Visual inspection:** `.conductor/evidence/20261221-glsl-arena-pass/phase-3/arena-desktop-idle.png` and `arena-phone-idle.png` show the procedural stadium bowl with tiered seating/crowd silhouettes, roof/light-band fixtures, haze/light cones, lit painted court floor with center emblem, both fighters clearly readable, and HUD/feed unobscured. `verification/phase-3.md` documents AC-6, AC-7 and AC-8 as pass with unit and visual evidence.
- **Verdict:** Phase 3 accepted as verified; no blocking failures, secrets, state violations, or unaccepted deviations.
