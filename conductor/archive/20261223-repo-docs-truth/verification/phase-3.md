# Phase 3 Verification — Doc-truth guard and safe cleanup guidance

- **Track:** 20261223-repo-docs-truth
- **Phase:** 3 — Doc-truth guard and safe cleanup guidance
- **Date:** 2026-12-23
- **Branch:** chore/20261223-repo-docs-truth
- **Base:** 9df36fd80266686fe3f5247c9587a135fbcfa7df
- **Head (task changes):** 1b06bf433f33d511411654c937de55d66fd0a19d
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Doc-truth tests | `bun test scripts/doc-truth.test.ts` | 0 | 13 pass, 0 fail, 39 expect() calls; deterministic, no network |
| Full gate | `bun run verify && bun run build` | 0 | check: 2,095 files, no type errors; tests: 5925 pass / 2 skip / 0 fail across 539 files; biome check: 0 errors (25 pre-existing warnings); determinism gate OK; client vite build OK (507 modules, 402 ms) |
| Doctor (pre-commit, clean tracked tree after task commit) | `python C:\Users\Ansyar\.config\opencode\skills\conductor-status\scripts\status.py --doctor` | 0 | doctor.errors 0, doctor.warnings 0; tracks: 83 inspected, no drift or legacy blockers; all checks ok |
| Link/citation audit | link audit over README, workflow, tech-stack, local-cleanup, save-schema | 0 | 5 files checked, 0 missing relative links |
| Archive/product scope | `git diff --name-only 72ee4979..HEAD -- "conductor/archive/**/*.md" "conductor/archive/**/metadata.json" "conductor/product.md" "conductor/product-guidelines.md"` | 0 | Only `conductor/archive/20261020-detail-modal-tabs/metadata.json` modified (Phase 1 drift metadata repair); no archived markdown or product docs changed in Phase 3 |

The first full-gate attempt failed during `bun run check` on two `string | undefined`
indexing errors in the new test file; after fixing those and formatting the file
with `bunx biome check --write scripts/doc-truth.test.ts`, the exact command
`bun run verify && bun run build` passed with exit code 0. No behavior or
runtime code changed.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-5 | README states Bun 1.4.4, 21 species, live client deployment, save v27/current-save link, accurate caps/status; doc-truth test passes and fails on source drift | `scripts/doc-truth.test.ts` positive checks parse README literals and compare to workflow pins, `ALL_SPECIES.length`, `SAVE_VERSION` + `docs/save-schema.md`, and cap-test constants; negative fixtures produce failures naming README/workflow/tech-stack responsible files | pass |
| AC-7 | Doc-truth tests run under normal `bun test`, use no network, include focused drift tests | Included in normal `bun test` run (5925 pass); 13 tests in `scripts/doc-truth.test.ts` cover fixture-driven drift for Bun pin, species count, save version, module caps, and verification-command claims; no network imports/calls | pass |
| AC-8 | Safe cleanup procedure documented; post-merge tower cleanup removes only stale run files/merged branches/worktrees while preserving active/unmerged work | `docs/local-cleanup.md` documents stale `.conductor/runs` cleanup, ancestor-checked merged-branch pruning with `git branch -d`, clean inactive worktree removal without `--force`, doctor + `git status` verification, and explicit prohibitions on `git branch -D`, `git worktree remove --force`, active/unmerged/parked/detached work. Linked from `conductor/workflow.md`, `README.md`, and `conductor/tech-stack.md` | pass |
| AC-9 | `bun run verify && bun run build` passes and `conductor-status --doctor` has no unexpected new errors | Full gate exit 0; post-commit doctor exit 0 with 0 errors and 0 warnings | pass |

## Evidence paths

- `scripts/doc-truth.test.ts` — exported pure parsers/check helpers + positive/negative fixture tests
- `docs/local-cleanup.md` — safe post-merge local cleanup procedure
- `conductor/workflow.md` — links cleanup doc; post-merge section states tower runs cleanup while preserving parked/detached/unmerged work
- `README.md` — links safe cleanup guide; pinned facts verified by doc-truth tests
- `conductor/tech-stack.md` — docs layout mentions local cleanup guide; caps verified by doc-truth tests
- `docs/save-schema.md` — audited unchanged; `current: 27 (SAVE_VERSION)` matches `SAVE_VERSION`
- `conductor/tracks/20261223-repo-docs-truth/verification/phase-1.md` — removed-media scope reference

## Deviations

None. All edited files are within Phase 3 Touches or the permitted evidence file.

## Notes

- Local Bun reports `1.4.5`; the repository pin and doc-truth assertions remain `1.4.4`.
- `conductor/product.md` still says save v26 (line 41). It is outside Phase 3 Touches and was left untouched for primary to address or accept.
- Phase 1 removed generated archived verification media (379 archived PNG/GIF, 7 `.conductor/` showcase images, 25 stray `artifacts/*.png`) as recorded in `phase-1.md`; non-PNG determinism artifacts, curated `docs/mockups/` media, and archived markdown prose remain. `.gitignore` covers generated evidence. Phase 3 confirmed archived markdown was untouched other than the single drift metadata repair (`conductor/archive/20261020-detail-modal-tabs/metadata.json`).
- `conductor-status --doctor` was run via `python C:\Users\Ansyar\.config\opencode\skills\conductor-status\scripts\status.py --doctor` from the repository root; pre-commit it reported only the expected dirty working tree warning, and post-commit it reported 0 errors and 0 warnings.
- No network calls, no new runtime dependencies, no runtime/save-schema behavior changes, and no non-test TS module additions.

## Primary verification

- **Date:** 2026-12-23
- **Verifier:** primary conductor session (independent of the Phase 3 delegate)
- **Commands:** `bun test scripts/doc-truth.test.ts` (after making the negative fixtures derive wrong versions from `SAVE_VERSION` and match the README Bun literal by regex) → 13 pass / 0 fail / 39 expect() calls; `bun run verify && bun run build` → exit 0: 2,095 typecheck files clean, 5,925 pass / 2 skip / 0 fail across 539 files (764,244 expects), Biome 1,326 files with 25 pre-existing warnings and 0 errors, determinism gate 63 creature GLBs + 5 prop digests byte-identical, Vite client build 507 modules exit 0.
- **Guard:** `phase_guard.py --phase 3` reported a clean working tree, `squash_guard.can_squash: true`, no outside-Touches files, and no secret violations. The two state-ownership flags are `conductor/tech-stack.md` and `conductor/workflow.md`, both explicit Phase 3 Touches deliverables.
- **Result:** accepted and squashed to a single phase commit; primary also hardened the drift fixtures so they keep failing when README/workflow/schema values are bumped legitimately.
