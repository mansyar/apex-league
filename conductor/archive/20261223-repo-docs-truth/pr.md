## Summary

Bring the repository's tracked content and living documentation back in line with the code that ships. Untracks stale verification screenshots and generated evidence, repairs archived Conductor truth, replaces the 1,285-line append-only `conductor/tech-stack.md` with a concise current-state reference, corrects stale README/workflow/cap facts, retires RM-31, adds deterministic doc-truth tests, and documents safe post-merge local cleanup.

## Track

- **ID:** `20261223-repo-docs-truth`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261223-repo-docs-truth/spec.md`](conductor/archive/20261223-repo-docs-truth/spec.md)
- **Plan:** [`conductor/archive/20261223-repo-docs-truth/plan.md`](conductor/archive/20261223-repo-docs-truth/plan.md)
- **Review:** [`conductor/archive/20261223-repo-docs-truth/review.md`](conductor/archive/20261223-repo-docs-truth/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Tracked-media cleanup and Conductor truth | Remove tracked verification media, harden `.gitignore`, reconcile archived drift metadata | verified | `f354aac9` | Removed 411 tracked media files (379 archive media, 7 `.conductor` showcase, 25 `artifacts/*.png`); retained `docs/mockups/` (142 files incl. 128 images) and `artifacts/` non-PNG determinism assets; archived `20261020-detail-modal-tabs` reconciled to complete/merged/archived |
| 2: Documentation truth and module-cap reconciliation | Condense `tech-stack.md` and reconcile README/caps/roadmap truth | verified | `43c8ede4` | `tech-stack.md` now 240 non-blank lines (260 total); README Bun `1.4.4`, 21 species, live `https://apex-league.pages.dev/`, save v27/schema link; caps 16 KB client/sim/UI-harness/CSS, 12 KB server, 24 KB voxel; RM-31 retired |
| 3: Doc-truth guard and safe cleanup guidance | Lock corrected facts with tests and document safe cleanup | verified | `3295606e` | `scripts/doc-truth.test.ts` deterministic/offline guards with drift fixtures; `docs/local-cleanup.md` linked from living docs |
| R1: Review Fixes | Resolve review findings F1–F3 | verified | `ca6a951b` | Restored archived progress to 3/3 phases & 11/11 tasks; portable doctor command in cleanup guide; quoted/missing Bun-pin parsing and fixtures |

## Requirements

- [x] `FR-1` — tracked archived media / `.conductor` showcase / `artifacts/*.png` removed; `docs/mockups/` retained
- [x] `FR-2` — `.gitignore` covers removed generated evidence while preserving curated media and UI fixtures
- [x] `FR-3` — archived `20261020-detail-modal-tabs` metadata reconciled; doctor clean
- [x] `FR-4` — `conductor/tech-stack.md` rewritten as concise current-state reference with no archive copy
- [x] `FR-5` — README updated to current Bun/species/deployment/save/cap truth
- [x] `FR-6` — module caps documented consistently (16/12/24 KB); server test stays 12 KB; RM-31 retired
- [x] `FR-7` — deterministic doc-truth tests pin README/workflow facts to code/CI with drift failure cases
- [x] `FR-8` — safe post-merge local cleanup documented; unmerged/active work preserved
- [x] `NFR-1` — no runtime, bundle, gameplay, or save-schema behavior change; all gates green
- [x] `NFR-2` — no new runtime dependencies or network access in tests
- [x] `NFR-3` — removed files remain in git history; no history rewrite
- [x] `NFR-4` — living docs concise/current-state; tests derive constants from sources
- [x] `NFR-5` — curated `docs/mockups/` intact; no living-doc media links broken
- [x] `NFR-6` — no new non-test TS modules; module caps respected
- [x] `AC-1` — no tracked media under `conductor/archive/`, `.conductor/`, or `artifacts/`; mockups retained
- [x] `AC-2` — `.gitignore` prevents re-tracking generated evidence/artifacts
- [x] `AC-3` — doctor clean for tracked `.conductor` and drift; archived metadata agrees with completed state
- [x] `AC-4` — `tech-stack.md` concise, accurate, no duplicate archive copy
- [x] `AC-5` — README facts match sources and drift test fails when sources change without README
- [x] `AC-6` — cap docs/citations consistent; server test 12 KB; RM-31 retired per roadmap format
- [x] `AC-7` — doc-truth tests run under normal `bun test`, offline, include drift simulations
- [x] `AC-8` — safe cleanup procedure documented for post-merge tower cleanup
- [x] `AC-9` — `bun run verify && bun run build` passes and doctor has no new errors

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck / unit / lint / determinism | `bun run verify` | pass — 2,095 files / 5,928 pass / 2 skip / 0 fail / Biome 25 pre-existing warnings, 0 errors / determinism byte-identical | [`integrated.md`](conductor/archive/20261223-repo-docs-truth/verification/integrated.md), [`phase-R1.md`](conductor/archive/20261223-repo-docs-truth/verification/phase-R1.md) |
| doc-truth guard | `bun test scripts/doc-truth.test.ts` | pass — 16 pass / 0 fail / 47 expect() calls | [`phase-R1.md`](conductor/archive/20261223-repo-docs-truth/verification/phase-R1.md) |
| build | `bun run build` | pass — `@apex/client` Vite build, 507 modules | [`integrated.md`](conductor/archive/20261223-repo-docs-truth/verification/integrated.md) |
| doctor | `conductor-status --doctor` (fallback: `python <conductor-status-skill>/scripts/status.py --doctor`) | pass — 0 errors, 0 warnings before archive | [`integrated.md`](conductor/archive/20261223-repo-docs-truth/verification/integrated.md) |

## Review

- **Verdict:** `PASS`
- **Rounds:** 2 (round 1 `PASS WITH FINDINGS`; F1 Medium, F2 Low, F3 Low fixed in Phase R1 and confirmed by round 2 delta re-review)
- **Fixed:** 3 findings
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- `artifacts/` retains 156 tracked non-PNG determinism-baseline/script files referenced by `packages/voxel/scripts/determinism-gate.ts` and `export-artifact.ts`; only the 25 stray `artifacts/*.png` screenshots were removed.
- Phase 2 included comment/test-title-only module-cap wording corrections in 15 client/sim files outside the Touches list to satisfy FR-6/AC-6; no behavior or cap constants changed.
- `conductor/product.md:41` still says save v26 inside a dated 2026-11-26 RM-7 ratification note; it is a product document outside this track's Touches and requires explicit user approval, so it was left unchanged (save schema itself did not change).
- Low risk: removal of tracked archived/generated images is repository hygiene only; no runtime code, save schema, or behavior changed.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No migration, feature flag, or data rollback is required; the change is documentation, tests, ignore rules, and removal of tracked generated media.
