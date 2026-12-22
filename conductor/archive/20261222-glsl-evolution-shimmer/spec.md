# Add GLSL evolution dissolve/reconstruct and rare-tier cosmetic shimmer overlays - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Add a client-side procedural GLSL layer for two player-visible moments. Growth evolutions gain a texture-free voxel dissolve/reconstruct around the existing asynchronous rig swap, while creatures carrying the rare `gilded` cosmetic tier gain a subtle gilded glint and Fresnel sheen on the ranch and in arena fights. The work extends the existing Lambert materials and shared scene clock, preserves every current ceremony and rendering contract, and adds deterministic visual/frame-time evidence.

## Problem / Motivation

Evolution is the marquee growth moment, but today it is a scalar emissive glow plus a scale swell and an asynchronous rig swap. It does not yet use the procedural GLSL language established by the living ranch, elemental FX, and broadcast arena tracks. Rare cosmetic tiers such as `gilded` exist in voxel DNA/palettes, but the only extra treatment is static palette variation, so a gilded pet does not visibly feel rare in the places players watch it: the ranch and the arena.

Leaving these gaps weakens the visual payoff of evolution and rare-tier rolls, and leaves the creature surface as the last major 3D surface not using deterministic procedural shader treatment. The work must stay lightweight, readable, reduced-motion safe, and free of new assets, textures, or dependencies.

## Goals & Success Metrics

- **Goal:** Growth evolutions read as a procedural GLSL dissolve-out and reconstruct-in around the existing swap, with a Fresnel edge and voxel-scale noise, without changing ceremony timing or contracts.
  - **Metric:** Unit tests pin the shader envelope, phase handoff, reduced-motion instant swap, contract callbacks, and reset paths; desktop and phone evidence captures the dissolve/reconstruct around a real growth evolution.
- **Goal:** `gilded` creatures visibly shimmer on the ranch and in arena fights through a subtle glint plus Fresnel sheen, while non-gilded creatures remain visually unchanged.
  - **Metric:** Rarity-mapping tests prove only mapped gilded rarity activates the overlay; evidence captures gilded versus non-gilded on desktop and phone, including the reduced-motion static sheen.
- **Goal:** The layer remains bounded and predictable: material-led shader injection, deterministic clocks/noise, no new runtime assets or dependencies, all non-test modules within the 16 KB raw-byte cap, and measured frame-time evidence with no hard CI threshold.
  - **Metric:** `bun run verify && bun run build` passes, module-size tests pass, and an evidence probe records before/after frame-time summaries plus screenshots in gitignored `.conductor/evidence/20261222-glsl-evolution-shimmer/`.

## Scope

### In Scope

- Procedural GLSL dissolve/reconstruct for growth evolutions (baby to juvenile and juvenile to champion), driven by voxel-scale deterministic noise with a bright Fresnel edge, covering the existing asynchronous rig swap.
- A gilded-only, extensible rarity-to-shimmer mapping driven by the existing voxel DNA `rarity` data, with subtle deterministic glints and a gentle warm Fresnel sheen.
- Shimmer on the active ranch pet and on arena combatants (both sides); non-gilded creatures and stable/gallery/preview renders stay unchanged.
- Material-led injection into existing `MeshLambertMaterial` instances, preserving vertex colors, branch tint, palette capture, hit-flash color restore, lighting, shadows, and fog.
- Shared scene/atmosphere clock integration, hidden-tab pause behavior, reduced-motion freeze behavior, deterministic shader helpers, lifecycle cleanup, updated test doubles, dedicated visual evidence, and doc sync.

### Out of Scope

