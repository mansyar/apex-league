# Phase 2 Verification — Fresnel projectile cores and flowing trail ribbons

- Track: `20261221-glsl-elemental-fx` — Add a GLSL elemental FX layer with Fresnel cores, flowing trails, impact rings, and procedural floor decals
- Phase: 2 — Fresnel projectile cores and flowing trail ribbons
- Date: 2026-12-21
- Branch: `t3/glsl-elemental-fx`
- Base commit: `c949964b60e6e48933e42a96a3a329fda7a0c8b1`
- Head commit (at verification): `3e5abdda`
- Result: **verified**

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Combined verification | `bun run verify && bun run build` | 0 | Typecheck, full tests, lint, determinism gate, and client build all green. |
| Typecheck | `bun run check` (via verify) | 0 | No type errors in 1,976 files across 6 projects. |
| Unit tests | `bun test --parallel --timeout 120000` (via verify) | 0 | 5624 pass, 2 skip, 0 fail; 5626 tests across 508 files. |
| Lint / format | `biome check` (via verify) | 0 | 0 errors; 25 pre-existing warnings outside touched files. |
| Determinism gate | `bun run gate:determinism` (via verify) | 0 | All species/prop digests byte-identical. |
| Client build | `bun run build` (via verify) | 0 | Vite production build, 490 modules transformed; pre-existing >500 kB chunk warning only. |

## Acceptance criteria (Phase 2 scope)

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-1 / FR-1, FR-8 | Projectile cores use Fresnel shader materials across all shot geometry families and move overrides; Earth core/trail keep non-luminous `NormalBlending`; disposal releases cached materials and leaves no arena children. | `apps/client/src/fx/shot-geometry.ts` (`shotCoreSpec`, cached material injection across ember, seedCluster, boulder, streak, fork, chunk, needle, spear, jet, teardrop/orb), `shot-spear.ts`, `projectiles.ts`; `projectiles.test.ts`, `move-fx.test.ts`, `move-fx/look-override.test.ts`, `move-fx/moves/fallback.test.ts`, `glsl/material-factory.test.ts`. | verified |
| AC-2 / FR-2, FR-7 | Trails animate from shared `EffectLoop` time with flowing shader phase; ribbon quad strip preserves all six trail family profiles/blending while legacy segment option remains; time freezes under hit-stop, pause, and reduced motion without snapping. | `apps/client/src/fx/glsl/shaders.ts` (trail pulse + `uTime` flow), `fx/trail-ribbon.ts` + `trail-ribbon.test.ts`, `projectiles.ts` (`ShaderClock` + `setFxMaterialTime`), `glsl/clock.test.ts`, `projectiles.test.ts` hit-stop/pause/reduced-motion clock tests. | verified |
| AC-7 / FR-7, NFR-2, NFR-4, NFR-5 | Fake-clock tests show shader time advancing, freezing under hit-stop/pause/reduced motion; repeated spawn/dispose cycles leave no leaked children or uncached material growth. | `apps/client/src/fx/projectiles.test.ts` shader-clock freeze/resume and repeated spawn/dispose cycle tests; `apps/client/src/staging-fx.test.ts` BattleEffects projectile dispose lifecycle (arena children 0, pending RAF cleared, materials disposed); `glsl/clock.test.ts`. | verified |
| AC-8 / FR-8, NFR-5 | Existing `SHOT_LOOKS` / `MOVE_SHOT_LOOK` selection, geometry identity, arc/size/life/spread timing, and trail families remain intact; updated material assertions pin shader mode and override identity. | `projectiles.test.ts` timing/size/arc/spread/life and move override geometry/material tests; `move-fx.test.ts`, `move-fx/look-override.test.ts`, `move-fx/moves/fallback.test.ts` updated to `ShaderMaterial` semantics; `BattleEffects` contract unchanged, existing mocks still typecheck and pass. | verified |
| AC-9 / FR-9, NFR-6 | Cached finite material variants, explicit blending key, no per-frame allocations in projectile step, no new dependencies/textures/assets, all touched non-test modules <= 16 KB. | `glsl/material-factory.ts` (`blending` in `FxMaterialSpec`/`fxMaterialKey`), `projectiles.ts` scratch vectors + cached-material release, `module-size.test.ts` in full suite; raw sizes: `projectiles.ts` 9091 B, `shot-geometry.ts` 9326 B, `shot-spear.ts` 2001 B, `trail-ribbon.ts` 3474 B, `shaders.ts` 4986 B, `material-factory.ts` 5270 B, `staging-fx.ts` 4973 B. | verified |

## Evidence paths

- Core/trail source: `apps/client/src/fx/shot-geometry.ts`, `apps/client/src/fx/shot-spear.ts`, `apps/client/src/fx/trail-ribbon.ts`, `apps/client/src/fx/projectiles.ts`, `apps/client/src/fx/glsl/shaders.ts`, `apps/client/src/fx/glsl/material-factory.ts`, `apps/client/src/staging-fx.ts`
- Tests: `apps/client/src/fx/projectiles.test.ts`, `apps/client/src/fx/trail-ribbon.test.ts`, `apps/client/src/fx/glsl/material-factory.test.ts`, `apps/client/src/fx/glsl/clock.test.ts`, `apps/client/src/move-fx.test.ts`, `apps/client/src/move-fx/look-override.test.ts`, `apps/client/src/move-fx/moves/fallback.test.ts`, `apps/client/src/staging-fx.test.ts`
- Phase report: `conductor/tracks/20261221-glsl-elemental-fx/verification/phase-2.md`

## Deviations

- None. All code and test changes are inside Touches; the only additional write is this required evidence file.
- `apps/client/src/fx/glsl/material-factory.ts` was extended with an optional `blending` field inside Touches to preserve Earth's non-luminous core/trail identity alongside shader materials.

## Notes

- Code commit: `3e5abdda` (`feat(fx): add Fresnel projectile cores and flowing shader trails`). This report is committed separately after verification.
- `BattleEffects` public interface is unchanged; `staging-fx.ts` now passes `pref` into `createProjectileLayer` and the projectile layer owns cached material release instead of routing through `killMesh`, avoiding double-disposal of shared shader materials.
- The default shader trail is a shader-driven ribbon quad strip; `trailStyle: "segments"` retains the legacy four-mesh path for compatibility and tests.
- Reduced-motion freeze is driven by `ShaderClock.advance(dtMs, { reducedMotion: pref() === "reduced" })`; hit-stop and pause are supplied via `EffectLoop` dt=0 / cancelled RAF, with resume continuing the same shader phase.
- Biome reported 25 pre-existing warnings in untouched files; no new lint or format findings. Client build emitted the pre-existing chunk-size warning only.

## Primary verification

- Independently run by the implementing orchestrator on the integrated Phase 2 tree after the delegate reported completion.
- Command: `bun run verify && bun run build` — exit 0.
- Results: typecheck clean (1,976 files / 6 projects); tests 5624 pass, 2 skip, 0 fail across 508 files; Biome 0 errors and 25 pre-existing warnings; determinism gate OK for all 18 species and 5 props; Vite client build 490 modules with only the pre-existing chunk-size warning.
- Scope: changed files are confined to Phase 2 Touches plus the required `verification/phase-2.md` evidence file.
