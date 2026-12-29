## Summary

Brings Live PvP bouts to broadcast presentation parity with Spar and Cup purely on the client while keeping `LIVE_PROTOCOL_VERSION = 2`, `SAVE_VERSION = 27`, `packages/sim`, `packages/voxel`, and `apps/server` completely untouched. Adds a pure `FightStream`-diff `step-adapter.ts`, mounts a transparent `.live-arena-overlay` with `BattleHud` (`"Live spar"` context, bidirectional `streamGapMm` rangefinder, verdict stamp hold), docks/restores `.hud-rail` with modal isolation and keyboard `Tab`/`Shift+Tab` reachability, forwards synthesized beats to `staging.applyStep` FX and optional `audio.playStepCue`, relocates the compact fighting-state bar into the shared bottom controls lane, maps `"duplicate_code"` room-entry rejections to coach copy with retry unlock, and guards the Live fighting bar in `scripts/ui-regression/spar-probe.ts`.

## Track

- **ID:** `20261229-live-pvp-presentation-parity`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261229-live-pvp-presentation-parity/spec.md`](conductor/archive/20261229-live-pvp-presentation-parity/spec.md)
- **Plan:** [`conductor/archive/20261229-live-pvp-presentation-parity/plan.md`](conductor/archive/20261229-live-pvp-presentation-parity/plan.md)
- **Review:** [`conductor/archive/20261229-live-pvp-presentation-parity/review.md`](conductor/archive/20261229-live-pvp-presentation-parity/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Pure stream-to-step adapter & `duplicate_code` room-entry fix | Pure `FightStream`-diff `PlaybackStep[]` synthesis and `"duplicate_code"` handling | verified | `432f2d48` | DOM-free `step-adapter.ts` (`10,737 B`); zero server edits |
| 2: Live arena overlay, `BattleHud`, Settings/Camera rail, FX & audio wiring | Mount `.live-arena-overlay`, dock/restore `.hud-rail`, wire FX/audio, move fighting bar to bottom lane | verified | `3503da2c` | Split `live-arena.css` (`3,444 B`) to stay well under 16 KB cap |
| 3: UI regression guards, visual verification & docs sync | Add Live fighting bar selectors to `spar-probe.ts`, verify 3 viewports, sync `tech-stack.md` | verified | `20ce9763` | Deviation: fixed reversed pill padding (`0 14px 0 0`) caught in visual captures |
| R1: Review Fixes | Resolve round-1 review findings F1–F5 | verified | `ac21b49c` | Verdict hold (`createFinishHold`), `keepIsolated`, fighting Tab bridge, `lastMove` note, landscape breakpoint alignment |

## Requirements

- [x] `FR-1` / `AC-1` — Pure `step-adapter.ts` (`maxHp` capture, deduplicated `projectile` launches, HP-drop `melee`/`impact` beats with `trainerId` keys, terminal verdict steps) (test: `apps/client/src/live/step-adapter.test.ts`)
- [x] `FR-2`, `FR-3` / `AC-2` — `.live-arena-overlay` mounting `BattleHud` (`"Live spar"`), bidirectional `streamGapMm` rangefinder, verdict stamp hold (`2200 ms` / `900 ms` reduced-motion), clean teardown (test: `apps/client/src/live/invite.test.ts`)
- [x] `FR-4` / `AC-3` — Synthesized beats wired to `staging.applyStep(step, false)` and optional `audio?.playStepCue(step, false)` including pre-`start` buffered replay (test: `apps/client/src/live/invite.test.ts`)
- [x] `FR-5` / `AC-4` — `.hud-rail` docks onto `.live-arena-overlay`, stays keyboard-reachable via fighting-state `Tab`/`Shift+Tab` bridge, and restores with proper `keepIsolated` semantics on `verdict`, `onClosed`, and `leave` (test: `apps/client/src/live/invite.test.ts`)
- [x] `FR-6` / `AC-5` — Compact fighting-state bar in `.app-in-arena` bottom controls lane (`≥44×44 px` target, `≥11 px` text, transparent overlay) across `1280×800`, `393×852`, `852×393` (`apps/client/src/live/live-arena.css`)
- [x] `FR-7` / `AC-6` — `"duplicate_code"` in `ROOM_ENTRY_ERRORS` & `errorCopy` unlocking modal for retry (test: `state.test.ts`, `panel.test.ts`, `invite.test.ts`)
- [x] `FR-8` / `AC-7` — `spar-probe.ts` collision/touch checks + `arena-evidence.test.ts` + `conductor/tech-stack.md` synced; frozen packages untouched (`git diff --stat main..HEAD -- packages/sim packages/voxel apps/server` empty)
- [x] `NFR-1..4` — `SAVE_VERSION = 27`, `LIVE_PROTOCOL_VERSION = 2`, all non-test modules ≤ `16,384 B`, zero new dependencies, backwards-compatible `createLiveInvite`

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `bun run check` (via `bun run verify`) | pass | `conductor/archive/20261229-live-pvp-presentation-parity/verification/integrated.md` |
| unit | `bun test apps/client/src/live/ && bun test --parallel --timeout 120000` (via `bun run verify`) | pass | `97/97` live tests + full parallel suite incl. fuzz & size caps |
| static | `biome check` (via `bun run verify`) | pass | 0 errors (25 pre-existing warnings) |
| determinism | `bun run gate:determinism` (via `bun run verify`) | pass | All creature GLBs & 5 prop digests byte-identical |
| static | `bun run build` | pass | Vite production build OK |
| visual | `bun run test:ui:pr` | pass | `12/12` pass, `1,031` a11y pairs |
| visual | Live fighting overlay Playwright capture (`1280×800`, `393×852`, `852×393`) | pass | 0 overlaps, `Back to ranch` `131.4×44 px`, all labels ≥ `11 px`, 0 console errors |
| doc-truth | `bun test scripts/doc-truth.test.ts` | pass | `23/23` pass |

## Media

Live fighting overlay layout captured against production `apps/client/dist` stylesheets at commit `20ce9763` (zero overlaps, `Back to ranch` `131.4×44 px`, all labels ≥ `11 px`, zero console errors):

![Live PvP fighting overlay — desktop 1280x800](https://github.com/user-attachments/assets/f72a6c1d-1a92-4929-a0a3-b76818ea5b1b)

![Live PvP fighting overlay — phone portrait 393x852](https://github.com/user-attachments/assets/f5e3bbe8-d126-4691-9c7e-4afa3876ebb3)

![Live PvP fighting overlay — phone landscape 852x393](https://github.com/user-attachments/assets/1800ef1f-671e-4b62-ba8b-38b12c4bafd4)

## Review

- **Verdict:** `PASS`
- **Rounds:** 2 (Round 1: `PASS WITH FINDINGS` — 0 Critical, 0 High, 3 Medium, 2 Low; Round 2: `PASS` — 0 findings)
- **Fixed:** 5 findings (`F1–F5` in Phase R1 `ac21b49c`)
- **Accepted/deferred:** 0

## Deviations and risks

- **Phase 3 deviation (`apps/client/src/live/live-arena.css`):** Visual inspection of the initial Playwright captures caught reversed horizontal pill padding (`0 0 0 14px` vs `0 14px 0 0`); fixed and re-captured across all 3 viewports.
- **Note on `F4`:** Single-slot `lastMove[side]` attribution can credit a melee swing started before an in-flight projectile lands; documented inline in `apps/client/src/live/step-adapter.ts`.
- **Pre-existing observation (out of scope):** `.battle-hud-lower` renders at 388 px on `393×852` phone portrait (zero overlap or scroll overflow).

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Client-only change behind existing `VITE_ENABLE_LIVE_PVP` build variable; no save-schema, protocol, or server rollback needed.
