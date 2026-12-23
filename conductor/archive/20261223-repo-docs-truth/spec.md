# Specification: Clean repo and documentation truth: untrack verification screenshots, condense tech-stack.md, and test README constants

> This specification is the source of truth for this track. Requirement IDs are stable; removed items must be marked **Withdrawn** instead of renumbered.

## Overview

Bring the repository's tracked content and living documentation back in line with the code that actually ships. This is a cleanup and truthfulness pass: remove stale verification screenshots and generated evidence from version control, resolve Conductor doctor errors, replace the 1,285-line append-only `conductor/tech-stack.md` with a concise current-state reference, correct stale README claims, reconcile module-cap documentation, retire the stale RM-31 roadmap row, and add lightweight doc-truth tests so key README/workflow facts cannot silently drift again.

## Problem / Motivation

The repository has accumulated hygiene and documentation debt that makes both humans and agents misread the project:

- `conductor-status --doctor` reports two errors: tracked files under `.conductor/` (6 PNGs and a 6.1 MB GIF) and a drifted archived track `20261020-detail-modal-tabs` whose metadata still says `in_progress`/`pr_state: open` while the registry and archive say completed.
- 539 tracked image/media files exist, including 379 archived-track verification images, 7 tracked `.conductor/` showcase files, and 25 real screenshots in root `artifacts/`; only 128 curated images under `docs/mockups/` are deliberately kept design references.
- `conductor/tech-stack.md` is 93,831 bytes and 1,285 lines, functioning as an append-only history instead of a current reference.
- `README.md` has drifted from code and CI: it claims Bun `1.3+` while every workflow pins `1.4.4`; says the client deploy `has never run` while `https://apex-league.pages.dev/` resolves (200); says the roster is fifteen species while `ALL_SPECIES.length` is 21; and keeps save-migration narrative at v25 while `SAVE_VERSION` is 27.
- Module-cap documentation is inconsistent: `workflow.md` describes 16 KB for client/sim/UI-harness/CSS and 24 KB for voxel, while `apps/server/src/module-size.test.ts` intentionally enforces 12 KB and is cited without a clear cap distinction.
- RM-31 ("Rework the 12 KB module-size cap and split oversized CSS and harness modules") remains an open roadmap row even though the relevant cap/CSS/harness work already shipped.
- Local worktrees accumulate stale `.conductor/runs` files and merged branches; those are operational state rather than tracked files, so they need a safe post-merge cleanup path without deleting unmerged work.

## Goals & Success Metrics

- `conductor-status --doctor` reports zero errors for tracked `.conductor/` files and for the `20261020-detail-modal-tabs` drift track.
- Removed from the tracked tree: all 379 archived-track image/video files, all 7 tracked `.conductor/` showcase files, and the stray `artifacts/*.png` screenshots — unless a living document still links an image, in which case it is kept or relocated deliberately. Curated `docs/mockups/` (128 images) remains tracked.
- `conductor/tech-stack.md` becomes a concise current-state reference of roughly 200–250 lines, with no second archive copy (git history retains old text).
- A fast deterministic doc-truth test pins at least `SAVE_VERSION`, `ALL_SPECIES.length`, the CI Bun version, and workflow/module-cap claims to their sources.
- README facts match current code/CI/deployment reality: Bun pin, species count, live client URL, current save version, module caps, and current roadmap/status wording.
- Module caps are documented accurately (16 KB client/sim/UI-harness/CSS, 12 KB server, 24 KB voxel) and stale RM-31 is retired.
- `bun run verify && bun run build` passes unchanged, with no runtime behavior or save-schema change.

## Scope (In/Out)

### In Scope

