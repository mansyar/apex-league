# Phase 1 Verification — Corrupt-boot cloud isolation

- **Track:** `20261218-cloud-save-recovery`
- **Phase:** 1 — Corrupt-boot cloud isolation
- **Branch:** `t3/cloud-save-recovery`
- **Base commit:** `75c297081be0ab28a34a053f5becf53cb55b7a55`
- **Covers:** FR-1, NFR-2, NFR-3, AC-1

## Files changed

- `apps/client/src/cloud/boot.ts` (new) — boot gate (`isCorruptBoot`, `bootCloud`) plus browser cloud wiring (`bootBrowserCloud`); on a corrupt boot it returns no cloud object at all, and on a clean boot it constructs the existing cloud seam.
- `apps/client/src/cloud/boot.test.ts` (new) — deterministic tests with injected storage, fetch and manual clock: corrupt boot records zero cloud construction, zero requests, zero adoption and zero writes; clean boot still pulls normally.
- `apps/client/src/main.ts` — composition root now calls `bootBrowserCloud({ boot, local: storage, origin })` instead of constructing `createCloudSave` directly, gating cloud construction, adapter and `sync.start()` on a non-corrupt boot while leaving the recovery modal download/reset flow untouched. Moving the browser wiring into `cloud/boot.ts` also reduced `main.ts` size.
- `apps/client/src/recovery.test.ts` — added recovery/download/reset/reload coverage: exact raw bytes remain downloadable while corrupt, explicit `clearSave` + fresh boot re-enables cloud construction, pull, adoption and adoption write-through.

## Commands run and results

Environment note: the worktree initially had no `node_modules`, so `bun run test:fast` failed with missing packages (`three`, `@apex/voxel`, `drizzle-orm`, `elysia`, `vite`). Ran `bun install` (83 packages installed) and re-ran the verification steps.

1. `bun install` — exit 0 (83 packages installed).
2. `bun test apps/client/src/cloud apps/client/src/recovery.test.ts apps/client/src/module-size.test.ts --timeout 120000` — **PASS**: 126 pass, 0 fail, 366 expect() calls across 15 files. Includes the new cloud boot gate tests, recovery download/reset/reload test, and the 12 KB module-size cap.
3. `bun run test:fast` — **PASS**: 4792 pass, 1 skip, 0 fail, 603333 expect() calls across 323 files. (Before `bun install`: failed with missing package resolution, not code failures.)
4. `bun run check` — **PASS**: no type errors in 1829 files across 6 projects.
5. `bun run lint` — **PASS** (no errors; 15 pre-existing warnings in unrelated files `apps/client/src/battleUI.test.ts` and `scripts/deploy/workflow.test.ts`, none in changed files).

## Evidence notes

- Corrupt-boot isolation is enforced at construction: `bootCloud`/`bootBrowserCloud` return `null` for `{ corrupt: true }`, so `main.ts` constructs no `CloudSave`, no adapter, no panel and no board. `cloud?.sync.start()` therefore cannot issue a pull, and adoption wiring receives nothing to adopt.
- `bootCloud` is tested with a would-be adoptable newer server payload and traced storage; it proves `created === 0`, `requests === []`, `adopted === []`, `writes === []`, and that `readRawSave` / `loadBoot` still see the exact corrupt bytes.
- Recovery path: `readRawSave` returns the exact raw string (including whitespace/newline) for download; `clearSave` is the only write before reset, removing `apex.save`; a reloaded clean boot constructs the cloud, issues one `GET .../save`, adopts day 4, and writes through the cloud adapter to local storage.
- `main.ts` and `cloud/sync.ts` were near the 12 KB cap before this phase; moving browser cloud construction into `cloud/boot.ts` kept both under the cap, and `module-size.test.ts` passes.
- Pre-existing working-tree edit to `conductor/tracks/20261218-cloud-save-recovery/plan.md` (status `pending` → `in_progress`) was not made by this phase and was not staged or committed.

## Deviations

- No out-of-scope product file edits.
- `bun install` was needed to materialize permissions/workspace dependencies before the full fast suite could run.

## Primary verification

Independent re-run by the primary agent on `24a6b0ca` (phase guard: touches clean, no state/secret violations, squash-guard OK; sole guard blocker was the primary-owned dirty `plan.md`, resolved by this verification commit):

1. `bun test apps/client/src/cloud apps/client/src/recovery.test.ts apps/client/src/module-size.test.ts --timeout 120000` — **PASS**: 126 pass, 0 fail, 366 expect() calls, 15 files.
2. `bun run test:fast` — **PASS**: 4792 pass, 1 skip, 0 fail, 603333 expect() calls, 323 files.
3. `bun run check` — **PASS**: no type errors in 1829 files across 6 projects.
4. `bun run lint` — **PASS** (exit 0; 15 pre-existing warnings, none in changed files).

Diff reviewed: `cloud/boot.ts` gates construction on `isCorruptBoot`, `main.ts` delegates to `bootBrowserCloud`; recovery download/reset/reload path preserved. Phase 1 verified.
