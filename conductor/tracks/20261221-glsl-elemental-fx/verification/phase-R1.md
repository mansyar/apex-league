# Phase R1 Verification — Review Fixes (round 1)

- **Track:** `20261221-glsl-elemental-fx`
- **Branch:** `t3/glsl-elemental-fx`
- **Phase base:** `f5580501c268f5576cc90fb69209e139a1c4809c`
- **Scope:** F1, F2, F3, F4, F5, F6, F7 from `conductor/tracks/20261221-glsl-elemental-fx/review.md`

## Commands and results

| Command | Result |
|---|---|
| `bun test apps/client/src/fx apps/client/src/staging-fx.test.ts scripts/ui-regression/fx-evidence.test.ts scripts/ui-regression/module-size.test.ts apps/client/src/module-size.test.ts` | exit 0 — 164 pass, 0 fail, 1404 expect() calls across 16 files |
| `bun run verify` | exit 0 — `bun run check` no type errors in 1,979 files across 6 projects; 5,670 pass, 2 skip, 0 fail, 5672 tests across 511 files (735,689 expect() calls); `biome check` 1267 files, 0 errors (25 pre-existing warnings); determinism gate OK |
| `bun run build` | exit 0 — all workspace builds completed (`@apex/client` built in 500ms) |
| `bunx biome check` on all touched files | exit 0 — 32 files checked, no fixes applied |

## Findings resolved

| Finding | Severity | Resolution | Regression coverage |
|---|---|---|---|
| F1 | High | `KIND_BODIES.core` no longer multiplies alpha by `fxDiscMask(centered, 0.5, 0.28)`; alpha is driven by `clamp(0.45 + fresnel * 0.55, 0.0, 1.0)` from `fxFresnel`, matching orb's no-2D-UV-cutout approach. | `shaders.test.ts`: per-mode guard that core body uses `fxFresnel` and contains no `fxDiscMask`/`fxRadialMask`/`fxRingMask`. |
| F2 | High | `Burst` records `ringSeed: number \| null`; a ring acquisition picks a free slot in `0..FX_SEED_VARIANTS-1` not held by any live ring burst; eviction/disposal clears the slot; `ringSeq` removed. | `bursts.test.ts`: 8 live ring seeds stay unique; FIFO cap eviction releases without disposing; long-lived ring survives 7 short ring generations, 8th ring gets a distinct material, and both `uProgress` values advance independently. |
| F3 | Medium | `fxMaterialKey` appends the resolved neutral base color (`elementColor(spec.element)`) for neutral-mode variants, separating `element: undefined` from unknown elements such as `"shadow"` with a finite key space. | `material-factory.test.ts`: key inequality and cache acquisition of `undefined` vs `"shadow"` yielding distinct materials with correct `uColor` uniforms. |
| F4 | Medium | `FxMaterialCache.release` only decrements `refs` (never below 0; false on unknown/already-released at 0) and no longer disposes/evicts; `releaseAll()` remains full teardown. `ChargeOrb` adds `disposeAll()`; `clear()` stays per-shot; `staging-fx.ts` layer `disposeAll()` calls `charge.disposeAll()`. All four layers (`projectiles`, `bursts`, `decals`, `charge`) reviewed for one `releaseAll()` on teardown and no double-release. | `material-factory.test.ts` lifecycle tests; `projectiles.test.ts` retention + sequential reuse test; `charge.test.ts` clear vs disposeAll; `decal.test.ts` retained evicted variants; `bursts.test.ts` retained evicted variants; `staging-fx.test.ts` sequential spawn/clear reuse until `disposeAll()`. |
| F5 | Medium | `clock.ts` exports frozen `EMPTY_CLOCK_OPTIONS`, `FULL_CLOCK_OPTIONS`, `REDUCED_CLOCK_OPTIONS` and uses `EMPTY_CLOCK_OPTIONS` as the default for `shaderTimeFrozen`, `advanceShaderTime`, and `ShaderClock.advance`. Projectile, burst, charge, and decal step callbacks pass the appropriate constant instead of allocating literals per frame. | `clock.test.ts`: freeze/identity checks and behavior for defaults, empty/full/reduced constants; existing layer tests exercise step loops. |
| F6 | Low | `window.__fxRealNow` renamed to `fxRealNow` in `scripts/ui-regression/fx-evidence.ts`. | Covered by existing evidence tests loading the module. |
| F7 | Low | `captureFxCell` passes pinned seed epoch (`fxCellNow() === fxSeedDateNow(1)`) to `openCell` so frame-time cells replay the same deterministic bout. | `fx-evidence.test.ts`: behavioral test asserting frame-time seed helper equals `fxSeedDateNow(1)` and pins modulo `2^31` to 1. |

## Files changed

Source / scripts:
- `apps/client/src/fx/glsl/shaders.ts`
- `apps/client/src/fx/glsl/shaders.test.ts`
- `apps/client/src/fx/bursts.ts`
- `apps/client/src/fx/bursts.test.ts`
- `apps/client/src/fx/glsl/material-factory.ts`
- `apps/client/src/fx/glsl/material-factory.test.ts`
- `apps/client/src/fx/charge.ts`
- `apps/client/src/fx/charge.test.ts`
- `apps/client/src/fx/projectiles.ts`
- `apps/client/src/fx/projectiles.test.ts`
- `apps/client/src/fx/decal.ts`
- `apps/client/src/fx/decal.test.ts`
- `apps/client/src/fx/glsl/clock.ts`
- `apps/client/src/fx/glsl/clock.test.ts`
- `apps/client/src/staging-fx.ts`
- `apps/client/src/staging-fx.test.ts`
- `scripts/ui-regression/fx-evidence.ts`
- `scripts/ui-regression/fx-evidence.test.ts`

