# Rebuild the broadcast arena as a full procedural stadium scene with a GLSL court floor, living crowd, venue haze, and cinematic grade — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Upgrade the battle arena from its current flat placeholder set into a complete, procedurally built broadcast stadium scene. This track covers the four RM-34 pillars — living crowd, procedural floor detail, venue haze, and an arena post grade — and, per the interview decisions, expands them into a whole-arena scene upgrade: a refined GLSL court floor, a major low-poly stadium bowl with stepped stands, backdrop/roof ribs, warm broadcast fixtures and lighting accents, a seeded multi-tier living crowd, layered procedural haze/motes, and an arena-only cinematic teal/amber split-tone post grade. Everything is built from procedural geometry/shaders with no assets or new dependencies, preserves the neutral-floor/creature-legibility and canonical element-hue contracts, respects `ARENA_BOUNDS`, camera framing, swap/cross-fade and disposal contracts, and follows reduced-motion and hidden-tab pause rules.

## Problem / Motivation

The arena currently reads as a placeholder next to the recent ranch and combat-FX upgrades:

- `apps/client/src/arena.ts` uses a flat `MeshLambertMaterial` floor with basic boundary/center rings, a torus wall, three plain cylinder stands, a flat backdrop dome, and 88 static instanced capsules.
- There is no stadium depth, no living crowd, no venue haze, no fixture architecture, and the only arena post-processing is bloom.
- The current plain set undersells the "Saturday-morning sports broadcast meets cozy creature ranch" identity and makes the arena feel less finished than the ranch and the GLSL elemental FX now used in fights.
- Product guidelines call for clean, low-detail arenas with stadium dressing, neutral arena floors that keep creature silhouettes readable, and elemental/floor visuals that remain legible without masking silhouettes.

If left as-is, the arena will remain visually behind the rest of the game's presentation and will not deliver the broadcast-venue atmosphere expected during cup/spar battles.

## Goals & Success Metrics

- **Goal:** Deliver a coherent whole-arena visual upgrade (court floor, stadium bowl/stands/backdrop/fixtures, living crowd, venue haze, cinematic grade) built procedurally with ranch-warm broadcast identity.
  - **Metric:** Arena evidence screenshots and checklist cover desktop, phone, and reduced-motion fixed views; visual review confirms the rebuilt set reads as one coherent stadium.
- **Goal:** Keep the fight readable and accessible.
  - **Metric:** `ARENA_BOUNDS`/boundary footprint, floor clearance, fighter silhouettes, elemental FX/decal legibility, canonical element hues, and reduced-motion behavior pass unit tests plus visual evidence review.
- **Goal:** Keep the bigger scene bounded and performant.
  - **Metric:** Static geometry merged by material, repeated pieces/crowd instanced, cached shader materials, no per-frame allocations; before/after desktop+phone frame-time evidence recorded (no hard CI frame-time threshold).
- **Goal:** Preserve existing scene contracts and lifecycle.
  - **Metric:** `bun run verify && bun run build` passes; arena/swap/frame lifecycle, blend, dispose, fallback, and module-size tests pass.

## Scope

### In Scope

- Rebuild the arena floor into a lit procedural GLSL court with panels/seams, aggregate grain, wear/scuffs, subtle sheen, refined boundary paint, and a refined center emblem.
- Major procedural geometry rebuild of the stadium bowl: wall/barrier, multi-tier stepped stands, fascia/trim/circulation bands, backdrop/roof ribs/shell, and visible broadcast fixtures/light banks/truss/scoreboard-like frames.
- Refine the arena lighting palette/rig within the warm-broadcast identity while keeping fighter/FX readability.
- Rebuild crowd placement into multiple seating zones with a deterministic multi-tier instanced crowd (target roughly 320 spectators) and per-instance variation.
- Add shader/vertex-driven ambient crowd sway/bob plus big-hit/KO energy pulse for crowd and fixtures/trim.
- Add venue haze: tuned arena fog, low-alpha procedural haze shells/light cones, and sparse drifting dust/motes.
- Add an arena-only post grade using the existing composer chain with graceful fallback.
- Add small additive integration hooks for arena time, pulse, blend, and disposal through existing staging/app/frame wiring.
- Add a dedicated deterministic arena visual/frame-time evidence probe and sync relevant project documentation.
- Preserve/demonstrate reduced-motion freeze/suppression, hidden-tab pause behavior, and platform fallbacks.

