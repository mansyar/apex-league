# Phase R1 Verification — Review Fixes (F1, F2)

- **Track:** `20261226-leaderboard-score-verification`
- **Round:** 1 (Trivial-Fix Fast Path)
- **Date:** 2026-12-26
- **Branch:** `fix/20261226-leaderboard-score-verification`
- **Result:** `verified`

## Findings Resolved

| ID | Severity | Resolution | Evidence |
| --- | --- | --- | --- |
| F1 | Medium | Passed `guard` into `pushOrdered` in `apps/client/src/cloud/sync-upload.ts` and guarded `onStored(outbound)` with `credentials()?.id === creds.id && isCurrent()`, preventing cross-trainer score submissions after `signOut()`/`signIn(other)` and stale submissions from superseded pushes. | Added 2 regression tests in `apps/client/src/cloud/sync.test.ts` (switch-trainer race and superseded-push race). |
| F2 | Low | Updated `README.md:296-301` to document server-side cloud-save verification of leaderboard scores matching `conductor/tech-stack.md` and `conductor/workflow.md`. | `scripts/doc-truth.test.ts` passed. |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (targeted + doc truth + size cap) | `bun test apps/client/src/cloud/ scripts/doc-truth.test.ts apps/client/src/module-size.test.ts` | 0 | 195 pass, 0 fail, 688 expect() calls across 17 files (345.00ms) |
| static (typecheck) | `bun run check` | 0 | 0 type errors in 2,147 files across 6 projects (2.12s) |
| static (lint/format) | `bun run lint` | 0 | Checked 1,367 files, 0 errors (25 pre-existing warnings) |
| static (build) | `bun run build` | 0 | `@apex/client` production build succeeded (`vite build`, 996ms) |

Full combined command: `bun test apps/client/src/cloud/ scripts/doc-truth.test.ts apps/client/src/module-size.test.ts && bun run check && bun run lint && bun run build` (exit 0).
