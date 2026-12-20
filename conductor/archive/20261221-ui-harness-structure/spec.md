# Harden the UI regression callout wait and split oversized CSS and harness modules - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Clear the post-Espresso reliability and structure debt without changing
player-facing behavior: harden the flaky UI regression callout dismissal, split
oversized CSS and UI-regression harness modules, and replace the 12 KB cliff
with a 16 KB raw-byte cap covering client TS, sim TS, non-test harness scripts,
and client CSS.

## Problem / Motivation

PR #117's only CI failure was a timing-dependent 3-second wait in
`scripts/ui-regression/actions.ts` (`dismissCallout`): clicking "Got it" can be
followed by the next unseen hint repainting the callout, making the wait time
out. A rerun passed, so the underlying race remains.

Separately, the Espresso UI overhaul concentrated styling into a few oversized
stylesheets (`graduation.css` 41.7 KB, `ranch.css` 39.6 KB, `cup.css` 32.1 KB,
`kit.css` 27.9 KB, `spar.css` 18.7 KB) while the largest harness files are
uncapped (`run.ts` 62.5 KB, `actions.ts` 46.1 KB, `a11y-probe.ts` 25.1 KB,
`cloud-error.ts` 19.4 KB). The 12 KB raw-byte guard covers only typed modules
and leaves several modules within a few bytes of the cliff, encouraging
comment deletion and micro-fragmentation instead of healthy boundaries.

## Goals & Success Metrics

- **Goal:** `dismissCallout` tolerates a repainted next hint.
- **Metric:** deterministic fake-`PageLike` regression test covers hidden,
  repainted-next-hint, and exhausted-budget paths; starter-ranch PR cells pass
  at desktop, phone portrait, and landscape.
- **Goal:** Every non-test client TS, sim TS, harness script, and client CSS
  module stays at or under 16 KB raw bytes.
- **Metric:** size guards with boundary/negative controls fail on a 16 KB + 1 B
  offender and pass at exactly 16 KB; no offenders remain in those scopes;
  voxel species cap remains 24 KB.
- **Goal:** no player-facing behavior change.
- **Metric:** `bun run verify && bun run build && bun run test:ui` exits 0 with
  full 15-cell UI matrix green, token/contrast tests green, and clean console.

## Scope

### In Scope

- Harness-only fix for `dismissCallout` to tolerate the next-hint repaint with
  a realistic bounded wait, plus deterministic unit regression coverage.
- 16 KB raw-byte cap for non-test TS under `apps/client/src` and
  `packages/sim/src`; 24 KB voxel cap retained; tests and `vite-env.d.ts`
  exempt.
- 16 KB raw-byte cap for non-test TS under `scripts/ui-regression`; split every
  oversized harness module (`run.ts`, `actions.ts`, `a11y-probe.ts`,
  `cloud-error.ts`, plus any other offender) along cohesive boundaries while
  preserving exported APIs, CLI behavior, and test imports.
- 16 KB raw-byte cap for non-test client CSS; split `ranch.css`,
  `graduation.css`, `cup.css`, `ui/kit.css`, `spar.css` along screen/concern
  boundaries with import/cascade order and single token source preserved.
- Guard boundary/negative-control tests and documentation synchronization in
  `conductor/workflow.md`, `conductor/tech-stack.md`, and
  `scripts/ui-regression/README.md`.

### Out of Scope

- RM-24 repo/docs truth beyond cap documentation (untracking PNGs, condensing
  `tech-stack.md`, fixing unrelated README facts, doctor drift cleanup).
- Player-facing HUD hint behavior changes, CSS visual redesigns, DOM/UX/copy
  changes, gameplay, save schema, sim runtime, voxel, or server changes.
- New dependencies, lockfile changes, or product roadmap items (RM-33/34/35,
  RM-30, roster expansion, polish, device-lab).
- Restyling or splitting dev-only Move Lab/gallery surfaces beyond cap
  compliance if any file exceeds 16 KB.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | `dismissCallout` tolerates a next-hint repaint after clicking "Got it", never fails on an intermediate visible state, uses a realistic bounded wait budget, and has a deterministic unit regression test simulating hidden, repainted-next-hint, and exhausted-budget paths. | must |
