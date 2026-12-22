# Phase 4 - Integration Audit, After Evidence, and Docs Sync

- **Track**: `20261222-glsl-evolution-shimmer`
- **Phase**: 4
- **Date**: 2026-12-22
- **Branch**: `t3/glsl-evolution-shimmer`
- **Base commit**: `9317625d4d793f2e707fb2729870ed7c454eb16e`
- **Head commits**: `250be135` (lifecycle fixes + regression tests), `9336853b` (docs sync)
- **Result**: PASS

## Summary

Phase 4 audited the delivered creature FX seam across materials, rigs, uniforms,
and failure/teardown paths; fixed two lifecycle gaps; verified the 16 KB and
no-new-dependency constraints; captured after-fix desktop/phone and reduced-motion
evidence for gilded and non-gilded creatures; and synced the technology and
product guidelines. Full verification passed and the production client build
succeeded.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Focused tests | `bun test apps/client/src/creature-fx/material.test.ts apps/client/src/scene/frame.test.ts apps/client/src/ranch/frame.test.ts apps/client/src/ranch/creature-fx.test.ts` | 0 | 38 pass, 0 fail (1,495 expects) |
| Build | `bun run build` | 0 | `@apex/client` Vite production build, 505 modules, 579 ms |
| After evidence (gilded) | `bun scripts/ui-regression/creature-fx-evidence.ts --out .conductor/evidence/20261222-glsl-evolution-shimmer/after` | 0 | 4 cells x 6 beats, 24 PNGs + JSON, 0 console errors, 0 failed requests |
| After evidence (non-gilded) | `bun scripts/ui-regression/creature-fx-nongilded-evidence.ts --out .conductor/evidence/20261222-glsl-evolution-shimmer/after-non-gilded` | 0 | 4 cells x 6 beats, 24 PNGs + JSON, 0 console errors, 0 failed requests |
| Full verification | `bunx biome check` (0 errors, 25 pre-existing warnings), then `bun run verify && bun run build` | 0 | Types clean (2,077 files, 6 projects); 5,855 pass, 2 skip, 0 fail (5,857 tests, 534 files, 762,506 expects); Biome no errors; voxel determinism gate byte-identical (63 GLB pairs + 5 props); Vite build exits 0 |
| Module-size audit | Client and UI-regression non-test TS raw-byte scan | 0 | Largest UI-regression module `fx-evidence.ts` 16,379 B; `creature-fx-evidence.ts` 14,703 B; all <= 16,384 B; `module-size.test.ts` suites pass |

## Acceptance Criteria / Requirements Coverage

