# Phase 2 Verification — Live arena overlay, `BattleHud`, Settings/Camera rail, FX & audio wiring

- **Track:** `20261229-live-pvp-presentation-parity`
- **Phase:** `2`
- **Date:** `2026-12-29`
- **Branch:** `feat/20261229-live-pvp-presentation-parity`
- **Base commit:** `80cfb05b3bb4c8f56884adc4982861faf6e465c0`
- **Head commit:** `5e828fcf` (commits: `3d3b251b`, `536b3a21`, `5e828fcf`)
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit | `bun test apps/client/src/live/` | 0 | 95 pass, 0 fail across 6 files (89 ms) |
| unit | `bun run test:fast` | 0 | 5,791 pass, 2 skip, 0 fail, 919,543 `expect()` calls across 400 files (11.92 s) |
| static | `bun run check` | 0 | 0 type errors in 2,231 files across 6 projects (756.76 ms) |
| static | `bun run lint` | 0 | 0 errors, 25 pre-existing warnings across 1,432 files (1,112 ms) |

> Full command executed: `bun test apps/client/src/live/ && bun run test:fast && bun run check && bun run lint` (exit `0`).

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-2 | `BattleHud` shows `"Live spar"` on `start` + first snapshot, updates HP/rangefinder/callout on subsequent snapshots, stamps verdict, and hides cleanly on `verdict`/`leave`/`onClosed`. | `apps/client/src/live/invite.test.ts` (`createLiveInvite presentation parity`) | verified |
| AC-3 | Synthesized steps invoke `staging.applyStep(step, false)` and optional `audio.playStepCue(step, false)` (omitted `audio` does not throw), and pre-`start` buffered snapshots replay in order through the same path. | `apps/client/src/live/invite.ts`, `apps/client/src/main.ts`, `apps/client/src/live/invite.test.ts` | verified |
| AC-4 | `.hud-rail` docks onto `.live-arena-overlay` on `start` and restores cleanly (`keepIsolated: false`) on `verdict`, `leave`, and unexpected `onClosed`. | `apps/client/src/live/invite.ts`, `apps/client/src/live/invite.test.ts` | verified |
| AC-5 | CSS/layout assertions confirm `.live-modal[data-status="fighting"]` sits in the bottom controls lane (not top-right over `.hud-rail`) with ≥44 px `Back to ranch` target and ≥11 px type across `1280×800`, `393×852`, and `852×393`. | `apps/client/src/live/live-arena.css`, `apps/client/src/live/live.css`, `apps/client/src/live/invite.test.ts` (CSS contract; visual browser capture scheduled in Phase 3) | verified |
| AC-6 | `state.test.ts`, `panel.test.ts`, and `invite.test.ts` prove `isRoomEntryError("duplicate_code") === true`, `errorCopy("duplicate_code")` returns coach copy, and `duplicate_code` unlocks the invite modal for immediate retry. | `apps/client/src/live/state.test.ts`, `apps/client/src/live/panel.test.ts`, `apps/client/src/live/invite.test.ts` | verified |

## Evidence Paths

- `apps/client/src/live/invite.ts`
- `apps/client/src/live/invite.test.ts`
- `apps/client/src/live/panel.test.ts`
- `apps/client/src/live/live.css`
- `apps/client/src/live/live-arena.css`
- `apps/client/src/main.ts`
- `conductor/tracks/20261229-live-pvp-presentation-parity/verification/phase-2.md`

## Deviations

None. All edits stayed strictly inside Phase 2 `Touches`. `apps/client/src/live/panel.ts` and `apps/client/src/arena-hud-lanes.css` already satisfied the `reject(code)` unlock contract and `--arena-lane-bottom` / `--arena-control-h` / `.live-ghost` / `.live-status` rules, so neither required modification.

## Notes

- **Raw byte sizes (16,384 B cap):**
  - `apps/client/src/live/invite.ts`: `11,057 B`
  - `apps/client/src/live/panel.ts`: `10,474 B` (unchanged)
  - `apps/client/src/live/live.css`: `11,149 B` (down from `12,814 B` after splitting fighting bar styles)
  - `apps/client/src/live/live-arena.css`: `3,444 B` (new)
  - `apps/client/src/arena-hud-lanes.css`: `5,715 B` (unchanged)
  - `apps/client/src/main.ts`: `12,505 B` (+9 B)
- **Frozen boundaries:** `git diff --stat packages/sim packages/voxel apps/server` returned empty output. `SAVE_VERSION = 27` and `LIVE_PROTOCOL_VERSION = 2` are untouched.
- **Formatting / test catch:** `bun run check` caught that `STREAM_FIELD` packs `moveIdx` in upper bits of `STREAM_FIELD.phase` (`phase | (moveIdx << 2)`) rather than a separate field; updated `makeRichStream` in `invite.test.ts` and added an explicit `moveId === STREAM_MOVE_IDS[moveIdx - 1]` assertion. Ran `bunx biome check --write` on touched files to resolve 3 formatting/import-order diagnostics before final verification.
- **Visual layer:** Live CSS/layout contract is verified via unit assertions in Phase 2; full browser screenshots across `1280×800`, `393×852`, and `852×393` and `spar-probe.ts` collision/touch-target checks are assigned to Phase 3.

## Primary verification

- **Full phase gate:** `bun run verify && bun run build` — exit `0` (typecheck 0 errors across 2,231 files, full parallel test suite, Biome 0 errors / 25 pre-existing warnings, voxel determinism gate, and Vite production build).
- **Scope & state checks:** Clean working tree, all edits within `Touches`, zero `conductor/**` or `.env*` violations, zero edits to `packages/sim`, `packages/voxel`, or `apps/server`.
- **Module-size check:** `invite.ts` 11,057 B, `live.css` 11,149 B, `live-arena.css` 3,444 B, `main.ts` 12,505 B (all ≤ 16,384 B cap).
- **Squashed checkpoint:** `3503da2c`
- **Result:** `verified`
