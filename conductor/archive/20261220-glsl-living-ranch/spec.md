# Elevate the ranch with a GLSL sky, moss ground detail, instanced grass wind, and pollen motes — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Replace the ranch's minimal golden-hour presentation with a bold, fully art-directed atmosphere: a dramatic custom sky shader with a strong solar glow, layered drifting cloud strata, horizon atmosphere, and anti-banding dithering; a custom stylized ground shader with rich procedural moss/terrain variation and visible creature grounding; full-density deterministic clusters of wind-swept instanced grass framing a clear central play space; and luminous drifting pollen/dust motes. The ranch lighting rig and fog are retuned to support the new palette, giving the creature a noticeably new lit presentation while preserving silhouette readability. The atmosphere may depart from the current amber/navy look and has full creative freedom within the ranch set.

## Problem / Motivation

Today the ranch sky is a two-stop gradient shader, the ground is a single flat Lambert color, and there is no grass or pollen life. The scene reads clean but under-authored compared with the "cozy creature ranch" pitch. The user explicitly wants an ambitious creative pass — full palette freedom, a custom stylized ground, and a new ranch lighting mood — rather than a conservative polish. Leaving it flat misses an opportunity to make the core raising space feel memorable and distinct while reusing existing Three.js/GLSL capabilities with no new dependencies.

## Goals & Success Metrics

- **Goal:** Deliver a striking, cohesive new ranch atmosphere with layered sky, rich custom ground, lush grass, pollen, and retuned lighting/fog.
- **Metric:** Desktop and phone screenshots clearly show all four atmosphere layers and the new lighting mood with no console errors; tests and full verification pass; reduced-motion mode freezes all ambient shader animation; the creature remains clearly readable and visibly grounded.
- **Goal:** Keep the work shader-driven, deterministic, and maintainable.
- **Metric:** Seeded grass/pollen placement is identical across sessions; new modules stay within the 12 KB cap; no new dependencies; no brittle CI timing threshold.

## Scope

### In Scope

- New shared shader utilities/palette/time uniforms with a reduced-motion freeze and deterministic noise/hash.
- Upgraded custom sky shader and a custom stylized ground shader.
- Full-density instanced grass clusters with vertex-shader wind and a clear central play clearing.
- Full-density pollen/dust motes with drift and subtle shimmer.
- Retuned ranch lighting rig colors/intensities and fog to support the new atmosphere.
- Preservation of creature grounding shadow on the new ground.
- Tests, visual evidence, before/after frame-time sampling, and documentation sync.
- Creative reskin of the ranch set; ranch lighting may alter how the creature is lit.

### Out of Scope

