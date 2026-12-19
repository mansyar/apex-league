# Phase 3 verification - Full-Density Instanced Grass and Pollen Motes

- **Track:** `20261220-glsl-living-ranch` - Elevate the ranch with a GLSL sky, moss ground detail, instanced grass wind, and pollen motes
- **Phase:** 3 - Full-Density Instanced Grass and Pollen Motes
- **Date:** 2026-12-20
- **Branch:** `feat/20261220-glsl-living-ranch`
- **Base commit:** `37518a5df17ad4ac08f67eeb68a71a927d6f73ad`
- **Head commits:**
  - `fd68eee2` feat(ranch): deterministic full-density instanced grass with shader wind (P3.T1, P3.T2)
  - `0490d93f` feat(ranch): luminous deterministic pollen motes with drift and shimmer (P3.T3, P3.T4)
  - `ba2e264d` fix(ranch): grass shadow-receive off, larger pollen motes (P3.T2, P3.T3)
  - final evidence commit (this commit)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Unit (grass+pollen, targeted) | `bun test apps/client/src/atmosphere/grass.test.ts apps/client/src/atmosphere/pollen.test.ts` | 0 | 26 pass, 0 fail |
| Typecheck | `bunx tsc --noEmit -p apps/client/tsconfig.json` | 0 | clean |
| Production build (pre-evidence) | `bun run --filter @apex/client build` | 0 | built in 332ms |
| Evidence capture | `bun scripts/ui-regression/atmosphere-evidence.ts --out .conductor/evidence/phase-3/after` | 0 | desktop + phone screenshots, 150-frame samples, WebGL present, 0 console errors (probe unmodified) |
| Fast suite | `bun run test:fast` | 0 | 5084 pass, 2 skip, 0 fail across 343 files |
| UI smoke | `bun run test:ui:smoke` | 0 | 3/3 cells pass (`starter-ranch/desktop`, `spar-arena/phone-portrait`, `ranch-accordion/phone-portrait`), a11y 3 cells / 138 pairs |

## Acceptance

