# Phase 2 verification - Custom Stylized Ground, Grounding Shadow, and Lighting/Fog Reskin

- **Track:** `20261220-glsl-living-ranch` - Elevate the ranch with a GLSL sky, moss ground detail, instanced grass wind, and pollen motes
- **Phase:** 2 - Custom Stylized Ground, Grounding Shadow, and Lighting/Fog Reskin
- **Date:** 2026-12-20
- **Branch:** `feat/20261220-glsl-living-ranch`
- **Base commit:** `d32098ff47f18da41f99e6641cbd36e776c8653b`
- **Head commits:**
  - `ab6ca543` feat(ranch): custom stylized ground, grounding blob, retuned ranch rig (P2.T1, P2.T2, P2.T3)
  - `3b593cda` test(ranch): ground/shadow/lighting/horizon-seam regression tests (P2.T4)
  - final evidence commit (this commit)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Unit (ground, targeted) | `bun test apps/client/src/atmosphere/ground.test.ts` | 0 | 19 pass, 0 fail, 94 expect() calls |
| Typecheck | `bunx tsc --noEmit -p apps/client/tsconfig.json` | 0 | clean |
| Fast suite | `bun run test:fast` | 0 | 5058 pass, 2 skip, 0 fail across 341 files |
| UI smoke | `bun run test:ui:smoke` | 0 | 3/3 cells pass (`starter-ranch/desktop`, `spar-arena/phone-portrait`, `ranch-accordion/phone-portrait`), a11y 3 cells / 138 pairs |

## Acceptance

| ID | Requirement | Evidence | Status |
|---|---|---|---|
| AC-2 | Ranch ground is a rich custom stylized surface (not flat) with the Phase-1 horizon seam intact | `apps/client/src/atmosphere/ground.ts`: lit `MeshLambertMaterial` + `onBeforeCompile` injecting deterministic multi-scale world-space noise (moss patches + warm ember dry patches) into diffuse, rim tinting to the horizon stop. Kept `CircleGeometry(40,64)`, name `ranch-ground`, `receiveShadow=true`. After-screenshots show moss variation and no visible ground→sky seam; fog `THREE.Fog(RANCH_SKY,16,30)` unchanged. | pass |
| AC-3 | Creature stays visibly grounded while moving and across evolution growth, in both ranch views | Real sun shadows retained (lit Lambert receiving) plus soft radial contact blob (`createGroundingBlob`, peak alpha 0.38, `y=0.02`, `depthWrite=false`, renderOrder above ground). `scene.ts` drives it per frame via the existing `onCreatureMoved` seam from live holder XZ + holder scale × footprint measured once per rig (no per-frame `Box3.setFromObject`); hidden at ranch blend ≤ 0.001 (arena). Screenshots show shadow + blob underfoot on desktop and phone. | pass |
| AC-6 | Ranch lighting/fog establish the new palette mood without altering creature identity, UI, or arena contracts | Only the ranch rig retuned in `scene-setup.ts` (exported `RANCH_*` constants): sun `0xffbe6b` @ 2.4, rim `0xff8a52` @ 0.75, ambient `0xa79cc8` @ 0.35, hemisphere `0xd78fa3`/`0x33473a` @ 1.25. Creature materials/vertex colors/AO untouched; `NoToneMapping`, shadow camera bounds and 1024 shadow map kept; fog stays `THREE.Fog(RANCH_SKY,16,30)`; arena lights/fog/post untouched (UI smoke passes all cells). | pass |
| FR-3 | Custom stylized ground with visible multi-scale moss/terrain detail, static in world space | `ground.ts` injection: world-position varying from `modelMatrix` at `begin_vertex`, `atmosphereFbm`/`atmosphereNoise` over `vGroundWorldPos.xz` in `color_fragment`, no time uniform/attribute (asserted in tests). Multi-stop earthy palette: deep moss `0x1f2f20`, moss `0x3a4d34` (legacy tone kept), lush `0x5f7434`, dry earth `0x9c7a44`, horizon `ATMOSPHERE_HORIZON` (= `RANCH_SKY`). | pass |
| FR-4 | Visible creature grounding shadow tracking movement and evolution | `computeGrounding(petXZ, footprintRadius, blend)` pure helper (unit-tested: exact XZ follow, radius ∝ footprint ×1.4, clamps [0.35, 4.5], non-finite-safe, blend ≤ 0.001 hidden). `measureBaseFootprintRadius` measures once per mounted rig, normalized by holder scale; per-frame scale tracks evolution growth (baby 0.6 / juvenile 1.0 / champion 1.15 holder scales, incl. evolution swell). | pass |
| FR-7 | Ranch lighting retune harmonizes with the new sky while preserving readability | Warmer/stronger ember sun, violet-rose hemisphere sky tint, ember rim (values pinned in tests). Sun position still `(4,6,2)` matching `palette.ts` `SUN_POSITION`/`sunDirection()` (asserted). Screenshots: creature silhouette + vertex-color identity intact under the new rig; no arena/UI changes. | pass |
| FR-10 | Headless regression tests for ground/shadow/lighting/seam | `apps/client/src/atmosphere/ground.test.ts` (19 tests, no renderer): Lambert-not-ShaderMaterial, injection contains world-space noise + no `uTime`, horizon uniform equals `RANCH_SKY`-derived seam color, palette multi-stop/distinct, grounding math incl. clamps and blend-0 hiding, blob material contract, footprint measurement, retuned light constants pinned, sun direction normalized match. Runs in `bun run test:fast`; 12 KB module cap holds (`ground.ts` ≈ 9.6 KB). | pass |

