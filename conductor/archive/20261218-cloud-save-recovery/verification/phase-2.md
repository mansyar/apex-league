# Phase 2 Verification — Import timestamp, write-through, and authoritative pending import

- **Track:** `20261218-cloud-save-recovery`
- **Phase:** 2 — Import timestamp, write-through, and authoritative pending import
- **Branch:** `t3/cloud-save-recovery`
- **Base commit:** `8a1e97937480fc480627f8964b1d61d1048557d4`
- **Covers:** FR-2, FR-3, FR-6, NFR-1, NFR-2, NFR-3, NFR-5, AC-2, AC-3, AC-6

## Files changed

- `apps/client/src/cloud/pending-import.ts` (new) — pending-import authority sidecar stored under its own key (`apex.import-pending`) outside the save schema and credentials; `readPendingImport` treats absent, malformed or unreadable entries as null; `writePendingImport` returns false on refused writes; `clearPendingImport` never throws.
- `apps/client/src/cloud/pending-import.test.ts` (new) — injected-storage tests for read/write/clear, separate key, tolerance of malformed/denied reads, refused writes, and proving the save payload and trainer credentials are untouched.
- `apps/client/src/cloud/status.ts` (new) — moved `CloudStatus`, `SignInFailure`, `SignInResult` and `statusForFailure` out of `sync.ts` to keep the coordinator under the 12 KB module cap.
- `apps/client/src/cloud/sync-upload.ts` (new) — upload side of the coordinator extracted from `sync.ts`. While authority is pending, every upload pulls first and orders the push at `max(payloadSavedAt, cloudSavedAt + 1)`, rewriting the payload's embedded `savedAt` to match; the marker clears only when the server reports `stored: true`. Offline/rejected uploads and `stored: false` retain authority.
- `apps/client/src/cloud/save-import.ts` (new) — `applySaveImport` stamps the import with the injected clock, writes through the cloud adapter when a cloud seam exists (local storage otherwise), preserves the prior save and invokes `onFailed` on a failed write, and persists pending authority only after a successful signed-in write. `buildSaveImport` wires the existing import modal with injectable clock/callbacks and browser defaults.
- `apps/client/src/cloud/save-payload.ts` — added `payloadAt`, which raises a payload's `savedAt` (used by pending-import upload ordering).
- `apps/client/src/cloud/sync.ts` — pending authority aware: boot and sign-in pulls never adopt while authority is pending and instead upload ordered above the stored cloud `savedAt`; `reconcile` refuses adoption while pending; sign-out clears authority; re-exports the status types for existing importers.
- `apps/client/src/cloud/sync.test.ts` — deterministic tests for pending authority blocking a newer/equal/future/older cloud record, upload ordering, debounced pending push pull+order, offline/rejected retention, server `stored: false` retention, sign-in and sign-out behavior, and unchanged newer-cloud adoption without authority.
- `apps/client/src/cloud/panel.ts` — added `mountCloudPanel` helper (append + subscribe + initial paint) so `main.ts` stays under the 12 KB cap.
- `apps/client/src/main.ts` — import flow now uses `buildSaveImport({ storage, cloud, onFailed })`; cloud panel mount delegates to `mountCloudPanel`; removed now-unused `saveGame`/`buildImportModal` imports.
- `apps/client/src/save-transfer.test.ts` — added write-through/authority tests: injected-clock stamping, cloud-adapter write + authority, failed cloud/local write preserving the prior save + error callback, and composition tests proving a signed-in import survives reload over a newer cloud copy and uploads above it (authority cleared on acceptance), and that a build without cloud keeps the import local with no authority.

## Commands run and results

1. `bun test apps/client/src/cloud apps/client/src/save-transfer.test.ts apps/client/src/module-size.test.ts --timeout 120000` — **PASS**: 149 pass, 0 fail, 458 expect() calls across 16 files. Includes the 12 KB module-size cap.
2. `bun run test:fast` — **PASS**: 4814 pass, 1 skip, 0 fail, 603442 expect() calls across 324 files.
3. `bun run check` — **PASS**: no type errors in 1838 files across 6 projects.
4. `bun run lint` — **PASS** (exit 0; 15 pre-existing warnings in unrelated `apps/client/src/battleUI.test.ts` and `scripts/deploy/workflow.test.ts`, none in changed files).

## Evidence notes

- FR-2: `applySaveImport` uses the injected `now` for the stamp, ignores the imported file's historical `savedAt`, and selects `cloud.adapter` when cloud is enabled or `storage` otherwise. Both failure tests prove the prior raw save is byte-identical, `onFailed` fires once and `onImported` does not, and no authority marker is written.
- FR-3: authority lives under `apex.import-pending`, not in the save schema or credentials. Tests cover newer/equal/future/older cloud `savedAt`, boot pull, sign-in pull, and the debounced autosave push; all skip adoption and upload at `max(local, cloud + 1)` with the pushed payload's embedded `savedAt` matching the ordering column. Offline boot/push maps to `offline`; rejected upload and `stored: false` keep authority and never adopt. Acceptance (`stored: true`) clears authority; sign-out clears authority while keeping the ranch.
- FR-6: without authority, a strictly newer cloud record still adopts at boot and a newer local save never adopts over an older cloud record (existing tests retained, plus an explicit FR-6 test).
- AC-3 composition: a valid imported ranch (day 7) with a live cloud seam writes through the adapter, marks authority, then reloads with a fresh cloud seam whose pull returns day 4 at `savedAt` 9000; adoption stays empty, one PUT is issued at 9001 with the day-7 payload and `savedAt` 9001, authority clears, and local reload still yields day 7. Without a cloud seam, the import stays local, marks no authority, and reloads as day 7.
- `main.ts` and `cloud/sync.ts` were at the 12 KB cap before this phase; the `status.ts`/`sync-upload.ts` split and `mountCloudPanel` helper kept all modules under the cap (`module-size.test.ts` passes).
- Pre-existing working-tree edit to `conductor/tracks/20261218-cloud-save-recovery/plan.md` was not made by this phase and was not staged or committed.

## Deviations

- No out-of-scope product file edits. Module splits (`status.ts`, `sync-upload.ts`, `save-import.ts`, `pending-import.ts`, `mountCloudPanel`) and the `main.ts` mount delegation were required to respect the NFR-3 12 KB client module cap and remain inside allowed paths.
- `bun run format` was not run (it would reformat the whole tree); changed files were formatted manually and `bun run lint` confirms no errors in changed files.

## Primary verification

Independent re-run by the primary agent on `915b11a5` (phase guard: touches clean, no state/secret violations, squash-guard OK; sole guard blocker was the primary-owned dirty `plan.md`, resolved by this verification commit):

1. `bun test apps/client/src/cloud apps/client/src/save-transfer.test.ts apps/client/src/module-size.test.ts --timeout 120000` — **PASS**: 149 pass, 0 fail, 458 expect() calls, 16 files.
2. `bun run test:fast` — **PASS**: 4814 pass, 1 skip, 0 fail, 603442 expect() calls, 324 files.
3. `bun run check` — **PASS**: no type errors in 1838 files across 6 projects.
4. `bun run lint` — **PASS** (exit 0; 15 pre-existing warnings, none in changed files).

Diff reviewed: sidecar `apex.import-pending` kept outside save schema and credentials with tolerant-malformed reads; pending uploads pull first and order at `max(payloadSavedAt, cloudSavedAt + 1)`; authority clears only on `stored: true` or sign-out. Phase 2 verified.
