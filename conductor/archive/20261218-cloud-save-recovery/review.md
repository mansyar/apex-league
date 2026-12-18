# Review: Cloud save recovery

- **Track:** `20261218-cloud-save-recovery`
- **Type:** `feature`
- **Branch:** `t3/cloud-save-recovery`
- **Range:** `88c83988959ad9a02a3017d9dfb72b0c7af2d764..501420151ae6e7df0f7abf89c3849df52ab5a85f`
- **Date:** `2026-12-19T08:39:03+11:00`
- **Verdict:** `PASS`

## Summary

Phases 1–3 deliver clean corrupt-boot isolation, sidecar pending-import authority, error-status classification, deterministic tests, and browser evidence within scope and under the 12 KB cap. Round-1 review (antigravity:gemini-4-neon) found five blocking correctness/accessibility bugs plus one low defect; primary spot-checked each cite against source (sync.ts signIn/createTrainer/bootPull/runRetry/signOut, panel.ts paint/run, main.ts onReset) and confirmed all six. Fix round 1 (`799a60c5`, evidence `verification/phase-4.md` incl. primary re-run) resolved F1–F6; round-2 review returned **PASS with no findings**, verifying each fix in source and tests and no regressions from the `reconcile.ts`/`upload-tracker.ts` extraction. Final head `3f1439d9` re-verified with `bun run verify && bun run build` (both exit 0; see `verification/integrated.md` post-review addendum).

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `bun run verify` (full suite) | pass | `verification/integrated.md`: 5180 pass / 1 skip / 0 fail, 474 files |
| targeted | `bun test apps/client/src/cloud ...` | pass | phase-3 primary re-run 166/0; reviewer re-ran 170 pass / 0 fail |
| lint | `bun run lint` | pass | 15 pre-existing warnings, none in changed files |
| typecheck | `bun run check` | pass | 1841 files, 0 errors |
| build | `bun run build` | pass | `verification/integrated.md` |
| e2e/browser | `bun scripts/ui-regression/cloud-error.ts`, `bun run test:ui:smoke` | pass | desktop + phone-portrait 28 assertions each; smoke 3/3 (but no keyboard-Retry focus assertion — see F2) |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 (`cloud/boot.ts`) | `boot.test.ts`, `recovery.test.ts` | covered |
| FR-2 | P2.T3 (`cloud/save-import.ts`) | `save-transfer.test.ts` | covered |
| FR-3 | P2.T1/P2.T2 (`pending-import.ts`, `sync-upload.ts`) | `pending-import.test.ts`, `sync.test.ts` | covered, except F5 orphan-marker path |
| FR-4 | P3.T1 (`status.ts`) | `status.test.ts` (real HTTP 413/409/500) | covered |
| FR-5 | P2.T2/P3.T1 (`sync.ts` retry, `panel.ts`) | `sync.test.ts`, `panel.test.ts`, `cloud-error.ts` | partial — F1, F3, F6 |
| FR-6 | P1/P2/P3 compat tests | full suite green | covered, except F4 sign-out leak |
| FR-7 | P3.T2 (`panel.ts`, `cloud.css`) | `panel.test.ts`, `cloud-error.ts` | partial — F2 focus loss |
| AC-1..AC-7 | phases 1–3 | `verification/integrated.md` evidence table | covered except F1–F6 gaps above |

## Findings

### Critical

- <none>

### High

- **F1 — Retry after failed first-time sign-in/create-trainer upload falsely reports synced without uploading**
  - **File:** `apps/client/src/cloud/sync.ts:299` (also `:336`, `:198`)
  - **What:** `signIn`/`createTrainer` discard `pushOrdered()` settled boolean via `uploader.uploadLocal()` and never record the failed payload in `pendingUpload`. Retry then finds nothing queued and falls through to `bootPull()`; with no server save, GET returns 404 and `bootPull()` sets `{ kind: "synced" }` without re-uploading.
  - **Why:** Player believes the ranch is backed up when nothing was ever uploaded (FR-5). Primary-confirmed in source.
  - **Fix:** Have `uploadLocal()` return/settle state (or an `onFailedPush` callback) so `sync.ts` records the attempted payload in `pendingUpload` when the initial upload fails; add regression tests for failed first-sign-in and create-trainer uploads followed by `retry()`.
  - **Requirement:** FR-5, AC-5
  - **Test gap:** `sync.test.ts` failed-initial-upload → retry coverage

- **F2 — Keyboard-activating Retry hides the focused button and strands focus outside the modal**
  - **File:** `apps/client/src/cloud/panel.ts:188`
  - **What:** Retry activation synchronously emits `{ kind: "syncing" }`; `paint()` adds `is-hidden` (display:none) to `retryChip` while it is `document.activeElement`. Focus drops to `document.body` outside the dialog root: Escape/focus trap (attached on root) stop working, and the `aria-disabled` retrying state is never visible. Missed earlier because `fakeSync` did not paint syncing.
  - **Why:** Keyboard users lose their place and dialog dismissal breaks (FR-7). Primary-confirmed.
  - **Fix:** Keep `retryChip` visible with `aria-disabled="true"` while a retry is in flight (hide only when not retrying and next kind ≠ error); when hiding it while focused (e.g. recovery to synced), move focus to an in-dialog element (e.g. close chip) first. Update `panel.test.ts` and `cloud-error.ts` to assert focus stays inside the modal and Escape still closes after keyboard Retry.
  - **Requirement:** FR-7, AC-5, AC-7
  - **Test gap:** keyboard Retry focus/Escape assertions