### Out of Scope

- Combat FX tables/layers/moves (`apps/client/src/fx/**`, `move-fx/**`), other than keeping floor/decal/readability compatibility and leaving existing FX behavior intact.
- HUD/DOM/UI styling, copy, controls, camera choreography/director logic, audio/crowd sound, input, gameplay, save schema, sim, server/API.
- Ranch scene visuals, living-ranch atmosphere, or evolution overlays (RM-35).
- Screen-space outlines/SSAO/DOF/floor reflections prototype work (RM-36).
- Moving playable floor bounds/proportions, the boundary-paint footprint, or the existing camera framing contract.
- External models, bitmap textures, fonts, audio, sponsor/real-world branding, or new runtime/dev dependencies.
- A hard CI frame-time threshold.
- Tracking screenshots or generated evidence files in git.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Rebuild the arena floor as a lit procedural GLSL court: keep a neutral cool-slate lit base, inject deterministic world-space court panels/seams, aggregate grain, subtle scuff/wear, and a soft lit sheen through the lit floor material (`MeshLambertMaterial.onBeforeCompile` or equivalent), preserving real shadow reception and fog, with no textures/assets. | must |
| FR-2 | Refine the painted court markings and center emblem using procedural geometry/shaders: the boundary frame's inner footprint must remain exactly aligned to `ARENA_HALF_X`/`ARENA_HALF_Z` and the resolver fence; cream paint stays crisp, emblem/paint stay below the existing FX decal stack (`y < 0.026`) with no z-fighting, and floor details do not obscure decals/fighters. | must |
| FR-3 | Replace the placeholder torus wall and three plain cylinder tiers with a major low-poly stadium bowl reconstruction: multiple seating tiers/bands, barrier/wall treatment, fascia panels/trim and circulation bands; keep the current show-floor clearance (bowl/wall outside the 8.6-radius show-floor apron), keep the painted rectangle free of structural geometry, and stay compatible with existing desktop/phone camera framing/fog. | must |
| FR-4 | Replace the flat backdrop with a layered stadium shell: backdrop ribs/roof canopy/structure and upper fascia silhouettes, plus visible broadcast fixtures (light banks, truss/ribs, emissive fascia/trim, scoreboard-like procedural frames), all as merged/instanced procedural geometry with warm cream/amber accents against cool slate/blue and no sponsor/real-world branding or sky seams. | must |
| FR-5 | Rebuild the crowd as a deterministic multi-tier instanced crowd on multiple seating bands: target roughly 320 stylized low-poly spectators, rendered in one or a few `InstancedMesh` draws, with seeded per-instance placement/scale/tint/phase variation; no per-spectator meshes and no per-frame instance recomputation. | must |
| FR-6 | Make the crowd live: shader/vertex-driven ambient sway/bob with seeded phase variation, plus a restrained crowd-energy/brightness pulse and fixture/trim lift triggered only on existing big-hit/KO-significant moments (not routine hits), with bounded retrigger/decay and suppressed motion under reduced motion. | must |
| FR-7 | Add venue atmosphere: tuned arena fog plus low-alpha procedural haze shells/light cones near fixtures/tiers and sparse seeded drifting motes/dust; haze must add depth without hiding the fight/floor markings, must not introduce textures/assets, and must be time-driven from the shared arena clock. | must |
| FR-8 | Add an arena-only cinematic post grade through the existing composer chain: teal/amber split-tone (cool shadows, warm highlights), gentle contrast/saturation lift, deeper soft vignette, and very fine deterministic grain; applies only while the arena is active and crossfades with arena blend, leaves DOM/HUD untouched, and degrades cleanly to plain rendering when the composer is unavailable/fails. | must |
| FR-9 | Preserve the visual identity/readability contract: broadcast bowl with ranch warmth, clean chunky low-detail stylization, neutral floor/creature silhouette separation, legible fighters/elemental FX/floor decals, no sponsor branding, and no second source of canonical element hues/glyphs. | must |
| FR-10 | Follow shared timing and motion policy: arena ambient shader time uses the existing shared frame/atmosphere clock (deterministic accumulation, hidden-tab pause/resume without snap, frozen under reduced motion); reduced motion freezes crowd/haze/motes, suppresses big-hit/KO pulses and fixture flaring, keeps static scene/haze/grade visible, keeps instant swap cuts, and adds no new camera shake or flash effects. | must |
| FR-11 | Preserve integration contracts and lifecycle: keep `buildArena(scene): ArenaHandle` and `arena.group` (`name = "arena"`), `setBlend(k)`, and `dispose()`; extend additively only with small hooks needed for arena time/pulse/blend/grade integration; dispose all created geometries/materials/resources and detach every group/effect; no new timers/RAF loops or leaked listeners; keep existing swap/app/staging behavior intact. | must |
| FR-12 | Keep the rebuild procedurally bounded: no new dependencies/assets/textures; merge static geometry by material, instance repeated pieces/crowd, cache shared shader materials, avoid per-frame allocations in update/render hooks, keep every non-test module within the 16 KB raw cap (including UI-regression harness), and document/verify structural budgets. | must |
| FR-13 | Add a dedicated deterministic arena evidence probe and sync documentation: capture desktop, phone, and reduced-motion fixed arena views plus idle/big-hit frame-time/console summaries into gitignored `.conductor/evidence/`, summarize paths/results in verification markdown with no hard CI threshold, and add dated arena architecture notes to `conductor/tech-stack.md` and a visual-language note to `conductor/product-guidelines.md`. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Bounded performance: procedural low-poly geometry, merged static meshes, instanced repeated elements/crowd, cached shader materials, and zero per-frame allocations in arena update/render paths; desktop/phone frame-time evidence captured before/after with no hard CI threshold. |
| NFR-2 | Readability and accessibility: neutral enough floor for immediate creature silhouette reading; fighters, shot FX, decals, and paint remain legible under haze/grade; color is never the only carrier; canonical element hues remain distinguishable; DOM/HUD contrast unaffected. |
| NFR-3 | Determinism and testability: seeded crowd/geometry/particle placement and deterministic shader parameters; pure helper math/state tests, reduced-motion/clock tests, structural budget tests, and disposal/lifecycle tests; no wall-clock randomness in the set build. |
| NFR-4 | Maintainability: split rebuilt arena code along clear seams so every non-test client/harness module stays at or under 16 KB raw bytes; no new runtime or dev dependencies; existing exports/import paths preserved where callers depend on them. |
| NFR-5 | Resilience/fallback: missing or failed composer/post-processing falls back to the plain renderer without breaking arena rendering; context loss/restore, hidden-tab pause, interrupted/repeated swap, and `dispose()` remain safe and idempotent. |
| NFR-6 | Truthful evidence and docs: all new visual/frame-time evidence stays under gitignored `.conductor/evidence/20261221-glsl-arena-pass/` (no tracked screenshots), reproducible via the arena probe; docs describe the new architecture/visual rules without stale claims. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Arena build creates a lit Lambert-based floor with deterministic world-space court shader detail (panels/seams, grain, wear, sheen), `receiveShadow` preserved, no textures; browser evidence shows the detail on the neutral slate floor with clean shader compile/console. | FR-1 |
| AC-2 | Painted boundary geometry's inner footprint matches `ARENA_HALF_X`/`ARENA_HALF_Z` (same resolver fence), center emblem/markings render crisply below the FX decal stack (`y < 0.026`), and visual evidence shows no z-fighting or decal clipping. | FR-2 |
| AC-3 | The rebuilt bowl has multiple tiers/fascia/barrier structure replacing the old wall/tier placeholders; no structural geometry intrudes inside the painted rectangle or inside the 8.6-radius show-floor apron; desktop and phone evidence frame the whole bowl without clipping/occlusion of fighters. | FR-3 |
| AC-4 | Backdrop/roof shell and visible broadcast fixtures are present as procedural merged/instanced geometry with the warm-accent/cool-slate identity and no sponsor/asset textures; arena drawable counts stay within the documented structural budget. | FR-4, FR-9 |
| AC-5 | Crowd is built deterministically in one or a few `InstancedMesh` objects across multiple seating bands near the ~320 target, with seeded per-instance variation across two identical builds; no per-spectator Mesh objects exist. | FR-5 |
| AC-6 | Idle evidence shows ambient crowd/haze motion; big-hit/KO-significant moments trigger a bounded crowd/fixture pulse, routine hits do not, reduced motion suppresses/freezes it, and unit tests cover pulse decay/retrigger and gating. | FR-6, FR-9 |
| AC-7 | Venue haze/fog/light-cone/motes are present, time-driven from the shared arena clock, visibly add broadcast atmosphere without masking fighters/paint/decals in desktop/phone evidence, and are fully disposed with the arena. | FR-7 |
| AC-8 | Composer includes an arena-only custom grade pass with teal/amber split-tone, contrast/saturation lift, vignette, and fine grain; it activates/fades only for arena and tests cover blend/uniform updates and fallback when composer is absent. | FR-8 |
| AC-9 | Visual review confirms clean broadcast bowl with ranch warmth, readable fighter/elemental-FX silhouettes and decals, distinguishable canonical element hues, and no changes to the single-sourced element hue/glyph contract. | FR-9, NFR-2 |
| AC-10 | Unit tests confirm shared-clock arena time freezes identically under reduced motion, hidden-tab pause/resume does not snap, pulses are suppressed under reduced motion, swap remains instant under reduced motion, and no new camera shake/flash was added. | FR-10 |
| AC-11 | `buildArena` contract/`group.name === "arena"`/`setBlend` clamping/disposal are preserved; repeated create/dispose leaves no arena children/resources/listeners; composer fallback, interrupted swaps, and existing arena/swap/app/staging tests pass. | FR-11, NFR-5 |
| AC-12 | `bun run verify && bun run build` passes; all non-test client and harness modules are <=16 KB; package manifests add no dependencies/assets; structural budget tests and no-per-frame-allocation checks pass; before/after desktop+phone frame-time summaries are recorded without a CI threshold. | FR-12, NFR-1, NFR-3, NFR-4 |
| AC-13 | Dedicated `arena-evidence.ts` probe reproduces desktop/phone/reduced fixed views and idle/big-hit frame-time/console summaries under gitignored `.conductor/evidence/20261221-glsl-arena-pass/`; verification markdown summarizes results/paths; `tech-stack.md` and `product-guidelines.md` contain the dated arena notes; no evidence screenshots are tracked. | FR-13, NFR-6 |