- The graduation send-off ceremony, which reuses the evolution machinery only for its walk-to-center/glow/settle farewell; it keeps its existing behavior and gains no dissolve/reconstruct.
- Changes to `@apex/sim`, save shape, rarity roll odds, voxel templates/palette generation, new rarity tiers, or gameplay data.
- Shimmer in stable/gallery/preview renders, HUD/DOM, or non-scene UI.
- Combat FX tables/layers, ranch or arena environment geometry, camera choreography/director, audio, input, or RM-36 post-processing.
- New textures, bitmap assets, runtime dependencies, or unrelated cleanup/repo debt.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Growth evolutions apply a procedural GLSL dissolve-out to the outgoing rig and a reconstruct-in to the incoming rig, using deterministic voxel-scale noise and a Fresnel edge, integrated with the existing glow/swap/settle choreography. Graduation send-off keeps its current behavior with no dissolve/reconstruct. | must |
| FR-2 | The visual envelope covers the existing asynchronous rig swap: the outgoing rig dissolves before/at the swap and the replacement rig reconstructs when it mounts; slow, superseded, failed, or cancelled rebuilds never strand the `onDone` callback, leave uniforms stuck, or show a snap/pop. | must |
| FR-3 | `gilded` DNA rarity activates a subtle deterministic glint plus warm Fresnel sheen through an extensible rarity-to-look map; only `gilded` is mapped now, and non-gilded or unmapped rarities remain visually unchanged. | must |
| FR-4 | The gilded shimmer applies to the active ranch pet and to arena combatants on either side when their built rig DNA carries a mapped rarity; stable, gallery, and preview renders remain static. | must |
| FR-5 | Both effects are injected into the existing creature `MeshLambertMaterial`s without adding overlay meshes, shells, textures, or assets; vertex colors, branch tint, palette capture, hit-flash color restore, lighting, shadows, and fog remain correct. | must |
| FR-6 | Shader time and effect progress use the existing frame/atmosphere clock; hidden-tab pause and clamped/large dt hold or freeze progression without snapping. Reduced motion freezes shader time, skips evolution dissolve in favor of the existing instant swap, keeps a static gilded sheen without twinkle motion, and adds no shake or flash. | must |
| FR-7 | Deterministic shader/noise helpers and lifecycle cleanup cover rig disposal, rebuild replacement, arena clear, evolution settle/cancel, scene teardown, and repeated runs; no per-frame allocations or unbounded state growth are introduced, and test doubles compile with the updated contracts. | must |
| FR-8 | The track adds a dedicated deterministic evidence probe for growth evolution and gilded shimmer (desktop, phone, reduced-motion states) and syncs `conductor/tech-stack.md` and `conductor/product-guidelines.md` with the delivered behavior. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Bounded GPU cost and draw calls: reuse existing materials/meshes, keep uniforms and caps bounded, cache shader programs, and avoid per-frame allocations or scene-graph searches. No new runtime dependencies, textures, or bitmap assets. Desktop and phone frame-time evidence is recorded with no hard CI threshold. |
| NFR-2 | Preserve readability and visual identity: silhouettes, vertex colors, branch tint, hit-flash restoration, shadow/fog composition, and canonical palette hues remain legible. Gilded shimmer is subtle, not a constant flash, and color is never the sole carrier of game meaning. |
| NFR-3 | Reduced motion and hidden-tab behavior follow the existing accessibility contract: freeze shader time/progress, skip dissolve/reconstruct in favor of the instant swap, keep static gilded sheen, suppress twinkle motion, and introduce no new camera shake or flashes. |
| NFR-4 | Deterministic, unit-testable behavior: pure helpers for shader math/envelopes/rarity mapping; no wall-clock or `Math.random()` inside shader progress; clocks are injectable/testable and produce repeatable results. |
| NFR-5 | Module and harness limits: every non-test client and UI-regression module stays at or below 16 KB raw bytes; evidence probe modules are deterministic, credential-free, and use gitignored output. |
| NFR-6 | Failure and resource safety: failed/superseded rebuilds, mid-ceremony day straddles, `clearEvolution`, arena clear, and teardown reset effect state without throwing, leaking materials/uniforms, or stranding callbacks. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Both growth evolution transitions (baby to juvenile, juvenile to champion) execute dissolve-out then reconstruct-in with a Fresnel edge; graduation send-off shows no dissolve/reconstruct. | FR-1 |
| AC-2 | Existing walk/glow/settle timings, swap trigger, and `onDone` behavior are preserved; late/superseded/failed rebuild and `clearEvolution` reset the visual state and never leave a snap or stuck shader. | FR-2 |
| AC-3 | A unit test proves the rarity-to-look table maps `gilded` to the glint+Fresnel look, ignores unknown/non-gilded rarities, and leaves non-gilded creatures untouched. | FR-3 |
| AC-4 | Ranch active-pet and arena-combatant tests cover gilded and non-gilded builds on both sides; stable/gallery/preview paths do not receive the animated shimmer overlay. | FR-4 |
| AC-5 | Material tests confirm injected Lambert shaders preserve vertex colors, branch tint, hit-flash base-color restore, shadows, and fog, with no extra meshes/textures/assets. | FR-5 |
| AC-6 | Clock/reduced-motion tests confirm hidden-tab pause/freeze, dt clamping without snap, instant swap under reduced motion, static gilded sheen without twinkle, and no new shake/flash. | FR-6 |
| AC-7 | Lifecycle/determinism tests cover rig replacement, arena clear, evolution settle/cancel, scene teardown, repeated runs, no per-frame allocation, and updated test doubles. | FR-7 |
| AC-8 | The dedicated evidence probe produces before/after screenshots and frame-time JSON under gitignored `.conductor/evidence/20261222-glsl-evolution-shimmer/`, docs sync is updated, and `bun run verify && bun run build` plus module-size checks pass. | FR-8 |

