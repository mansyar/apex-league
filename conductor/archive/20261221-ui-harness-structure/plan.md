# Harden the UI regression callout wait and split oversized CSS and harness modules - Implementation Plan

> **Branch:** `chore/20261221-ui-harness-structure`
> **Base:** `main` @ `620d5f3fce0cc1dd8e9022850c1067a0b8d447d3`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Harden the UI Regression Callout Dismissal

- **Goal:** `dismissCallout` tolerates a next-hint repaint with a bounded wait loop and deterministic regression coverage, and the starter-ranch PR cells pass on all three viewports.
- **Depends on:** none
- **Covers:** FR-1; NFR-1, NFR-2, NFR-3; AC-1
- **Touches:** `scripts/ui-regression/actions.ts`, `scripts/ui-regression/callout.ts` (new if extracted), `scripts/ui-regression/*.test.ts`, `scripts/ui-regression/browser.ts`
- **Verification:** `bun run test:fast && bun run build && UI_SCENARIO=starter-ranch bun run test:ui:pr`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** ce0ee407
- **Evidence:** conductor/tracks/20261221-ui-harness-structure/verification/phase-1.md

- [x] **P1.T1: Rework callout dismissal loop and bounded wait budget** - covers: FR-1
  - [x] **P1.T1.1: Make `dismissCallout` tolerate a repainted next hint without failing on an intermediate visible state**
  - [x] **P1.T1.2: Keep already-hidden/no-button paths fast and bound retries/timeouts realistically**
- [x] **P1.T2: Add deterministic fake-PageLike regression tests and keep source assertions aligned** - covers: FR-1
  - [x] **P1.T2.1: Cover hidden, click -> repainted-next-hint -> eventual hide, and exhausted-budget paths**
  - [x] **P1.T2.2: Update any source/action assertions affected by the rework and run starter-ranch PR cells**

## Phase 2: 16 KB TS Guards and Harness Module Splits

- **Goal:** Client/sim TS guards enforce 16 KB, voxel keeps 24 KB, a 16 KB guard covers non-test `scripts/ui-regression` modules, and every oversized harness module is split with exported APIs and CLI behavior preserved.
- **Depends on:** Phase 1
- **Covers:** FR-2, FR-4; NFR-2, NFR-3, NFR-5; AC-2, AC-3
- **Touches:** `apps/client/src/module-size.test.ts`, `packages/sim/src/module-size.test.ts`, `packages/voxel/src/module-size.test.ts`, `scripts/ui-regression/**`
- **Verification:** `bun run test:fast && bun run build && bun run test:ui:smoke`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 11b189bb
- **Evidence:** conductor/tracks/20261221-ui-harness-structure/verification/phase-2.md

- [x] **P2.T1: Raise client/sim TS caps to 16 KB and add 16 KB non-test harness guard** - covers: FR-2, FR-4
  - [x] **P2.T1.1: Update client and sim module-size guards with 16 KB boundary/negative controls; keep voxel 24 KB and test exemptions**
  - [x] **P2.T1.2: Add a `scripts/ui-regression` guard rejecting non-test TS over 16 KB with path/size reporting and controls**
- [x] **P2.T2: Split `scripts/ui-regression/run.ts` along CLI/selection, cell execution and report seams** - covers: FR-4
  - [x] **P2.T2.1: Extract selection/tier parsing, cell driving and reporting helpers under 16 KB each**
  - [x] **P2.T2.2: Preserve the CLI entry (`--tier`, filters, `UI_SCENARIO`/`UI_VIEWPORT`, exit codes) and re-exported test API**
- [x] **P2.T3: Split `actions.ts` and `cloud-error.ts` into focused modules** - covers: FR-4
  - [x] **P2.T3.1: Split action helpers while preserving `RANCH_ACTION_NAMES`, `runRanchAction` and `careAction` behavior**
  - [x] **P2.T3.2: Split cloud-error scenario helpers while preserving scenario wiring and tests**