## Edge Cases

- Composer/post-processing unsupported at boot or fails at runtime (context loss): plain renderer fallback still draws the complete arena set without throwing every frame; grade is simply absent.
- Reduced motion enabled at boot or toggled mid-fight: arena ambient clock freezes at current time without reset, pulses/flare are suppressed, swap uses instant cuts, static geometry/haze/grade remain visible.
- Hidden tab or paused frame loop: time resumes with dt=0 semantics; crowd/haze/motes do not jump; pulse decay clamps to elapsed dt and resets safely after long gaps.
- Interrupted/repeated enter/exit swap: blend stays clamped, grade/haze/fixture visibility stays consistent, no orphaned meshes/materials/listeners from an interrupted transition.
- Rapid or overlapping big hits / double-KO: pulse strength retrigger is capped and decays cleanly; no runaway brightness/bloom or stuck glow after exit.
- Phone framing at 393px and desktop framing: rebuilt outer bowl/roof stays outside near-plane/camera orbit envelope; no geometry blocks the fight or overlaps HUD action area; same density/seed policy across viewports (no DPR branching).
- Boundary/floor layering: floor stays at y=0, painted details at/below 0.02, FX decals remain above at 0.026+, no z-fighting; no structural mesh inside painted rectangle.
- Crowd count/placement edge: deterministic seed placement never puts spectators inside the show floor/apron, on top of wall/roof geometry, or outside seating bands; target count is bounded and tunable.
- Shader/material cache collisions: custom floor/grade materials use distinct program cache keys/defines; shared materials are disposed only once by arena/owner teardown.
- Module-size pressure: new arena modules and `arena-evidence.ts` stay under 16 KB; if the probe grows, split pure report/helper modules before crossing the cap.

