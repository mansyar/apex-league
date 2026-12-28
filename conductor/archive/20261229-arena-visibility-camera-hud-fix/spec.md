# Fix Arena Visibility, FX Scale, Camera Framing, and Mobile Battle HUD Collisions — Specification

> **Stability note:** `FR`, `NFR`, and `AC` IDs are stable. Withdrawn items are marked and never renumbered.

## Overview

Client-presentation fix track resolving the P0 and critical P1 findings from Antigravity Neon's 2026-12-29 critique of the shipped arena (`main` / `d7e93d96`). The goal is a legible, unoccluded broadcast watch on desktop and the 393 px Mobile Bar, without touching simulation math, voxel geometry, save schema, or Live PvP wire protocol. Neon's full critique and phased resolution plan are committed at `docs/reviews/2026-12-29-antigravity-neon-arena-critique.md`.

## Problem / Motivation

The arena has strong engineering scaffolding (clean GPU disposal, workerized voxel assembly, single-sourced element hues, 267 passing targeted unit tests), but on screen four compounding regressions damage every Cup and Spar fight:

1. A 62% near-black Espresso scrim covers the 3D canvas during every Cup and Spar fight, burying the rebuilt bowl, fighters, floor shader, and split-tone grade, while Live PvP omits the scrim.
2. Legacy FX dimensions were never rescaled after `arena-scale.ts` shrank creatures to `0.29–0.48` world units: projectiles launch ~2× above heads, burst flash shells reach 3.17 world units (~8× fighter size), and telegraph wedges overshoot the court.
3. Spectator renders fighters as ~14 px (phone) / ~30 px (desktop) specks; Cinematic and Broadcast are near-identical hard-cutting eye-level shots with fighter interpenetration and a 700 ms entry snap.
4. `.spar-chips` collides with the `Apex feed` lower-third on `393×852`, `852×393`, and desktop with the battle log open; mobile controls are 26–30 px and critical HUD labels are 7.5–10 px.

Additionally, `staging.ts` never passes `pref` into `createDenseStage` (leaving `reduced-flash.ts` dead at runtime), `setPaused` leaves fighter/action RAF loops running, and 120 ms movement filler wipes out announcer impact callouts.

## Goals & Success Metrics

- Zero dark scrim over Cup/Spar canvases; stable bloom that never washes out court paint.
- FX proportional to `MM_TO_WORLD = 0.0008`; no viewport white-out in any camera or orientation.
- Fighters legible in Spectator (≥75 px desktop, ≥55 px at 393×852) with distinct smooth Cinematic/Broadcast framing and zero clinch interpenetration.
- Zero battle-HUD overlay collisions and ≥44 px interactive arena controls across all required viewports; no HUD text below 11 px.
- Reduced motion, pause, hit-stop, and `dt` clamp contracts hold; automated UI regression guards the layout.

## Scope

### In Scope

- **FR-1 — Remove dark scrim and retune bloom/paint:** Remove the 62% near-black scrim from `.cup-overlay.cup-battling` and `.app-in-arena .spar-overlay`; raise `UnrealBloomPass` threshold from `0.72` to ~`0.88` (strength ~`0.26`) and temper `ARENA_PALETTE.floorLine` / barrier trim emissive so only intentional emissives and elemental FX bloom (P0-1).
- **FR-2 — Rescale FX to fighter scale:** Derive `SHOT_ORIGIN_Y`, `SHOT_TARGET_Y`, `PROJECTILE_RADIUS`, and `PROJECTILE_ARC` from `MM_TO_WORLD = 0.0008` / fighter `bodyHeight`; cap `flashShell` world radius at ≤0.42 units with soft falloff; clip telegraph wedges inside the painted court (P0-2).
- **FR-3 — HUD layout, touch targets, typography:** Build a non-overlapping bottom HUD/controls lane for Spar and Cup (including log-open and `.cup-boss-intro` clearance); enforce ≥44 px touch targets for Cup, landscape Spar, Gear, and Live fighting controls; raise HUD type floor to ≥11 px (P0-3, P1-4).
- **FR-4 — Camera readability and anti-clipping:** Tighten Spectator framing and bowl apron/canopy proportions; differentiate smooth elevated Broadcast tracking vs eased Cinematic director (restoring bounded `azimuthDelta`, `elevationDelta`, `KO_ORBIT_SWEEP`, and bounded shake); enforce post-offset XZ fighter separation ≥`(owned.bodyRadius + rival.bodyRadius) * 1.05` inside court bounds; activate arena camera mode and composer from frame 1 of `swap.enterArena()`; upgrade crowd silhouette to merged two-part head+torso instancing in one draw call (P1-1, P2-2).
- **FR-5 — Announcer voice and rangefinder:** Filter 120 ms `closes the gap.` / `holds.` movement filler from clobbering impact callouts within 1.2 s; drive the VS rangefinder bidirectionally from live stream fighter distance; wrap mobile announcer line cleanly without mid-sentence truncation (P1-4).
- **FR-6 — Reduced motion and clock integrity:** Pass `pref: () => motionPref` into `createDenseStage` so `reduced-flash.ts` runs on reduced-motion dense replay; pause/resume `driveRaf` and `actionRaf` in `staging.setPaused`; clamp `dense-runner` `dt` to ≤100 ms; hold atmosphere, arena, and creature-FX shader clocks during `hitStop` (P1-3).
- **FR-7 — Automated regression guards:** Add UI-regression bounding-box collision assertions for arena overlays and ≥44 px touch-target checks on both mobile orientations, plus a unit FX-proportionality guard tying FX constants to `MM_TO_WORLD` (P2-3).
- **FR-8 — Persist critique:** Commit a condensed Neon critique, scorecard, ranked findings, and phased resolution plan with evidence paths to `docs/reviews/2026-12-29-antigravity-neon-arena-critique.md`.

