# Add a GLSL elemental FX layer with Fresnel cores, flowing trails, impact rings, and procedural floor decals

> Stability: Requirement IDs are stable once approved. Changes require an explicit spec revision.

## Overview

Add a custom GLSL shader layer to arena battle FX across projectile cores, trails, impact rings, the tier-4 charge orb, and floor decals. The layer replaces flat basic-material rendering with Fresnel-lit, animated, element-specific shader materials while preserving move identity, Element hue contracts, reduced-motion behavior, and bounded performance. Arena environment work (RM-34) and evolution overlays (RM-35) remain out of scope.

## Problem / Motivation

- Battle projectiles, bursts, charge orbs, and decals currently use basic-material geometry under a three.js bloom pass.
- The ranch already has a deterministic GLSL atmosphere stack (`apps/client/src/atmosphere/*`), but arena combat has no custom shader language.
- There is no element-specific procedural visual read for cores, trails, impact rings, or floor marks, and decals are flat basic-material circles and rings.
- This track closes that visual opportunity using the existing FX architecture rather than adding textures, assets, or dependencies.

## Goals & Success Metrics

- All six elements plus the neutral fallback have visibly distinct GLSL treatment across cores, trails, impacts and rings, and floor decals.
- Shader time follows the shared `EffectLoop`, freezes under hit-stop and hidden-tab pause, and freezes while existing reduced-motion suppression remains intact.
- Move identity (`SHOT_LOOKS`, `MOVE_SHOT_LOOK`, bursts, choreography) is preserved; trail geometry may move to shader-driven ribbons where it improves the read.
- No new runtime dependencies, textures, or assets; existing effect caps remain enforced; modules stay within the 16 KB client cap.
- Desktop and phone visual evidence plus before and after frame-time measurements are captured with no hard CI frame-time threshold.

## Scope

### In Scope

- Inline GLSL shader modules and materials for arena battle FX: Fresnel projectile cores, flowing trails, impact rings, charge orb, and procedural floor decals.
- Six canonical element modes plus neutral fallback derived from existing element, color, and tint contracts.
- Material-led geometry harmonization, including shader-driven trail ribbons or quad strips.
- Shader clock integration with `EffectLoop` (hit-stop, pause and resume, reduced motion), caching, disposal, and bounded effect caps.
- Unit tests, desktop and phone visual evidence, frame-time evidence, and required documentation sync.

### Out of Scope

- Arena floor, environment, crowd, lighting, haze, or post-grade changes (RM-34).
- Evolution dissolve, reconstruct, or rare-tier shimmer overlays (RM-35).
- Ranch atmosphere changes.
- Move mechanics, sim or replay data, UI or HUD changes, server, save, or API changes, or new visual assets and dependencies.
- Changing element hue assignments or existing effect lifetimes and caps.

## Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | Projectile cores render with a Fresnel shader material (view-angle rim/glow, element/tint-derived color, no textures) across all existing shot geometry families and move overrides. | must |
| FR-2 | Projectile trails use GLSL flowing animation driven by the shared effect clock; trail families and override choices are preserved, with shader-driven ribbon or quad strips allowed instead of segment meshes where it reads better. | must |
| FR-3 | Authored impact and arrival ring effects render with procedural GLSL ring materials honoring existing element, tint, ring-style, lifetime, grounded placement, and burst-cap behavior. | must |
| FR-4 | Floor decals render with procedural GLSL element-specific patterns and deterministic per-spawn variation, retaining existing cap, lifetime, pop and fade lifecycle, stacking, and reduced-motion skip behavior. | must |
| FR-5 | The tier-4 charge orb renders with a Fresnel shader or aura tied to its existing set, clear, and follow lifecycle and reduced-motion suppression. | must |
| FR-6 | Fire, water, plant, electric, earth, and wind each get a distinct shader behavior; unknown or neutral elements use a fallback mode with the existing fallback hue. Colors derive from the existing element and tint pipeline. | must |
| FR-7 | Every shader `uTime` advances from `EffectLoop` elapsed dt; hit-stop and hidden-tab pause freeze animation and resume without snapping; reduced motion freezes shader time while preserving current layer visibility rules. | must |
| FR-8 | Existing per-element and per-move projectile identities and choreography timing remain selected through `SHOT_LOOKS` and `MOVE_SHOT_LOOK`; geometry changes are limited to material replacement and trail ribbons or strips with tests updated appropriately. | must |
| FR-9 | Effects remain within existing caps (`BURST_MAX`, `DECAL_MAX`, projectile counts), reuse cached shader materials and geometry, avoid per-frame allocations, and add no runtime dependencies, textures, or assets. | must |
| FR-10 | Desktop and phone battle evidence covers representative element cores, trails, rings, decals, and reduced motion; before and after frame-time reports are stored under gitignored `.conductor/evidence/` and summarized in verification docs; required docs are synced. | must |

## Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-1 | Shader intensity and palette preserve fighter silhouette readability and arena floor-line contrast under the existing bloom pass; element hues remain single-sourced. |
| NFR-2 | Reduced motion introduces no new animated flow, jitter, flicker, flash, or shake and freezes shader time; hidden-tab pause and hit-stop hold all shader motion. |
| NFR-3 | GPU load stays bounded: finite material variants, cached shaders, no per-spawn shader compilation, no per-frame allocations, and measured desktop and phone frame times reported without a hard CI threshold. |
| NFR-4 | Shader-visible state is deterministic for a given time and seed; pure shader helpers, material selection, caps, lifecycle, and freeze and resume behavior are unit-testable with injected clocks without real timers or network. |
| NFR-5 | Resource disposal is complete on effect end and layer or staging clear; existing `BattleEffects` contracts and test doubles are updated cleanly; non-reduced gameplay timing and behavior are preserved except the intended visual upgrade. |
| NFR-6 | Each non-test client module remains at or under 16 KB raw bytes; no new dependencies or binary assets; shared GLSL helpers are reused or extracted without violating caps. |

