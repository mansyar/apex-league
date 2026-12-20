# Review: Harden the UI regression callout wait and split oversized CSS and harness modules

- **Track:** `20261221-ui-harness-structure`
- **Type:** `chore`
- **Branch:** `chore/20261221-ui-harness-structure`
- **Range:** `620d5f3fce0cc1dd8e9022850c1067a0b8d447d3..57ecae3e`
- **Date:** `2026-12-20T17:58:00Z`
- **Verdict:** `PASS` (round 1 reviewer verdict: `PASS WITH FINDINGS`; Low finding F1 fixed in `verification/phase-R1.md`)

## Summary

All functional, non-functional, and acceptance requirements are implemented and
verified with clean behavior parity across all five guarded size scopes, the
15/15 full UI matrix, 1,206 a11y pairs, and zero CSS rule/cascade regressions
after the ranch import-order fix (`2d8348fd`). One Low documentation-accuracy
finding was reported in `scripts/ui-regression/README.md` (F1); it is mechanical
and resolved via the Trivial-Fix Fast Path in `verification/phase-R1.md`.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | `verification/integrated.md` (1,948 files / 6 projects, exit 0) |
| test (unit) | `bun test --parallel --timeout 120000` | pass | `verification/integrated.md` (5,509 pass, 2 skip, 0 fail, 499 files) |
| lint | `biome check` | pass | `verification/integrated.md` (0 errors, 25 pre-existing warnings) |
| determinism | `bun run gate:determinism` | pass | `verification/integrated.md` (64 species triples + 5 props byte-identical) |
| build | `bun run build` | pass | `verification/integrated.md` (484 modules, 461 ms) |
| visual / a11y | `bun run test:ui` | pass | `verification/integrated.md` (15/15 cells, 15 cells / 1,206 a11y pairs, 0 console errors, 0 failed requests, no overflow) |

Checks were reused via the Section 3.1 freshness rule from integrated commit
`ca28b35c`: the only later commit before review (`57ecae3e`) changes
documentation files only (`conductor/workflow.md`, `conductor/tech-stack.md`,
`scripts/ui-regression/README.md`), with zero application or test code changes.
The reviewer independently re-confirmed the tree, diff, report/a11y evidence and
screenshots on disk.

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1/P1.T2 | `scripts/ui-regression/callout.test.ts`; starter-ranch PR cells; 15/15 matrix | covered |
| FR-2 | P2.T1 | client/sim `module-size.test.ts` boundary + negative controls; voxel unchanged at 24 KB | covered |
| FR-3 | P3.T1-P3.T4, correction `2d8348fd` | `apps/client/src/css-size.test.ts`; rule/cascade audit; kit-tokens; contrast; 15/15 matrix | covered |
| FR-4 | P2.T1-P2.T4 | `scripts/ui-regression/module-size.test.ts`; export/CLI/cycle audit; split harness modules | covered |
| FR-5 | P4.T1/P4.T2, docs `57ecae3e` | `workflow.md`, `tech-stack.md`, `README.md`; integrated verification | covered |
| NFR-1 | All phases | zero gameplay/DOM/copy/save/sim/voxel/server diff; cascade audit; 15/15 clean matrix | covered |
| NFR-2 | P1.T2, P2.T1, P3.T1 | deterministic fake-`PageLike` tests; no sleeps/timers/network; `package.json`/`bun.lock` unchanged | covered |
| NFR-3 | P2 | export parity audit (run 31/31, actions 8/8 + 2 constants, a11y-probe 2/2); CLI entry preserved | covered |
| NFR-4 | P3, `2d8348fd` | `ui/tokens.css` byte-identical to main; no theme hexes in split CSS; ordered imports/@media | covered |
| NFR-5 | P2.T1, P3.T1 | all five scopes raw-byte guarded; 0 offenders; boundary controls pass | covered |
| AC-1 | P1 | `callout.test.ts`; starter-ranch `test:ui:pr` 3/3; full matrix 15/15 | covered |
| AC-2 | P2.T1, P3.T1 | exact-cap pass / cap + 1 B fail controls in all applicable guards; exemptions verified | covered |
| AC-3 | P2, P3 | 0 raw-byte offenders across all five scopes; inventories recorded in phase evidence | covered |
| AC-4 | P3, P4 | report.json/a11y.json: 15/15, 1,206 pairs, 0 console errors, 0 failed requests, no overflow; screenshots present | covered |
| AC-5 | P4, docs sync | docs updated; `bun run verify && bun run build && bun run test:ui` exit 0 on exact code tree | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- none

### Low

- **F1 — README misstates `cloud-error-*.ts` ownership** — *Resolved in Phase R1*
  - **File:** `scripts/ui-regression/README.md:42`
  - **What:** The module-layout summary says `cloud-error-*.ts` "own crash classification and reporting".
  - **Why:** `cloud-error-api.ts` implements the local fake cloud API (`startFakeCloudApi`), `cloud-error-support.ts` holds scenario constants, assertion logging, storage seeding and the `buildCloudClient` helper, and `cloud-error-report.ts` writes the JSON report and console summary. Misstating module ownership contradicts FR-5's accurate documentation goal.
  - **Fix:** Update lines 42-43 to describe `cloud-error-*.ts` accurately: the local fake cloud API, scenario support/seeding helpers, and evidence reporting.
  - **Requirement:** FR-5
  - **Test gap:** Documentation-only; no automated test required.

## Overrides

- none

## Plan compliance

Compliant. All four phases in `plan.md` are verified with Result, Checkpoint, and Evidence; all 36 tasks are `[x]` and implemented. All code/test/doc changes against base `620d5f3f` fall within the union of phase `Touches` plus reported Phase 3 correction `2d8348fd` and Conductor state/evidence; docs were primary-executed per plan. Integrated verification at `ca28b35c` is fresh for the exact code tree; `57ecae3e` and the F1 fix are documentation-only.

## Out of scope

- None.

## Debt

- None. Strict mode: F1 is resolved in `verification/phase-R1.md`; no deferrals or issues.

## Doc sync

`updated` — post-review sync: F1's README module-layout correction landed in `8e574eff` (`verification/phase-R1.md`), and `review.md`/`metadata.json` record the resolved verdict and doc sync. No other documentation changes were needed; integrated verification at `ca28b35c` remains valid because only Markdown changed after it.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | PASS WITH FINDINGS | 0 | 0 | 0 | 1 | 1 |

Round 1 finding F1 (Low, documentation accuracy) was resolved via the Trivial-Fix Fast Path in `verification/phase-R1.md`; no Critical, High, or Medium findings remain. Final review verdict: `PASS`.