## Evidence artifacts

- `.conductor/evidence/phase-2/after/ranch-desktop.png` (1280x800) - custom moss ground with warm dry patches, creature grounded by sun shadow + contact blob under the retuned ember rig, ground dissolving into the amber horizon/fog with no visible seam
- `.conductor/evidence/phase-2/after/ranch-phone.png` (393x852) - same grounding and seam read on phone portrait
- `.conductor/evidence/phase-2/after/frame-times.json` - 150-frame samples per cell, WebGL present, 0 console errors in both cells (desktop mean 65.77 ms / p50 66.70 / p95 66.80 / max 83.40; phone mean 25.00 / p50 16.80 / p95 33.40 / max 33.50; SwiftShader software raster, not hardware-representative)
- Captured by running the existing probe CLI `bun scripts/ui-regression/atmosphere-evidence.ts --out .conductor/evidence/phase-2/after` (helpers imported/reused as-is; the probe file was not modified)

## Deviations

- `apps/client/src/scene.ts` - the blob is driven per frame through the existing `onCreatureMoved` dep callback (fires after the pose is laid) instead of touching `ranch/frame.ts` / `scene/frame.ts` (outside this phase's Touches); `setRanchBlend`/`setCreature`/`setRanchCreatureVisible` also refresh it so blend hides, swaps, and arena visibility never leave a stale blob.
- `apps/client/src/scene-setup.ts` - ranch light colors/intensities exported as `RANCH_*` constants (previously inline literals) so headless tests can pin the retuned rig; values are the only behavioral change.
- No `palette.ts` edit (per brief): the ground palette lives in `atmosphere/ground.ts` and imports `ATMOSPHERE_HORIZON` from `palette.ts` for the seam stop. No `MeshStandardMaterial` switch was needed - Lambert `onBeforeCompile` compiled cleanly on three 0.186.1 (0 console errors in the evidence capture).

## Notes

- Ground stays LIT (`MeshLambertMaterial` + `onBeforeCompile` at `begin_vertex`/`color_fragment`): real sun shadows and built-in fog keep working, and the detail is static world-space noise (no time uniform), so it never crawls under a stationary camera.
- Arena visuals/lights/fog/post, UI tokens/CSS/HUD, element hues, creature code/vertex colors/AO, dressing/scatter placements, sky shader/controller/palette/shader-utils, game/sim/save/server, and dependencies are untouched. CRLF-only diffs under `conductor/archive/**` untouched.
- The far-rim ground tint equals the `RANCH_SKY` seam color and fog far (30) < disc radius (40), so the Phase-1 invisible ground→sky seam is preserved - confirmed visually in both after-screenshots.

## Primary verification

- **Result:** PASS (2026-12-20, primary agent independent re-run)
- `bun run test:fast` — exit 0, 5058 pass / 2 skip / 0 fail (341 files)
- `bun run test:ui:smoke` — exit 0, 3/3 cells pass, a11y 3 cells / 138 pairs
- Visual check: `.conductor/evidence/phase-2/after/ranch-desktop.png` shows moss/dry-patch ground variation, creature grounded by sun shadow + contact blob, seamless horizon under the retuned ember/violet rig; creature vertex-color identity and UI intact. Deviations (onCreatureMoved blob seam; exported RANCH_* constants) reviewed and accepted.
- Phase guard: run after state commit (see run log).
