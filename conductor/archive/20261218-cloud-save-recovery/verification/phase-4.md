# Phase 4 (rework round 1) — cloud save recovery

Fix round addressing review findings F1–F6 in the cloud save recovery work.
All changes stay within the allowed `apps/client/src/cloud/**`,
`apps/client/src/main.ts`, and `scripts/ui-regression/cloud-error.ts` paths.
No server/save-schema/credential-format/dependency changes.

## F1 — failed first sign-in / create-trainer upload is parked for retry (FR-5)

- `sync-upload.ts`: `uploadLocal()` / `uploadPending()` now return an
  `UploadOutcome` (`attempted`, `settled`, `payload`) instead of silently
  dropping a failed first upload.
- `sync-upload.ts`: `uploadInitial(uploader, uploads, setStatus, now)` bumps
  the upload token, reports `synced` when nothing was uploaded, and parks a
  failed uploaded payload with `uploads.failed(payload, token)` so a later
  `runRetry()` re-pushes it.
- `sync.ts`: `signIn()` not-found and `createTrainer()` success paths both call
  `uploadInitial(...)`.
- Regression tests (`apps/client/src/cloud/sync.test.ts`):
  - `retry re-uploads after a failed first sign-in upload (F1)`
  - `retry re-uploads after a failed create-trainer upload (F1)`

## F2 — Retry keeps focus in dialog while in flight (FR-7)

- `panel.ts`: while `retrying`, `paint()` keeps `retryChip` visible with
  `aria-disabled="true"` even when status is `syncing`; if a hide is required
  while it holds focus, focus moves to `closeChip` before hiding; retry handler
  clears `aria-disabled` on completion.
- Tests:
  - `apps/client/src/cloud/panel.test.ts`:
    - `a retry in flight keeps Retry visible and focus in the dialog (F2)`
    - updated `Retry is single-flight and returns to the error state on failure`
      to assert visibility/aria-disabled during in-flight paint.
  - `scripts/ui-regression/cloud-error.ts`: fake pull supports a held request;
    keyboard Retry asserts Retry stays visible, `aria-disabled="true"`, and
    `document.activeElement` remains inside `.cloud-box` while in flight and
    after failure; Escape closes the dialog; panel reopens for the success flow.
    Desktop and phone-portrait both report 33 assertions (11 a11y pairs).

## F3 — pending-import retry ordering and stale in-flight guards (FR-3/FR-5)

- `upload-tracker.ts` (new, extracted for the 12 KB module cap): `UploadTracker`
  with monotonic upload sequence tokens; `begin/bump/reset/settled/failed/isCurrent`
  prevent an older in-flight retry or push from overwriting `pendingUpload` or
  regressing status after newer queued/succeeded work.
- `sync-upload.ts`: `pushNow(payload, guard)` guards `setStatus` publishing so a
  superseded attempt cannot move status.
- `sync.ts`: pending-import retry branch calls `queue.take()` and
  `uploads.reset()` before `bootPull()`; retry/send paths guard settlement and
  payload restoration with tokens.
- Regression tests (`apps/client/src/cloud/sync.test.ts`):
  - `pending-import retry drains queued work so no unraised push follows (F3)`
  - `an older in-flight retry cannot clobber a newer payload or regress status (F3)`

## F4 — sign-out and trainer-id switch discard previous trainer work (FR-6)

- `sync.ts`: `signOut()` drains `queue.take()`, resets `uploads`, and clears
  `adoptedEcho`; `remember()` applies the same reset whenever trainer id changes.
- Regression tests (`apps/client/src/cloud/sync.test.ts`):
  - `a queued write from trainer A never pushes as trainer B after sign-out (F4)`
  - `a failed payload from trainer A is never retried for trainer B (F4)`
  - `switching trainer id in remember drops the previous trainer's parked payload (F4)`

## F5 — reset and orphan pending-import marker handling (FR-3/FR-1)

- `pending-import.ts`: new `clearOrphanPending(storage)` clears the pending
  marker only when `SAVE_KEY` is absent.
- `main.ts`: `onReset` calls `clearPendingImport(storage)` alongside
  `clearSave(storage)`.