## Dependencies

- **Tracks:** none required before start. Predecessor context: `20261220-glsl-living-ranch` (merged) and `20261221-glsl-elemental-fx` (merged) establish GLSL, reduced-motion, evidence, and floor-decal conventions this track builds on.
- **External:** none (no new assets, services, credentials, or dependencies).

## Open Questions & Assumptions

- **Question:** None — the interview resolved scope, art direction, motion, evidence, and integration choices.
- **Assumption:** Exact palette values, panel scale, fixture counts, haze/grade strengths, and target crowd count (~320) will be tuned during implementation and visual evidence while preserving the specified character and contracts.
- **Assumption:** Arena ambient shader time follows the existing shared frame/atmosphere clock so reduced motion and hidden-tab pause semantics stay consistent; transient pulse decay uses a small additive frame update hook without adding timers/RAF loops.
- **Assumption:** "Big-hit/KO-significant moments" map to existing big-hit callback/KO step signals with minimal additive hooks; no new gameplay event system or event semantics are introduced.
- **Assumption:** The cinematic teal/amber split-tone is tuned with evidence to preserve fighter/FX/decal legibility and distinguishable canonical element hues; readability wins if a grade value conflicts (exact values remain tunable).
- **Assumption:** The new evidence probe captures a deterministic seeded arena session with fixed desktop 1280x800, phone 393x852, and reduced-motion views; baseline is captured before the visual changes and after is captured at completion; both live under gitignored `.conductor/evidence/20261221-glsl-arena-pass/`.
- **Assumption:** The existing `.conductor/` gitignore already keeps the new evidence untracked; if any evidence path would become tracked, implementation adds a targeted ignore rule rather than committing generated media.
- **Assumption:** No HUD/DOM/camera/audio/FX behavior changes are required; any minimal wiring changes in `scene-setup.ts`, `scene/frame.ts`, `scene.ts`, `app/arena.ts`, `staging.ts`, or `main.ts` remain additive and preserve existing public contracts.

