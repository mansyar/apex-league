# Live PvP Presentation Parity — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Bring Live PvP bouts to broadcast presentation parity with Spar and Cup purely on the client using the existing `LIVE_PROTOCOL_VERSION = 2` `start` and `FightStream` frames: mount `BattleHud` in a dedicated `.live-arena-overlay`, dock/restore `.hud-rail` for mid-bout Settings/camera/audio/motion controls, synthesize `PlaybackStep` beats from `FightStream` diffs to drive HP bars, jolts, rangefinder, lower-third callouts, elemental `projectile`/`impact` FX, and audio cues, move the compact fighting-state bar out of top-right into the bottom controls lane, handle `"duplicate_code"` room-entry rejections, and add deterministic UI-regression coverage.

## Problem / Motivation

Live PvP v2 is deployed behind `APEX_ENABLE_LIVE_PVP` (`.github/workflows/deploy.yml`), yet `apps/client/src/live/invite.ts` mounts no `BattleHud`, no docked Settings/Camera rail, no elemental `projectile`/`impact` FX steps, and no battle audio cues — while `.live-modal[data-status="fighting"]` sits in the top-right corner where it collides with `.hud-rail`. Antigravity Neon's 2026-12-29 arena critique ranked this **P1-2**. Separately, `apps/server/src/live/room.ts:53` can emit `"duplicate_code"` on room creation, which is absent from `ROOM_ENTRY_ERRORS` and `errorCopy` in `apps/client/src/live/state.ts`.

## Goals & Success Metrics

- **Goal:** Give Live PvP the same readable broadcast HUD, camera/settings access, elemental FX choreography, audio feedback, and non-overlapping mobile/desktop layout as Spar and Cup — with zero protocol, save-schema, or server changes.
- **Metric:** Pure `step-adapter` tests, `invite.test.ts` / `panel.test.ts` / `state.test.ts` parity tests, `spar-probe.ts` collision/touch-target tests, desktop/phone visual evidence, and `bun run verify && bun run build && bun run test:ui:pr` all pass with zero changes to `packages/sim`, `packages/voxel`, or `apps/server`.

## Scope

### In Scope

- Pure, DOM-free `apps/client/src/live/step-adapter.ts` synthesizing `PlaybackStep` beats, opening `maxHp`, move metadata via `STREAM_MOVE_IDS`, and terminal verdict steps from `FightStream` diffs and `verdict`.
- Dedicated `.live-arena-overlay` mounting `createBattleHud` (`"Live spar"` context), docking/restoring `.hud-rail` via `apps/client/src/ui/arena-rail.ts`, and relocating `.live-modal[data-status="fighting"]` into the `.app-in-arena` bottom controls lane.
- Wiring `battleHud.update`, `battleHud.updateRange(streamGapMm(...))`, `battleHud.stamp`, `staging.applyStep(step, false)` (reusing `denseMode` so only `projectile`/`impact` FX and KO pulse fire), and optional `audio?: Pick<AudioWiring, "playStepCue">` from `apps/client/src/main.ts`.
- Adding `"duplicate_code"` to `ROOM_ENTRY_ERRORS` and `errorCopy` in `apps/client/src/live/state.ts`.
- Extending `scripts/ui-regression/spar-probe.ts` and `arena-evidence.test.ts` to cover the Live fighting bar; syncing `conductor/tech-stack.md`.

### Out of Scope