### Out of Scope

- Live PvP Battle HUD/FX/audio parity (follow-up A).
- 12 Wave-6 bespoke `MOVE_FX` rows, non-Fire shot-look overrides, and `Math.random()`/geometry-pool cleanup in `bursts.ts` (follow-up B).
- Pre-fight establish sweep, element-tinted venue pulses, and post-fight exam-debrief card (follow-up C).
- RM-36 screen-space outlines, SSAO, DOF, and floor reflections (parked in Later until this track lands).
- Reviewer policy in `conductor/workflow.md`; README Phase 2/4 roadmap copy.

## Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | Transparent Cup/Spar overlays with retuned bloom and court-paint luminance | P0 |
| FR-2 | FX origins, radius, arc, flash shell, and tell wedges proportional to `MM_TO_WORLD` | P0 |
| FR-3 | Zero HUD collisions, ≥44 px mobile touch targets, ≥11 px HUD typography | P0 |
| FR-4 | Legible Spectator framing, distinct smooth Cinematic/Broadcast, zero clinch clipping, frame-1 camera entry, richer crowd | P1 |
| FR-5 | Announcer filler filtering, bidirectional live-distance rangefinder, mobile line wrap | P1 |
| FR-6 | Reduced-motion dense replay, full pause integrity, `dt` clamp, shared hit-stop shader clocks | P1 |
| FR-7 | UI-regression overlay collision + 44 px guards and FX-proportionality unit guard | P2 |
| FR-8 | Committed Neon arena critique and resolution plan | P2 |

## Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-1 | Every non-test TS and CSS module in `apps/client/src/`, `packages/sim/src/`, and `scripts/ui-regression/` stays ≤16 KB raw bytes; split CSS/TS if headroom is exhausted. |
| NFR-2 | `SAVE_VERSION` stays `27` and `LIVE_PROTOCOL_VERSION` stays `2`; no save-schema, migration, or wire-protocol change. |
| NFR-3 | Zero changes to `@apex/sim` battle math, RNG draws, or `@apex/voxel` geometry output; `bun run gate:determinism` unchanged. |
| NFR-4 | Fresh visual evidence at desktop, `393×852`, and `852×393` (plus reduced motion) with WebGL true, 0 console errors, 0 failed requests. |

## Acceptance Criteria

