# Review: Clean repo and documentation truth: untrack verification screenshots, condense tech-stack.md, and test README constants

- **Track:** `20261223-repo-docs-truth`
- **Type:** `chore`
- **Branch:** `chore/20261223-repo-docs-truth`
- **Range:** `72ee49794d70c9cf84296c8216e2f5e8f4ede643..6f40db3d`
- **Date:** `2026-12-23`
- **Verdict:** `PASS WITH FINDINGS`
- **Reviewer:** `antigravity:gemini-helium` (read-only), lead-validated

## Summary

The track achieves its media cleanup, ignore hardening, tech-stack condensation, README/workflow/save-schema truth updates, RM-31 retirement, deterministic doc-truth guard, and safe cleanup guide. All relative links resolve, all six module-cap test files match the documented values, doctor reports 0 errors / 0 warnings, and the doc-truth tests pass 13/13. One Medium regression was found in the Phase 1 archived-metadata repair (progress counts regressed from 3/3 phases and 11/11 tasks to 2/2 and 8/8, contradicting the archive plan/review), plus two Low findings (a machine-specific Windows path in `docs/local-cleanup.md`, and two minor workflow-pin parser edge cases in `scripts/doc-truth.test.ts`). Strict mode applies: all three are fixed in Phase R1.

## Volume strategy

**Large** — 53 non-`conductor/` files changed, +669/−40 across the track range. Binary/media deletions dominate and were excluded from code review. The reviewer examined per-phase checkpoint diffs (Phase 1 `eabd7527..f354aac9`, Phase 2 `3a284672..43c8ede4`, Phase 3 `9df36fd8..3295606e`) plus the cross-phase integration diff.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `bun run verify` (full suite, reused via freshness) | pass | `verification/integrated.md`, `verification/phase-3.md` (5,925 pass / 2 skip / 0 fail, 539 files) |
| doc-truth | `bun test scripts/doc-truth.test.ts` | pass | 13 pass / 0 fail / 39 expect() calls; no network |
| typecheck | `bun run check` (reused via freshness) | pass | 2,095 files across 6 projects clean |
| lint | `biome check` (reused via freshness) | pass | 1,326 files, 25 pre-existing warnings, 0 errors |
| determinism | `bun run gate:determinism` (reused via freshness) | pass | 63 creature GLBs + 5 prop digests byte-identical |
| build | `bun run build` (reused via freshness) | pass | `@apex/client` Vite build, 507 modules |
| doctor | `python C:\Users\Ansyar\.config\opencode\skills\conductor-status\scripts\status.py --doctor` | pass | 0 errors, 0 warnings; 83 tracks inspected |
| freshness | `git diff --name-only 3295606e..HEAD -- . ':!conductor'` | pass | empty; non-conductor code unchanged since final phase checkpoint |
| media audit | `git ls-files` / `git check-ignore -v` / relative-link audit | pass | 0 archive media, 0 tracked `.conductor/`, 0 `artifacts/*.png`; 142 files under `docs/mockups/` retained; ignore rules and links valid |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `verification/phase-1.md`, `git ls-files` | covered |
| FR-2 | P1.T2 | `verification/phase-1.md`, `git check-ignore -v` | covered |
| FR-3 | P1.T3 | `verification/phase-1.md`, doctor | partial (F1) |
| FR-4 | P2.T1 | `verification/phase-2.md`, `scripts/doc-truth.test.ts` | covered |
| FR-5 | P2.T2, P3.T1, P3.T3 | `verification/phase-2.md`, `verification/phase-3.md`, `scripts/doc-truth.test.ts` | covered |
| FR-6 | P2.T3 | `verification/phase-2.md`, `scripts/doc-truth.test.ts` | covered |
| FR-7 | P3.T1 | `verification/phase-3.md`, `scripts/doc-truth.test.ts` | covered |
| FR-8 | P3.T2 | `verification/phase-3.md`, `docs/local-cleanup.md` | covered (F2 low) |
| NFR-1 | P1.T1, P2.T1, P2.T2, P2.T3, P3.T1 | `verification/integrated.md` | covered |
| NFR-2 | P3.T1 | `verification/integrated.md`, `scripts/doc-truth.test.ts` | covered |
| NFR-3 | P1.T1 | `verification/phase-1.md` | covered |
| NFR-4 | P2.T1, P3.T1 | `scripts/doc-truth.test.ts` | covered |
| NFR-5 | P1.T1, P1.T2 | `verification/phase-1.md`, `git ls-files` | covered |
| NFR-6 | P3.T1 | `verification/integrated.md` | covered |
| AC-1 | P1.T1 | `verification/phase-1.md`, `git ls-files` | covered |
| AC-2 | P1.T2 | `verification/phase-1.md`, `git check-ignore -v` | covered |
| AC-3 | P1.T3 | `verification/phase-1.md`, doctor | partial (F1) |
| AC-4 | P2.T1 | `verification/phase-2.md` | covered |
| AC-5 | P2.T2, P3.T1 | `verification/phase-2.md`, `verification/phase-3.md`, `scripts/doc-truth.test.ts` | covered |
| AC-6 | P2.T3 | `verification/phase-2.md`, `scripts/doc-truth.test.ts` | covered |
| AC-7 | P3.T1 | `verification/phase-3.md`, `scripts/doc-truth.test.ts` | covered |
| AC-8 | P3.T2 | `verification/phase-3.md`, `docs/local-cleanup.md` | covered |
| AC-9 | P1.T1, P2.T1, P3.T1 | `verification/integrated.md`, doctor | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- **F1 — Archived metadata progress regressed from 3/11 to 2/8**
  - **File:** `conductor/archive/20261020-detail-modal-tabs/metadata.json:17-20`
  - **What:** Phase 1 rewrote `progress` to `phases_total: 2, phases_verified: 2, tasks_total: 8, tasks_done: 8`.
  - **Why:** The archived `plan.md` has three phases (Phase 1: 3 tasks, Phase 2: 5 tasks, Phase R1: 3 tasks = 11 tasks), and its `review.md` round 2 finding F-B records fixing progress from 2/8 to 3/11. The repair now contradicts the archive plan and review record.
  - **Fix:** Restore `progress` to `phases_total: 3, phases_verified: 3, tasks_total: 11, tasks_done: 11`, keeping the completed/merged/archived metadata intact.
  - **Requirement:** FR-3, AC-3
  - **Test gap:** none