- `sync.ts`: `bootPull()` and `signIn()` call `clearOrphanPending(storage)` so
  a marker with no local save cannot block accepting the cloud copy.
- Regression tests:
  - `apps/client/src/cloud/sync.test.ts`:
    - `an orphaned pending marker with no local save is cleared so the cloud copy is adopted (F5)`
    - `sign-in clears an orphaned pending marker before adopting the cloud copy (F5)`
  - `apps/client/src/cloud/pending-import.test.ts`:
    - `clears an orphaned marker only when the local save is absent (F5)`

## F6 — signed-out Retry and failure copy preservation (FR-5)

- `panel.ts`: Retry is hidden when `credentials() === null`; retry click also
  refuses when signed out. `run()` passes a sign-in failure note into `paint()`
  when signed out so `paint(sync.status())` does not overwrite the
  `signInFailureLine` copy with the sync status line.
- Regression tests:
  - `apps/client/src/cloud/panel.test.ts`:
    - `signed out, a failed sign-in keeps its copy and offers no Retry (F6)`
    - existing signed-out visibility test now uses credentials non-null for the
      visible-Retry assertions.

## Verification

All commands run from worktree root, all passed:

| Command | Result |
| --- | --- |
| `bun run build` | exit 0 — 456 modules transformed, dist built |
| `bun scripts/ui-regression/cloud-error.ts` | exit 0 — `RESULT pass`; desktop 33 assertions (11 a11y pairs, 3 pulls), phone-portrait 33 assertions (11 a11y pairs, 3 pulls) |
| `bun test apps/client/src/cloud apps/client/src/save-transfer.test.ts apps/client/src/module-size.test.ts --timeout 120000` | exit 0 — 178 pass, 0 fail, 627 expect calls, 17 files |
| `bun run test:fast` | exit 0 — 4843 pass, 1 skip, 0 fail, 603628 expect calls, 325 files |
| `bun run check` | exit 0 — no type errors in 1,845 files across 6 projects |
| `bun run lint` | exit 0 — 1,140 files checked, 0 errors (15 pre-existing warnings outside touched files) |
| `bun run test:ui:smoke` | exit 0 — 3/3 cells pass, 138 a11y pairs |

## Deviations

None. New helper modules `apps/client/src/cloud/reconcile.ts` and
`apps/client/src/cloud/upload-tracker.ts` are inside the allowed
`apps/client/src/cloud/**` scope; `cloud-error.ts` and evidence file are
allowed touches.

## Primary verification

- **Verified by:** primary agent (independent re-run, not the subagent's numbers)
- **Date:** `2026-12-19T08:51:15+11:00`
- **Commit:** `799a60c5d461c0c0ddc658e52e0098cd3ae6741d`
- **Result:** `pass`

| Command | Result |
| --- | --- |
| `bun run build` | exit 0 |
| `bun scripts/ui-regression/cloud-error.ts` | exit 0 — `RESULT pass`; desktop + phone-portrait 33 assertions, 11 a11y pairs, 3 pulls each |
| `bun test apps/client/src/cloud apps/client/src/save-transfer.test.ts apps/client/src/module-size.test.ts --timeout 120000` | exit 0 — 178 pass, 0 fail, 627 expect calls, 17 files |
| `bun run test:fast` | exit 0 — 4843 pass, 1 skip, 0 fail, 603628 expect calls, 325 files |
| `bun run check` | exit 0 — no type errors in 1,845 files |
| `bun run lint` | exit 0 — 15 pre-existing warnings, none in changed files |
| `bun run test:ui:smoke` | exit 0 — 3/3 cells, 138 a11y pairs |

Phase guard (`--phase 4 --phase-base 50142015… --reported-commits 799a60c5…`): working tree clean, no outside-touches files, no secret violations, evidence present. The guard's single `state_violations` entry (`review.md`) and `unreported_commits` (`12fff70f`) are the primary's own round-1 review-recording commit between the guard base and HEAD — not subagent edits; the squash fallback range is `12fff70f..799a60c5`. New modules `reconcile.ts`/`upload-tracker.ts` are inside the brief's allowed `apps/client/src/cloud/**` touches and keep `sync.ts`/`main.ts` under the 12 KB cap (module-size test green in the targeted run).