- `LIVE_PROTOCOL_VERSION` bump or server-side edits (`apps/server/**`).
- `SAVE_VERSION` bump or changes to `packages/sim/**` or `packages/voxel/**`.
- Removing `Math.random()` in `fx/bursts.ts` / `camera/shake.ts` or authoring Wave-6 bespoke `MOVE_FX` rows.
- Stadium ranch culling, settings chrome polish, README phase-row edits, or `RM-36` post-processing.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Add a pure, DOM-free `apps/client/src/live/step-adapter.ts` using `readFrame` / `STREAM_MOVE_IDS` / `STREAM_PHASE` from `@apex/sim` to capture per-side opening `maxHp` from the first snapshot, detect HP drops (`damage = prevHp - nextHp`), emit `projectile` beats on attack launches (`startup`/`active` transitions with resolved `moveId` when available, deduped per attack window), emit `melee`/`impact` beats on HP drops (with victim key matching `casting` `trainerId` keys so mirror matches jolt one plate), and produce `down` (`ko: true`) or `judge` terminal steps from `verdict`. | must |
| FR-2 | Mount a dedicated `.live-arena-overlay` (hidden outside fighting) in `apps/client/src/live/invite.ts` hosting `createBattleHud(overlay)` with context `"Live spar"`, initialized on the first snapshot once `maxHp` is known (using `start` fighter names, elements, and `trainerId` keys). Show the verdict stamp on `verdict` and tear down cleanly on `verdict`, `leave`, and unexpected `onClosed` with no stale HUD nodes or double-exits. | must |
| FR-3 | Drive `battleHud.updateRange(streamGapMm(stream, step))` on every applied snapshot so the VS rangefinder updates bidirectionally (`"At range"` / `"In close"`), and call `battleHud.update(step)` for every synthesized step so HP bars, damage lag, jolts, placard kick, and the Apex feed lower-third mirror Spar/Cup. | must |
| FR-4 | Forward synthesized steps to `staging.applyStep(step, false)` (leveraging `denseMode` so only `projectile`/`impact` FX and KO pulse fire without double-animating poses) and to an optional `audio?: Pick<AudioWiring, "playStepCue">` wired from `apps/client/src/main.ts` (honoring persisted `muted`, `sfxVolume`, `reducedMotion` calm mix, and first-gesture unlock). | must |
| FR-5 | Dock `.hud-rail` onto `.live-arena-overlay` when a Live bout enters the arena (`dockArenaRail`) and restore it cleanly (`restoreArenaRail`) on `verdict`, `leave`, and `onClosed` — clearing `inert`/`aria-hidden` when leaving back to the ranch so Settings, camera cycling (`Spectator`/`Cinematic`/`Broadcast`), mute, and reduced motion remain usable mid-bout and afterward. | must |
| FR-6 | Relocate the compact fighting-state Live bar (`.live-modal[data-status="fighting"]`) from top-right into the dedicated `.app-in-arena` bottom controls lane (clear of `.hud-rail`, `.battle-hud-lower`, `.battle-plate-*`, and `.battle-hud-vs`), keeping `Back to ranch` ≥44×44 px and all HUD labels ≥11 px across `1280×800`, `393×852`, and `852×393`. | must |
| FR-7 | Add `"duplicate_code"` to `ROOM_ENTRY_ERRORS` and return coach copy in `errorCopy("duplicate_code")` in `apps/client/src/live/state.ts` so a rare room-code collision unlocks the invite modal for immediate retry. | must |
| FR-8 | Extend `scripts/ui-regression/spar-probe.ts` and `scripts/ui-regression/arena-evidence.test.ts` so the Live fighting bar participates in AC-4 collision and ≥44 px touch-target checks. Update `conductor/tech-stack.md` to record Live PvP client presentation parity. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | `SAVE_VERSION = 27`, `LIVE_PROTOCOL_VERSION = 2`, `packages/sim/**`, `packages/voxel/**`, and `apps/server/**` remain untouched. |
| NFR-2 | All non-test client TS/CSS modules stay ≤16,384 raw bytes (`apps/client/src/module-size.test.ts`, `css-size.test.ts`; split Live arena styles into `apps/client/src/live/live-arena.css` if `live.css` approaches 16 KB). |
| NFR-3 | Zero new runtime dependencies; all new logic-bearing code is pure, deterministic, and covered by fast unit tests with success and failure cases. |
| NFR-4 | Pre-existing `createLiveInvite` callers/tests stay compatible (optional `audio` dep); unexpected socket close and `leave()` never leak docked `.hud-rail`, open overlays, or intent timers. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Unit tests in `apps/client/src/live/step-adapter.test.ts` verify `maxHp` capture on first snapshot, deduplicated `projectile` launch emission, HP-drop → `melee`/`impact` steps with accurate `damage` and mirror-safe `trainerId` keys, legacy/empty/stale snapshots, and terminal `verdict` steps (`ko`/`forfeit`/`draw`). | FR-1 |
| AC-2 | `apps/client/src/live/invite.test.ts` proves `BattleHud` shows `"Live spar"` on `start` + first snapshot, updates HP/rangefinder/callout on subsequent snapshots, stamps the verdict, and hides cleanly on `verdict`/`leave`/`onClosed`. | FR-2, FR-3 |
| AC-3 | `apps/client/src/live/invite.test.ts` proves synthesized steps invoke `staging.applyStep(step, false)` and optional `audio.playStepCue(step, false)` (omitted `audio` does not throw), and pre-`start` buffered snapshots replay in order through the same path. | FR-4 |
| AC-4 | `apps/client/src/live/invite.test.ts` proves `.hud-rail` docks onto `.live-arena-overlay` on `start` and restores cleanly on `verdict`, `leave`, and unexpected `onClosed`. | FR-5 |
| AC-5 | CSS/layout assertions confirm `.live-modal[data-status="fighting"]` sits in the bottom controls lane (not top-right over `.hud-rail`) with ≥44 px `Back to ranch` target and ≥11 px type across `1280×800`, `393×852`, and `852×393`. | FR-6 |
| AC-6 | `state.test.ts` and `invite.test.ts` prove `isRoomEntryError("duplicate_code") === true`, `errorCopy("duplicate_code")` returns coach copy, and `duplicate_code` unlocks the invite modal for immediate retry. | FR-7 |
| AC-7 | `spar-probe.ts` collision/touch lists and `arena-evidence.test.ts` cover the Live fighting bar; `bun run verify && bun run build && bun run test:ui:pr` pass; `conductor/tech-stack.md` reflects parity; no module exceeds 16 KB; `git diff --stat` confirms zero changes to `packages/sim`, `packages/voxel`, or `apps/server`. | FR-8, NFR-1..4 |