| ID | Coverage | Status | Evidence |
| --- | --- | --- | --- |
| FR-1 | Growth dissolve-out/reconstruct-in through glow/swap, send-off unchanged | Covered (Phases 1-3, re-verified Phase 4) | `ranch/evolution-fx.test.ts`, `scene-logic/evolution.test.ts`, `ranch/frame.test.ts` (baby-to-juvenile, juvenile-to-champion, send-off, repeated ceremony) |
| FR-2 | Async swap envelope, failed/superseded/cancelled restore, no stranded `onDone` | Covered (Phases 1-3, re-verified Phase 4) | `ranch/evolution-fx.test.ts`, `ranch/frame.test.ts` (failed rebuild, superseded rebuild, `clearEvolution`, day straddle) |
| FR-3 | `gilded`-only rarity-to-look map; non-gilded/unmapped unchanged | Covered | `creature-fx/looks` tests, `material.test.ts`, after-non-gilded evidence |
| FR-4 | Ranch and both arena sides gilded; stable/gallery/preview static | Covered | `ranch/creature-fx.test.ts`, `roster-fx.test.ts` |
| FR-5 | Existing Lambert injection only, preserves vertex color/branch tint/hit-flash/shadow/fog; no overlays/textures/assets | Covered | `material.test.ts`, `roster-fx.test.ts`, static material scan |
| FR-6 | Shared atmosphere clock, hidden-tab pause, clamped dt, reduced-motion freeze/instant swap/static sheen/no new shake or flash | Covered | `clock.test.ts`, `scene/frame.test.ts` (including dispose reset), `ranch/frame.test.ts`, after reduced-motion cells |
| FR-7 | Deterministic helpers, lifecycle cleanup for rebuild/arena clear/settle/cancel/scene teardown/repeated runs; no per-frame allocations or unbounded growth | Covered | Audit below; `material.test.ts` version-invalidation regression; `scene/frame.test.ts` dispose reset; existing lifecycle suites |
| FR-8 | Dedicated deterministic evidence probe and docs sync | Covered | `creature-fx-evidence.ts` / `creature-fx-nongilded-evidence.ts`, `after/` + `after-non-gilded/`, `tech-stack.md`, `product-guidelines.md` |
| NFR-1 | Bounded GPU/draws, reuse materials/meshes, program cache, no per-frame alloc/scene-graph searches, no new deps/textures/assets; frame timings diagnostic only | Covered | Material/program-key audit, source scan for textures/loaders/fetch, module sizes, after evidence JSON |
| NFR-2 | Silhouettes, vertex colors, branch tint, hit-flash restore, shadows/fog, subtle gilded shimmer | Covered | `material.test.ts`, `roster-fx.test.ts`, screenshots in `after/` |
| NFR-3 | Reduced-motion/hidden-tab contract; static sheen; no new shake/flash | Covered | `clock.test.ts`, `scene/frame.test.ts`, `ranch/frame.test.ts`, reduced-motion evidence cells |
| NFR-4 | Deterministic pure helpers, no wall-clock/`Math.random()` in shader progress | Covered | `glsl.test.ts` deterministic header/source scan and CPU mirror values |
| NFR-5 | <= 16 KB raw bytes for non-test client/UI-regression modules; deterministic credential-free probe with gitignored output | Covered | Raw-byte scan and `scripts/ui-regression/module-size.test.ts`; probes run with no credentials |
| NFR-6 | Failure/resource safety for failed/superseded rebuilds, day straddles, `clearEvolution`, arena clear, teardown | Covered | Audit below; lifecycle suites; teardown fixes committed in `250be135` |
| AC-5 | Material tests preserve vertex colors, branch tint, hit-flash restore, shadows, fog; no extra meshes/textures/assets | Covered | `material.test.ts`, `roster-fx.test.ts` |
| AC-6 | Clock/reduced-motion tests: pause/freeze, dt clamp, instant swap, static sheen, no new shake/flash | Covered | `clock.test.ts`, `scene/frame.test.ts`, `ranch/evolution-fx.test.ts`, `ranch/frame.test.ts` |
| AC-7 | Lifecycle/determinism tests: rig replacement, arena clear, settle/cancel, scene teardown, repeated runs, no per-frame allocation, test doubles | Covered | Existing lifecycle suites plus new attach/dispose version bump and scene-frame dispose clock reset regressions |
| AC-8 | Before/after evidence, docs sync, `bun run verify && bun run build`, module-size checks | Covered | `.conductor/evidence/20261222-glsl-evolution-shimmer/{baseline,after,after-non-gilded}`, docs commits, verify/build table above |

## Audit Findings and Fixes

1. **Disposed material program cache could retain injected shader** (`apps/client/src/creature-fx/material.ts`):
   `createDissolveHandle().dispose()` restored `onBeforeCompile` and
   `customProgramCacheKey` and cleared the marker, but did not bump the
   material version. A material surviving handle disposal could keep using the
   cached injected program. Fixed by setting `material.needsUpdate = true` on
   injection and on disposal (in Three.js this bumps `version` without firing
   a `dispose` event). Regression test asserts version increments on attach and
   dispose, no dispose event is fired by the invalidation, hook/key/marker are
   restored, re-attach works, and disposal stays idempotent.
2. **Scene frame teardown did not reset shared creature FX uniforms**
   (`apps/client/src/scene/frame.ts`): `dispose()` paused rendering but left the
   shared clock/reduced uniforms at their last values. Fixed by calling
   `resetCreatureFxClock()` in `dispose()`. Regression test drives the clock,
   enters reduced motion, disposes, and asserts both uniforms return to 0 and
   no RAF remains scheduled.
