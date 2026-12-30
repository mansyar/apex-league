# Add battle readability telemetry: projected floating damage/effectiveness numbers, move cut-in banners, and poise/stamina bars — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Surface the tactical depth already computed by the continuous battle simulator directly on screen during Spar, Cup, and Live PvP fights via a companion `WeakMap` telemetry sidecar, 3D-projected floating damage and effectiveness/counter/guard-break callouts, brief move cut-in banners on special windup, poise/stamina micro-bars beneath both fighter HP bars, and a compact mobile range indicator.

## Problem / Motivation

The Sandfall-bar critique ([docs/reviews/2026-12-30-antigravity-neon-sandfall-critique.md](../../../docs/reviews/2026-12-30-antigravity-neon-sandfall-critique.md), **P1-2**) highlighted that:
- `BattleHud` renders only fighter name + HP bar, a center `VS`/range chip (hidden entirely on phones in `arena-hud-lanes.css`), and a single lower-third text line.
- The simulator computes rich tactical signals — type advantage/resistance, rear-angle counters (`1.875×`), poise breaks, stamina pools, and committed move identities — yet none appear visually in the arena during live playback.
- Because the player is a spectator ("battles are the exam"), understanding why a build won or lost currently requires reading the collapsed text log instead of seeing the drama unfold live.

## Goals & Success Metrics

- **Goal:** Make every exchange in a dense spectator battle instantly readable without opening the text log.
- **Metric:** Live poise & stamina micro-bars track real per-step sim values from a companion `WeakMap` sidecar (leaving the 9-field `FightStream` `Int16Array` and replay hashes unchanged); landed blows spawn clamped 3D-projected floating damage numbers styled by effectiveness/rear-counter/break state; special windups display brief element-tinted move cut-in banners; phones retain a compact range readout.

## Scope

### In Scope