### Medium

- **F3 — Retry/push interleavings can clobber newer payloads or emit stale unraised pushes**
  - **File:** `apps/client/src/cloud/sync.ts:211` (also `:224`)
  - **What:** (1) `runRetry()`'s `pendingUpload = payload` on failure unconditionally overwrites a newer payload queued while the retry was in flight (or revives stale data after the newer one succeeded). (2) The pending-import branch calls `bootPull()` without draining `queue.take()` or clearing `pendingUpload`; a later debounce fire pushes the queued copy at its unraised `savedAt` without pending authority → server `stored: false`, status flips synced→ahead.
  - **Why:** Data-loss/stale-push races around the new authority mechanism (FR-5/FR-3). Primary-confirmed.
  - **Fix:** Drain queue + clear `pendingUpload` in the pending-import retry branch before `bootPull()`; add a monotonic upload sequence checked before mutating status/restoring `pendingUpload` so older in-flight writes cannot clobber newer ones. Note sync.ts is 12,242 B of the 12,288 B cap — extract a helper module under `apps/client/src/cloud/` if needed.
  - **Requirement:** FR-5, FR-3
  - **Test gap:** retry-vs-debounce interleaving tests

- **F4 — signOut leaks queued/failed payloads across account switches**
  - **File:** `apps/client/src/cloud/sync.ts:341`
  - **What:** `signOut()` clears credentials and pending-import authority but leaves `pendingUpload`, any active PushQueue debounce/cap timer, and `adoptedEcho` populated. Trainer B signing in on the same session can receive Trainer A's stale payload via timer fire or Retry.
  - **Why:** Cross-account data leak / overwrite violates FR-6 and sign-out cleanup. Primary-confirmed.
  - **Fix:** In `signOut()` (and on trainer-id switch in `remember()`), `queue.take()` and reset `pendingUpload`/`adoptedEcho`; add a `sync.test.ts` test for no leak across signOut + signIn.
  - **Requirement:** FR-6, AC-6
  - **Test gap:** sign-out/sign-in payload isolation

- **F5 — Orphaned pending-import marker survives corrupt-save reset and blocks cloud adoption**
  - **File:** `apps/client/src/main.ts:114` (also `apps/client/src/cloud/sync.ts:184`)
  - **What:** `onReset` calls `clearSave(storage)` but not `clearPendingImport(storage)`. If `apex.import-pending` exists while `SAVE_KEY` is absent, the clean reload's `bootPull()` sees the marker, `uploadPending()` returns false (no local save), status becomes pending, and the cloud save is never adopted; the next fresh starter then uploads at `cloudSavedAt + 1`, overwriting the player's cloud save.
  - **Why:** Corrupt-recovery path (FR-1/FR-3 headline scenario) can silently destroy the cloud copy. Primary-confirmed at `main.ts:114-120`.
  - **Fix:** Call `clearPendingImport(storage)` alongside `clearSave` in `onReset`; defensively clear an orphaned marker in `bootPull()`/`signIn()` when `SAVE_KEY` is absent before reconciling.
  - **Requirement:** FR-3, FR-1, AC-3
  - **Test gap:** corrupt-reset-with-marker → adoption test

### Low

- **F6 — Signed-out sign-in/create-trainer 500s show a Retry that cannot retry**
  - **File:** `apps/client/src/cloud/panel.ts:188` (also `:197-200`)
  - **What:** A rejected (HTTP 500) sign-in sets status `error` with credentials still null; `panel.run()` prints the sign-in failure line then immediately `paint(sync.status())`, overwriting it and revealing Retry; clicking Retry makes zero requests and flips to signed-out.
  - **Why:** Confusing dead control on the sign-in form (FR-5 says Retry is for sync failures). Primary-confirmed.
  - **Fix:** Hide Retry when `credentials() === null`; do not overwrite a failed signIn/createTrainer line with the sync error line while signed out.
  - **Requirement:** FR-5
  - **Test gap:** signed-out failure copy/Retry visibility test

## Overrides

- <none>

## Plan compliance

All 3 phases and 9 T-level tasks are marked verified with per-phase primary re-runs (`verification/phase-1.md` … `phase-3.md`, each with a `## Primary verification` section) and integrated verification. No task is marked complete without verification. Findings above are defects within implemented tasks, not missing tasks.

## Out of scope

- <none recorded this round>

## Debt

- <none recorded this round; F1–F6 are fix-round work, not deferred debt>

## Doc sync

`none` — README checked (grep for cloud/Retry/sync): it documents only generic "cloud save sync" hosting/architecture lines, no error-copy or Retry semantics that this track changes. No doc edits required.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 2 | 3 | 1 | 0 |
| 2 | PASS | 0 | 0 | 0 | 0 | 6 (F1–F6 fixed in `799a60c5`, primary-verified in `verification/phase-4.md`) |
