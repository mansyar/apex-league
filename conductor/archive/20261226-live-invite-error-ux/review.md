# Review: Fix Live PvP invite modal locking after room-entry rejections

- **Track:** `20261226-live-invite-error-ux`
- **Type:** `bug`
- **Branch:** `fix/20261226-live-invite-error-ux`
- **Range:** `e69910b01fea4de330236d9256631256c7b6a944..a4a1e4ee`
- **Date:** `2026-12-26T03:27:00.000Z`
- **Verdict:** `PASS`

## Summary

Core rejection-recovery logic in `state.ts`, `invite.ts`, and `panel.ts` correctly classifies the 9 FR-1 room-entry error codes, tears down rejected transports without losing `status="error"` to `"closed"` (both `transport.ts` `closing=true` and `failed=true` guards hold), suppresses duplicate pre-start entry errors and stray post-rejection frames, leaves non-entry/post-start errors intact, calls `controller.leave()` before retry, stays well under the 16 KB module cap (largest is `panel.ts` at 8,664 B), and announces once via `showError()`. Review surfaced 1 Medium functional UX bug (F1: stale `.live-result` error banner remains visible on in-place retry via `panel.room(code)`) and 2 Low findings (F2: missing announcer assertion; F3: `readyButton.disabled` not reset in `reject()`). Under `review.strict: true`, all three findings are resolved in the Trivial-Fix Fast Path before opening the PR.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| targeted unit | `bun test apps/client/src/live/` | pass (67/67) | `verification/integrated.md` (`96a85916`) |
| static + unit + determinism | `bun run verify` | pass (6,048 pass / 2 skip / 0 fail, Biome 0 errors / 25 pre-existing warnings, determinism OK) | `verification/integrated.md` (`96a85916`) |
| build | `bun run build` | pass (411 ms) | `verification/integrated.md` (`96a85916`) |
| visual smoke | `bun run test:ui:smoke` | pass (3/3, 0 console/request errors) | `verification/integrated.md` (`96a85916`) |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 (`state.ts:39-55`) | `apps/client/src/live/state.test.ts` | covered |
| FR-2 | P1.T1 (`invite.ts:132-143`) | `apps/client/src/live/invite.test.ts` | covered |
| FR-3 | P1.T2 (`panel.ts:206-213, 239-269`) | `apps/client/src/live/panel.test.ts` (F1, F2, F3 resolved in R1) | covered |
| FR-4 | P1.T1 (`invite.ts:282`) | `apps/client/src/live/invite.test.ts` | covered |
| NFR-1 | P1.T1–P1.T3 | module-size checks (`panel.ts` 8,664 B <= 16 KB), `bun run verify` | covered |
| AC-1 | P1.T1 | `apps/client/src/live/state.test.ts` | covered |
| AC-2 | P1.T1 | `apps/client/src/live/invite.test.ts` | covered |
| AC-3 | P1.T2 | `apps/client/src/live/panel.test.ts` | covered |
| AC-4 | P1.T3 | `verification/phase-1.md`, `verification/integrated.md` | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- **F1 — Stale error line stays visible on in-place retry via `panel.room(code)`**
  - **File:** `apps/client/src/live/panel.ts:239`
  - **What:** `LivePanel.room(code)` does not hide or clear `.live-result` when starting a retry inside the same open modal.
  - **Why:** Now that `reject()` unlocks in-place retry, clicking `Join room` / `Create room` shows the new room card and connecting/waiting status while the previous rejection error remains visible underneath until a verdict or modal close.
  - **Fix:** In `createLivePanel`'s `room(code)`, add `result.classList.add("is-hidden")` and `result.textContent = ""`, and assert it in `panel.test.ts`.
  - **Requirement:** FR-3
  - **Test gap:** `panel.test.ts` did not assert `.live-result` is hidden and cleared after retrying `panel.room(code)`.

### Low

- **F2 — Missing announcer single-call assertion for `panel.reject(code)`**
  - **File:** `apps/client/src/live/panel.test.ts:272`
  - **What:** No unit test verifies that `panel.reject(code)` announces the error text once via `announcer().say(...)` without also announcing `statusCopy("error")`.
  - **Why:** Implementation currently calls `announcer().say(text)` once via `showError(code)`, but a future refactor could regress into double announcement undetected.
  - **Fix:** Spy on `announcer().say` around `panel.reject("room_not_found")` in `panel.test.ts` and assert 1 call with `errorCopy("room_not_found")`.
  - **Requirement:** FR-3
  - **Test gap:** No assertion on `announcer().say` call count or argument during `reject(code)`.

- **F3 — `panel.reject(code)` does not reset `readyButton.disabled = false`**
  - **File:** `apps/client/src/live/panel.ts:258`
  - **What:** `panel.reject(code)` leaves `readyButton.disabled` as `true` when called after `status("connecting")`.
  - **Why:** `matchControls` is hidden and normal retries call `status("waiting")`, so there is no visible bug today, but resetting `readyButton.disabled = false` keeps `reject()` consistent with `reset()`.
  - **Fix:** Add `readyButton.disabled = false` in `reject(code)` and test `status("connecting")` → `reject(...)` in `panel.test.ts`.
  - **Requirement:** none
  - **Test gap:** `panel.test.ts` did not verify `readyButton.disabled` after `status("connecting")` → `reject(...)`.

## Overrides

- none

## Plan compliance

All Phase 1 tasks (`P1.T1`–`P1.T3`) are verified with checkpoint `96a85916` and complete evidence files (`verification/phase-1.md`, `verification/integrated.md`). Primary confirmed read-only compliance (`git status --porcelain` clean) and diff scope (`6` files changed, `390` insertions, `18` deletions, strictly matching Phase 1 `Touches`).

## Out of scope

- `apps/server/src/live/room.ts:53` can emit `"duplicate_code"` on `create()`, outside spec FR-1's 9 codes; consider a follow-up if random 6-char collisions ever occur.
- `apps/client/src/live/invite.ts:285` and `apps/client/src/live/transport.ts:69` both emit `status("connecting")` on `start()` (pre-existing, harmless because `"connecting"` is not announced).
- `apps/client/src/live/invite.ts:278` returns early on missing credentials before calling `controller.leave()` (pre-existing order).
- `apps/client/src/live/invite.ts:132-143` calls `hooks.error(event.code)` if a non-entry error arrives after `finished=true` (pre-existing behavior).

## Debt

- none

## Doc sync

`none` — All three findings (F1–F3) fixed inside `panel.ts`/`panel.test.ts` with no product, stack, save-schema, or UX-guideline contract changes.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 2 | 3 |
| 1 (post-fix) | PASS | 0 | 0 | 0 | 0 | 0 |
