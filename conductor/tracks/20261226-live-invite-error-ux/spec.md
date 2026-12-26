# Fix Live PvP invite modal locking after room-entry rejections — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Recover the Live PvP invite modal cleanly whenever a `create` or `join` attempt
is rejected before seating completes, closing the rejected socket and unlocking
the invite form while preserving the visible coach error message and the
player's typed room code so they can edit and retry without closing the modal.

## Problem / Motivation

When a player clicks `Create room` or `Join room`, the client optimistically
calls `panel.room(roomCode)` before the server accepts the room request. If the
server responds with a typed rejection (`no_save`, `invalid_save`,
`bad_passphrase`, `room_not_found`, `room_full`, `duplicate_join`, `malformed`)
or the WebSocket handshake fails (`transport`), the error line renders while
`codeInput`, `Create room`, and `Join room` remain disabled, the unseated room
card and `Ready` button stay visible, and the transport stays open until the
player clicks `Back to ranch` or closes and reopens the modal. Fixing this is a
prerequisite before flipping `VITE_ENABLE_LIVE_PVP` on in production.

## Goals & Success Metrics

- **Goal:** Pre-start room-entry and transport rejections leave the Live PvP
  invite modal immediately retryable with clear error feedback and no leaked
  sockets.
- **Metric:** All targeted unit tests (`apps/client/src/live/`), `bun run verify`,
  `bun run build`, and `bun run test:ui:smoke` pass cleanly.

## Scope

### In Scope

- Pure `isRoomEntryError(code)` classifier in `apps/client/src/live/state.ts`.
- Pre-start entry-error recovery and defensive `controller.leave()` before retry
  in `apps/client/src/live/invite.ts`.
- Rejection-recovery UI helper on `LivePanel` in `apps/client/src/live/panel.ts`
  that unlocks controls, hides the unseated room card, clears `roomCode`, keeps
  `codeInput.value`, shows error copy, sets `status`/`dataset.status = "error"`,
  and announces once via `announcer()`.
- Co-located regression tests in `apps/client/src/live/state.test.ts`,
  `apps/client/src/live/invite.test.ts`, and `apps/client/src/live/panel.test.ts`.

### Out of Scope

- Server or wire-protocol changes (no new `joined` ack frame).
- Changing `VITE_ENABLE_LIVE_PVP` production gating or `.github/workflows/deploy.yml`.
- CSS redesign in `apps/client/src/live/live.css`.
- `SAVE_VERSION` / `SIM_VERSION` changes or silent post-open socket close UX.

## Bug Details

- **Reproduction steps:**
  1. Open the Live PvP invite modal on an enabled build.
  2. Enter an invalid, missing, or full room code (or trigger `no_save`,
     `invalid_save`, `bad_passphrase`, `duplicate_join`, `malformed`, or
     `transport`).
  3. Click `Create room` or `Join room`.
- **Expected behavior:** The unseated room card and `Ready` button hide,
  `codeInput`, `Create room`, and `Join room` re-enable immediately with
  `codeInput.value` preserved for editing, the rejected socket closes cleanly,
  pending pre-start frames are dropped, and the coach error message plus
  `status = "error"` remain visible and announced politely once.
- **Actual behavior:** `panel.error(code)` displays the error line, but
  `codeInput`, `Create room`, and `Join room` stay disabled, the unseated room
  card and `Ready` button stay visible, and the transport stays open until the
  user leaves or reopens the modal.
- **Root-cause hypothesis:** `apps/client/src/live/invite.ts:272` calls
  `panel.room(roomCode)` optimistically with no matching rejection-recovery path
  in `createLiveFrameController` (`invite.ts`) or `createLivePanel` (`panel.ts`).
- **Regression test:** Unit tests in `state.test.ts`, `invite.test.ts`, and
  `panel.test.ts` verifying classification, transport teardown, buffered-frame
  clearing, form unlock + room-card hide + preserved `codeInput.value` and error
  line, non-entry/in-bout error isolation, and clean reopen reset.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Add pure `isRoomEntryError(code: string): boolean` in `apps/client/src/live/state.ts` returning `true` for pre-seat/entry/handshake error codes (`bad_code`, `bad_passphrase`, `no_save`, `invalid_save`, `room_not_found`, `room_full`, `duplicate_join`, `malformed`, `transport`) and `false` for non-entry/in-room codes (`not_ready`, `match_over`, `stale_intent`, unknown codes). | must |