| ID | Requirement | Evidence | Status |
|---|---|---|---|
| AC-4 | Grass is deterministic, full-density on desktop and phone, frames a clear central clearing, animates via vertex-shader wind, and is absent/blended out in arena mode | `apps/client/src/atmosphere/grass.ts`: `computeGrassPlacements(seed)` (repo `makeRng` from `@apex/voxel`, no `Math.random`) — 420 cluster centers, tufts jittered around them, exactly `GRASS_COUNT = 3200` tufts every seed/viewport. Every tuft satisfies clearing radius ≥ 2.2, outer radius ≤ 15, and food-pile disc (PILE_POS mirror (-2.4, 0.4), radius 0.9) exclusion — unit-tested over the full field. One `THREE.InstancedMesh` draw call (six tapered blade triangles per tuft), `MeshLambertMaterial` + `onBeforeCompile` traveling gust bend (height²-weighted, phase from instance-origin hash, applied in model space after `project_vertex` so the gust direction is coherent across rotations), per-instance moss tint via `instanceColor` harmonized with ground stops, warm dry tip gradient in the fragment injection. Hidden at ranch blend ≤ 0.001 (arena) via `setRanchBlend`. After-screenshots (desktop + phone) show a lush grass ring framing a clearly empty central clearing with the creature readable inside it. | pass |
| AC-5 | Pollen is deterministic, full-density, visibly drifting/shimmering without obscuring the creature, and absent/blended out in arena mode | `apps/client/src/atmosphere/pollen.ts`: `computePollenPlacements(seed)` seeded — exactly `POLLEN_COUNT = 900` base positions in radius-12 disc, height band 0.3–3.5 (unit-tested in-bounds + determinism). `THREE.Points` + `ShaderMaterial`: bounded sin/cos wander from the per-particle `aPollen` phase attribute, twinkle alpha pulsation, soft radial sprite falloff (no textures), ember-gold `0xffc96b` (display-space via palette `skyColor`), additive blending, `depthWrite=false`, `depthTest=true`, peak alpha 0.5, point size clamped 1–12px so motes stay small. Manual distance fade in the vertex shader in lieu of scene fog (ShaderMaterial points get no fog chunk — noted in code). Hidden at ranch blend ≤ 0.001 (arena). After-screenshots show subtle luminous specks across the ranch air on both viewports without covering the creature. | pass |
| AC-7 | Shared time is deterministic and jump-free; reduced motion freezes grass sway and pollen drift/shimmer at a complete static composition | Grass `uGrassTime` and pollen `uTime` are driven per tick from `AtmosphereController.update(clampedDt, reducedMotion())` in `scene/frame.ts` (optional `grass`/`pollen` host fields, same pattern as sky). Tests drive both setters from the controller: frozen time ⇒ uniform frozen bit-identical and idempotent on re-apply; resume continues from the frozen value (no jump, no re-seed); non-finite time never poisons a uniform. The live in-game reduced-motion pref flows through the existing `reducedMotion()` seam, so toggling mid-session freezes/resumes grass and pollen exactly like the sky. | pass |
| FR-5 | Full-density deterministic instanced grass clusters frame the play space; vertex-shader wind; ranch-set lifecycle | See AC-4. Placement additionally excludes the food-pile disc so blades never poke through the pile landmark. Counts are fixed exported constants (`GRASS_COUNT`, `GRASS_CLUSTER_COUNT`) — no code path reads viewport size, `innerWidth`, or DPR (asserted by source-scan tests). | pass |
| FR-6 | Full-density luminous pollen drifts slowly with subtle shimmer; ranch-set lifecycle; never obscures the creature | See AC-5. Drift speeds 0.06–0.20 rad/s with amplitude 0.25–0.75 world units keep motes inside their volume indefinitely. | pass |
| FR-8 | Shared deterministic time/palette; no per-frame allocation or unseeded randomness in placement | Both modules place exclusively from `makeRng` seeds (grass `GRASS_SEED = 20261220`, pollen `POLLEN_SEED = 20261221`); per-frame setters only write a uniform value (no allocation, no re-placement). Grass/pollen palettes import existing ground/palette stops (`GROUND_LUSH`, `GROUND_DRY_EARTH`, `skyColor`, blend threshold) — `palette.ts`/`ground.ts` unedited. | pass |
| FR-9 | Reduced motion freezes grass sway and pollen drift/shimmer; static composition complete | See AC-7. Frozen `uTime` leaves the last wind bend and mote positions/shimmer statically rendered — the field still reads complete (grass standing, motes suspended), nothing disappears or resets. | pass |
| FR-10 | Arena never shows ranch grass/pollen; UI/arena/element/creature/sim contracts unchanged; clean disposal | `setRanchBlend` gates `grass.visible`/`pollen.visible` at blend > 0.001 alongside sky/ground; UI smoke (incl. spar-arena cell) passes unchanged. Disposal: scene dispose calls `disposeGrass` (InstancedMesh instance buffers + geometry + material) and `disposePollen` (geometry + material — required because `disposeObject3D` only traverses Meshes and would miss Points); both spy-tested. No arena visuals/lights/fog/post, UI tokens/CSS/HUD, element hues, creature code, dressing, ground/sky/palette files, game/sim/save/server, or dependencies touched. Module cap holds (grass.ts ≈ 11.4 KB, pollen.ts ≈ 6.9 KB, tests included in test:fast). | pass |

## Evidence artifacts

- `.conductor/evidence/phase-3/after/ranch-desktop.png` (1280x800) - lush instanced grass ring with warm dry tips framing a clear central clearing, creature grounded and readable inside it, luminous pollen specks subtle in the air, Phase-1 sky / Phase-2 ground intact
- `.conductor/evidence/phase-3/after/ranch-phone.png` (393x852) - same full-density grass ring, clearing, and pollen read on phone portrait
- `.conductor/evidence/phase-3/after/frame-times.json` - 150-frame samples per cell, WebGL present, 0 console errors in both cells (desktop mean 105.33 ms / p50 100.00 / p95 116.70 / max 133.30; phone mean 57.33 / p50 50.10 / p95 66.70 / max 66.80; SwiftShader software raster, not hardware-representative)
- Captured by running the existing probe CLI `bun scripts/ui-regression/atmosphere-evidence.ts --out .conductor/evidence/phase-3/after` (probe file unmodified), against a fresh production build
- **Chosen density counts (fixed on every viewport):** grass `GRASS_COUNT = 3200` tufts from `GRASS_CLUSTER_COUNT = 420` cluster centers (one instanced draw call, ~19.2k blade triangles); pollen `POLLEN_COUNT = 900` motes (one Points draw). No viewport/DPR/fps branching anywhere in either module (source-scan tests pin this).

