# Phase 4 Verification - Hardening, After Evidence, and Documentation Sync

- **Track:** 20261221-glsl-arena-pass - Rebuild the broadcast arena as a full procedural stadium scene with a GLSL court floor, living crowd, venue haze, and cinematic grade
- **Phase:** 4 - Hardening, After Evidence, and Documentation Sync
- **Date:** 2026-12-21
- **Branch:** `t3/implement-glsl-arena-pass`
- **Base commit:** `84eebd69`
- **Head commit (verified):** `8459fd63` (this verification report is committed separately after the verification run)
- **Result:** verified

## Tasks Completed

| Task | Summary | Commit |
| --- | --- | --- |
| P4.T1.1 | Audited arena ownership and disposal across the facade and all arena modules. `arena.ts` now guards `setBlend`/`update`/`pulse`/`pulseEnergy` after disposal and makes `dispose()` strictly idempotent: it zeroes the blend while resources are live, disposes haze shaders/Points once, disposes remaining Mesh geometries/materials through `disposeObject3D`, disposes the key light's shadow resources, clears/detaches every group child and removes the group from the scene. Verified exact-once disposal of all geometries/materials, empty group/scene after repeated create/dispose cycles, unique ownership across cycles, and no timers/listeners in arena modules. Composer null/runtime failure fallback remains covered by existing grade tests and passes. | `ee603226` |
| P4.T1.2 | Added `apps/client/src/arena/arena-hardening.test.ts` edge coverage: reduced-motion toggle mid-pulse freezes crowd/haze time, zeroes pulse/flaring, suppresses new pulses and resumes without stuck glow; hidden-tab resume `dt=0` holds clock/pulse and matches continuous decay; long gaps clamp through the `0.1s` frame step; rapid overlapping big-hit/KO pulses stay bounded and settle; interrupted/repeated swaps settle promises, finish in the right mode/blend, queue no leftover rAF, and stay instant under reduced motion; arena modules contain no listeners, timers, animation loops, or audio nodes. Existing swap/app/staging behavior was not modified and full-suite tests pass. | `ee603226` |
| P4.T2.1 | Added structural budget/manifest regression tests: crowd InstancedMesh `count === arenaCrowdCapacity() === 320 <= 512`, actual instance matrices match seeded placements, per-placement capsule radius/top stay within seating band and fascia clearances, bands remain contiguous/monotonic, bowl/floor/shell envelope ordering holds, drawable budget is 25 renderables (cap 48) with 6 instanced draws (cap 6) and expected role counts (crowd 1, floor 1, structure 9, backdrop 1, fixture 4, paint 6), no nested Groups; root/client/voxel/sim manifests pin exact dependency sets with no additions; arena sources load no asset extensions via loaders/fetch. Module-size tests already enforce every non-test client and harness module <= 16 KB and pass. | `ee603226` |
| P4.T2.2 | Audited per-frame arena update/pulse/grade/render hooks: no new allocations, geometry/material/uniform replacements, or listener/timer scheduling were found; pulse decay, crowd/haze setters, glow application and grade uniform writes reuse existing objects. Added a 180-frame identity regression guard proving `group.children`, crowd time/pulse uniforms, glow material, grade pass and grade uniform refs (including tint vectors) stay stable across update/pulse/blend calls, plus a static scan forbidding per-frame resource patterns in arena modules. Haze/crowd/pulse existing allocation guards continue to pass. | `ee603226` |
| P4.T3.1 | Ran the existing `scripts/ui-regression/arena-evidence.ts` probe for desktop 1280x800, phone 393x852, desktop-reduced and phone-reduced at idle/impact beats (120 frames per beat) into gitignored `.conductor/evidence/20261221-glsl-arena-pass/phase-4/`. Compared with the baseline capture, reviewed all key screenshots for bowl coherence, floor/decals, haze, split-tone grade, crowd life, and fighter/FX readability. All four cells report WebGL available, canvas present, 0 console errors, 0 app warnings, and 0 failed requests. | `ee603226` |
| P4.T3.2 | Tuned readability after visual review: lifted seating/crowd palette stops (`stand` `0x454d5e` -> `0x6d7b96`, `standEmissive` `0x384058` -> `0x505f7c`, `crowd` `0x171b28` -> `0x7f8dab`) and softened grade vignette (`0.36` -> `0.30`), updating pinned palette tests and comments; recaptured final phase-4 evidence. First mild lift still read near-black under the headless probe, so the final lift makes crowd capsules read as lit mid-tone silhouettes while keeping the bowl dark and fighters readable. Evidence paths, frame-time comparison table, and visual observations are recorded below; evidence is untracked/gitignored (`.conductor/`). | `ee603226` |
| P4.T4.1 | Added dated 2026-12-21 arena architecture notes to `conductor/tech-stack.md` (module seams, merged/instanced production, procedural floor/crowd/haze/grade architecture, clock/reduced-motion behavior, fallback, disposal, budgets, evidence probe) and a dated broadcast-arena visual-language section to `conductor/product-guidelines.md` (rebuilt bowl rules, cinematic split-tone guardrails, color/single-source element contract, reduced-motion rules, no new shake/flash). | `8459fd63` |
| P4.T4.2 | Reconciled touched comments and stale palette/vignette wording in `params.ts` and `grade.ts`; confirmed public exports/import paths (`buildArena`, `ArenaHandle`, `ARENA_SKY`, `ARENA_FOG_NEAR/FAR`, arena module exports) are backward compatible and unchanged in shape; no unrelated cleanup. | `ee603226` |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Targeted arena tests | `bun test apps/client/src/arena` | 0 | 100 pass, 0 fail across 13 files (23,543 assertions); new `arena-hardening.test.ts` adds 12 tests. |
| Module size + harness tests | `bun test apps/client/src/module-size.test.ts scripts/ui-regression/module-size.test.ts scripts/ui-regression/arena-evidence.test.ts` | 0 | 20 pass, 0 fail across 3 files; all non-test client/harness modules <= 16 KB raw bytes. |
| Visual evidence probe | `bun scripts/ui-regression/arena-evidence.ts --out .conductor/evidence/20261221-glsl-arena-pass/phase-4` | 0 | Captured 4 cells x idle/impact beats, 120 sampled frames per beat; all cells WebGL true, 0 console errors, 0 failed requests. |
| First full verify attempt | `bun run verify && bun run build` | 1 | `bun check --no-script` found 4 test-file type errors in the new hardening test (swap mode literal narrowing and optional tuple indexing); fixed in test only. No production code failures. |
| Full verification + build (final) | `bun run verify && bun run build` | 0 | `bun check --no-script`: 0 type errors in 2,012 files across 6 projects. `bun test --parallel --timeout 120000`: 5,780 pass / 2 skip / 0 fail across 525 files (5,782 tests, 759,307 assertions, 117.54s). `biome check`: 0 errors / 25 pre-existing unrelated warnings. Determinism gate OK for all species/props. `@apex/client` production build succeeded (499 modules, built in 687ms; chunk-size warning only). |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-9 | Visual review shows a clean procedural broadcast bowl with ranch warmth, coherent floor/decals, venue haze, cinematic split-tone grade, living crowd, readable fighter/elemental-FX silhouettes and decals, distinguishable canonical element hues, and no changes to single-sourced element hue/glyph contract. | Final phase-4 screenshots (desktop/phone idle + impact and reduced cells) show a coherent slate court with cream markings/trim, warm gold fascia/fixture accents, readable lit blue-slate crowd capsules against the dark bowl, subtle haze/light cones, and clear brown/green fighter separation; tuned palette/vignette recorded above. `apps/client/src/ui/element.ts` untouched; no HUD/DOM/camera framing/gameplay/combat FX changes. Evidence JSON reports WebGL available/canvas present and 0 console errors/failed requests for all cells. | pass |
| AC-10 | Unit tests confirm shared-clock arena time freezes identically under reduced motion, hidden-tab pause/resume has no snap, pulses are suppressed under reduced motion, swap remains instant under reduced motion, and no new camera shake/flash is added. | `arena-hardening.test.ts` covers reduced-motion toggle mid-pulse (crowd/haze time frozen, pulse/flaring zeroed, static haze blend retained, resumption advances from same time), hidden-tab `dt=0` hold + continuous decay equivalence, `0.1s` frame-step clamp, rapid/overlapping big-hit/KO caps, reduced instant swap cuts, and static scan for no arena timers/listeners. Existing staging/pulse/grade/timing tests pass in full suite; `app/arena.ts`/`staging.ts`/camera shake paths unchanged and existing reduced-motion gating tests pass. | pass |
| AC-11 | `buildArena` contract, `group.name === "arena"`, `setBlend` clamping/fog/light behavior, and disposal are preserved; repeated create/dispose leaves no arena children/resources/listeners; composer fallback, interrupted swaps, and existing arena/swap/app/staging tests pass. | `arena.ts` keeps `ArenaHandle` shape, hidden initial group, blend clamping/fog/light crossfade, and adds a disposal guard + child clear + shadow cleanup. `arena-build.test.ts`, `arena-grade.test.ts` (composer null/failure fallback), `arena-hardening.test.ts` (dispose exact-once, cycle uniqueness, interrupted/repeated swaps, no rAF/listener leftovers), and full 5,780-test suite pass. | pass |
| AC-12 | `bun run verify && bun run build` passes; all non-test client and harness modules <= 16 KB; manifests add no dependencies/assets; structural budget and no-per-frame-allocation checks pass; before/after desktop+phone frame-time summaries are recorded without a CI threshold. | Final verify/build exit 0; module-size tests pass (largest arena/harness modules: `arena/haze.ts` 13,209 B, `arena-evidence.ts` 12,757 B, `arena.ts` 8,462 B, `arena/crowd.ts` 8,644 B; all <= 16,384 B). Manifest pin tests pass; asset/loader scan passes; structural budget/nested-group tests and 180-frame identity/allocation guards pass; frame-time table below compares baseline vs phase-4 with no hard threshold. | pass |
| AC-13 | Dedicated `arena-evidence.ts` probe reproduces desktop/phone/reduced fixed views and idle/big-hit frame-time/console summaries under gitignored evidence; verification markdown summarizes results/paths; `tech-stack.md` and `product-guidelines.md` contain dated arena notes; no evidence screenshots are tracked. | `arena-evidence.ts` ran with `--out` to `.conductor/evidence/20261221-glsl-arena-pass/phase-4/` (schema `arena-evidence/v1`, 4 cells, 8 screenshots + JSON). `git check-ignore -v` resolves `.gitignore:3:.conductor/`; `git status` shows no evidence files. Dated notes added to `conductor/tech-stack.md` and `conductor/product-guidelines.md` (`8459fd63`). | pass |