Evidence:
- `conductor/tracks/20261221-glsl-elemental-fx/verification/phase-R1.md`

## Module raw byte sizes

All non-test touched modules remain under the 16,384-byte cap:

| Module | Raw bytes |
|---|---:|
| `apps/client/src/fx/glsl/shaders.ts` | 4,911 |
| `apps/client/src/fx/glsl/material-factory.ts` | 5,704 |
| `apps/client/src/fx/glsl/clock.ts` | 3,320 |
| `apps/client/src/fx/bursts.ts` | 9,112 |
| `apps/client/src/fx/charge.ts` | 3,293 |
| `apps/client/src/fx/decal.ts` | 4,068 |
| `apps/client/src/fx/projectiles.ts` | 9,188 |
| `apps/client/src/staging-fx.ts` | 5,414 |
| `scripts/ui-regression/fx-evidence.ts` | 16,379 |

## Commits

- `a007bfc8` fix(fx): reuse frozen clock option constants (F5)
- `49821bd2` fix(fx): drive core alpha from Fresnel without 2D cutout (F1)
- `a249ebfd` fix(fx): reserve ring seed slots for live ring bursts (F2)
- `79ff7c3a` fix(fx): separate neutral cache keys and retain cached materials (F3, F4)
- `1ca67e4f` fix(fx): retain cached materials across shots and dispose on layer teardown (F4)
- `27e1f4d6` fix(fx-evidence): rename real-now global and pin frame-cell seed (F6, F7)

## Deviations

- F3 and F4 both modify `material-factory.ts` and `material-factory.test.ts`; those files were committed together in `79ff7c3a` because the key and lifecycle changes share the same module and test file.
- F5 clock-option call-site updates in `bursts.ts` and `charge.ts` were committed with their layer commits (`a249ebfd`, `1ca67e4f`) because those files also carry F2/F4 changes; `clock.ts`, `clock.test.ts`, `projectiles.ts`, and `decal.ts` were committed under F5 (`a007bfc8`).
- No functional deviations; no dependencies, textures, or assets added; `BattleEffects` public interface unchanged.

## Acceptance / requirements mapping

- **F1–F7 strict resolution:** all seven findings resolved at root cause and mapped to regression tests above; no deferrals.
- **Regression tests for every finding:** added or updated in `shaders.test.ts`, `bursts.test.ts`, `material-factory.test.ts`, `clock.test.ts`, `charge.test.ts`, `projectiles.test.ts`, `decal.test.ts`, `staging-fx.test.ts`, and `fx-evidence.test.ts`.
- **Module caps:** all non-test client/harness modules remain <= 16,384 raw bytes (`fx-evidence.ts` = 16,379 B); module-size tests pass.
- **No new deps/textures/assets:** no package manifest, asset, or texture changes.
- **Public contract preserved:** `BattleEffects` interface untouched; `clearCharge()` remains per-shot clear; shot identities, caps, timing, and reduced-motion behavior unchanged.
- **Verification:** `bun run verify && bun run build` exited 0 after all changes.
- **Scope:** `phase_guard.py --track 20261221-glsl-elemental-fx --phase R1 --phase-base f5580501c268f5576cc90fb69209e139a1c4809c` returned `ok: true`: 19 changed files all inside Phase R1 Touches, no state or secret violations.

## Primary verification

- **Command:** `bun run verify && bun run build`
- **Result:** exit 0 — typecheck clean for 1,979 files across 6 projects; 5,670 pass, 2 skip, 0 fail across 511 files; Biome 1,267 files, 0 errors (25 pre-existing warnings); determinism gate OK (18 species + 5 props byte-identical); `@apex/client` Vite build succeeded.
- **Independent browser probe:** `bun scripts/ui-regression/fx-evidence.ts --out .conductor/evidence/20261221-glsl-elemental-fx/post` exit 0 — 4 frame-time cells + 14 element/fallback coverage cells, all `webglAvailable: true`, 0 console errors; frame times: desktop mean 143.11 / p50 149.90 / p95 166.70 / max 233.30 ms; phone 61.00 / 66.60 / 66.80 / 166.60 ms; desktop-reduced 137.11 / 133.40 / 150.10 / 166.70 ms; phone-reduced 54.00 / 50.00 / 66.70 / 66.80 ms.
- **Fix validation:** F1 core alpha is Fresnel-only with no 2D UV cutout; F2 ring seed slots are reserved per live ring and released on eviction/disposal; F3 neutral material keys include the resolved neutral base color; F4 per-shot release retains cached materials until `releaseAll()`/`disposeAll()` teardown; F5 frozen clock option constants replace per-frame option literals; F6 renamed `fxRealNow`; F7 `captureFxCell` pins `fxCellNow() === fxSeedDateNow(1)`.