3. **No other audit gaps found**:
   - Program keys are distinct from stock Lambert and from each other
     (`creature-fx-lambert-v1-gilded`, `creature-fx-dissolve-lambert-v1`);
     non-gilded uses dissolve-only without shimmer; unknown/malformed DNA keeps
     stock.
   - Shared time/reduced uniforms are fed from the existing atmosphere clock in
     `scene/frame.ts`; lightweight hosts without atmosphere leave them inert;
     hidden-tab resume steps with `dt=0`; reduced motion freezes time and sets
     `reduced=1`.
   - Per-frame path updates existing uniform numbers and cached handles only; no
     new per-frame allocations, traversals, or scene-graph searches were added.
     Rig parts are cached once at build; `material` traverses only during
     attach/dispose.
   - Arena clear/teardown and `buildSpotPair` superseded paths dispose handles,
     materials, and groups; both arena sides gild independently with isolated
     rig handles; branch tint and hit-flash restore the tinted base with
     shimmer still injected; `settlePalettes` restores base colors.
   - Repeated growth cycles reset cleanly (envelope and ranch frame tests cover
     both growth transitions and repeated ceremony); failed/superseded rebuilds,
     `clearEvolution`, and day straddles restore the visible rig and settle
     `onDone`; graduation send-off stays inert.
   - No new runtime dependencies, textures, bitmap assets, loaders, or fetches
     in `creature-fx`; all non-test client and UI-regression modules stay under
     16,384 raw bytes (`creature-fx-evidence.ts` 14,703 B).

## Before / After Evidence Comparison

Evidence is gitignored under
`.conductor/evidence/20261222-glsl-evolution-shimmer/`. Baseline (`baseline/`)
was captured before any creature FX implementation; `after/` (gilded) and
`after-non-gilded/` were captured after the Phase 4 fixes. Each directory has
`creature-fx-evidence.json` (`creature-fx-evidence/v1`) and 24 PNGs covering
4 viewports (`desktop` 1280x800, `phone` 393x852 touch, `desktop-reduced`,
`phone-reduced`) x 6 beats (`ranch-idle`, `evolution-glow`, `evolution-peak`,
`evolution-swap`, `evolution-settled`, `arena-idle`). Baseline and earlier
phase directories were not modified.

Frame times below are software Playwright SwiftShader diagnostics only (means
in ms; no hard CI threshold). The fixture is the same deterministic seed-5
gilded creature in both gilded runs (and non-gilded fixture for the non-gilded
run); evolution frame counts vary with ceremony timing.

### Gilded (`baseline/` -> `after/`)

| Viewport | Beat | Baseline n / mean / p95 | After n / mean / p95 |
| --- | --- | --- | --- |
| desktop | ranch-idle | 120 / 111.9 / 116.7 | 120 / 147.2 / 150.1 |
| desktop | evolution | 72 / 112.7 / 116.8 | 107 / 148.9 / 166.7 |
| desktop | arena-idle | 120 / 149.4 / 166.7 | 120 / 209.0 / 233.4 |
| phone | ranch-idle | 120 / 61.0 / 66.7 | 120 / 61.1 / 66.8 |
| phone | evolution | 88 / 62.7 / 66.8 | 102 / 66.3 / 66.8 |
| phone | arena-idle | 120 / 60.6 / 66.7 | 120 / 65.0 / 83.3 |
| desktop-reduced | ranch-idle | 120 / 109.9 / 116.7 | 120 / 144.9 / 150.1 |
| desktop-reduced | evolution | 74 / 111.9 / 116.7 | 115 / 147.0 / 150.1 |
| desktop-reduced | arena-idle | 120 / 143.6 / 150.1 | 120 / 196.2 / 200.1 |
| phone-reduced | ranch-idle | 120 / 62.6 / 66.7 | 120 / 61.8 / 66.7 |
| phone-reduced | evolution | 89 / 63.5 / 66.8 | 153 / 65.6 / 66.8 |
| phone-reduced | arena-idle | 120 / 67.1 / 83.4 | 120 / 67.5 / 66.7 |

### Non-gilded (`baseline/` -> `after-non-gilded/`)

