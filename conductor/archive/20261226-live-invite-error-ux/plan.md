# Fix Live PvP invite modal locking after room-entry rejections — Implementation Plan

> **Branch:** `fix/20261226-live-invite-error-ux`
> **Base:** `main` @ `e69910b01fea4de330236d9256631256c7b6a944`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Recover Live PvP invite modal on pre-start room rejections

- **Goal:** Keep the Live PvP invite form retryable with visible coach error copy after any pre-start entry/handshake rejection, without tearing down active bouts or changing the wire protocol.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, NFR-1, AC-1, AC-2, AC-3, AC-4
- **Touches:** `apps/client/src/live/state.ts`, `apps/client/src/live/state.test.ts`, `apps/client/src/live/invite.ts`, `apps/client/src/live/invite.test.ts`, `apps/client/src/live/panel.ts`, `apps/client/src/live/panel.test.ts`
- **Verification:** `bun test apps/client/src/live/ && bun run verify && bun run build && bun run test:ui:smoke`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 96a85916
- **Evidence:** conductor/tracks/20261226-live-invite-error-ux/verification/phase-1.md

- [x] **P1.T1: Classify room-entry errors and recover on pre-start rejections** — covers: FR-1, FR-2, FR-4
  - [x] **P1.T1.1:** Add `isRoomEntryError(code)` in `apps/client/src/live/state.ts` and unit tests in `apps/client/src/live/state.test.ts`.
  - [x] **P1.T1.2:** Update `createLiveFrameController` and `start()` in `apps/client/src/live/invite.ts` to clear `pendingFrames`, close transport, and invoke rejection recovery on pre-start entry errors (leaving in-bout/non-entry errors intact) and call `controller.leave()` before opening a new transport; add unit tests in `apps/client/src/live/invite.test.ts`.
- [x] **P1.T2: Add invite-panel rejection recovery without losing error copy or input** — covers: FR-3, NFR-1
  - [x] **P1.T2.1:** Add `reject(code)` on `LivePanel` in `apps/client/src/live/panel.ts` that unlocks `codeInput`, `Create room`, and `Join room`, hides `roomCard`, `roomRow`, and `matchControls`, clears `roomCode.textContent`, keeps `codeInput.value`, displays `errorCopy(code)`, sets `status`/`dataset.status` to `"error"`, and announces once via `announcer()`. Wire `invite.ts` to call `panel.reject(code)`.
  - [x] **P1.T2.2:** Add regression tests in `apps/client/src/live/panel.test.ts` covering `open → room → reject(code)` (including retry and `close → open` full reset).
- [x] **P1.T3: Verify full gate, build, and smoke** — covers: NFR-1, AC-4
  - [x] **P1.T3.1:** Run `bun test apps/client/src/live/ && bun run verify && bun run build && bun run test:ui:smoke` and confirm module-size caps, zero console/request errors, and no regressions.