| FR-2 | Client and sim non-test TS size guards are raised to 16 KB raw bytes; voxel keeps its 24 KB species cap; tests and `vite-env.d.ts` remain exempt; boundary and negative-control tests cover the new cap. | must |
| FR-3 | Client non-test CSS gets a 16 KB raw-byte guard; every CSS file over 16 KB is split by screen/concern with import/cascade order, `@media` ordering, and single token source preserved. | must |
| FR-4 | Non-test `scripts/ui-regression` TS gets a 16 KB raw-byte guard; every oversized harness module is split while preserving exported APIs, CLI entry behavior, and test imports. | must |
| FR-5 | `conductor/workflow.md`, `conductor/tech-stack.md`, and `scripts/ui-regression/README.md` describe the 16 KB caps and new module layout; `bun run verify && bun run build && bun run test:ui` passes with no visual/gameplay behavior change. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Behavior parity: no player-facing DOM, copy, computed-style, or gameplay change; full 15-cell UI matrix passes, token/contrast tests stay green, console stays clean. |
| NFR-2 | Deterministic, fast unit tests for the callout race and size guards; no sleeps, no real timers, no network, no new dependency or lockfile change. |
| NFR-3 | Exports, CLI invocation, and test imports remain stable after splits (`run.ts` main/parse exports, `RANCH_ACTION_NAMES`/`runRanchAction`, `a11yProbePage`, harness imports). |
| NFR-4 | CSS split preserves cascade/load order and the Espresso single token source (`ui/tokens.css`), with no duplicated theme hexes. |
| NFR-5 | Size governance covers client TS, sim TS, voxel (24 KB), non-test harness TS, and client CSS; test files stay exempt; byte counts use raw file bytes. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Regression tests prove `dismissCallout` handles already-hidden/no-button, click -> next hint visible -> eventual hide, and exhausted-retry paths without an intermediate visible-state failure; `UI_SCENARIO=starter-ranch bun run test:ui:pr` passes desktop, phone portrait, and phone landscape. | FR-1 |
| AC-2 | Size guards enforce 16 KB for client TS, sim TS, harness non-test TS, and client CSS, with boundary/negative controls (16 KB passes, 16 KB + 1 B fails); voxel 24 KB and test exemptions are preserved. | FR-2, FR-3, FR-4 |
| AC-3 | No non-test offender over 16 KB remains in those scopes; the split file inventory is recorded in phase evidence. | FR-3, FR-4 |
| AC-4 | Splits are behavior-identical: `bun run test:ui` passes 15/15, `kit-tokens.test.ts` and contrast tests are green, console/overflow checks are clean, and desktop/phone visual evidence is recorded. | FR-3, FR-4 |
| AC-5 | Docs updated in `workflow.md`, `tech-stack.md`, and `scripts/ui-regression/README.md`; `bun run verify && bun run build && bun run test:ui` exits 0. | FR-5 |

## Edge Cases

- Callout already hidden or has no button; next unseen hint appears between
  click and wait; retry budget exhausted; fake `PageLike` with delayed/instant
  visibility transitions.
- CSS split across `@media` blocks and order-sensitive overrides (base rules
  before responsive overrides; primitives before surface overrides); token
  source remains untouched.
- CLI entry point executed directly (`bun scripts/ui-regression/run.ts --tier
  smoke`), imported exports used by tests, and helper modules not creating
  circular imports.
- Test files of any size remain exempt; `vite-env.d.ts` remains exempt; voxel
  species modules keep the 24 KB limit; byte counting on Windows paths/CRLF.
- A CSS or harness file created later over the cap must fail the guard with a
  clear path/size report.

## Dependencies

- **Tracks:** RM-28 (`20261218-fast-feedback-loops`) is complete; no open
  dependencies.
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** The callout fix is harness-only; player-facing hint behavior
  is unchanged.
- **Assumption:** 16 KB raw bytes is the unified cap for client TS, sim TS,
  non-test harness TS, and client CSS; voxel keeps 24 KB; tests stay exempt.
- **Assumption:** Splits preserve behavior and appearance exactly; any
  transient visual difference is a regression to fix in the same phase.
- **Assumption:** RM-24 repo/docs truth remains a separate future track; only
  cap-related documentation is updated here.
- **Assumption:** Existing CSS token single-source and element-hue tests remain
  authoritative after stylesheet splits.

## References

- `.conductor/evidence/ci-failure-117/ci-summary.md` (PR #117 CI failure
  diagnosis from the archived Espresso worktree)
- PR #117: https://github.com/mansyar/apex-league/pull/117
- `conductor/roadmap.md` RM-31
- `docs/reviews/2026-12-18-antigravity-neon-critique.md` finding #8
- `apps/client/src/module-size.test.ts`, `packages/sim/src/module-size.test.ts`,
  `packages/voxel/src/module-size.test.ts`
- `scripts/ui-regression/actions.ts`, `scripts/ui-regression/run.ts`,
  `scripts/ui-regression/a11y-probe.ts`, `scripts/ui-regression/cloud-error.ts`
- `apps/client/src/ui/kit-tokens.test.ts`, `scripts/ui-regression/contrast.test.ts`