- [x] **P2.T4: Split `a11y-probe.ts`, update imports/tests and verify smoke tier** - covers: FR-4
  - [x] **P2.T4.1: Extract probe helpers while preserving `a11yProbePage` result shape and violation rules**
  - [x] **P2.T4.2: Update harness imports/unit tests, confirm no circulars, and run the smoke matrix**

## Phase 3: 16 KB CSS Guard and Stylesheet Splits

- **Goal:** Client CSS has a 16 KB raw-byte guard, all oversized stylesheets are split along screen/primitive boundaries with cascade order and tokens preserved, and the PR UI tier passes with unchanged visuals.
- **Depends on:** Phase 2
- **Covers:** FR-3; NFR-1, NFR-4, NFR-5; AC-2, AC-3, AC-4
- **Touches:** `apps/client/src/**/*.css`, `apps/client/src/main.ts`, `apps/client/src/module-size.test.ts` (or new `apps/client/src/css-size.test.ts`), `apps/client/src/ui/kit-tokens.test.ts`
- **Verification:** `bun run test:fast && bun run build && bun run test:ui:pr`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** d3f6979e
- **Evidence:** conductor/tracks/20261221-ui-harness-structure/verification/phase-3.md

- [x] **P3.T1: Add client CSS 16 KB size guard with boundary/negative controls** - covers: FR-3
  - [x] **P3.T1.1: Walk non-test CSS under `apps/client/src`, fail over 16 KB with path/size output, keep tests/other caps intact**
  - [x] **P3.T1.2: Add positive/negative control tests (exact cap passes, cap + 1 B fails)**
- [x] **P3.T2: Split `ranch.css` and `graduation.css` by screen/region** - covers: FR-3
  - [x] **P3.T2.1: Split ranch shell/ribbon/folio/picker/responsive rules into cohesive modules**
  - [x] **P3.T2.2: Split creature/legacy/handbook/nursery/graduation surface rules into cohesive modules**
- [x] **P3.T3: Split `cup.css`, `ui/kit.css` and `spar.css` along surface/primitive seams** - covers: FR-3
  - [x] **P3.T3.1: Split cup and spar screens into focused stylesheets**
  - [x] **P3.T3.2: Split shared Espresso primitives while keeping `ui/tokens.css` as the only theme source**
- [x] **P3.T4: Wire split stylesheet imports in original cascade order and verify visual parity** - covers: FR-3
  - [x] **P3.T4.1: Import split files from `main.ts` (or surface entry) preserving base-before-override and `@media` order**
  - [x] **P3.T4.2: Run kit-tokens, contrast and PR UI tiers; capture desktop/phone visual evidence and clean console**

## Phase 4: Docs Sync and Integrated Parity Verification

- **Goal:** Cap and module-layout docs are updated, the full verify/build/full 15-cell UI matrix passes, and behavior-parity evidence is recorded.
- **Depends on:** Phase 3
- **Covers:** FR-5; NFR-1, NFR-2; AC-4, AC-5
- **Touches:** `conductor/workflow.md`, `conductor/tech-stack.md`, `scripts/ui-regression/README.md`, `conductor/tracks/20261221-ui-harness-structure/verification/**` (docs primary-executed; phase policy denies `conductor/**` except verification evidence)
- **Verification:** `bun run verify && bun run build && bun run test:ui`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 800fad16
- **Evidence:** conductor/tracks/20261221-ui-harness-structure/verification/phase-4.md

- [x] **P4.T1: Sync cap rules and harness/stylesheet layout documentation** - covers: FR-5
  - [x] **P4.T1.1: Update `conductor/workflow.md` project rules and `conductor/tech-stack.md` client UI/testing caps to 16 KB with voxel 24 KB**
  - [x] **P4.T1.2: Update `scripts/ui-regression/README.md` for split harness modules and callout hardening**
- [x] **P4.T2: Run final full matrix and record behavior-parity evidence** - covers: FR-5
  - [x] **P4.T2.1: Run `bun run verify && bun run build && bun run test:ui`, record cap inventory and split file list**
  - [x] **P4.T2.2: Confirm no runtime gameplay/save/sim/voxel/server/dependency diff and summarize screenshot/console parity evidence**