## Evidence Paths

All generated evidence is under gitignored `.conductor/evidence/20261221-glsl-arena-pass/` (verified untracked via `.gitignore:3:.conductor/`):

Baseline (before):
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-evidence.json`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-desktop-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-desktop-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-desktop-reduced-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-desktop-reduced-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-phone-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-phone-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-phone-reduced-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/baseline/arena-phone-reduced-impact.png`

After final (Phase 4):
- `.conductor/evidence/20261221-glsl-arena-pass/phase-4/arena-evidence.json`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-4/arena-desktop-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-4/arena-desktop-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-4/arena-desktop-reduced-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-4/arena-desktop-reduced-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-4/arena-phone-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-4/arena-phone-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-4/arena-phone-reduced-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-4/arena-phone-reduced-impact.png`

### Frame-Time Comparison (schema `arena-evidence/v1`, 120 frames per beat)

| Cell | Beat | Baseline mean / p95 (ms) | Phase 4 mean / p95 (ms) | Delta mean | WebGL / console errors / failed requests (Phase 4) |
| --- | --- | --- | --- | --- | --- |
| desktop (1280x800) | idle | 177.35 / 200.00 | 189.30 / 216.70 | +11.95 ms (+6.7%) | true / 0 / 0 |
| desktop (1280x800) | impact | 169.02 / 183.40 | 180.69 / 200.10 | +11.67 ms (+6.9%) | true / 0 / 0 |
| phone (393x852) | idle | 59.44 / 66.80 | 74.16 / 83.40 | +14.72 ms (+24.8%) | true / 0 / 0 |
| phone (393x852) | impact | 63.61 / 66.80 | 80.00 / 83.40 | +16.39 ms (+25.8%) | true / 0 / 0 |
| desktop-reduced (1280x800) | idle | 133.05 / 150.00 | 217.49 / 233.40 | +84.44 ms (+63.5%) | true / 0 / 0 |
| desktop-reduced (1280x800) | impact | 122.50 / 133.40 | 216.80 / 233.40 | +94.31 ms (+77.0%) | true / 0 / 0 |
| phone-reduced (393x852) | idle | 54.58 / 66.70 | 80.97 / 83.40 | +26.39 ms (+48.4%) | true / 0 / 0 |
| phone-reduced (393x852) | impact | 51.94 / 66.70 | 79.72 / 83.40 | +27.78 ms (+53.5%) | true / 0 / 0 |

Headless probe renderer is SwiftShader software WebGL; absolute frame times vary between runs and no hard CI threshold is applied. Baseline predates the rebuilt bowl/crowd/haze/grade layers, so the after capture includes the full procedural venue; all cells remain console-clean and request-clean. Desktop console recorded 4 non-error browser messages in both baseline and after (0 errors, 0 app warnings); the other cells recorded 0 messages.

### Visual Observations

- Desktop idle: coherent enclosed bowl with dark slate stands, lit blue-slate crowd capsules reading as seated rows, warm gold fascia/trim and overhead fixture banks, subtle cool haze shell/cone and motes, crisp court panels/seams and cream boundary/center markings, subtle teal/amber split-tone, and clear brown/green fighter separation on the neutral floor. The tuned crowd/stand lift removed the near-black repeated-oval look seen in the earlier capture while keeping the venue dark and the fighters dominant.
- Phone idle: tight crop still shows both fighters distinctly (tan/brown vs green), readable floor paint/center emblem, lit seating rows, and visible cool haze bands/cone without masking silhouettes; HUD cards and feed remain unobscured.
- Desktop/phone impact: post-KO overlay title dims the arena by design; the bowl, floor markings, fighters and HUD remain recognizable beneath it, with 0 console errors. Reduced-motion idle/impact frames show the same static bowl/haze/grade without ambient motion or pulse flaring.
- Compared with baseline: the old washed-out, muddy bowl with hard cone-like geometry is replaced by a legible procedural stadium; no decals, fighters, or HUD are obscured by haze/grade.

## Deviations

- No files outside the Phase 4 Touches were modified. The new test file `apps/client/src/arena/arena-hardening.test.ts` matches the allowed `apps/client/src/**/*arena*.test.ts` pattern. `scripts/ui-regression/arena-evidence.ts` and its test already met the probe requirements and were run unchanged. Evidence lives only under gitignored `.conductor/evidence/20261221-glsl-arena-pass/phase-4/` and is not committed.
- Changes were grouped into two task-level commits (`ee603226` hardening/tuning/tests, `8459fd63` documentation); this verification report is committed separately, matching the Phase 3 convention.

## Notes

- P4.T1.1 fix: `arena.dispose()` previously re-traversed and re-disposed non-haze meshes/materials on repeated calls and left disposed children attached to the group; it now returns immediately on repeat, disposes haze before the Mesh traversal, disposes the directional light shadow, and calls `group.clear()` before `scene.remove(group)`. The facade's public API and `group.name === "arena"` contract are unchanged.
- P4.T2.2 audit: arena update/pulse/grade/glow hooks perform no per-frame allocations or resource creation; the only per-frame work is uniform/scalar writes and cached material iteration. The new regression guard exercises 180 frames with pulses and blend changes while asserting identity stability of children, uniforms, glow material and grade pass.
- Module sizes (raw bytes, non-test): `arena/haze.ts` 13,209; `scripts/ui-regression/arena-evidence.ts` 12,757; `arena/crowd.ts` 8,644; `arena.ts` 8,462; `arena/shell.ts` 7,402; `arena/grade.ts` 7,207; `arena/paint.ts` 6,302; `arena/pulse.ts` 4,615; `arena/params.ts` 4,608; `arena/floor.ts` 4,531; `arena/bowl.ts` 4,423. All are <= 16,384 B and both module-size tests pass.
- Tuning details: `ARENA_PALETTE.stand` `0x454d5e` -> `0x6d7b96`, `ARENA_PALETTE.standEmissive` `0x384058` -> `0x505f7c`, `ARENA_PALETTE.crowd` `0x171b28` -> `0x7f8dab`; `ARENA_GRADE.vignette` `0.36` -> `0.30`; pinned assertions and stale comments in `arena-params.test.ts`, `params.ts`, `grade.ts` updated. No element hues/glyphs, HUD/DOM, camera framing, gameplay, combat FX, dependencies, lockfile, textures, assets, or branding were changed.
- Full verification ran after the final code/tuning/docs edits; the verification report itself is committed separately afterward. `git status` before report creation showed only the new report pending.

## Primary verification

- **Date:** 2026-12-21
- **Branch:** `t3/implement-glsl-arena-pass`
- **Phase base:** `84eebd69`
- **Verified phase head:** `8459fd63` (reported phase commits `ee603226`, `8459fd63`, plus the verification-report commit)
- **Exact command:** `bun run verify && bun run build` - exit 0.
  - `bun check --no-script`: 0 type errors in 2,012 files across 6 projects (808.52 ms).
  - `bun test --parallel --timeout 120000`: 5,780 pass / 2 skip / 0 fail across 525 files (5,782 tests, 759,307 assertions, 117.54 s).
  - `biome check`: 0 errors / 25 pre-existing unrelated warnings.
  - `bun run gate:determinism`: OK for all 63 species/prop checks.
  - `@apex/client` build: 499 modules transformed, built in 687 ms, exit 0 (chunk-size warning only).
- **Targeted verification:** `bun test apps/client/src/arena` -> 100 pass / 0 fail across 13 files (23,543 assertions). Module-size + harness tests -> 20 pass / 0 fail across 3 files.
- **Evidence verified:** `.conductor/evidence/20261221-glsl-arena-pass/phase-4/arena-evidence.json` (schema `arena-evidence/v1`, 120 frames per beat) has all four cells with WebGL/canvas present, 0 console errors, 0 app warnings, 0 failed requests; `git check-ignore -v` confirms `.conductor/` ignore.
- **Verdict:** Phase 4 accepted as verified; no blockers or unaccepted deviations.

### Primary acceptance run

- **Date:** 2026-12-21
- **Verified HEAD:** `07dfe9ed` (clean tree; base `84eebd69`)
- **Exact command:** `bun run verify && bun run build` - exit 0.
  - `bun check --no-script`: 0 type errors in 2,012 files across 6 projects (682.10 ms).
  - `bun test --parallel --timeout 120000`: 5,780 pass / 2 skip / 0 fail across 525 files (5,782 tests, 759,307 assertions, 83.13 s).
  - `biome check`: 0 errors / 25 pre-existing unrelated warnings.
  - `bun run gate:determinism`: OK for all 63 species/prop checks.
  - `@apex/client` build: 499 modules transformed, built in 465 ms, exit 0 (chunk-size warning only).
- **Guard note:** `phase_guard.py` reported `can_squash: true`, clean tree, no outside-touches or secret violations, but its generic state-file rule flagged `conductor/product-guidelines.md` and `conductor/tech-stack.md` as forbidden state files. Both files are explicitly listed in Phase 4 Touches and required by P4.T4.1 for the approved documentation sync, so this is a guard false positive and the changes are accepted.
- **Verdict:** Phase 4 independently accepted as verified.