- Remove tracked verification media under `conductor/archive/`, tracked `.conductor/` showcase files, and stray `artifacts/*.png` screenshots after auditing living-doc references; preserve `docs/mockups/` and any still-referenced image deliberately.
- Tighten `.gitignore` so generated evidence/screenshots/artifacts do not reappear as tracked files, while keeping `.conductor/` ignored.
- Repair archived `20261020-detail-modal-tabs` metadata so its completed/merged/archived state matches `conductor/tracks.md` and archive contents; do not rewrite historical specs/plans.
- Rewrite `conductor/tech-stack.md` as a concise current-state architecture/tooling/reference document.
- Update `README.md` stale facts: Bun version pin, species count, client deployment status and URL, save version/history wording, module caps, and any clearly stale counts/citations covered by the chosen doc-truth scope.
- Reconcile module-cap documentation and comments with actual tests: 16 KB client/sim/UI-harness/CSS, 12 KB server, 24 KB voxel; keep server test at 12 KB.
- Retire the stale RM-31 row from `conductor/roadmap.md` because its delivered scope (cap rework and CSS/harness splits) already landed.
- Add deterministic doc-truth tests (no network) that read README/workflows/workflow docs/code constants and fail on drift.
- Document safe post-merge local cleanup for stale runtime run files and merged branches/worktrees; leave actual unmerged branches/worktrees untouched.
- Small consistency fixes in living docs where directly tied to these facts (e.g. `conductor/workflow.md` cap statements/citations, `docs/save-schema.md` if references drift).

### Out of Scope

- Any gameplay, rendering, UI, input, camera, audio, server, sim, or save behavior change; no `SAVE_VERSION` bump.
- Removing or reorganizing curated `docs/mockups/` images.
- Rewriting git history, using `git filter-repo`, or purging removed blobs from history.
- Deleting unmerged branches, active worktrees, or parked detached worktrees.
- A full-repository prose/comment audit beyond the explicitly listed README/workflow/docs truth scope.
- New runtime dependencies, build changes, or feature work outside cleanup truthfulness.
- RM-9, RM-2, RM-21, RM-3, RM-36, or other roadmap items.

## Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | Remove tracked archived verification media (379 files), tracked `.conductor/` showcase files (7 files), and stray root `artifacts/*.png` screenshots after auditing references; keep `docs/mockups/` and any deliberately referenced media. | High |
| FR-2 | Ensure ignore rules cover removed generated evidence/runtime locations so they are not re-tracked, while preserving intentional curated media and configured UI-regression test fixtures. | High |
| FR-3 | Resolve the `20261020-detail-modal-tabs` drift by aligning archived metadata with its completed/archived/merged state without altering historical spec/plan/review meaning; doctor must report no drift or tracked `.conductor` errors. | High |
| FR-4 | Replace `conductor/tech-stack.md` with a concise current-state reference (~200–250 lines) covering runtime, architecture, commands, quality gates, deployment, and key constraints; do not keep a duplicate archive copy. | High |
| FR-5 | Update `README.md` to current truth: Bun pin matches CI, roster count matches `ALL_SPECIES.length`, live client URL/deploy status is accurate, save version/history reflects current schema and `docs/save-schema.md`, and module-cap/status wording is accurate. | High |
| FR-6 | Document the actual per-area module caps (16 KB client/sim/UI-harness/CSS, 12 KB server, 24 KB voxel) consistently across workflow/docs/comments; keep the server cap test at 12 KB; retire the stale RM-31 roadmap row. | Medium |
| FR-7 | Add fast, deterministic doc-truth test coverage that pins README/workflow facts to code/CI sources (at least `SAVE_VERSION`, `ALL_SPECIES.length`, CI Bun version, module caps/commands) with failure cases proving drift is detected; no network calls. | High |
| FR-8 | Document a safe post-merge local cleanup procedure for stale `.conductor/runs` files and merged local branches/worktrees, preserving unmerged/active work; the tower performs the actual local cleanup after merge. | Medium |

## Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-1 | No runtime, bundle, gameplay, or save-schema behavior changes; all tests/build gates remain green. |
| NFR-2 | No new runtime dependencies or network access in tests; doc-truth tests are deterministic and fast. |
| NFR-3 | Removed files stay in git history (no history rewrite); deletion is limited to currently tracked media and stray screenshots after reference checks. |
| NFR-4 | Living docs are concise and current-state-focused; README tests avoid brittle whole-sentence matching and derive expected constants from source files. |
| NFR-5 | Curated `docs/mockups/` stays intact; any tracked image still referenced by a living doc must not be deleted without replacement/relink. |
| NFR-6 | New non-test TS modules stay within the documented module-size caps; markdown docs do not introduce cap violations. |

## Acceptance Criteria