## Edge Cases

- Rebuild resolves before the swap, after the swap, is superseded by a newer rebuild, or rejects; the outgoing rig must not vanish permanently, the incoming rig must reveal cleanly, and `onDone` must still settle normally.
- `clearEvolution` or a plain `setCreature` arrives mid-ceremony; effect ramps reset inert and no old uniforms remain bound to disposed materials.
- Mid-ceremony day straddle/dismissal and hidden-tab pause/large-dt resume; progression freezes or clamps rather than snapping.
- Graduation send-off reuses the evolution ceremony entry point with no stage change; it must keep current behavior and never trigger dissolve/reconstruct.
- Reduced-motion preference toggles before, during, or after a ceremony; active effect clamps to the inert/static state without new motion.
- DNA has no rarity, multiple rarity entries, or an unknown rarity id; only mapped `gilded` activates shimmer.
- Both arena combatants are gilded, or `clear()` runs while shimmer is active; each material disposes cleanly and no overlay remains.
- Hit flash and branch tint occur while shimmer is active; color restore returns the tinted base rather than the pre-branch color.
- Shader time/progress starts inert before the first frame and after disposal; no NaN/Infinity reaches uniforms.

## Dependencies

- **Tracks:** none.
- **External:** none. Reuses existing three.js, `@apex/voxel` DNA rarity, shared procedural shader helpers, the scene/atmosphere clock, and existing UI-regression evidence tooling; no new dependencies or assets.

## Open Questions & Assumptions

- **Assumption:** Existing walk/glow/settle timings, swap frame, `startEvolutionCeremony` / `onDone`, and `clearEvolution` contracts remain unchanged. The dissolve/reconstruct is a visual envelope that fits the existing glow/settle windows; a slow async rebuild holds the handoff rather than extending ceremony timing. Graduation send-off keeps its current path.
- **Assumption:** The existing rare tier is identified by `gilded` in the built creature DNA `rarity` array; only that mapping is authored now, behind an extensible table.
- **Assumption:** "Ranch + arena" means the active ranch pet and arena combatants on both sides; stable/gallery/preview renders remain unchanged.
- **Assumption:** Reduced motion freezes shader time and keeps a static gilded sheen without twinkle motion; evolution uses the existing instant swap with no dissolve/reconstruct.
- **Assumption:** Evidence is stored under gitignored `.conductor/evidence/20261222-glsl-evolution-shimmer/` and summarized in verification markdown; frame-time measurement is reported without a hard CI threshold.

## References

- `conductor/roadmap.md` - RM-35 row and neighboring GLSL tracks.
- `conductor/product-guidelines.md` - procedural GLSL/no bitmap assets, rare cosmetic tiers, readability, reduced motion, mobile bar.
- `conductor/workflow.md` - verification strategy, phase commands, 16 KB module cap, evidence rules.
- `conductor/archive/20261220-glsl-living-ranch/`, `conductor/archive/20261221-glsl-elemental-fx/`, `conductor/archive/20261221-glsl-arena-pass/` - procedural GLSL and evidence precedents.
- Code: `apps/client/src/scene-logic/evolution.ts`, `apps/client/src/ranch/{frame,mount,poses,api,state,types}.ts`, `apps/client/src/creature.ts`, `apps/client/src/roster.ts`, `apps/client/src/scene-utils.ts`, `packages/voxel/src/{sample,schema}.ts`, `apps/client/src/atmosphere/{shader-utils,controller}.ts`, `scripts/ui-regression/{fx-evidence,arena-evidence}.ts`.
