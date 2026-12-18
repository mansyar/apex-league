# Integrated Verification — Cloud save recovery (all phases)

- **Track:** `20261218-cloud-save-recovery`
- **Phase:** Integrated verification (Phases 1–3)
- **Date:** `2026-12-19T08:33:20+11:00`
- **Branch:** `t3/cloud-save-recovery`
- **Base commit:** `88c83988959ad9a02a3017d9dfb72b0c7af2d764` (`main`)
- **Head commit:** `442b58a9501895ab5d8db5c94855e9d8413497c5`
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| typecheck | `bun run check` (inside `bun run verify`) | 0 | No type errors in 1,841 files across 6 projects |
| unit (full) | `bun test --parallel --timeout 120000` (inside `bun run verify`) | 0 | 5180 pass, 1 skip, 0 fail, 688074 expect() calls, 474 files |
| unit (fast lane) | `bun run test:fast` | 0 | 4831 pass, 1 skip, 0 fail, 603561 expect() calls, 325 files (phase 3 acceptance) |
| lint | `biome check` (inside `bun run verify`) | 0 | 15 pre-existing warnings in `apps/client/src/battleUI.test.ts` and `scripts/deploy/workflow.test.ts`; none in changed files |
| determinism | `bun run gate:determinism` (inside `bun run verify`) | 0 | All creature GLBs regenerate byte-identical; prop digests match |
| build | `bun run build` | 0 | Vite production build passes (pre-existing chunk-size warning only) |
| e2e/browser | `bun scripts/ui-regression/cloud-error.ts` + `bun run test:ui:smoke` | 0 | cloud-error: desktop + phone-portrait pass (28 assertions, 11 a11y pairs each); ui smoke 3/3 cells, 138 a11y pairs |

The configured `verify_phase` command is `bun run verify && bun run build`; both legs exited 0 on the final tree.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Corrupt-boot scenario issues zero cloud requests and zero save writes; recovery download returns exact original bytes; Reset/reload then starts normal cloud sync. | `apps/client/src/cloud/boot.test.ts`, `apps/client/src/recovery.test.ts`; `verification/phase-1.md` (primary re-run 126/0 targeted, 4792/1/0 fast lane) | pass |
| AC-2 | Import stamps current time, routes through cloud adapter when enabled/local storage when disabled; failed write preserves old save and shows error. | `apps/client/src/cloud/save-import.ts`, `save-transfer.test.ts` write-through/failure tests; `verification/phase-2.md` (primary re-run 149/0 targeted, 4814/1/0 fast lane) | pass |
| AC-3 | Signed-in import survives reload against older, equal, and newer/future cloud records; pending authority blocks adoption; upload eventually succeeds with server accepting imported lineage; offline/rejected keeps local with pending/error status; sign-out clears authority. | `pending-import.ts` sidecar, `sync-upload.ts` pull-first ordering at `max(payloadSavedAt, cloudSavedAt + 1)`, `sync.test.ts` pending-authority suite; `verification/phase-2.md` | pass |
| AC-4 | 413/409/500/non-offline/non-unauthorized failures produce `error` status with no local mutation; offline/unavailable→offline, 401→locked, empty pull→existing behavior. | `apps/client/src/cloud/status.test.ts` (real HTTP 413/409/500 mapping), `sync.test.ts` FR-4 suite; `verification/phase-3.md` | pass |
| AC-5 | Retry is visible/accessible in error state, triggers exactly one attempt without reload, prioritizes pending upload, passes in-flight guard, clears on success, returns to error on repeated failure. | `sync.ts` `retry()` single-flight, `panel.test.ts` Retry behavior tests, `scripts/ui-regression/cloud-error.ts` keyboard activation; `verification/phase-3.md` | pass |
| AC-6 | Existing normal synchronous flows, newer-cloud adoption, signed-out/local-only behavior, and existing status copy/controls pass unchanged. | FR-6 compatibility regressions in `sync.test.ts`/`panel.test.ts`/`copy.test.ts`; full suite green in integrated verify (5180 pass) | pass |
| AC-7 | Browser/visual evidence confirms error copy + Retry layout, keyboard/touch target, contrast/a11y and clean console. | `.conductor/evidence/20261218-cloud-save-recovery/cloud-error-report.json` + desktop/phone screenshots (inspected by primary: calm copy + RETRY control visible); `test:ui:smoke` 3/3 | pass |

## Evidence

- `conductor/tracks/20261218-cloud-save-recovery/verification/phase-1.md`
- `conductor/tracks/20261218-cloud-save-recovery/verification/phase-2.md`
- `conductor/tracks/20261218-cloud-save-recovery/verification/phase-3.md`
- `.conductor/evidence/20261218-cloud-save-recovery/cloud-error-report.json` (uncommitted browser evidence; phase 3)
- `.conductor/evidence/20261218-cloud-save-recovery/cloud-error__desktop.png`, `cloud-error__phone-portrait.png` (error state); `cloud-synced__*.png` (recovered state)

## Deviations

- Phase 3 browser script builds the cloud-enabled client programmatically into the uncommitted evidence directory because the default build has no `VITE_API_ORIGIN` and `vite.config.ts` is outside phase touches. Recorded in `verification/phase-3.md`; no child-process APIs used.
- 38 pre-existing archived-track files with historic mixed CRLF blobs show as modified against `text eol=lf` attributes (byte-identical to HEAD blobs, `git diff -w` empty); marked `--assume-unchanged` locally in this worktree only. No history rewritten, no file contents changed.

## Notes

- Phase commits: `24a6b0ca` (phase 1), `915b11a5` (phase 2), `4f8f46c0` (phase 3); primary verification checkpoints `75c29708` (in-progress mark), `8a1e9793`, `86329226`, `442b58a9`.
- `bun run format` was not run project-wide (would reformat unrelated files); changed files are Biome-clean per `bun run lint`.
- No save-schema, server API, or credential-format changes: pending-import authority lives in its own `apex.import-pending` sidecar key.

## Post-review addendum (`2026-12-19T08:56:43+11:00`)

Round-1 review returned BLOCK (F1–F6); fix round 1 (`799a60c5`, evidence `verification/phase-4.md`) and round-2 review PASS changed the tree after the run above. The configured `verify_phase` command was re-run on the final head:

- **Head:** `3f1439d98b9700495b13d88d665081609beb8cf5`
- **`bun run verify`:** exit 0 (typecheck clean, full suite green, lint 15 pre-existing warnings, `gate:determinism` OK)
- **`bun run build`:** exit 0
- **Result:** `verified` (unchanged)