| ID | Criterion | Verifies |
|---|---|---|
| AC-1 | `git ls-files` shows no tracked media under `conductor/archive/`, `.conductor/`, or `artifacts/` after reference audit; `docs/mockups/` curated images remain. | FR-1 |
| AC-2 | `.gitignore` prevents the removed generated evidence/screenshot/artifact locations from being tracked again; existing intentional patterns remain valid. | FR-2 |
| AC-3 | `conductor-status --doctor` exits cleanly for the tracked `.conductor` and drift checks; `20261020-detail-modal-tabs` metadata agrees with archived/completed state. | FR-3 |
| AC-4 | `conductor/tech-stack.md` is approximately 200–250 lines, contains accurate current architecture/tooling/cap/deployment statements, and has no archived duplicate copy. | FR-4 |
| AC-5 | README states Bun 1.4.4, 21 species, live client deployment, save v27/current-save link, and accurate caps/status; doc-truth test passes and fails if the corresponding code/CI source changes without README update. | FR-5, FR-7 |
| AC-6 | Workflow/docs/comments accurately describe 16 KB / 12 KB / 24 KB caps; server cap test remains 12 KB; RM-31 row is retired with an explanatory note/removal consistent with roadmap format. | FR-6 |
| AC-7 | Doc-truth tests run under normal `bun test`, use no network, and include focused tests that simulate drift in constants/workflow text. | FR-7 |
| AC-8 | Safe cleanup procedure is documented; post-merge tower cleanup removes only stale run files/merged branches/worktrees while preserving active/unmerged work. | FR-8 |
| AC-9 | `bun run verify && bun run build` passes and `conductor-status --doctor` has no unexpected new errors. | NFR-1, NFR-2 |

## Edge Cases

- A living doc (README, product docs, workflow, review docs, or docs/mockups indexes) links to an image slated for removal: keep/relocate or replace the image/link deliberately rather than leaving a broken reference.
- Same-named images exist in `docs/mockups` and archive; only archive copies are removed.
- `artifacts/` directory becomes empty: remove the directory from the tree, not just its contents.
- Drift metadata fix must match registry/archive/PR reality (PR #41 state) without changing historical review/spec meaning.
- README facts may change in future tracks: doc-truth tests derive values from source rather than hardcoding duplicated copies; readable failure messages point to the file to update.
- CI workflows pin Bun in multiple jobs; doc-truth test compares against the workflow pin(s) and fails clearly if they diverge.
- Workflow cap wording may have multiple occurrences; update all relevant places (rules, checklists, appendix citations) to the actual 16/12/24 KB truth.
- Local cleanup runs from main root after merge; must skip active or unmerged branches and any worktree currently checked out; never force-delete.
- A removed media file might be referenced only by its own archived plan/spec; references inside removed/archived evidence are acceptable because the parent archive text stays historical and the image is untracked per scope.

## Dependencies

- Tracks: none active. RM-31 delivery already landed in prior tracks; this track retires its roadmap row.
- External: none; no network required for implementation or tests (deployment URL live check is manual discovery only).

## Open Questions & Assumptions

- Assumption: removed archive verification images are not required by tests or living docs; implementation must grep/audit references before deletion and handle any real reference explicitly.
- Assumption: `docs/mockups/` is the curated visual reference set and stays tracked unchanged.
- Assumption: current facts verified at planning time are Bun pin `1.4.4`, species `21`, `SAVE_VERSION` `27`, and client URL `https://apex-league.pages.dev/` responding 200; doc-truth tests pin values to sources so later intentional changes require doc updates.
- Assumption: local cleanup is operational and happens after merge; this track only documents the safe procedure and tracks repository-visible hygiene.
- No open questions remain after the interview.

## References

- `conductor/roadmap.md` rows RM-24 and RM-31.
- `docs/reviews/2026-12-18-antigravity-neon-critique.md` finding #9.
- `README.md`, `conductor/tech-stack.md`, `conductor/workflow.md`, `conductor/tracks.md`, `docs/save-schema.md`.
- `packages/sim/src/save/schema.ts`, `packages/sim/src/species/catalog.ts`, `.github/workflows/*.yml`.
- `apps/client/src/module-size.test.ts`, `apps/server/src/module-size.test.ts`, `packages/sim/src/module-size.test.ts`, `packages/voxel/src/module-size.test.ts`, `scripts/ui-regression/module-size.test.ts`, `apps/client/src/css-size.test.ts`.
- `conductor/archive/20261020-detail-modal-tabs/metadata.json` and `conductor/tracks.md`.