## Edge Cases

- **Snapshot before `start`:** Buffered in `pendingFrames` (max 60); once `start` arrives, `casting` is established and buffered snapshots flow through `step-adapter` → HUD/FX/audio in order.
- **Mirror match (same species/name on both seats):** Fighter keys use `trainerId`, never display names.
- **Missing or legacy `moveIdx` (`0`):** Emits generic elemental `impact` / `melee` FX and audio using the attacker's `element` from `start` without throwing.
- **Forfeit or disconnect before first snapshot:** Verdict stamp renders safely using `start` names (or pre-start copy if `selfSeat === null`); never calls `BattleHud.show` with bogus `maxHp: 0`.
- **Unexpected socket close mid-bout:** Restores `.hud-rail`, hides `.live-arena-overlay`, stops intent timer, and returns cleanly to the invite modal.

## Dependencies

- **Tracks:** none (`20261229-arena-visibility-camera-hud-fix` already merged the camera, scrim/bloom, clock, and bottom-lane CSS foundation)
- **External:** none

## Open Questions & Assumptions

- **Assumption:** On-screen Live fighting chrome reuses `arena-hud-lanes.css` custom properties (`--arena-lane-bottom`, `--arena-control-h`) so desktop and both phone orientations match Spar and Cup.
- **Assumption:** Visual evidence for Live fighting layout may use a synthetic local preview of the real `.live-arena-overlay` + `.live-modal[data-status="fighting"]` DOM/styles if no live 2-account server pair is available in the worktree.

## References

- `docs/reviews/2026-12-29-antigravity-neon-arena-critique.md` (P1-2)
- `apps/client/src/staging.ts:351-361` (`denseMode` seam in `applyStep`)
- `apps/client/src/ui/arena-rail.ts` (`dockArenaRail` / `restoreArenaRail`)
- `apps/client/src/arena-hud-lanes.css` (shared bottom HUD lane)
- `apps/server/src/live/room.ts:53` (`"duplicate_code"` emission)
