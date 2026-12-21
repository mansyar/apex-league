# Phase 3 Verification — Impact rings, charge orb, and procedural floor decals

- Track: `20261221-glsl-elemental-fx` — Add a GLSL elemental FX layer with Fresnel cores, flowing trails, impact rings, and procedural floor decals
- Phase: 3 — Impact rings, charge orb, and procedural floor decals
- Date: 2026-12-21
- Branch: `t3/glsl-elemental-fx`
- Base commit: `733ea94a2a3405d22d15e64f66d15e9bb223357c`
- Head commit (at verification): `def46209`
- Result: **verified**

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Combined verification | `bun run verify && bun run build` | 0 | Typecheck, full tests, lint, determinism gate, and client build all green. |
| Typecheck | `bun run check` (via verify) | 0 | No type errors in 1,978 files across 6 projects. |
| Unit tests | `bun test --parallel --timeout 120000` (via verify) | 0 | 5649 pass, 2 skip, 0 fail; 5651 tests across 510 files. |
| Lint / format | `biome check` (via verify) | 0 | 0 errors; 25 pre-existing warnings outside touched files. |
| Determinism gate | `bun run gate:determinism` (via verify) | 0 | All species/prop digests byte-identical. |
| Client build | `bun run build` (via verify) | 0 | Vite production build, 490 modules transformed; pre-existing >500 kB chunk warning only. |

## Acceptance criteria (Phase 3 scope)

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-3 / FR-3, FR-6, FR-7 | Authored impact rings render via procedural GLSL ring materials honoring ring style, element/tint, lifetime, grounded placement, and `BURST_MAX`, with reduced-motion suppression intact and shader time freezing under hit-stop/pause/reduced motion. | `apps/client/src/fx/bursts.ts` (ring material from `FxMaterialCache` kind `ring`, `uProgress` driven by burst lifetime, `PlaneGeometry` ring honoring `grounded`/`tint`/`style.ring`, FIFO eviction before acquire, cached release on evict/dispose, `ShaderClock` advance/freeze); `apps/client/src/fx/glsl/material-factory.ts` (ring kind `DoubleSide`); `apps/client/src/fx/bursts.test.ts` (ring material mode/pattern, fallback + `EARTH_DUST_TINT`, grounded/life/progress, hit-stop/pause/reduced freeze, cap eviction + unique live seeds, disposal); `apps/client/src/move-fx/moves/fallback.test.ts` (grounded/lifted placement parity). | verified |
| AC-4 / FR-4, FR-6 | Decals use procedural shader patterns with deterministic seed variation and preserve `DECAL_MAX=6`, `DECAL_LIFE_MS=1800`, stacking, pop and fade, reduced skip, and disposal. | `apps/client/src/fx/decal.ts` (`FxMaterialCache` kind `decal`, six element patterns + neutral fallback via shared element grammar, `decalRing` → `uRing`, deterministic `spawnSeq` seed cycling, `uProgress`/`uIntensity` pop+fade, floor stacking, FIFO eviction, reduced skip, cached release and clock); `apps/client/src/fx/decal.test.ts` (constants, all six elements + fallback patterns, ring vs disc flag, deterministic seeds, pop/fade/placement/lifetime, stacking + cap eviction, reduced skip, hit-stop/pause/reduced freeze, disposal cycles). | verified |
| AC-5 / FR-5, FR-6 | The charge orb uses a cached Fresnel shader, follows its set/clear/caster-follow lifecycle, skips under reduced motion, and disposes cleanly. | `apps/client/src/fx/charge.ts` (cached `orb` shader material with `fxFresnel`, `ShaderClock` advanced on `EffectLoop` step, caster-follow position and scale updates, element-swap material release, reduced skip, clear disposes geometry + releases material); `apps/client/src/staging-fx.ts` (passes shared `loop` to charge orb); `apps/client/src/fx/charge.test.ts` (fresnel/material mode, neutral fallback, caster follow + scale, element swap, clock advance, hit-stop/pause/reduced freeze, reduced skip, idempotent disposal). | verified |
| AC-6 / FR-6, FR-9 | All six canonical elements map to distinct shader modes; unknown/neutral uses fallback hue/mode; colors derive from existing element/tint derivation; no new dependencies, textures, or assets; cached finite material variants with explicit disposal ownership and no per-frame allocations. | `apps/client/src/fx/glsl/element-modes.ts` / `shaders.ts` / `material-factory.ts` reused without duplication; `bursts.ts`, `decal.ts`, `charge.ts` use `FxMaterialCache` + `ShaderClock` + `setFxMaterialTime`; per-frame loops mutate pre-acquired uniforms only; no textures/samplers/assets added; `apps/client/src/fx/bursts.test.ts`, `decal.test.ts`, `charge.test.ts` assert mode patterns, fallback, and tint derivation; `apps/client/src/fx/glsl/material-factory.test.ts` cache ownership tests pass. | verified |
| AC-7 / FR-7, NFR-2, NFR-4, NFR-5 | Fake-clock tests show shader time advancing, freezing under hit-stop and hidden-tab pause, resuming without snap, and freezing under reduced motion; repeated spawn and clear cycles leave no leaked children or material growth. | Freeze/resume tests in `apps/client/src/fx/bursts.test.ts`, `apps/client/src/fx/charge.test.ts`, `apps/client/src/fx/decal.test.ts`; `apps/client/src/staging-fx.test.ts` Phase 3 combined ring/orb/decal dispose lifecycle test (arena children 0, all shader materials disposed once, pending RAF cleared); `apps/client/src/fx/glsl/clock.test.ts` unchanged and passing. | verified |