## Deviations

- `apps/client/src/atmosphere/controller.ts` - not edited (within Touches but unnecessary): the existing `update(dt, reducedMotion)` already returns the frozen-safe accumulated time both setters consume, so no new binding was needed.
- `apps/client/src/atmosphere/grass.ts` - `receiveShadow = false`: the creature's shadow lands in the grass-free clearing, so per-fragment shadow sampling over every blade bought nothing visible; Lambert lights/fog still shade the grass. Verified in the recapture (no visual change, frame times essentially unchanged under SwiftShader).
- `apps/client/src/scene/frame.ts` - new optional `SceneFrameHost.grass` / `.pollen` fields (guarded, same pattern as the existing optional sky field) so lightweight hosts keep compiling unchanged.
- `apps/client/src/scene.ts` - explicit `disposeGrass`/`disposePollen` calls in `dispose()`: `disposeObject3D` traverses Meshes only, so the Points pollen geometry/material would otherwise leak; grass gets its instance-buffer dispose. Harmless double-dispose of grass geometry/material via the subsequent scene traversal.
- Pollen point size was tuned from the first capture (scale 36 → 54, clamp 9 → 12px) because the headless SwiftShader capture under-represented the motes; the recaptured screenshots show them subtly without obscuring the creature.

## Notes

- Wind coherence: the gust bend is injected after `project_vertex` in model space, so every tuft leans the same world direction regardless of its instance rotY, with the traveling-wave phase from the instance-origin hash (no per-instance attribute uploads).
- Frame-time samples are SwiftShader software-raster numbers (no GPU): desktop rose vs Phase 2 (mean 65.77 ms → 105.33 ms) and phone (25.00 ms → 57.33 ms) in the headless harness, where CPU rasterization of ~19k instanced blade triangles plus the fbm sky dominates. On real hardware the grass is one instanced draw call of ~19.2k triangles and pollen one 900-point draw — trivial GPU load. Per the approved direction there is no hard CI timing gate; this is the recorded evidence for Phase 4/future perf work.
- Arena visuals/lights/fog/post, UI tokens/CSS/HUD, element hues, creature code/vertex colors/AO, dressing placements/sway, ground/sky/palette/shader-utils files, game/sim/save/server, and dependencies are untouched. CRLF-only diffs under `conductor/archive/**` untouched. Pollen remains subtler in the headless stills than live (additive glow compresses in screenshots); motion/shimmer are exercised by the uniform-freeze tests.

## Primary verification

The primary re-ran `bun run test:fast && bun run test:ui:smoke` independently on head `e997baf7` and inspected the evidence directly:

- `test:fast`: 5084 pass / 2 skip / 0 fail across 343 files (7.04 s) — includes the new grass/pollen determinism, clearing/pile exclusion, fixed-count, and uniform-freeze tests.
- `test:ui:smoke`: 3/3 cells pass; a11y 3 cells / 138 pairs.
- Screenshot inspection (`.conductor/evidence/phase-3/after/ranch-desktop.png`): lush instanced grass ring with warm tips framing a clearly empty central clearing; creature grounded inside it and fully readable; subtle pollen specks in the air; Phase 1 sky and Phase 2 moss ground intact; UI unchanged.
- Contract spot-checks: no `Math.random`, `innerWidth`, or `devicePixelRatio` in grass/pollen implementations (source-scan tests pin this; only test files mention the strings); fixed exported counts (3200 tufts / 900 motes) identical on both viewports; `grass.ts` 11.3 KB and `pollen.ts` 6.8 KB (12 KB cap holds); deviations accepted (controller untouched, `receiveShadow=false`, optional guarded frame host fields, explicit pollen/grass disposal).
- Frame-time honesty: SwiftShader software-raster means rose (desktop 105.33 ms, phone 57.33 ms) because CPU rasterizes ~19k blade triangles; on real hardware the field is one instanced draw call. Recorded as evidence per the approved direction — no CI timing gate was added.
- Result: 2026-12-20, `CONDUCTOR_PROGRESS gate=phase-3 status=verified evidence=conductor/tracks/20261220-glsl-living-ranch/verification/phase-3.md checkpoint=e997baf7876b07f6e9ade379ebc89e6648c9feba next=phase-4`.
