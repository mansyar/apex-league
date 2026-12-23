# Phase R1 Evidence — Review Fixes

- **Track:** `20261223-repo-docs-truth`
- **Phase:** R1 — Review Fixes
- **Date:** `2026-12-23`
- **Branch:** `chore/20261223-repo-docs-truth`
- **Base commit:** `1c690698`
- **Head commit:** `5463089e` (implementation commit; this evidence file is committed separately)
- **Result:** verified

## Finding resolution

| Finding | Fix |
| --- | --- |
| F1 | Restored `conductor/archive/20261020-detail-modal-tabs/metadata.json` `progress` to `phases_total: 3, phases_verified: 3, tasks_total: 11, tasks_done: 11`, matching the archived `plan.md` (Phase 1: 3 tasks, Phase 2: 5 tasks, Phase R1: 3 tasks) and its round-2 review finding F-B. All completed/merged/archived fields were left intact. |
| F2 | Replaced the hardcoded Windows path in `docs/local-cleanup.md` section 4 with `conductor-status --doctor` as the primary command and a generic fallback `python <conductor-status-skill>/scripts/status.py --doctor` when the helper is not on `PATH`. Rest of the cleanup procedure and prohibitions unchanged. |
| F3 | Updated `parseWorkflowBunPins` in `scripts/doc-truth.test.ts` to accept optional single/double quotes around `bun-version` (`/bun-version:\s*["']?([\d.]+)["']?/g`). `checkBunPins` now reports any workflow in `pins` with an empty version list, naming that workflow. Added drift fixtures: quoted pins parse and match README; a workflow missing its pin fails naming the workflow; a quoted pin still detects README drift. |

## Commands

| Command | Exit | Summary |
| --- | --- | --- |
| `bun test scripts/doc-truth.test.ts` | 0 | 16 pass / 0 fail / 47 expect() calls |
| `bun run verify && bun run build` | 0 | typecheck clean (2,095 files), 5,928 pass / 2 skip / 0 fail (5,930 tests, 539 files), biome 25 pre-existing warnings / 0 errors, determinism gate OK, client Vite build OK |
| `python C:\Users\Ansyar\.config\opencode\skills\conductor-status\scripts\status.py --doctor` | 0 | 0 errors / 0 warnings; 83 tracks inspected (pre-commit run had 1 working-tree warning for the 3 dirty edited files; post-commit run clean) |

## Acceptance / requirement notes

- FR-3, AC-3: archived metadata now reports 3/3 phases and 11/11 tasks; doctor reports no drift for `20261020-detail-modal-tabs`.
- FR-8, AC-8: cleanup guide doctor command is portable and contains no user-specific absolute path.
- FR-7, AC-7: doc-truth guard rejects quoted-pin drift and per-workflow missing pins; no network added, tests deterministic.

## Deviations

- none

## Notes

- Doctor run before committing the three Touches files reported one warning (`Working tree has 3 dirty path(s)`); after committing, the same command reported 0 errors / 0 warnings.
- No files outside Touches and this evidence file were modified. No subagents, web, or background commands were used.

## Primary verification

- **Date:** `2026-12-23`
- **Checkpoint:** `ca6a951b` (Phase R1 squash: `5463089e` + evidence `a97acc79`)
- **Command:** `bun run verify && bun run build`
- **Exit code:** 0
- **Summary:** `bun run check` clean (2,095 files across 6 projects); `bun test` 5,928 pass / 2 skip / 0 fail (764,252 expect calls, 5,930 tests across 539 files); Biome check 1,326 files, 25 pre-existing warnings / 0 errors; determinism gate 63 creature GLBs + 5 prop digests byte-identical; Vite client build 507 modules succeeded (exit 0).
- **Finding confirmation:** F1 archive metadata progress now `3/3` phases and `11/11` tasks; F2 `docs/local-cleanup.md` uses portable `conductor-status --doctor` with generic fallback and no user-specific path; F3 quoted pins parse, missing per-workflow pins are reported by workflow filename, and targeted `scripts/doc-truth.test.ts` has 16 passing tests.
- **Guard note:** `phase_guard.py --phase R1 --reported-commits 5463089e,a97acc79` reported a clean tree, no outside-Touches changes, no secret violations, and `can_squash: true`; its single state-ownership blocker on `conductor/archive/20261020-detail-modal-tabs/metadata.json` is an explicit Phase R1 Touches deliverable (accepted plan-authorized exception).
