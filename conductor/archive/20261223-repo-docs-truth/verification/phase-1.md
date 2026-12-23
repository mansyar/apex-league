# Phase 1 Verification — Tracked-media cleanup and Conductor truth

- **Track:** 20261223-repo-docs-truth
- **Phase:** 1 — Tracked-media cleanup and Conductor truth
- **Date:** 2026-12-23
- **Branch:** chore/20261223-repo-docs-truth
- **Base commit:** eabd75277ebcdeda80a7467124083b1eca36801e
- **Implementation head:** b2ffbcfe (evidence committed in the following commit)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Audit | `git grep` across living docs, styles, scripts, and tests for archived media, `.conductor/` showcase files, and `artifacts/*.png` | 0 | No living references to the removed media. Only generic `.conductor/evidence/` output paths and committed `artifacts/*.glb` + manifests referenced by `packages/voxel/scripts/determinism-gate.ts` and `export-artifact.ts`. |
| Cleanup | `git rm --pathspec-from-file=<411 paths>` | 0 | Removed 379 archived-track media files (367 PNG, 12 GIF), 7 `.conductor/` showcase files (6 PNG, 1 GIF), and 25 stray `artifacts/*.png`. `docs/mockups/` untouched. |
| Audit | `git ls-files` counts after cleanup | 0 | Archive media `0`, tracked `.conductor/` files `0`, `artifacts/*.png` `0`; `artifacts/` retains 156 non-PNG determinism/script files; `docs/mockups/` retains 142 files including 128 images. |
| Ignore | `git check-ignore -v` on removed paths and preserved paths | 0 | `.conductor/...` matched by `.gitignore:3:.conductor/`; `artifacts/pw-burst-0.png` matched by `.gitignore:33:artifacts/*.png`; archived GIF matched by `.gitignore:27:conductor/archive/**/*.gif`. `scripts/ui-regression/fixtures/mature-ranch-v27.json` and `docs/mockups/` are not ignored. |
| Install | `bun install --frozen-lockfile` | 0 | Installed 83 packages; worktree had no `node_modules` before the first verification attempt. |
| Conductor | `python C:\Users\Ansyar\.config\opencode\skills\conductor-status\scripts\status.py --doctor` | 0 | `doctor.errors: 0`, `doctor.warnings: 0`; tracks check `Inspected 83 track(s); no drift or legacy blockers.`; runtime_ignore ok. `20261020-detail-modal-tabs` state `complete`, warnings `[]`. |
| Verify | `bun run verify && bun run build` | 0 | `bun check` 2,094 files across 6 projects clean; `bun test` 5,912 pass, 2 skip, 0 fail (764,205 expects); `biome check` 25 warnings, 0 errors; determinism gate OK; client production build succeeded. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `git ls-files` shows no tracked media under `conductor/archive/`, `.conductor/`, or `artifacts/` after reference audit; `docs/mockups/` curated images remain. | Commit `478fdaab`; `git ls-files` counts: archive media 0, `.conductor/` tracked 0, `artifacts/*.png` 0, `docs/mockups/` 142 files (128 images). Reference audit found no living references to removed media. | pass |
| AC-2 | `.gitignore` prevents removed generated evidence/screenshot/artifact locations from being tracked again; existing intentional patterns remain valid. | Commit `0ad8cf27`; `.gitignore` adds root media globs, `conductor/archive/**/*.<media>`, and `artifacts/*.png` while retaining `.conductor/`, root `/*.png`, UI-regression, and other existing patterns. `git check-ignore -v` confirms removed paths ignored and UI-regression fixture + `docs/mockups/` not ignored. | pass |
| AC-3 | `conductor-status --doctor` exits cleanly for tracked `.conductor` and drift checks; `20261020-detail-modal-tabs` metadata agrees with archived/completed state. | Doctor exit 0, errors 0, warnings 0, "no drift or legacy blockers"; archived metadata commit `b2ffbcfe` sets status complete, progress 2/2 phases and 8/8 tasks, archived_at/archive_path, pr_state merged, merged_at/merge_commit from PR #41, review_verdict PASS, doc_sync updated. Track reports state `complete` with no warnings. | pass |

## Evidence paths

- `conductor/tracks/20261223-repo-docs-truth/verification/phase-1.md`
- `.gitignore`
- `conductor/archive/20261020-detail-modal-tabs/metadata.json`
- Commits: `478fdaab`, `0ad8cf27`, `b2ffbcfe`

## Deviations

- `artifacts/` directory retained: the brief's "drop the empty `artifacts/` directory" could not apply because 156 tracked non-PNG files remain under `artifacts/` (63 `.glb`, 64 `.json`, 20 `.cjs`, 6 `.ts`, 3 `.txt`) and are referenced by `packages/voxel/scripts/determinism-gate.ts` and `export-artifact.ts`. Only the 25 stray `artifacts/*.png` were removed.
- `conductor/tracks/20261223-repo-docs-truth/metadata.json` working-copy line endings normalized from CRLF to LF to match `.gitattributes` (`eol=lf`) and the committed LF blob, because `biome check` otherwise failed on the CRLF working copy. File content hash equals HEAD; no tracked content change or commit.

## Notes

- Initial `bun run verify && bun run build` attempt failed because `node_modules` was absent in the worktree; ran `bun install --frozen-lockfile` and retried.
- Archived drift reconciliation used PR #41 merge commit `dde88d1bd2cc4413adc23505327fac5b72b0cae5` and archive commit timestamp `2026-10-20T14:07:51+11:00`; historical spec/plan/review prose was not modified.
- `conductor-status` is not on PATH; doctor was invoked directly via the Python helper from the repository root as instructed.

## Primary verification

- **Verified by:** primary orchestrator, 2026-12-23
- **Command:** `bun run verify && bun run build`
- **Exit code:** 0
- **Result:** `bun check` clean for 2,094 files across 6 projects; `bun test` 5,912 pass, 2 skip, 0 fail (764,205 expects across 538 files); `biome check` 25 warnings, 0 errors; `determinism gate OK` (all species/props); `@apex/client` production build succeeded.
- **Notes:** Confirmed working tree clean and all four reported phase commits present before acceptance; the `can_squash` guard was true and the phase was squashed to a single commit.