| FR-2 | In `createLiveFrameController` (`apps/client/src/live/invite.ts`), when `event.kind === "error"` arrives while `!started && !finished` and `isRoomEntryError(event.code)` is `true`, clear `pendingFrames`, close the transport via `hooks.closeTransport()`, and invoke room-rejection recovery with `event.code` (without firing `hooks.error` twice or entering the arena). Errors arriving after `started` or non-entry errors leave the active room and transport intact and only call `hooks.error(event.code)`. | must |
| FR-3 | On `LivePanel` (`apps/client/src/live/panel.ts`), add room-rejection recovery (`reject(code)`) that re-enables `codeInput`, `Create room`, and `Join room`, hides `roomCard`, `roomRow`, and `matchControls`, clears `roomCode.textContent`, keeps `codeInput.value` intact for editing/retry, displays `errorCopy(code)` in `result`, sets `status` text and `root.dataset.status` to `"error"`, and announces the error text once via `announcer().say(...)`. Wire `invite.ts` to call `panel.reject(code)` on pre-start entry rejection. | must |
| FR-4 | In `createLiveInvite`'s `start()` (`apps/client/src/live/invite.ts`), call `controller.leave()` defensively before starting a new attempt so repeated Create/Join retries never leak a previous socket or buffered state. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Zero wire-protocol, server, save-schema, or production-flag changes; all client modules stay under the 16 KB raw-byte cap; single polite `announcer()` region and existing `open()`/`reset()` modal behavior remain unchanged. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `apps/client/src/live/state.test.ts` asserts `isRoomEntryError` returns `true` for all 9 entry/handshake codes and `false` for `not_ready`, `match_over`, `stale_intent`, and unknown codes. | FR-1 |
| AC-2 | `apps/client/src/live/invite.test.ts` asserts pre-start entry errors close transport, drop buffered frames, and trigger rejection recovery without losing `status="error"` to `closed`; post-`start` and non-entry errors leave room and transport intact; calling `start()` cleanly tears down any prior attempt. | FR-2, FR-4 |
| AC-3 | `apps/client/src/live/panel.test.ts` asserts `open → room → reject(code)` unlocks `codeInput`/`Create room`/`Join room`, hides `roomCard`/`roomRow`/`matchControls`, clears `roomCode`, preserves `codeInput.value`, keeps the error copy visible with `dataset.status === "error"`, and subsequent `close → open` still resets cleanly. | FR-3, NFR-1 |
| AC-4 | `bun run verify && bun run build && bun run test:ui:smoke` exits `0` with all module-size caps passing and zero console/request errors. | NFR-1 |

## Edge Cases

- `transport` handshake failure: `ws.onerror` fires `error("transport")` and sets `failed = true` in `transport.ts`, so closing the socket never overwrites `status="error"` with `closed`.
- Server sends `error("no_save")` after `ws.onopen` already emitted `status("waiting")`: calling `hooks.closeTransport()` sets `closing = true` in `transport.ts`, so `ws.onclose` does not overwrite `status="error"` with `closed`.
- `error("stale_intent")`, `error("not_ready")`, or `error("match_over")` during an active room/bout: `isRoomEntryError` returns `false`, so the active bout and transport stay intact.
- Unknown error code before `start`: `isRoomEntryError` returns `false`, preserving existing behavior without closing an active socket unexpectedly.
- Re-clicking `Create room` or `Join room` immediately after a rejection: `controller.leave()` cleans any leftover handle before opening a new transport.

## Dependencies

- **Tracks:** none (`20261225-live-pvp-rosters-tick` is already merged on `main` at `130c577a`).
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** Preserving `codeInput.value` on rejection helps players fix a typo on `Join room` and is harmless on `Create room` (which mints a fresh code when clicked again).
- **Assumption:** Existing `transport.ts` `closing = true` guard prevents `ws.onclose` from overwriting `status="error"` with `closed` when `closeTransport()` runs during rejection recovery.

## References

- `conductor/archive/20261225-live-pvp-rosters-tick/review.md` (Out of scope note documenting the pre-existing invite error UX bug)
- `apps/client/src/live/invite.ts`
- `apps/client/src/live/panel.ts`
- `apps/client/src/live/state.ts`
- `apps/client/src/live/transport.ts`
