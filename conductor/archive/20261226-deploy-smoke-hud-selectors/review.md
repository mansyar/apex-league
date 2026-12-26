# Review: Fix stale .hud-stack selector breaking the production Deploy smoke check

- **Track:** `20261226-deploy-smoke-hud-selectors`
- **Type:** `bug`
- **Branch:** `fix/20261226-deploy-smoke-hud-selectors`
- **Range:** `54979d87389592ff6bcbbf55f895c99020d29b2c..6e791db9`
- **Date:** `2026-12-26T11:13:30Z`
- **Verdict:** `PASS`

## Summary

The fix cleanly aligns `scripts/smoke/probe.js` with `scripts/ui-regression/probe.ts`, removes the stale `.hud-stack` violation text from `scripts/smoke/smoke.ts` and `scripts/smoke/smoke.test.ts`, and adds deterministic TDD-verified regression tests plus a passing local `playwright-cli.exe` smoke run. Zero Critical, High, or Medium findings were identified. All 4 Low findings (`F1`–`F4`) from Round 1 in `scripts/smoke/smoke.test.ts` were fixed in `verification/phase-R1.md` and affected checks re-passed cleanly, yielding `PASS`.

*(Note: the read-only reviewer subagent could not invoke `git diff` because the worktree gitdir path was inaccessible inside its sandbox; the primary authoritatively verified clean tree and diff scope `scripts/smoke/probe.js`, `scripts/smoke/smoke.ts`, `scripts/smoke/smoke.test.ts`.)*

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `bun test scripts/smoke/smoke.test.ts` & `bun test --parallel --timeout 120000` | pass | Reused from `verification/integrated.md` (`bcb6078e` / `6e791db9`): 41/41 smoke tests; 6,076/6,076 full suite (6,078 total, 140.66s) |
| coverage | `none` | n/a | Not configured in `workflow.md` |
| lint | `biome check` | pass | Reused from `verification/integrated.md`: 1,368 files checked, 0 issues |
| typecheck | `bun run check` | pass | Reused from `verification/integrated.md`: 0 type errors in 2,147 files across 6 projects |
| build | `bun run build` | pass | Reused from `verification/integrated.md`: `@apex/client build` succeeded in 741ms |
| determinism | `bun run gate:determinism` | pass | Reused from `verification/integrated.md`: all seed-42 GLBs and 5 props byte-identical |
| visual | `scripts/smoke/serve.ts --port 4173` + `bun scripts/smoke/smoke.ts --url http://127.0.0.1:4173` | pass | Reused from `verification/phase-1.md` (`bcb6078e`): `canvas 1280x720`, `hud 100 nodes`, 0 errors/warnings, 7 requests / 0 failed, `RESULT pass` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `scripts/smoke/probe.js`, `scripts/smoke/smoke.test.ts` | covered |
| FR-2 | P1.T2 | `scripts/smoke/smoke.ts`, `scripts/smoke/smoke.test.ts` | covered |
| FR-3 | P1.T2 | `scripts/smoke/smoke.test.ts` | covered |
| NFR-1 | P1.T1 | `scripts/smoke/smoke.test.ts`, `biome check` | covered |
| NFR-2 | P1.T1, P1.T2 | Primary `git diff --name-only 54979d87..HEAD -- . ':!conductor'` (only 3 files in `Touches`) | covered |
| AC-1 | P1.T1, P1.T3 | `scripts/smoke/smoke.test.ts`, local `playwright-cli.exe` smoke | covered |
| AC-2 | P1.T2 | `scripts/smoke/smoke.ts`, `scripts/smoke/smoke.test.ts` | covered |
| AC-3 | P1.T2, P1.T3 | `verification/phase-1.md` TDD red/green evidence, `scripts/smoke/smoke.test.ts` | covered |
| AC-4 | P1.T3 | `verification/integrated.md` + `verification/phase-1.md` | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- none

### Low

- **F1 (L-1) — Substring match weakens selector-drift check** *(fixed in R1)*
  - **File:** `scripts/smoke/smoke.test.ts:711`
  - **What:** `contents.some((text) => text.includes(cls))` checks raw substring inclusion rather than a CSS class-name token boundary.
  - **Why:** If a class such as `hud-rail` is renamed to `hud-rail-old` or `legacy-hud-rail`, `includes("hud-rail")` still returns `true`, weakening the drift guard.
  - **Fix:** Use a hyphen-aware boundary regex: `new RegExp(\`(?<![a-z0-9-])${cls}(?![a-z0-9-])\`)`.
  - **Requirement:** FR-3
  - **Test gap:** Hyphenated prefix/suffix class names could falsely satisfy the selector check.

- **F2 (L-2) — Unjustified `as` type assertion on `runInNewContext`** *(fixed in R1)*
  - **File:** `scripts/smoke/smoke.test.ts:550`
  - **What:** `runInNewContext(...) as (...) => Promise<Probe>` uses a type assertion without a justification comment.
  - **Why:** `conductor/code_styleguides/typescript.md` asks to avoid `as` casts or justify them when unavoidable.
  - **Fix:** Add a brief comment explaining why `node:vm` requires the assertion.
  - **Requirement:** TypeScript style guide
  - **Test gap:** none

- **F3 (L-3) — Happy-path `probe.js` test does not assert the other four `Probe` fields** *(fixed in R1)*
  - **File:** `scripts/smoke/smoke.test.ts:601-602`
  - **What:** Only `probe.hudStack` and `probe.hudNodes` are asserted; `bootPlate`, `starterOverlay`, `canvas`, and `title` are unchecked at runtime.
  - **Why:** Because `evaluateProbe` casts the VM result, dropping or renaming one of those four fields would still pass compilation and this test.
  - **Fix:** Assert the full object with `expect(probe).toEqual({ bootPlate: false, starterOverlay: false, canvas: { width: 1280, height: 720 }, hudStack: true, hudNodes: 4, title: "Apex League" })`.
  - **Requirement:** FR-1, FR-3
  - **Test gap:** Runtime regression in the non-HUD `Probe` fields is unasserted.

- **F4 (L-4) — Dead filter branch for `graduation-overlay`** *(fixed in R1)*
  - **File:** `scripts/smoke/smoke.test.ts:702`
  - **What:** `cls !== "graduation-overlay"` can never match because `querySelector(?:All)?(...)` does not extract `.classList.contains("graduation-overlay")`.
  - **Why:** Minor dead code / misleading expectation.
  - **Fix:** Simplify to `.filter((cls) => cls !== "starter-overlay")`.
  - **Requirement:** FR-3
  - **Test gap:** none

## Overrides

- none

## Plan compliance

Phase 1 (`P1.T1`–`P1.T3`) is complete and verified with checkpoint `bcb6078e` and evidence in `verification/phase-1.md` and `verification/integrated.md`. All edits stay strictly inside `Touches` (`scripts/smoke/probe.js`, `scripts/smoke/smoke.ts`, `scripts/smoke/smoke.test.ts`).

## Out of scope

- none

## Debt

- none

## Doc sync

`none` — R1 only refined `scripts/smoke/smoke.test.ts` (boundary regex, assertion completeness, style comment, dead filter removal); no product, guideline, or tech-stack behavior changed.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 0 | 4 | 0 |
| R1 | PASS | 0 | 0 | 0 | 0 | 4 |
