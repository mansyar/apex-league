## Summary

Fixes the Live PvP invite modal locking after pre-start room-entry or transport rejections. Pre-start entry errors (`bad_code`, `bad_passphrase`, `no_save`, `invalid_save`, `room_not_found`, `room_full`, `duplicate_join`, `malformed`, `transport`) now clear buffered frames, close the rejected socket, hide the unseated room card and `Ready` button, unlock `codeInput` / `Create room` / `Join room`, preserve the player's typed room code for editing, display and announce the coach error copy once with `status="error"`, and clear the stale error line on retry.

## Track

- **ID:** `20261226-live-invite-error-ux`
- **Type:** `bug`
- **Spec:** [`conductor/archive/20261226-live-invite-error-ux/spec.md`](conductor/archive/20261226-live-invite-error-ux/spec.md)
- **Plan:** [`conductor/archive/20261226-live-invite-error-ux/plan.md`](conductor/archive/20261226-live-invite-error-ux/plan.md)
- **Review:** [`conductor/archive/20261226-live-invite-error-ux/review.md`](conductor/archive/20261226-live-invite-error-ux/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Recover Live PvP invite modal on pre-start room rejections | Keep the Live PvP invite form retryable with visible coach error copy after any pre-start entry/handshake rejection | verified | `96a85916` | Pure `isRoomEntryError`, frame-controller teardown & defensive `controller.leave()`, `LivePanel.reject`, co-located tests |
| R1: Review fixes | Resolve F1 (Medium), F2 (Low), F3 (Low) from round 1 review | verified | `cb59d419` | Clear `.live-result` on `panel.room()`, assert single `announcer().say` call, reset `readyButton.disabled` in `reject()` |

## Requirements

- [x] `FR-1` — Pure `isRoomEntryError(code)` classifying the 9 pre-start entry/handshake codes vs non-entry/in-room codes (`apps/client/src/live/state.ts`, `state.test.ts`)
- [x] `FR-2` — Pre-start entry error recovery in `createLiveFrameController` without double-firing or tearing down active bouts (`apps/client/src/live/invite.ts`, `invite.test.ts`)
- [x] `FR-3` — `LivePanel.reject(code)` unlocks controls, hides unseated room card, preserves `codeInput.value`, shows/announces error once, and clears stale error on retry (`apps/client/src/live/panel.ts`, `panel.test.ts`)
- [x] `FR-4` — Defensive `controller.leave()` in `start()` before opening a new transport (`apps/client/src/live/invite.ts`, `invite.test.ts`)
- [x] `NFR-1` — No wire-protocol, server, save-schema, CSS, or production-flag changes; all non-test modules well under 16 KB (`panel.ts` 8,769 B)
- [x] `AC-1` — All 9 entry codes and non-entry codes tested in `state.test.ts`
- [x] `AC-2` — Rejection teardown, buffered-frame drop, error-status preservation, active-bout isolation, and retry cleanup tested in `invite.test.ts`
- [x] `AC-3` — `open → room → status("connecting") → reject → room → close → open` tested in `panel.test.ts` including single announcer call
- [x] `AC-4` — `bun run verify`, `bun run build`, and `bun run test:ui:smoke` pass cleanly

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| targeted unit | `bun test apps/client/src/live/` | pass (67/67) | `conductor/archive/20261226-live-invite-error-ux/verification/phase-R1.md` |
| static + unit + determinism | `bun run verify` | pass (6,048 pass / 2 skip / 0 fail, Biome 0 errors / 25 pre-existing warnings, determinism OK) | `conductor/archive/20261226-live-invite-error-ux/verification/integrated.md` |
| build | `bun run build` | pass (420 ms) | `conductor/archive/20261226-live-invite-error-ux/verification/phase-R1.md` |
| visual smoke | `bun run test:ui:smoke` | pass (3/3, 0 console/request errors) | `conductor/archive/20261226-live-invite-error-ux/verification/phase-1.md` |

## Media

Live PvP invite modal after a rejected `Join room` attempt (`transport` handshake failure against unstarted `:3457` on commit `ac604b10`, `VITE_ENABLE_LIVE_PVP=1`): room card and `Ready` button hidden, `BAD999` preserved, `codeInput` / `Join room` / `Create room` unlocked, and coach error copy visible with `status="error"`.

![Live spar invite modal unlocked after transport rejection](https://github.com/user-attachments/assets/5b58990d-46e9-4242-90ad-e1f6ef8aad31)

## Review

- **Verdict:** `PASS`
- **Rounds:** 1 (Trivial-Fix Fast Path)
- **Fixed:** 3 findings (`F1` Medium, `F2` Low, `F3` Low)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- None. Changes are strictly scoped to `apps/client/src/live/` with `VITE_ENABLE_LIVE_PVP` production gating untouched.

## Follow-ups

- None (`duplicate_code` server emit noted as out-of-scope in `review.md`).

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No save-schema, server, wire-protocol, or deployment-flag rollback is required.