## Evidence paths

- Ring/burst source: `apps/client/src/fx/bursts.ts`
- Charge orb source: `apps/client/src/fx/charge.ts`
- Decal source: `apps/client/src/fx/decal.ts`
- Shared GLSL factory update: `apps/client/src/fx/glsl/material-factory.ts`
- Staging wiring: `apps/client/src/staging-fx.ts`
- Tests: `apps/client/src/fx/bursts.test.ts`, `apps/client/src/fx/charge.test.ts`, `apps/client/src/fx/decal.test.ts`, `apps/client/src/staging-fx.test.ts`, `apps/client/src/move-fx/moves/fallback.test.ts`
- Phase report: `conductor/tracks/20261221-glsl-elemental-fx/verification/phase-3.md`

## Deviations

- None. All code and test changes are inside Touches; the only additional write is this required evidence file.
- `apps/client/src/fx/glsl/material-factory.ts` (inside `glsl/**`) was adjusted so `ring` kind planes render `DoubleSide`, matching decal behavior for horizontal impact rings.

## Notes

- Code commit: `def46209` (`feat(fx): add shader impact rings, charge orb, and procedural decals`). This report is committed separately after verification.
- `BattleEffects` public interface is unchanged; existing mock battle-effect doubles continue to typecheck and pass without modification.
- Burst ring presentation is added on authored `style.ring === true` bursts alongside the existing flash/fragments; FIFO eviction runs before allocating the new burst so evicted ring materials are released cleanly. Live ring variants use a deterministic `ringSeq` modulo `FX_SEED_VARIANTS=8` (`BURST_MAX=8`) so each live burst owns a unique `uProgress`-bearing material variant without per-spawn compilation.
- Decals use a single procedural `PlaneGeometry` with the shader `uRing` flag replacing the old ring/circle geometry split; per-spawn seeds cycle deterministically across the finite 8 variants (active cap 6 guarantees unique live materials for per-decal `uProgress`/`uIntensity` updates).
- The charge orb now advances its Fresnel shader time on the shared `EffectLoop` and freezes under hit-stop (dt=0), hidden-tab pause, and reduced motion; `clear()` disposes geometry and releases the cached material.
- Raw sizes of touched non-test modules: `bursts.ts` 8596 B, `charge.ts` 2997 B, `decal.ts` 3971 B, `material-factory.ts` 5316 B, `staging-fx.ts` 4984 B — all under the 16 KB cap.
- Biome reported 25 pre-existing warnings in untouched files; no new lint or format findings. Client build emitted the pre-existing chunk-size warning only.
- Phase 4 owns the post-change desktop/phone visual and frame-time evidence capture per plan.

## Primary verification

- Independently run by the implementing orchestrator on the integrated Phase 3 tree after the delegate reported completion.
- Command: `bun run verify && bun run build` — exit 0.
- Results: typecheck clean (1,978 files / 6 projects); tests 5649 pass, 2 skip, 0 fail across 510 files; Biome 0 errors and 25 pre-existing warnings; determinism gate OK for all 18 species and 5 props; Vite client build 490 modules with only the pre-existing chunk-size warning.
- Scope: changed files are confined to Phase 3 Touches plus the required `verification/phase-3.md` evidence file.
