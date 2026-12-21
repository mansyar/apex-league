# Phase 2 Verification — Major Stadium Rebuild and Living Crowd

- **Track:** 20261221-glsl-arena-pass — Rebuild the broadcast arena as a full procedural stadium scene with a GLSL court floor, living crowd, venue haze, and cinematic grade
- **Phase:** 2 — Major Stadium Rebuild and Living Crowd
- **Date:** 2026-12-21
- **Branch:** `t3/implement-glsl-arena-pass`
- **Base commit:** `276d3b99`
- **Head commit (verified):** `07110c0a` (this verification report is committed separately after the verification run)
- **Result:** verified

## Tasks Completed

| Task | Summary | Commit |
| --- | --- | --- |
| P2.T1 | Multi-tier stadium bowl, barrier + accent cap, stepped stands, fascia + emissive trim, concourse circulation band; merged one surface per material; clearance/bounds/budget/disposal tests; wired into facade. | `59cf3ca1` |
| P2.T2 | Layered backdrop dome, slate drum, canopy ring, warm inner trim, instanced truss ribs, light banks and scoreboard frames; warm cream/amber vs cool slate/blue palette identity; palette/structure/budget/ownership/glow tests. | `826352db` |
| P2.T3 | Seeded 320-spectator instanced crowd across 4 seating bands in one draw, with per-instance placement/scale/facing/tint/phase variation uploaded once; determinism/clearance/budget/ownership tests. | `04a29301` |
| P2.T4 | Vertex-shader ambient sway/bob with shared arena time uniform; additive `ArenaHandle.update` wired to the existing atmosphere/frame clock with reduced-motion freeze and no-snap pause/resume; timing/allocation/lifecycle tests. | `07110c0a` |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Targeted arena unit tests | `bun test apps/client/src/arena` | 0 | 61 pass, 0 fail across 9 arena test files (18,572 assertions). |
| Type check | `bun run check` | 0 | No type errors in 2,004 files across 6 projects. |
| Full verification + build | `bun run verify && bun run build` | 0 | `bun check` 0 errors; `bun test` 5741 pass / 2 skip / 0 fail across 521 files (5743 tests, 99.60s); biome 0 errors / 25 pre-existing unrelated warnings; determinism gate OK for all species/props; `@apex/client` production build succeeded (496 modules, built in 2.30s). |
| Visual evidence probe | `bun scripts/ui-regression/arena-evidence.ts --out .conductor/evidence/20261221-glsl-arena-pass/phase-2` | 0 | Captured 4 cells (desktop, phone, desktop-reduced, phone-reduced) with idle/impact beats; 120 sampled frames per beat; all cells WebGL available, 0 console errors, 0 failed requests. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-3 | The rebuilt bowl has multiple tiers/fascia/barrier structure replacing the old wall/tier placeholders; no structural geometry intrudes inside the painted rectangle or inside the 8.6-radius show-floor apron; desktop and phone evidence frame the whole bowl without clipping/occlusion of fighters. | `arena/bowl.ts` builds barrier + cap, 4 stepped seating bands (`10.4..14.0` radius, tops `1.0..3.55`), fascia + emissive trim and circulation band as merged Lathe surfaces; `arena-bowl.test.ts` pins deterministic construction, 6 merged pieces/drawables, min radial clearance >= `8.6` (`apronRadius`) with barrier inner face at 8.6 and stands at 10.4, painted-rect exclusion, envelope bounds, linear `setBlend` glow and single-owner disposal. `arena-paint.test.ts` still passes its structural-vertex/instance scan. Phase 2 desktop/phone screenshots (`phase-2/arena-desktop-idle.png`, `phase-2/arena-phone-idle.png`, plus impact beats) show the rebuilt barrier/fascia/trim, multi-tier stands, enclosing shell and fighters unobstructed; all 4 probe cells report WebGL available, 0 console errors, 0 failed requests. | pass |
| AC-4 | Backdrop/roof shell and visible broadcast fixtures are present as procedural merged/instanced geometry with the warm-accent/cool-slate identity and no sponsor/asset textures; arena drawable counts stay within the documented structural budget. | `arena/shell.ts` layers the inside-out backdrop dome (role `backdrop`, radius 21.5 enclosing every shell vertex), slate drum, canopy ring, warm trim, instanced truss ribs (`24`), light banks (`12`), scoreboard frames (`4`) and scoreboard trim (`4`); `arena-shell.test.ts` pins warm (trim/fasciaGlow/fixture channel order) vs cool (slate/blue `b > r`) stops, texture-free materials, dome enclosure/no sky seam, painted-rect exclusion, 4 shell instanced draws, total renderables <= `maxDrawCalls` 48 and instanced draws <= `maxInstancedDraws` 6, unique geometry/material ownership disposed once, and fixture glow scaling linearly through `setBlend` while floor color and the 4-light `ARENA_RIG` stay unchanged. Phase 2 screenshots show canopy/roof silhouette, fascia trim and warm light-bank band with zero console errors. | pass |
| AC-5 | Crowd is built deterministically in one or a few `InstancedMesh` objects across multiple seating bands near the ~320 target, with seeded per-instance variation across two identical builds; no per-spectator Mesh objects exist. | `arena/crowd.ts` seats 80 spectators on each of 4 bands (`arenaCrowdCapacity() === 320`) in a single `InstancedMesh` draw (`CapsuleGeometry`, cached Lambert shader key `arena-crowd-lambert-v1`, per-instance `aCrowdPhase` + phase/scale/rotation/tint attributes) with seeded RNG from `ARENA_SEED`; `arena-crowd.test.ts` pins identical placements/matrices/colors/phases across two builds, per-band tread bounds (>= `inner + 0.18`, <= `outer - 0.18`, above apron), painted-rect exclusion, one crowd mesh and no per-spectator meshes, instanced draw budget, deterministic shader params, non-finite/reduced-motion ignores, and single disposal. Phase 2 desktop/phone screenshots show the seeded crowd rows across multiple bands inside the bowl. | pass |