## References

- Roadmap item: `conductor/roadmap.md` (RM-34; linked to this track during promotion).
- Product guidelines: `conductor/product-guidelines.md` (Visual Language, palette, readability, reduced motion, mobile bar).
- Workflow and module-size/verification rules: `conductor/workflow.md`.
- Current arena scene: `apps/client/src/arena.ts`, `apps/client/src/arena-scale.ts`.
- Scene/frame/swap wiring: `apps/client/src/scene-setup.ts`, `apps/client/src/scene/frame.ts`, `apps/client/src/scene.ts`, `apps/client/src/swap.ts`, `apps/client/src/main.ts`, `apps/client/src/app/arena.ts`, `apps/client/src/staging.ts`.
- Floor shader precedent: `apps/client/src/atmosphere/ground.ts`; shared shader helpers: `apps/client/src/atmosphere/shader-utils.ts`; shared clock: `apps/client/src/atmosphere/controller.ts`.
- Prior GLSL tracks: `conductor/archive/20261220-glsl-living-ranch/`, `conductor/archive/20261221-glsl-elemental-fx/`.
- FX floor-decal contract: `apps/client/src/fx/decal.ts`, `apps/client/src/fx/fx-data.ts`.
- Evidence precedents: `scripts/ui-regression/atmosphere-evidence.ts`, `scripts/ui-regression/fx-evidence.ts`.