## Acceptance Criteria

| ID | Criterion | Verifies |
|---|---|---|
| AC-1 | Projectile cores use Fresnel shader materials for all shot geometry families and move overrides, with colors derived from element and tint contracts; disposal leaves no arena children or leaked materials. | FR-1, FR-8 |
| AC-2 | Trails animate from `EffectLoop` time, show distinct six-element behavior plus fallback, and freeze under hit-stop, pause, and reduced motion without snapping. | FR-2, FR-6, FR-7 |
| AC-3 | Authored impact rings render via shader materials honoring ring style, tint, lifetime, grounding, and `BURST_MAX`, with reduced-motion suppression intact. | FR-3, FR-6, FR-7 |
| AC-4 | Decals use procedural shader patterns with deterministic seed variation and preserve `DECAL_MAX=6`, `DECAL_LIFE_MS=1800`, stacking, pop and fade, reduced skip, and disposal. | FR-4, FR-6 |
| AC-5 | The charge orb uses the Fresnel shader, follows its existing set, clear, and follow lifecycle, skips under reduced motion, and disposes cleanly. | FR-5, FR-6 |
| AC-6 | All six canonical elements map to distinct shader modes; unknown or neutral input uses the fallback hue and mode; color values come from existing element and tint derivation. | FR-6 |
| AC-7 | Fake-clock tests show shader time advancing, freezing under hit-stop and hidden-tab pause, resuming without snap, and freezing under reduced motion; repeated spawn and clear cycles leave no leaked children or uncached material growth. | FR-7, NFR-2, NFR-4, NFR-5 |
| AC-8 | Existing `SHOT_LOOKS` and `MOVE_SHOT_LOOK` selection, arc, charge, and timing behavior, and effect caps remain intact; any trail-ribbon or mock updates are reflected in passing tests. | FR-8, NFR-5 |
| AC-9 | No new dependencies, textures, or assets; module-size tests pass; desktop and phone frame-time before and after evidence is captured with zero console errors and summarized in verification markdown. | FR-9, FR-10, NFR-1, NFR-3, NFR-6 |
| AC-10 | Desktop and phone screenshots cover cores, trails, rings, decals, six elements, and reduced motion; gitignored evidence paths are cited in verification docs; required tech-stack and product-guidelines notes are synced. | FR-10, NFR-1, NFR-2 |

## Edge Cases

- Unknown element or custom tint (`EARTH_DUST_TINT`, etc.): the fallback mode must still honor the supplied tint.
- Cap saturation (`BURST_MAX=8`, `DECAL_MAX=6`, rapid multi-projectile fire): FIFO eviction disposes geometry and instances without disposing shared cached materials still in use.
- Hit-stop or tab pause triggered mid-flight, mid-ring, or mid-decal: all shader time freezes and resumes continuing from the same phase.
- Reduced motion toggled during an active fight: shader time freezes and suppression rules apply; no new flash, shake, rings, or decals appear.
- Invalid or non-finite dt: shader time ignores non-finite or negative advances without corrupting uniforms.
- Repeated fights or returning to the ranch: `clear` and `disposeAll` remove all shader meshes and release owned resources; there is no growth across fights.
- WebGL shader compile: materials use standard three.js shader constructs with no optional extensions, compiling cleanly in the browser matrix with zero console errors.

## Dependencies

### Tracks

- None active. Builds on completed `20261220-glsl-living-ranch` (shader utilities, clock, reduced-motion and evidence precedent), `20261221-ui-harness-structure` (16 KB caps and UI harness structure), and existing FX and atmosphere modules.

### External

- three.js `ShaderMaterial`, existing `apps/client/src/atmosphere/shader-utils.ts` GLSL helpers, `EffectLoop`, and the UI regression harness. No new external dependencies.

## Open Questions & Assumptions

- **Assumption:** Fresnel cores use existing core geometries with a shared parameterized shader material family; exact shader math, octave counts, and intensities are implementation-tuning details settled during visual review.
- **Assumption:** Impact ring shaders replace or augment the authored burst ring and flash presentation while preserving existing burst fragment behavior, styles, and caps; exact mapping to `ring` flags and tints is settled in the plan.
- **Assumption:** The indicative element language (fire ember veins, water ripples and caustics, plant growth motes, electric arcs and jitter, earth grit and cracks, wind swirls) guides the six modes but is not pixel-pinned.
- **Assumption:** Existing effect caps and lifetimes remain unchanged; reduced motion keeps current layer suppression plus freezes shader time; evidence stays in gitignored `.conductor/evidence/`.
- **Open questions:** None unresolved after the interview.

## References

- `conductor/roadmap.md` — RM-33
- `conductor/product-guidelines.md` — visual language, element hue contract, reduced motion
- `conductor/archive/20261220-glsl-living-ranch/{spec.md,plan.md,verification/}`
- `apps/client/src/fx/*`, `apps/client/src/move-fx/*`, `apps/client/src/staging-fx.ts`
- `apps/client/src/atmosphere/{shader-utils,controller,sky}.ts`
- `conductor/workflow.md` — visual layer, module caps, verification gates