## Evidence Paths

All generated evidence is under gitignored `.conductor/evidence/20261221-glsl-arena-pass/phase-2/` (nothing tracked):

- `.conductor/evidence/20261221-glsl-arena-pass/phase-2/arena-evidence.json`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-2/arena-desktop-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-2/arena-desktop-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-2/arena-desktop-reduced-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-2/arena-desktop-reduced-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-2/arena-phone-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-2/arena-phone-impact.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-2/arena-phone-reduced-idle.png`
- `.conductor/evidence/20261221-glsl-arena-pass/phase-2/arena-phone-reduced-impact.png`

### Probe Results (schema `arena-evidence/v1`, 120 frames per beat)

| Cell | Idle mean / p95 (ms) | Impact mean / p95 (ms) | WebGL | Console errors | Failed requests |
| --- | --- | --- | --- | --- | --- |
| desktop (1280x800) | 183.74 / 216.60 | 178.05 / 200.00 | true | 0 | 0 |
| phone (393x852) | 72.78 / 83.40 | 73.47 / 83.40 | true | 0 | 0 |
| desktop-reduced (1280x800) | 184.30 / 200.10 | 183.33 / 216.60 | true | 0 | 0 |
| phone-reduced (393x852) | 69.72 / 83.40 | 69.44 / 83.40 | true | 0 | 0 |

Headless probe renderer is SwiftShader software WebGL; absolute frame times vary between runs and no hard CI threshold is applied. Desktop console recorded 4 non-error browser messages (0 errors, 0 app warnings); the other cells recorded 0 messages; all cells had 0 failed requests.

## Deviations

- `apps/client/src/scene/types.ts`: added optional `SceneHandle.attachArena?(arena: ArenaFrameSink | null)` and `ArenaFrameSink` so `main.ts` can attach the arena update sink to the existing shared atmosphere/frame clock without changing any existing call sites or test stubs; minimal change outside the explicitly listed Touches (`scene.ts`, `scene/frame.ts`, `main.ts`).
- `conductor/tracks/20261221-glsl-arena-pass/metadata.json`: working tree had CRLF line endings from the phase base while the git index/HEAD blob is LF, which made the pre-existing `biome check` step fail; restored the indexed LF bytes with no content change (file hash matches HEAD, git status clean).

## Notes

- No textures, assets, branding, dependencies, or lockfile changes were added. All non-test client/harness modules remain <= 16 KB raw bytes: `arena.ts` 6,036 B; `arena/params.ts` 4,542 B; `arena/bowl.ts` 4,423 B; `arena/shell.ts` 7,402 B; `arena/crowd.ts` 7,123 B; `scene.ts` 10,325 B; `scene/frame.ts` 6,829 B; `scene/types.ts` 7,256 B; `main.ts` 12,156 B.
- `apps/client/src/ui/element.ts` is untouched; combat FX/HUD/DOM styling/camera framing/gameplay were not changed.
- `ArenaHandle` remains additive: existing exports `ARENA_SKY`, `ARENA_FOG_NEAR`, `ARENA_FOG_FAR`, `ArenaHandle`, `buildArena`; `group.name === "arena"`, initial hidden state, `setBlend` clamping/fog/light cross-fade, and `dispose` disposal/removal behavior all remain; `update(time, reducedMotion?)` drives only the crowd `uTime` uniform, ignores non-finite time, and is a no-op under reduced motion, preserving frozen time and no-snap pause/resume via the existing `dt = 0` resume frame.
- `arena/params.ts` crowd budget updated to the ~320 target (`crowdPerTier = 80`, `crowdTierCount = 4`, capacity `320`, `maxInstancedDraws = 6`) and new bowl/shell/fixture palette stops/budget were added; existing pinned palette stops and rig values are unchanged. `arena-params.test.ts` was updated accordingly.
- Biome reports 25 pre-existing unrelated warnings (CSS specificity, workflow test template strings, unused `battleUI.test.ts` variable, `biome.json` ignore pattern); 0 errors.

## Primary verification

Independently run by the primary on 2026-12-21 against reported head `5fa392a2`:

| Command | Exit | Result |
| --- | --- | --- |
| `bun run verify && bun run build` | 0 | `bun check --no-script`: no type errors in 2,004 files across 6 projects. `bun test`: 5741 pass, 2 skip, 0 fail across 521 files (5743 tests, 754,310 assertions). `biome check`: 0 errors, 25 pre-existing unrelated warnings. Determinism gate OK for all 63 checks. `@apex/client` production build succeeded (496 modules, 602ms). |

`phase_guard.py --phase 2` reported `ok: true`, clean working tree, no state or secret violations, `can_squash: true`. The documented deviations were accepted: the additive optional `SceneHandle.attachArena` / `ArenaFrameSink` in `apps/client/src/scene/types.ts` (required to wire the shared clock hook without changing existing call sites) and the no-content line-ending restore of `metadata.json`.
