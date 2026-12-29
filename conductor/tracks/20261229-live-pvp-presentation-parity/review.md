# Review: Live PvP Presentation Parity

- **Track:** `20261229-live-pvp-presentation-parity`
- **Type:** `feature`
- **Branch:** `feat/20261229-live-pvp-presentation-parity`
- **Range:** `071a0a21b043201f4a83dc5cbc56b4ec538b790d..b3aed49d`
- **Date:** `2026-12-29T08:12:00Z`
- **Verdict:** `PASS WITH FINDINGS`

## Summary

Implementation matches the approved Phase 1–3 contracts with clean TypeScript/CSS, strict module-size compliance, zero frozen-package edits, and passing checks across all four verification layers (`bun run verify`, `bun run build`, `bun run test:ui:pr`, and Playwright captures across desktop/portrait/landscape). Review found 3 Medium issues (synchronous verdict-stamp teardown, `.hud-rail` background isolation behind open modals on verdict/close, and keyboard Tab access to `.hud-rail` Settings during fighting) plus 2 Low notes. Under `review.strict: true`, all 5 findings are scheduled in **Phase R1: Review Fixes** before opening the PR.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` (via `bun run verify`) | pass | `verification/integrated.md` (`20ce9763`) |
| test | `bun test --parallel --timeout 120000` (via `bun run verify`) | pass | `verification/integrated.md` (`20ce9763`) |
| lint | `biome check` (via `bun run verify`) | pass | `verification/integrated.md` (`20ce9763`) |
| determinism | `bun run gate:determinism` (via `bun run verify`) | pass | `verification/integrated.md` (`20ce9763`) |
| build | `bun run build` | pass | `verification/integrated.md` (`20ce9763`) |
| visual | `bun run test:ui:pr` + 3-viewport Live overlay capture | pass | `verification/integrated.md` (`20ce9763`) |
| doc-truth | `bun test scripts/doc-truth.test.ts` | pass | 23/23 pass after `b3aed49d` |
| frozen | `git diff --stat 071a0a21..HEAD -- packages/sim packages/voxel apps/server` | pass | empty |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 / AC-1 | P1.T1 | `step-adapter.test.ts` | covered (F4 Low note) |
| FR-2 / AC-2 | P2.T1 | `invite.test.ts` | partial (F1 Medium) |
| FR-3 / AC-2 | P2.T2 | `invite.test.ts` | covered |
| FR-4 / AC-3 | P2.T2 | `invite.test.ts` | covered |
| FR-5 / AC-4 | P2.T1 | `invite.test.ts` | partial (F2, F3 Medium) |
| FR-6 / AC-5 | P2.T3 | `live-arena.css`, Playwright captures | covered (F5 Low note) |
| FR-7 / AC-6 | P1.T2, P2.T4 | `state.test.ts`, `panel.test.ts`, `invite.test.ts` | covered |
| FR-8 / AC-7 | P3.T1, P3.T3 | `arena-evidence.test.ts`, `integrated.md` | covered |
| NFR-1..4 | P1..P3 | `git diff --stat`, size caps, tests | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- **F1 — `battleHud.stamp()` and terminal `down` beat are hidden synchronously in the same turn (0 rendered frames)**
  - **File:** `apps/client/src/live/invite.ts:171`
  - **What:** `createLiveFrameController` calls `hooks.finishBout()` and immediately calls `hooks.exitArena()` on the next line, hiding `battleHud`, adding `is-hidden` to `.live-arena-overlay`, and exiting the arena in the same tick.
  - **Why:** The broadcast verdict stamp and KO pulse never render a frame in the browser, breaking parity with Cup/Spar verdicts.
  - **Fix:** Hold `.live-arena-overlay` and the stamped `battleHud` using `createFinishHold` (from `apps/client/src/battle-session.ts`, matching Cup's `2200 ms` / reduced-motion `900 ms` hold; cancelled immediately on `leave()`/`onClosed()`), then exit the arena and open the verdict modal.
  - **Requirement:** FR-2, AC-2
  - **Test gap:** Assert `battleHud` remains visible with `.battle-stamp-title` when `verdict` arrives, and hides/opens modal after the hold completes (and cancels immediately on `leave()`/`onClosed()`).

- **F2 — `restoreArenaRail(overlay, { keepIsolated: false })` leaves `.hud-rail` un-isolated behind the open modal on verdict and unexpected close**
  - **File:** `apps/client/src/live/invite.ts:296`
  - **What:** `exitArena()` unconditionally clears `inert` and `aria-hidden` even though `panel.root` (`aria-modal="true"`) stays open on `verdict` and unexpected `onClosed`.
  - **Why:** Violates `restoreArenaRail`'s contract and breaks modal background isolation for assistive tech while the verdict/reconnect modal is open.
  - **Fix:** Pass `keepIsolated: true` when `panel.root` stays open (`verdict` and `onClosed`); pass `keepIsolated: false` (or let `closeModal` restore prior attributes) on `leave()`.
  - **Requirement:** FR-5, AC-4
  - **Test gap:** Assert `ctx.rail.inert === true` and `aria-hidden === "true"` on `verdict` and unexpected `onClosed`, and `false` / absent after `leave()`.

- **F3 — Keyboard focus trap in `panel.root` blocks Tab access to the docked `.hud-rail` Settings button during a Live bout**
  - **File:** `apps/client/src/live/invite.ts:284`
  - **What:** `openModal(panel.root, { box })` traps Tab inside `.live-box`, while `dockArenaRail(overlay)` moves `.hud-rail` into sibling `.live-arena-overlay`.
  - **Why:** Keyboard-only players cannot reach Settings, camera cycling, mute, or reduced motion via Tab during fighting.
  - **Fix:** Keep `.hud-rail` docked onto `.live-arena-overlay` (preserving AC-4) and add a fighting-state Tab/Shift+Tab bridge across `.live-box` and visible focusables in the docked `.hud-rail` while preserving Escape-to-leave.
  - **Requirement:** FR-5, AC-4
  - **Test gap:** Add Tab/Shift+Tab test verifying keyboard focus cycles between `Back to ranch` and the docked `.hud-rail` Settings button while `data-status="fighting"`.

### Low

- **F4 — In-flight ranged projectile attribution is overwritten if attacker starts a melee swing before landing**
  - **File:** `apps/client/src/live/step-adapter.ts:186`
  - **What:** Single-slot `lastMove[side]` is overwritten on the next attack window before an in-flight projectile's HP drop lands.
  - **Why:** Inherent trade-off of diffing dense snapshots without a projectile track.
  - **Fix:** Document the single-slot attribution assumption with a concise comment in `step-adapter.ts`.
  - **Requirement:** FR-1
  - **Test gap:** none

- **F5 — Short-landscape media breakpoint differs from `arena-hud-lanes.css` (`480px` vs `500px`)**
  - **File:** `apps/client/src/live/live-arena.css:120`
  - **What:** `@media (max-height: 480px)` differs from `arena-hud-lanes.css`'s `@media (orientation: landscape) and (max-height: 500px)`.
  - **Why:** Minor consistency drift across arena CSS sheets.
  - **Fix:** Align the media query to `@media (orientation: landscape) and (max-height: 500px)`.
  - **Requirement:** FR-6, AC-5
  - **Test gap:** none

## Overrides

- none

## Plan compliance

All 3 phases and 9 tasks are verified with checkpoints (`432f2d48`, `3503da2c`, `20ce9763`), evidence files, integrated verification (`e8ad7e23`), and doc sync (`b3aed49d`). Frozen packages (`packages/sim`, `packages/voxel`, `apps/server`) are untouched.

## Out of scope

- Pre-existing `.battle-hud-lower` width on `393×852` phone portrait (388 px vs 369 px, zero overlap/overflow) noted in Phase 3.

## Debt

- none (`review.strict: true` — all 5 findings scheduled in Phase R1).

## Doc sync

`pending` — will be finalized after Phase R1 completes.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 3 | 2 | 0 |