### Low

- **F2 — Hardcoded developer-specific Windows path in cleanup guide**
  - **File:** `docs/local-cleanup.md:106`
  - **What:** The doctor verification block shows `python C:\Users\Ansyar\.config\opencode\skills\conductor-status\scripts\status.py --doctor` as the primary command.
  - **Why:** The committed guide should work on any machine; the absolute path resolves only on one developer's host.
  - **Fix:** Show `conductor-status --doctor` as the primary command, with a generic fallback such as `python <conductor-status-skill>/scripts/status.py --doctor` when the helper is not on `PATH`.
  - **Requirement:** FR-8, AC-8
  - **Test gap:** none

- **F3 — Workflow Bun-pin parser ignores quoted pins and silently accepts a workflow with none**
  - **File:** `scripts/doc-truth.test.ts:52-104`
  - **What:** `parseWorkflowBunPins` only matches unquoted `bun-version: 1.4.4`, and `checkBunPins` only checks that some pin exists across all workflows. A workflow switching to `bun-version: "1.4.4"` or dropping its pin while another keeps `1.4.4` returns no error.
  - **Why:** CI workflows could drift or lose their Bun pin without the doc-truth guard noticing.
  - **Fix:** Match optional single/double quotes in `parseWorkflowBunPins` (`/bun-version:\s*["']?([\d.]+)["']?/g`), report any workflow in `pins` with an empty array, and add a negative fixture for a quoted pin and a workflow missing its pin.
  - **Requirement:** FR-7, AC-7
  - **Test gap:** Add drift fixtures covering a workflow with a quoted `bun-version` and a workflow missing its pin.

## Overrides

- none

## Plan compliance

All three planned phases (Phase 1, Phase 2, Phase 3) are marked verified with Result, Checkpoint, and Evidence. Every task `[x]` is implemented and checked. Phase 1's archived metadata repair was an explicit Touches deliverable; Phase 2's 15 comment/test-title-only cap corrections outside Touches are recorded in `verification/phase-2.md`; Phase 3's only state-ownership flags were its explicit Touches docs. Phase R1 will cover F1–F3.

## Out of scope

- `conductor/product.md:41` still says save v26 inside the dated 2026-11-26 RM-7 ratification note. It is outside this track's Touches, the save schema did not change in this track, and product docs require explicit user approval to edit — left unchanged.

## Debt

- none (strict mode; F1–F3 are fixed in Phase R1).

## Doc sync

`pending` — post-review sync will record the final status after Phase R1.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 2 | 3 |
