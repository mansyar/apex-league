# Phase 1 Verification — Spectator Camera Behavior

- **Track:** 20261222-arena-spectator-view — Add a fixed wide Spectator arena camera and make it the default for new players
- **Phase:** 1 — Spectator camera behavior
- **Date:** 2026-12-23
- **Branch:** `t3/arena-spectator-view`
- **Base commit:** `a63ff55fd6ea793fdacb84aba63a0171932b999f`
- **Head commit (implementation):** `8950846b`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Typecheck + unit tests + lint + determinism | `bun run verify && bun run build` | 0 | 2,079 files typechecked, 5,877 tests passed (2 skipped, 0 failed), Biome check passed with existing warnings only, determinism gate passed, Vite client production build succeeded. |
| Targeted unit tests | `bun test apps/client/src/scene-logic/framing.test.ts apps/client/src/scene-logic.test.ts apps/client/src/movelab/panel.test.ts` | 0 | 37 passed, 0 failed. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Spectator camera position/rotation/FOV stay stable across the fight, including big hits and KO moments; no director tracking or shake moves the camera; court and both fighters remain framed on desktop and 393px phone. | `apps/client/src/scene-logic/framing.test.ts` — pure `spectatorFraming` desktop/portrait/landscape pose and corner containment tests; rig test "holds the fixed wide pose across frames, hits, KO intents and shake" using real `nextShot` melee/KO intents and `rig.shake(30)`. | pass |
| AC-2 | Mid-battle switch to Spectator immediately holds the fixed wide shot; resizes and reduced-motion state keep Spectator fixed; leaving the arena restores the saved ranch orbit. | `apps/client/src/scene-logic/framing.test.ts` — "switching to spectator mid-battle cuts to wide and cancels intent", "switching to spectator during the establishing beat never drifts", "resizes and rematches recompute the wide shot without drift", "stays fixed wide under reduced motion", "round-trips the ranch orbit and lens with no stale camera state". | pass |
| AC-5 | Cinematic and Broadcast behavior and tests remain intact; Move Lab exposes and applies Spectator. | Existing framing/rig tests pass unchanged in intent; `apps/client/src/movelab/panel.ts` adds `{ label: "Spectator", style: "spectator" }` to `LAB_CAMERAS`; `apps/client/src/movelab/panel.test.ts` verifies all three options render and are typed as `ArenaStyle`. | pass |

## Evidence Paths

- `conductor/tracks/20261222-arena-spectator-view/verification/phase-1.md`
- `apps/client/src/scene-logic/framing.test.ts`
- `apps/client/src/scene-logic.test.ts`
- `apps/client/src/movelab/panel.test.ts`

## Deviations

- `apps/client/src/scene-logic.test.ts` — updated the pinned barrel export list and type surface to include the new `spectatorFraming` helper and `SpectatorFraming` type; the test is outside the listed source touches but is the barrel-surface tripwire required for any `scene-logic` export.
- `apps/client/src/movelab/panel.test.ts` — new test file adjacent to the touched Move Lab panel to cover the selector options.
- `apps/client/src/scene/types.ts` — widened `SceneHandle.setArenaCameraStyle` to the shared `ArenaStyle` union (no behavior change; required for exhaustiveness with the extended union).

## Notes

- `ArenaStyle` now includes `"spectator"`; `spectatorFraming(aspect)` resolves the existing establishing angles, target height, radius, FOV, and aspect compensation into a complete pure wide-shot pose.
- Spectator applies on arena entry (no entry beat), style switches (including during the establishing beat and from live cinematic/director intent), resizes, rematches, and reduced-motion updates; it ignores director intents and resets shake each arena update, while ranch entry/exit still restores the saved ranch orbit, target, and base FOV.
- Cinematic and Broadcast code paths are unchanged in intent; persisted settings/save code was not touched (Phase 2 scope).
- All non-test modules remain below the 16 KB cap (`rig.ts` 10,509 bytes; `framing.ts` 12,458 bytes; `panel.ts` 6,605 bytes).
- Visual evidence capture is deferred to Phase 3 per the brief.

## Primary verification

- **Verified by:** primary orchestrator on 2026-12-23
- **Command:** `bun run verify && bun run build` (run from the track worktree at `2435dba6` with the corrected phase base `a63ff55fd6ea793fdacb84aba63a0171932b999f`)
- **Exit code:** 0
- **Result:** pass — 2,079 files typechecked across 6 projects; 5,877 tests passed, 2 skipped, 0 failed (763,916 assertions); Biome check passed with 25 pre-existing warnings and no errors; determinism gate passed; Vite client production build succeeded.
- **Scope review:** Confirmed the diff matches the reported files and accepted deviations. `apps/client/src/scene-logic.test.ts` and `apps/client/src/movelab/panel.test.ts` are adjacent barrel/selector test updates, and `apps/client/src/scene/types.ts` only widens `setArenaCameraStyle` to the shared `ArenaStyle` union. No persisted settings/save code or forbidden conductor state was touched.