- **Additive sim telemetry sidecar (`packages/sim/src/battle/continuous/`):**
  - Record per-step `poise`, `poiseMax`, `poiseBreakMs`, `stamina`, `staminaMax` into a companion `WeakMap<BattleResult, FightTelemetry>` (matching the `rememberStream`/`streamOf` pattern) so `BattleResult`, save serialization, goldens, and the 9-field `Int16Array` `FightStream` layout remain completely unchanged.
  - Expose read-only per-step effectiveness/rear-counter/guard-break flags (either on the telemetry sidecar's event records or additive optional properties on `PlaybackStep`) derived strictly from resolver calculations without altering battle outcomes or RNG.
- **Floating combat popups & move cut-in banners (`apps/client/src/`):**
  - Pure projection & popup formatting module (`battle-telemetry.ts` / `battle-telemetry-parts.ts`) + stylesheet (`battle-telemetry.css`) enforcing a `>= 11px` floor.
  - 3D world-to-screen projection helper mapping fighter anchor positions into viewport-clamped HUD coordinates (`pointer-events: none`), with graceful fallback to left/right plate anchors when no camera projection callback is available (e.g., legacy or headless tests).
  - Floating damage numbers differentiated by normal hit, super-effective (`SUPER`), resisted (`RESIST`), rear-angle counter (`COUNTER`), and guard break (`GUARD BREAK!`).
  - Brief non-blocking move cut-in name banners above the caster on special move windup (respecting `prefers-reduced-motion`).
- **Battle HUD micro-bars & mobile rangefinder:**
  - Compact poise & stamina sub-bars beneath each fighter's HP bar on both plates, updating smoothly from `FightTelemetry` on every dense playback frame (hidden gracefully when playing legacy/saved verdicts with no telemetry).
  - Keep a compact range indicator (`At range` / `In close`) visible on phone viewports instead of hiding it completely.
- Focused unit tests in `packages/sim` and `apps/client` verifying telemetry recording, stream immutability, projection clamping, formatting, reduced-motion handling, and `battle-timing.test.ts` stability.

### Out of Scope

- Changing the 9-field `Int16Array` layout in `packages/sim/src/battle/continuous/stream.ts` or any `battle-timing.test.ts` constants (`CONTACT_T`, `PROJECTILE_LIFE_MS`, `PROJECTILE_ARC`, `PLAYBACK_PHASES`).
- Changing battle balance, RNG, damage math, poise/stamina tuning, or AI behavior.
- Editing `apps/client/src/audio/**` (`RM-44`) or ranch/nursery/cup/graduation/base stylesheets (`RM-42`).
- Expanding `scripts/ui-regression/` harness matrices (`RM-50`).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Record per-step `poise`, `poiseMax`, `poiseBreakMs`, `stamina`, and `staminaMax` for both fighters into a companion `WeakMap<BattleResult, FightTelemetry>` (`rememberTelemetry` / `telemetryOf`) without modifying `FightStream`'s 9-field `Int16Array` layout, `BattleResult` serialization, or fight outcomes. | must |
| FR-2 | Expose read-only hit classification metadata (damage, effectiveness tier: `super` / `neutral` / `resist`, `rearCounter`, `poiseBreak`, and committed special `moveId`/`label`) derived from existing continuous battle resolution. | must |
| FR-3 | Provide a pure 3D-to-2D telemetry projection helper that maps world-space anchors into clamped overlay coordinates (`pointer-events: none`), falling back cleanly to plate-side coordinates when camera projection is absent. | must |
| FR-4 | Render floating damage numbers on landed hits with distinct visual treatments for normal, super-effective, resisted, rear-angle counter, and guard break (`>= 11px` typography, finite animation lifetime, capped active popup pool). | must |
| FR-5 | Render brief element-tinted move cut-in name banners above the caster when a special move enters startup/windup; collapse to static fade under `prefers-reduced-motion`. | must |
| FR-6 | Render poise and stamina micro-bars beneath each fighter's HP bar on both fighter plates, visually distinguishing a broken poise window (`BROKEN`), updating per frame from `FightTelemetry`, and hiding cleanly on legacy verdicts without telemetry. | must |
| FR-7 | Keep a compact range indicator visible on phone viewports without overlapping fighter plates or the lower-third feed. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Battle replay determinism and existing `FightStream` golden/replay hashes remain bit-for-bit identical. |
| NFR-2 | `apps/client/src/battle-timing.test.ts` constants remain unchanged and passing. |
| NFR-3 | All new/edited client and sim modules stay within the `16 KB` raw-byte size cap (split helpers cleanly). |
| NFR-4 | Telemetry overlay is `pointer-events: none`, caps simultaneous DOM popups (preventing DOM bloat at `2x`/`4x` speed), honors `prefers-reduced-motion`, and enforces `font-size >= 11px`. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Sim unit test confirms `telemetryOf(result)` returns valid per-step poise/stamina matching the fight step count and fighter `poiseMax`/`staminaMax`, while `STREAM_FIELDS === 9` and fight verdict/hash are unchanged. | FR-1, NFR-1 |
| AC-2 | Sim unit test verifies effectiveness tier, rear-counter, and guard-break metadata are captured accurately when those mechanics trigger. | FR-2 |
| AC-3 | Client unit test verifies projection clamping inside viewport bounds (including behind-camera / off-screen guards) and fallback anchors when projection is omitted. | FR-3 |
| AC-4 | Client unit test verifies floating popup formatting/classes across normal, super-effective, resisted, counter, and guard-break events plus popup pool cap enforcement. | FR-4, NFR-4 |
| AC-5 | Client unit test verifies special move windups trigger a cut-in banner with the move's label and element tint while basic/none states stay silent. | FR-5 |
| AC-6 | Client unit test verifies `BattleHud` renders and updates poise/stamina micro-bars (including broken state) when telemetry is present and hides them cleanly when absent. | FR-6 |
| AC-7 | `arena-hud-lanes.css` preserves a compact visible range indicator at mobile breakpoints without clipping or overlap, and all telemetry CSS uses `font-size >= 11px`. | FR-7, NFR-4 |
| AC-8 | `bun run test:fast`, `bun run verify`, `bun run build`, and `battle-timing.test.ts` all pass with zero size-cap violations. | NFR-2, NFR-3 |

## Edge Cases

- **Legacy / saved replays without `FightTelemetry`:** `telemetryOf(result)` returns `undefined`; poise/stamina micro-bars stay hidden and damage popups fall back to `PlaybackStep` damage and plate-side anchors cleanly.
- **Fast-forward (`2x`/`4x`) playback:** Popup pool cap (e.g., max 12 concurrent nodes) recycles or drops oldest popups so rapid hits never bloat the DOM or stall frame rate.
- **Camera behind-plane (`ndc.z > 1` or off-screen):** Projection helper clamps safely inside padded viewport bounds (or falls back to side anchor) so numbers never render upside-down or trigger scrollbars.
- **Reduced motion:** Replace spring/bounce travel with gentle opacity fade in place.
- **Live PvP parity:** Telemetry hooks must work cleanly through the shared `dense-playback` / `battleHud` path used by Spar, Cup, and Live PvP without breaking live-match state.

## Dependencies

- **Tracks:** none (`RM-41` / `20261230-dense-battle-hitstop-camera` is already merged on `main` at `fb36d697`)
- **External:** none

## Open Questions & Assumptions

- **Assumption:** User selected **companion `WeakMap` telemetry sidecar** (true per-step poise/stamina/counter/effectiveness while keeping the 9-field `FightStream` intact) via decision modal.
- **Assumption:** Disjoint from `RM-42` (only touches `battle-hud.css`, `arena-hud-lanes.css`, and new `battle-telemetry.css`).

## References

- [Sandfall-Bar Craft & Product Critique — P1-2](../../../docs/reviews/2026-12-30-antigravity-neon-sandfall-critique.md)
- Roadmap item: `RM-45`