- UI token/panel redesigns, arena visual/fog/lighting/post changes, or element hue contract changes.
- Redesigning creature vertex-color classes or AO behavior.
- Adaptive quality caps or density reduction by viewport — full density everywhere; deeper performance optimization is a future track.
- Hard automated CI FPS thresholds.
- New runtime dependencies.
- Combat FX, evolution/cosmetic shader overlays, or other roadmap tracks.
- Gameplay, simulation, save, server, or input behavior changes.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | The ranch sky is a custom shader with a bold atmospheric color story, visible solar glow/halo, layered procedural cloud strata with slow drift, horizon haze/transition, and anti-banding dithering. | must |
| FR-2 | The sky remains a seamless horizon backdrop: its low band blends into ranch fog with no visible dome seam and hides/blends correctly during arena cross-fade. | must |
| FR-3 | The flat Lambert ground is replaced by a custom stylized ground shader with rich multi-scale world-space procedural moss/terrain variation, coherent stylized surface lighting, and seamless distance/fog fade to the horizon. | must |
| FR-4 | The custom ground visibly grounds the creature with a soft readable shadow/contact shadow that tracks the creature through movement and evolution. | must |
| FR-5 | Full-density deterministic instanced grass forms lush wind-swept clusters framing the play space and scenery ring while leaving the central creature clearing readable; vertex-shader wind provides coherent gust/wave motion; grass belongs to the ranch set and hides/blends out with arena transition. | must |
| FR-6 | Full-density luminous pollen/dust motes drift slowly through sunlit pockets with subtle shimmer, belong to the ranch set, do not obscure the creature, and hide/blend out with arena transition. | must |
| FR-7 | Ranch lighting rig colors/intensities and fog are retuned with the new atmosphere; the creature's lit presentation may change, while its vertex-color/AO identity remains intact and silhouette readability is preserved. | must |
| FR-8 | Shader time/palette/utilities are shared and deterministic; ambient time advances smoothly from the frame clock without jumps; no per-frame allocation or unseeded randomness drives scene placement. | must |
| FR-9 | When reduced motion is active (in-game setting or `prefers-reduced-motion`), all new ambient shader animation freezes — cloud drift, grass sway, pollen drift/shimmer, and any ambient flicker/grain — while the static composition remains complete. | must |
| FR-10 | UI, arena visuals/lighting/fog/post, element type hues, and existing scene lifecycle/cross-fade/disposal behavior remain unchanged; the arena never shows ranch grass/pollen/sky/ground. | must |
| FR-11 | Verification covers shader helpers, seed/placement/clearance/density, reduced-motion freeze, ranch/arena visibility lifecycle, tests, full `verify`/build, UI smoke, desktop/phone screenshots with clean console, and measured before/after frame-time evidence without a hard CI threshold. | must |
| FR-12 | Relevant docs (tech stack / workflow / README or product guidance where stale) reflect the new shader modules, atmosphere, palette freedom, and full-density/future-performance note. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No new runtime or dev dependencies; use existing Three.js and GLSL tooling. |
| NFR-2 | All new client modules respect the 12 KB raw-byte module cap; shader helpers and palette constants are split cleanly rather than embedded in oversized host modules. |
| NFR-3 | Placement and generated geometry are deterministic; the same seed/config produces identical grass/pollen layout on every load. |
| NFR-4 | Full density is identical across desktop and phone viewports. Measured before/after frame-time samples on both are recorded and disclosed; no hard CI threshold gates the change. |
| NFR-5 | Accessibility and readability: reduced-motion freezes ambient animation, the 393px/mobile layout stays clean, HUD/gameplay remains unobstructed, and the creature silhouette reads against the new palette. |
| NFR-6 | Explicit color management remains intentional (`NoToneMapping` unless all palettes are deliberately retuned together); supported desktop/phone runs produce no shader compile errors or console spam. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Desktop and phone ranch screenshots show the new sky with visible solar glow, layered drifting clouds, horizon atmosphere, and no visible banding or dome seam. | FR-1, FR-2 |
| AC-2 | The new custom ground visibly shows rich world-space stylized variation without obvious tiling and fades cleanly into the horizon. | FR-3 |
| AC-3 | A soft readable creature grounding shadow is visible on the new ground and follows the creature/evolution state. | FR-4 |
| AC-4 | Grass placement is deterministic, full-density on desktop and phone, frames a clear central clearing, animates via vertex-shader wind, and is absent/blended out in arena mode. | FR-5, FR-10 |
| AC-5 | Pollen/dust motes are deterministic, full-density, visibly drifting/shimmering without obscuring the creature, and absent/blended out in arena mode. | FR-6, FR-10 |
| AC-6 | Retuned ranch lighting/fog produces the new mood while creature silhouette readability holds; UI tokens, element hues, and arena visuals remain unchanged. | FR-7, FR-10 |
| AC-7 | Shared time/palette code is deterministic and jump-free; enabling reduced motion freezes cloud, grass, pollen, and ambient shimmer animation at a complete static composition. | FR-8, FR-9 |
| AC-8 | Shader/placement/lifecycle tests pass; full `verify` + build, module caps, UI smoke, and desktop/phone clean-console checks pass; before/after frame-time evidence is recorded without a CI threshold. | FR-11 |
| AC-9 | Docs are updated to match the shader modules, new atmosphere/palette freedom, and full-density/future-performance note. | FR-12 |

## Edge Cases

- **Live reduced-motion toggle:** turning reduced motion on/off mid-session freezes/unfreezes ambient animation without re-seeding or resetting the scene.
- **Arena cross-fade:** grass, pollen, sky, and custom ground hide/blend with the ranch set without popping, remaining visible in arena, or breaking return to ranch.
- **Tab hide/resume or long frame gap:** shader time does not jump abruptly; ambient animation resumes smoothly.
- **Camera orbit/zoom/resize:** world-space ground/grass detail stays anchored; the horizon/fog seam remains invisible; sun glow/clouds compose well on desktop and narrow phone orientations.
- **Creature movement/evolution/resize:** grounding shadow stays readable and attached; grass clears the creature and does not clip through it.
- **Unsupported WebGL:** existing WebGL-unavailable failure plate remains the behavior; shader/material creation failure must not crash scene setup or spam errors in supported browsers.
- **Repeated scene setup/teardown:** all new geometries, materials, uniforms, and particle resources are disposed with the scene without leaks.
- **Arena visibility:** none of the new ranch atmosphere objects render or affect arena fog/lighting after transition.

## Dependencies

- **Tracks:** none.
- **External:** none (no new dependencies, assets, textures, or credentials required).

## Open Questions & Assumptions

- **Assumption:** Creative palette direction is delegated to implementation/review; the atmosphere may substantially depart from the old amber/navy look, judged on visual cohesion and readability rather than fixed hue values.
- **Assumption:** "Ranch + global lighting/creature impact" permits changing ranch lighting/fog and thus how creatures are lit, but does not permit redesigning creature vertex colors/AO, element type hues, UI tokens, or arena visuals in this track.
- **Assumption:** Full density is identical everywhere; any performance concern is documented for a future track, while this track still proves functional correctness and measured evidence rather than an automated timing gate.
- **Assumption:** The custom stylized ground may use simplified/fake lighting rather than matching the Lambert rig exactly, but must keep a visible creature grounding shadow and a seamless fog/horizon transition.
- **Assumption:** Reduced motion freezes all new ambient shader animation while preserving a rich static composition.

## References

- [Roadmap RM-32](../../roadmap.md)
- [Ranch scene setup](../../../../apps/client/src/scene-setup.ts)
- [Product guidelines](../../product-guidelines.md)
- GLSL visual analysis and recommendations in the tower planning thread