| ID | Criterion | Verifies |
|---|---|---|
| AC-1 | `.cup-overlay.cup-battling` and `.app-in-arena .spar-overlay` render transparent over the canvas with luminance matched to Live PvP; court paint does not bloom-clip; before/after desktop and 393×852 screenshots confirm crisp fighter silhouette separation. | FR-1 |
| AC-2 | Projectiles spawn within `[0.35×, 0.85×]` of attacker `bodyHeight`; peak burst radius ≤0.45 world units; zero frames in 852×393 / 393×852 / 1280×800 have >30% viewport white-out; telegraph wedges stay inside the painted court. | FR-2 |
| AC-3 | Spectator frames fighters ≥75 px on 1280×800 and ≥55 px on 393×852 with upper stands/fixtures visible; Cinematic and Broadcast have distinct smooth framing; zero fighter mesh interpenetration in clinch frames; zero 700 ms entry camera snap. | FR-4 |
| AC-4 | Automated UI regression asserts 0 bounding-box collisions among `.battle-hud-lower`, `.spar-chips`, `.cup-battle-chips`, `.cup-boss-intro`, `.hud-rail`, and `.battle-plate-*` across 1280×800 (log open & closed), 393×852, and 852×393 for Spar and Cup; every interactive arena control measures ≥44 px on both mobile orientations. | FR-3 |
| AC-5 | No battle HUD text below 11 px; mobile announcer line wraps cleanly without mid-sentence ellipsis; 120 ms `holds.` / `closes the gap.` lines do not clobber active hit/break callouts; rangefinder updates bidirectionally from live stream distance. | FR-3, FR-5 |
| AC-6 | `reduced-flash.ts` executes during reduced-motion dense replay; `staging.setPaused(true)` freezes fighter driver and action loops; `hitStop` holds shared arena/creature shader clocks without jump; `dense-runner` `dt` is clamped. | FR-6 |
| AC-7 | `bun run test:ui:pr` fails on any arena overlay overlap or <44 px mobile touch target; FX-proportionality unit guard passes. | FR-7 |
| AC-8 | `docs/reviews/2026-12-29-antigravity-neon-arena-critique.md` committed; `bun run verify && bun run build` green; all caps green; `SAVE_VERSION` 27 and `LIVE_PROTOCOL_VERSION` 2 unchanged. | FR-8, NFR-1..4 |

## Edge Cases

- Reduced motion: static flash markers instead of animated tell wedges/topples; pre-fight sweeps and shake suppressed.
- Hidden-tab and manual pause: all fighter, action, effect, and shader clocks freeze and re-anchor on resume without snapping.
- Landscape phone `852×393`: battle-log open, `.cup-boss-intro` clearance, and ≥44 px coarse-pointer touch targets.
- Desktop `1280×800` with battle log open: `.spar-logbox` opens in a dedicated lane without covering `.battle-hud-lower`.
- Live PvP fighting bar: tightening `.live-modal[data-status="fighting"] .kit-button` touch height must not break modal dismissal or room-code recovery; no wire change.
- CSS cap pressure: `battle-hud.css` (~13.5 KB) and `base.css` (~14.2 KB) have ~2.2–2.8 KB headroom; split phone battle rules into a new stylesheet before exceeding 15.5 KB.

## Dependencies

### Tracks

- None blocking. Follow-ups after this track: Live PvP Arena Parity (A), Elemental Mastery FX & Determinism Polish (B), Broadcast Storytelling & Exam Debrief (C); RM-36 remains parked in Later.

### External

- Antigravity Neon critique thread (`gemini-4-neon`, 2026-12-29): [Antigravity Neon — current arena critique and resolution plan](t3-thread://v2/512bcbe5-ab17-47ed-ab1f-eb057d85059d/thread:delegated-task:command%3Amcp%3A287a114b-0f73-4a9b-afbf-0cd0fb5f93bb%3Adelegate-task%3A45af660d-2bb4-46e5-ab62-43db5929e5ab) and fresh arena evidence at `C:\Users\Ansyar\AppData\Local\Temp\opencode\arena-critique\`.

## References

- `docs/reviews/2026-12-18-antigravity-neon-critique.md` (prior critique, RM-24..RM-31)
- `conductor/product-guidelines.md` (Visual Language, UX Principles, 393 px Mobile Bar, reduced motion)
- `conductor/archive/20261221-glsl-arena-pass/review.md`, `conductor/archive/20261222-arena-spectator-view/review.md`
- `apps/client/src/arena-scale.ts`, `apps/client/src/scene-setup.ts`, `apps/client/src/staging.ts`, `apps/client/src/swap.ts`
- `apps/client/src/fx/fx-data.ts`, `apps/client/src/fx/bursts.ts`, `apps/client/src/move-fx/looks.ts`, `apps/client/src/tell-scale.ts`
- `apps/client/src/camera/presets.ts`, `apps/client/src/camera/rig.ts`, `apps/client/src/director.ts`, `apps/client/src/scene-logic/framing.ts`
- `apps/client/src/battle-hud.css`, `apps/client/src/spar.css`, `apps/client/src/cup-frame.css`, `apps/client/src/cup-battle.css`, `apps/client/src/base.css`, `apps/client/src/live/live.css`
- `scripts/ui-regression/arena-evidence.ts`, `scripts/ui-regression/spectator-evidence.ts`, `scripts/ui-regression/README.md`
