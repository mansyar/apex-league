# Responsive UI Regression Coverage — Implementation Plan

> **Branch:** `chore/20261130-responsive-ui-regression`
> **Base:** `main` @ `76a5f23679f3695f7865af740847198ab9944dc2`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and
> the primary records them.
>
> Application source, CSS, packages, simulation, save data, and lockfiles are
> out of scope for every phase.

## Phase 1: Reusable browser command and reporting foundation

- **Goal:** One committed command builds/serves the production client, drives a fresh starter-to-ranch smoke scenario, and writes structured results through shared browser utilities.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-9, FR-10, FR-12, FR-13, NFR-1, NFR-2, NFR-3, NFR-7, AC-1, AC-2
- **Touches:** `scripts/browser/cli.ts`, `scripts/browser/cli.test.ts`, `scripts/smoke/smoke.ts`, `scripts/smoke/smoke.test.ts`, `scripts/ui-regression/run.ts`, `scripts/ui-regression/run.test.ts`, `scripts/ui-regression/server.ts`, `scripts/ui-regression/report.ts`, `scripts/ui-regression/report.test.ts`, `scripts/ui-regression/probe.js`, `package.json`, `.gitignore`, `conductor/tracks/20261130-responsive-ui-regression/verification/phase-1.md`, `conductor/tracks/20261130-responsive-ui-regression/verification/*.png`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 scripts/browser/cli.test.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts && bunx biome check scripts/browser/cli.ts scripts/browser/cli.test.ts scripts/smoke/smoke.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/server.ts scripts/ui-regression/report.ts scripts/ui-regression/report.test.ts scripts/ui-regression/probe.js package.json`; `bun run test:ui`
- **Acceptance:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** ca522139
- **Evidence:** conductor/tracks/20261130-responsive-ui-regression/verification/phase-1.md

- [x] **P1.T1: Share the existing Playwright CLI seam** — covers: FR-2, NFR-3
  - [x] **P1.T1.1:** Add tests for CLI resolution/execution errors before extracting the smallest reusable helper from the smoke flow.
  - [x] **P1.T1.2:** Reuse the helper from smoke and UI-regression code without changing deploy smoke behavior.
- [x] **P1.T2: Add production-build UI command and report model** — covers: FR-1, FR-3, FR-9, FR-12, FR-13, NFR-1, NFR-2, NFR-3, NFR-7
  - [x] **P1.T2.1:** Add failing report tests for scenario/viewport identity, failure ordering, bounded artifact names, and exit status.
  - [x] **P1.T2.2:** Implement the local command, ephemeral static server startup, fresh-context isolation, and JSON/screenshot output.
  - [x] **P1.T2.3:** Add the root package command and ignore generated UI-regression artifacts.
- [x] **P1.T3: Prove the fresh starter/ranch scenario** — covers: FR-4, FR-9, FR-10, FR-12, AC-1, AC-2
  - [x] **P1.T3.1:** Drive the real visible draft picker and one valid ranch care action at all three reference viewports.
  - [x] **P1.T3.2:** Assert no horizontal overflow, hit-testable key controls, console cleanliness, and failed-request handling.
  - [x] **P1.T3.3:** Re-run scoped tests, Biome, `bun run test:ui`, and record phase evidence.

## Phase 2: Mature ranch, accordion, and modal scenarios

- **Goal:** The harness reaches a content-rich ranch through in-game controls and proves mobile panel exclusivity, hit targets, and focus contracts in both phone orientations.
- **Depends on:** Phase 1
- **Covers:** FR-3, FR-5, FR-6, FR-7, FR-9, FR-10, FR-11, FR-12, NFR-1, NFR-2, NFR-6, AC-3, AC-4, AC-5, AC-7
- **Touches:** `scripts/ui-regression/run.ts`, `scripts/ui-regression/report.ts`, `scripts/ui-regression/probe.js`, `scripts/ui-regression/ranch.ts`, `scripts/ui-regression/ranch.test.ts`, `scripts/ui-regression/ranch-probe.js`, `conductor/tracks/20261130-responsive-ui-regression/verification/phase-2.md`, `conductor/tracks/20261130-responsive-ui-regression/verification/*.png`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts && bunx biome check scripts/ui-regression/run.ts scripts/ui-regression/report.ts scripts/ui-regression/probe.js scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/ranch-probe.js`; `bun run test:ui`
- **Acceptance:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** Real production matrix passes 12/12 (starter, mature, accordion, modal × three viewports) with zero console errors/warnings, failed requests, or horizontal-scroll states; recovered after the owner-authorized harness-contract fixes recorded in `verification/phase-2.md`. NFR-4 runtime target recorded as a deviation there (about 41 minutes, dominated by the real Silver league grind).
- **Checkpoint:** `55464842`
- **Evidence:** `verification/phase-2.md`, `verification/phase-2-*.png`

- [x] **P2.T1: Reach a content-rich ranch through real controls** — covers: FR-5, NFR-1, AC-3
  - [x] **P2.T1.1:** Add scenario-order/state tests before implementing the day-advance and gift-hatch path.
  - [x] **P2.T1.2:** Advance/hatch without loading a tracked save and fail clearly if the in-game path cannot mature the ranch.
  - [x] **P2.T1.3:** Keep assertions species-agnostic and rerun the fresh ranch checks on the mature state.
- [x] **P2.T2: Cover ranch panel opening orders and hit geometry** — covers: FR-6, FR-9, FR-10, AC-4, AC-7
  - [x] **P2.T2.1:** Add phone touch/coarse-pointer checks for creature, More, and Actions alone and in every opening order.
  - [x] **P2.T2.2:** Assert one mobile panel remains open, no key control is occluded, and short-landscape controls receive intended hits.
  - [x] **P2.T2.3:** Capture failing-state screenshots and record the opening-order matrix.
- [x] **P2.T3: Cover modal and responsive focus contracts** — covers: FR-7, FR-11, NFR-6, AC-5
  - [x] **P2.T3.1:** Assert modal focus entry, background inertness, Escape/scrim close, and return focus at all three viewports.
  - [x] **P2.T3.2:** Assert visible desktop toggles retain focus while controls hidden by responsive CSS cannot trap focus.
  - [x] **P2.T3.3:** Re-run scoped tests, Biome, `bun run test:ui`, and record phase evidence.

## Phase 3: Spar-to-arena and complete interaction matrix

- **Goal:** The committed command runs all core flows at all reference viewports and proves spar setup/start/arena entry plus complete failure-artifact behavior.
- **Depends on:** Phase 2
- **Covers:** FR-7, FR-8, FR-9, FR-10, FR-12, FR-13, NFR-1, NFR-2, NFR-4, AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8
- **Touches:** `scripts/ui-regression/run.ts`, `scripts/ui-regression/report.ts`, `scripts/ui-regression/probe.js`, `scripts/ui-regression/spar.ts`, `scripts/ui-regression/spar.test.ts`, `scripts/ui-regression/spar-probe.js`, `conductor/tracks/20261130-responsive-ui-regression/verification/phase-3.md`, `conductor/tracks/20261130-responsive-ui-regression/verification/integrated.md`, `conductor/tracks/20261130-responsive-ui-regression/verification/*.png`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 scripts/browser/cli.test.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/spar.test.ts && bunx biome check scripts/browser/cli.ts scripts/browser/cli.test.ts scripts/smoke/smoke.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.ts scripts/ui-regression/report.test.ts scripts/ui-regression/probe.js scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/ranch-probe.js scripts/ui-regression/spar.ts scripts/ui-regression/spar.test.ts scripts/ui-regression/spar-probe.js`; `bun run test:ui`
- **Acceptance:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** The spar-to-arena scenario passes at all three reference viewports and the full production matrix passes 15/15 with zero console errors/warnings, failed requests, or horizontal-scroll states; the `UI_FORCE_FAIL` fixture produces a real failing report, screenshot and exit code 1. NFR-4 measured at about 47.9 min of cell time and recorded as a deviation in `verification/phase-3.md`.
- **Checkpoint:** `b435ca4d`
- **Evidence:** `verification/phase-3.md`, `verification/phase-3-*.png`

- [x] **P3.T1: Add spar setup through arena entry** — covers: FR-8, FR-9, FR-10, AC-6
  - [x] **P3.T1.1:** Add scenario tests for tactic/rule selection, Start, arena arrival, and return-to-ranch sequencing.
  - [x] **P3.T1.2:** Drive the real Spar chip, setup footer, and Start action at all three viewports.
  - [x] **P3.T1.3:** Assert modal/footer/arena HUD geometry, no horizontal overflow, and clean console.
- [x] **P3.T2: Complete the full scenario/viewport matrix** — covers: AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, NFR-4
  - [x] **P3.T2.1:** Run starter, mature ranch, accordion, modal focus, and spar-to-arena scenarios at `1440x900`, `393x852`, and `852x393`.
  - [x] **P3.T2.2:** Record deterministic ordering, runtime, touch semantics, console/request results, and zero-failure totals.
  - [x] **P3.T2.3:** Commit representative evidence stills and integrated verification.
- [x] **P3.T3: Prove failure reporting** — covers: FR-13, AC-8
  - [x] **P3.T3.1:** Add a controlled failing test fixture or harness test that produces a scenario failure without editing application code.
  - [x] **P3.T3.2:** Verify nonzero exit, JSON failure details, and a screenshot named for the failing scenario/viewport.
  - [x] **P3.T3.3:** Re-run scoped tests, Biome, `bun run test:ui`, and record phase evidence.

## Phase 4: Separate CI job and workflow contracts

- **Goal:** A distinct UI-regression CI job exercises code changes, stays present/successful for documentation-only PRs, and uploads failure artifacts without changing the existing Verify job.
- **Depends on:** Phase 3
- **Covers:** FR-14, FR-15, FR-16, NFR-4, AC-9, AC-10, AC-11, AC-12
- **Touches:** `.github/workflows/ci.yml`, `scripts/deploy/workflow.test.ts`, `scripts/ui-regression/README.md`, `conductor/tracks/20261130-responsive-ui-regression/verification/phase-4.md`, `conductor/tracks/20261130-responsive-ui-regression/verification/integrated.md`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 scripts/deploy/workflow.test.ts scripts/browser/cli.test.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/spar.test.ts && bunx biome check scripts/deploy/workflow.test.ts scripts/browser/cli.ts scripts/browser/cli.test.ts scripts/smoke/smoke.ts scripts/smoke/smoke.test.ts scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/report.ts scripts/ui-regression/report.test.ts scripts/ui-regression/probe.js scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/ranch-probe.js scripts/ui-regression/spar.ts scripts/ui-regression/spar.test.ts scripts/ui-regression/spar-probe.js`; `bun run test:ui`
- **Acceptance:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** The workflow contracts are job-aware and the new `ui-regression` job exists as its own check (Bun 1.4.4, scoped `@playwright/cli@0.1.22`, job-local conductor-only scope, `bun run test:ui`, failure artifact upload) with Verify untouched and no `paths-ignore`. Primary run on the final tree: matrix 15/15, scoped suite 105/0/510, scoped Biome clean, `bun run verify` 4828/1/0, `bun run build` exit 0. NFR-4 remains unmet by measurement and is recorded as a deviation, not weakened.
- **Checkpoint:** `94adf8ef`
- **Evidence:** `verification/phase-4.md`, `verification/integrated.md`

- [x] **P4.T1: Pin the separate CI job contract** - covers: FR-14, FR-15, FR-16, AC-9
  - [x] **P4.T1.1:** Update workflow tests to inspect jobs independently and add failing assertions for the UI-regression job, scope gating, browser pin, and artifact upload.
  - [x] **P4.T1.2:** Preserve the existing Verify job and no-`paths-ignore` regression fences.
- [x] **P4.T2: Add the UI-regression CI job** - covers: FR-14, FR-15, FR-16, AC-9
  - [x] **P4.T2.1:** Add the separate job with the same Bun baseline and scoped `@playwright/cli@0.1.22` install pattern.
  - [x] **P4.T2.2:** Build/serve through `bun run test:ui`, upload reports/screenshots on failure, and skip heavy steps only for documentation-only scope.
  - [x] **P4.T2.3:** Document local usage, artifact locations, viewport matrix, and failure interpretation.
- [x] **P4.T3: Run the CI-equivalent gate and scope audit** - covers: AC-9, AC-10, AC-11, AC-12
  - [x] **P4.T3.1:** Re-run workflow tests, scoped Biome, the complete UI matrix, full verify/build, and diff-scope audit.
  - [x] **P4.T3.2:** Record the PR CI job result and prove the diff has no application/package/sim/save/lockfile changes.
  - [x] **P4.T3.3:** Complete integrated evidence for review.

---

## Phase R1: Harden the harness contract after review round 1

- **Goal:** Close the review findings without weakening any scenario: make an
  empty selection a hard failure, remove the forced cup click in favour of a
  real occlusion violation, make the hidden-control focus clause falsifiable,
  give the stable-hatch delta a real baseline, and correct the two misleading
  comments.
- **Depends on:** Phase 4
- **Covers:** FR-1, FR-5, FR-10, FR-11, AC-3, AC-4, AC-5, AC-8, NFR-5
- **Touches:** `scripts/ui-regression/run.ts`, `scripts/ui-regression/run.test.ts`,
  `scripts/ui-regression/ranch.ts`, `scripts/ui-regression/ranch.test.ts`,
  `scripts/ui-regression/README.md`,
  `conductor/tracks/20261130-responsive-ui-regression/verification/phase-R1.md`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/spar.test.ts`; `bunx biome check scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/README.md`; `bun run test:ui`
- **Acceptance:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** All five review findings are closed without weakening a scenario; the full 15-cell matrix and the acceptance gate are green at the fixed head.
- **Checkpoint:** cd2fa818
- **Evidence:** verification/phase-R1.md

- [x] **R1.T1: Fail an empty or unknown selection** - covers: FR-1, AC-8
  - [x] **R1.T1.1:** RED: tests for unknown `UI_SCENARIO`, unknown `UI_VIEWPORT`, out-of-matrix `UI_FORCE_FAIL`, and zero resolved cells, each expecting a failing report and exit 1.
  - [x] **R1.T1.2:** Validate the selection against the canonical orders and refuse to report a pass for zero cells.
  - [x] **R1.T1.3:** Correct the README contract text to the enforced behaviour.
- [x] **R1.T2: Remove the forced cup click** - covers: FR-10, AC-4
  - [x] **R1.T2.1:** RED: a generated-source assertion that ranch sources contain no `force: true`, plus a cup-chip hit check that fails when covered.
  - [x] **R1.T2.2:** Replace the fallback with a named occlusion violation read from the probe's hit test.
- [x] **R1.T3: Make the hidden-control focus clause falsifiable** - covers: FR-11, AC-5
  - [x] **R1.T3.1:** RED: a pure helper test that fails when the pre-transition focus target is CSS-hidden at the phone width and focus stays on it.
  - [x] **R1.T3.2:** Focus a control that the phone layout actually hides, assert the precondition, then assert focus moved to a visible control.
- [x] **R1.T4: Give the stable-hatch delta a real baseline** - covers: FR-5, AC-3
  - [x] **R1.T4.1:** RED: a case with a non-zero baseline that must report the "did not add a pet" violation.
  - [x] **R1.T4.2:** Paint the stable once before the hatch (or read a real roster count) so the comparison is a delta.
- [x] **R1.T5: Correct the misleading comments** - covers: NFR-5
  - [x] **R1.T5.1:** Header names the artifacts actually produced; `CELL_CONCURRENCY` comment states the real serialisation reason and measured runtime.
- [x] **R1.T6: Re-prove the matrix and gates** - covers: AC-1..AC-12
  - [x] **R1.T6.1:** Full `bun run test:ui`, scoped suites, Biome, `bun run verify`, `bun run build`.
  - [x] **R1.T6.2:** Update `verification/phase-R1.md` and `verification/integrated.md` with the new numbers.

---

## Phase R2: Make the focus swap and the report invariant real after review round 2

- **Goal:** Close the remaining review findings without weakening a scenario:
  exercise the phone panel swap with a real precondition and a real tier change,
  forbid an empty report at the report layer, and name SVG occluders correctly.
- **Depends on:** Phase R1
- **Covers:** FR-1, FR-11, FR-13, AC-5, AC-8
- **Touches:** `scripts/ui-regression/run.ts`, `scripts/ui-regression/run.test.ts`,
  `scripts/ui-regression/ranch.ts`, `scripts/ui-regression/ranch.test.ts`,
  `scripts/ui-regression/report.ts`, `scripts/ui-regression/report.test.ts`,
  `conductor/tracks/20261130-responsive-ui-regression/verification/phase-R2.md`,
  `conductor/tracks/20261130-responsive-ui-regression/verification/integrated.md`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/spar.test.ts`; `bunx biome check scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/report.ts scripts/ui-regression/report.test.ts`; `bun run test:ui`
- **Acceptance:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** Round-2 F2 and F3 are closed (empty report throws; SVG class naming) and F1's precondition and tier change are now real, but the final review found F1 only half closed: the hidden-focus clauses still cannot fail, because the swap's own click on the focusable `.dock-head` sets the observed focus. Both permitted fix rounds are spent, so the residual is recorded in `review.md` (Round 3 F1 + Debt) for the owner rather than fixed here. Full 15-cell matrix 15/15 and the acceptance gate are green at this head.
- **Checkpoint:** 4802fc08
- **Evidence:** verification/phase-R2.md, verification/integrated.md

- [x] **R2.T1: Exercise the phone panel swap for real** - covers: FR-11, AC-5
  - [x] **R2.T1.1:** Add a `focus-swap` action that opens More, returns whether focus landed inside it, then clicks only `.dock-head`, plus the returned post-swap state.
  - [x] **R2.T1.2:** Require the precondition in `focusSwapViolations` and assert a visible survivor; add `tierRoundTripViolations`.
  - [x] **R2.T1.3:** Run the swap on both phone tiers and, on desktop, shrink to 393 and grow back so `onViewportChange` runs under the console gate.
- [x] **R2.T2: Forbid an empty report at the report layer** - covers: FR-1, AC-8
  - [x] **R2.T2.1:** Delete the unreachable zero-cell guard in `resolveSelection`.
  - [x] **R2.T2.2:** Make `buildReport` throw on an empty run and pin it in `report.test.ts`.
- [x] **R2.T3: Name SVG occluders from the class attribute** - covers: FR-13
  - [x] **R2.T3.1:** Read `getAttribute("class")` in the occlusion message and assert it in the cup source test.
- [x] **R2.T4: Re-prove the matrix and gates** - covers: AC-1..AC-12
  - [x] **R2.T4.1:** Scoped suites, Biome, full `bun run test:ui`, `bun run verify`, `bun run build`.
  - [x] **R2.T4.2:** Update `verification/phase-R2.md` and `verification/integrated.md` with the new numbers.

## Phase R3: Prove the focus rescue (owner-authorised third round)

- **Goal:** Close the last blocking finding by making the hidden-focus clauses
  falsifiable: the swap must not move focus with its own click, and the tier
  round trip must start from a control the phone tier really hides.
- **Depends on:** Phase R2
- **Covers:** FR-11, AC-5, AC-8
- **Touches:** `scripts/ui-regression/ranch.ts`, `scripts/ui-regression/ranch.test.ts`,
  `scripts/ui-regression/run.ts`, `scripts/ui-regression/run.test.ts`,
  `scripts/ui-regression/ranch-probe.js`,
  `conductor/tracks/20261130-responsive-ui-regression/verification/phase-R3.md`,
  `conductor/tracks/20261130-responsive-ui-regression/verification/integrated.md`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 scripts/ui-regression/run.test.ts scripts/ui-regression/report.test.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/spar.test.ts`; `bunx biome check scripts/ui-regression/ranch.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/run.ts scripts/ui-regression/run.test.ts scripts/ui-regression/ranch-probe.js scripts/ui-regression/report.ts scripts/ui-regression/report.test.ts`; `bun run test:ui`
- **Acceptance:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** Round-3 F1 is closed by making the clauses falsifiable: the swap no longer moves focus with its own click, the survivor must be visible and focusable and not `document.body`, and the desktop cell focuses a control the phone tier hides before resizing, having first proved the plate was folded. Round-3 F2 is closed by consuming `dockOpen`. The full matrix then caught a harness readiness gap (bracket CTA judged before layout) which `6e010316` and `5fe9f403` fixed without weakening any assertion. Round 4 returned PASS WITH FINDINGS and its three Lows were closed in `bd0107c6` (the fold guard now reads layout; transport evidence survives a cup screen) and by this evidence refresh. The league budget moved to 16 cycles in `6f415cad` because weekly cups only pay on a win. Final proof at `76b8e15b`: 15/15 cells (2169.4 s), scoped 124 pass / 535 expects plus 65 pass / 111 expects on the smoke/run pair, full gate 4857 pass / 1 skip / 0 fail / 686236 expects, build exit 0.
- **Checkpoint:** 76b8e15b
- **Evidence:** verification/phase-R3.md, verification/integrated.md

- [x] **R3.T1: Stop the swap from deciding itself** - covers: FR-11, AC-5
  - [x] **R3.T1.1:** Replace `dock.click()` with a bubbled `MouseEvent` dispatch so the harness never focuses the survivor.
  - [x] **R3.T1.2:** Report `focusOnBody` and `survivorFocusable`, and fail a swap that lands on `document.body` or a non-focusable element.
  - [x] **R3.T1.3:** Consume `dockOpen` in `focusSwapViolations` (round 3 F2) and pin all four states in `run.test.ts`.
- [x] **R3.T2: Start the tier round trip from a hidden control** - covers: AC-5
  - [x] **R3.T2.1:** Add a `focus-hidden-control` action that opens the plate and dock and focuses `.creature-plate .rename-button`.
  - [x] **R3.T2.2:** Assert the phone tier folded the plate, so the hidden-focus case is exercised rather than vacuous.
  - [x] **R3.T2.3:** Re-check hidden/body/visible/focusable focus after shrinking to 393 and after returning to 1440.
- [x] **R3.T3: Re-prove the harness end to end** - covers: AC-1..AC-12
  - [x] **R3.T3.1:** All three accordion cells, the full 15-cell matrix, `bun run verify`, `bun run build`.
  - [x] **R3.T3.2:** Update `verification/phase-R3.md` and `verification/integrated.md` with the numbers.