| Viewport | Beat | Baseline n / mean / p95 | After n / mean / p95 |
| --- | --- | --- | --- |
| desktop | ranch-idle | 120 / 111.9 / 116.7 | 120 / 146.9 / 150.1 |
| desktop | evolution | 72 / 112.7 / 116.8 | 113 / 149.1 / 166.7 |
| desktop | arena-idle | 120 / 149.4 / 166.7 | 120 / 174.3 / 216.7 |
| phone | ranch-idle | 120 / 61.0 / 66.7 | 120 / 63.9 / 66.7 |
| phone | evolution | 88 / 62.7 / 66.8 | 89 / 65.7 / 66.8 |
| phone | arena-idle | 120 / 60.6 / 66.7 | 120 / 61.7 / 83.3 |
| desktop-reduced | ranch-idle | 120 / 109.9 / 116.7 | 120 / 126.4 / 150.0 |
| desktop-reduced | evolution | 74 / 111.9 / 116.7 | 72 / 127.3 / 133.4 |
| desktop-reduced | arena-idle | 120 / 143.6 / 150.1 | 120 / 190.4 / 216.7 |
| phone-reduced | ranch-idle | 120 / 62.6 / 66.7 | 120 / 62.1 / 66.7 |
| phone-reduced | evolution | 89 / 63.5 / 66.8 | 200 / 63.1 / 66.7 |
| phone-reduced | arena-idle | 120 / 67.1 / 83.4 | 120 / 75.0 / 83.4 |

Both after runs report WebGL available and canvas present in all four cells,
0 console errors, and 0 failed requests. SwiftShader timings fluctuate run to
run (and Phase 3 gilded capture differed in absolute values), so no timing
tuning was applied and no CI frame threshold was introduced; the tuning
outcome is "no visual/timing tuning required, lifecycle correctness fixes only".

## Deviations

- Added one regression test to `apps/client/src/scene/frame.test.ts` (not
  listed in Touches) to cover the new `resetCreatureFxClock()` call in
  `apps/client/src/scene/frame.ts` `dispose()`. Minimal test-only addition.
- Evidence artifacts were written only under the permitted gitignored
  `.conductor/evidence/20261222-glsl-evolution-shimmer/` (`after/`,
  `after-non-gilded/`); baseline and earlier phase evidence were untouched.
- No other out-of-scope file changes; plan/spec/metadata/tracks/index/review/pr
  were not edited. Phase 3 accepted deviations remain as baseline.

## Notes

- Initial full verify caught only a Biome formatting error on the new
  `scene/frame.ts` import; fixed formatting and reran `bun run verify && bun run build`
  green (0 errors; 25 pre-existing warnings unchanged).
- `bun run build` emits the existing >500 kB chunk-size warning; build exits 0.
- Evidence directories are gitignored by design; JSON files and PNGs are local
  artifacts, while this report records their paths and summaries.
- No new dependencies, textures, assets, timers, listeners, or per-frame
  allocations were introduced by Phase 4 changes.

## Primary verification

- **Date:** 2026-12-22
- **Branch:** `t3/glsl-evolution-shimmer`
- **Phase base:** `9317625d4d793f2e707fb2729870ed7c454eb16e`
- **Verified phase head:** `c479a6028d895c2686747b45aa1abdbe1b8b5b19`
- **Exact command:** `bun run verify && bun run build` - exit 0.
  - Type check: 2,077 files across 6 projects, 0 errors.
  - Tests: 5,855 pass / 2 skip / 0 fail across 534 files (5,857 tests, 762,506 expects).
  - Biome check: 0 errors / 25 pre-existing warnings.
  - Determinism gate: OK for all 63 species/probe pairs and 5 props.
  - Client build: 505 modules transformed, exit 0 (existing chunk-size warning only).
- **Evidence verified:** `.conductor/evidence/20261222-glsl-evolution-shimmer/after/` and `after-non-gilded/` each contain `creature-fx-evidence.json` plus 24 PNGs (4 viewports x 6 beats); baseline and earlier phase artifacts untouched. All cells report WebGL present, 0 console errors, 0 failed requests.
- **Review changes:** `material.needsUpdate = true` on inject/dispose and `resetCreatureFxClock()` on scene frame dispose are small, correct lifecycle fixes with regression tests. Docs changes are factual, dated, and match existing style.
- **Guard note:** `phase_guard.py` reported `can_squash: true`, clean tree, no secret violations, and one outside-touches test file (`apps/client/src/scene/frame.test.ts`, documented deviation). Its generic state-file rule flagged `conductor/product-guidelines.md` and `conductor/tech-stack.md`; both are explicitly listed in the approved Phase 4 Touches and required by P4.T3.1, matching the prior track precedent, so this is a guard false positive and the documented sync is accepted.
- **Verdict:** Phase 4 accepted as verified; implementation squashed and ready for integrated verification.
