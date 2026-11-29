# Make Mobile Ranch Panels Mutually Exclusive — Implementation Plan

> **Branch:** `fix/20261128-ranch-overflow-dock`
> **Base:** `main` @ `46e78d86b1680b649b850610bf8f04d3fe4fb77a`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and
> the primary records them.

## Phase 1: Pure mobile-panel accordion state

- **Goal:** A DOM-free controller enforces the three-panel mobile accordion and leaves non-mobile state independent.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-4, AC-1, AC-2
- **Touches:** `apps/client/src/hud/panel-accordion.ts`, `apps/client/src/hud/panel-accordion.test.ts`
- **Verification:** `bun test --check apps/client/src/hud/panel-accordion.test.ts && bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts`
- **Acceptance:** `bun run verify && bun run build`
- **Status:** verified

**Result:** verified
**Checkpoint:** 9c8df97d
**Evidence:** conductor/tracks/20261128-ranch-overflow-dock/verification/phase-1.md

- [x] **P1.T1: Pin accordion transitions and viewport reconciliation** — covers: FR-1, FR-2, FR-4, AC-1, AC-2
  - [x] **P1.T1.1:** Write failing tests for opening each panel from every other panel state.
  - [x] **P1.T1.2:** Write failing tests for picker cleanup, short-landscape initialization, mobile entry, and non-mobile independence.
- [x] **P1.T2: Implement the DOM-free accordion controller** — covers: FR-1, FR-2, FR-4
  - [x] **P1.T2.1:** Implement the smallest state transition API with no DOM or persistence.
  - [x] **P1.T2.2:** Re-run the phase tests and Biome clean.

## Phase 2: HUD shell integration

- **Goal:** Every creature, More, Actions, picker-close, and viewport path uses the shared controller with synchronized DOM/ARIA and safe focus.
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, AC-1, AC-2, AC-3, AC-4
- **Touches:** `apps/client/src/hud/panel-accordion.ts`, `apps/client/src/hud/panel-accordion.test.ts`, `apps/client/src/hud/shell.ts`, `apps/client/src/hud/overflow.ts`, `apps/client/src/hud/dock-collapse.ts`, `apps/client/src/hud/dock-collapse.test.ts`, `apps/client/src/hud/shell.test.ts`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/dock-collapse.test.ts && bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/overflow.ts apps/client/src/hud/dock-collapse.ts apps/client/src/hud/dock-collapse.test.ts`
- **Acceptance:** `bun run verify && bun run build`
- **Status:** verified

**Result:** verified
**Checkpoint:** bac517ec
**Evidence:** conductor/tracks/20261128-ranch-overflow-dock/verification/phase-2.md

- [x] **P2.T1: Route all panel transitions through the controller** — covers: FR-1, FR-2, FR-3, FR-4, FR-5
  - [x] **P2.T1.1:** Expose the overflow apply/close seam without duplicating its DOM state logic.
  - [x] **P2.T1.2:** Coordinate creature, More, Actions, picker cleanup, initialization, and viewport changes.
  - [x] **P2.T1.3:** Preserve More focus/Escape and prevent focus from remaining in a closed panel.
- [x] **P2.T2: Pin shell integration contracts** — covers: FR-1, FR-2, FR-3, FR-4, FR-5, AC-1, AC-2, AC-3, AC-4
  - [x] **P2.T2.1:** Add source/integration tests for shared controller use, synchronized classes/ARIA, and picker cleanup.
  - [x] **P2.T2.2:** Pin non-mobile independence and re-run the scoped tests plus Biome.

## Phase 3: Integrated and visual proof

- **Goal:** The full project gate and real browser matrix prove the accordion, focus behavior, and mobile layout bar.
- **Depends on:** Phase 2
- **Covers:** AC-3, AC-5, AC-6, NFR-1, NFR-2
- **Touches:** `apps/client/src/ranch.css`, `apps/client/src/hud/shell.test.ts`, `conductor/tracks/20261128-ranch-overflow-dock/verification/phase-3.md`, `conductor/tracks/20261128-ranch-overflow-dock/verification/integrated.md`, `conductor/tracks/20261128-ranch-overflow-dock/verification/*.png`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/dock-collapse.test.ts && bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/overflow.ts apps/client/src/hud/dock-collapse.ts apps/client/src/hud/dock-collapse.test.ts apps/client/src/ranch.css`; `bun run verify && bun run build`; `playwright-cli run-code --filename=.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js`
- **Status:** verified

**Result:** verified
**Checkpoint:** 8260b230
**Evidence:** conductor/tracks/20261128-ranch-overflow-dock/verification/phase-3.md

- [x] **P3.T1: Re-run the full gate and scope audit** — covers: AC-6, NFR-1
  - [x] **P3.T1.1:** Run typecheck, full tests, Biome, determinism, build, and module-size checks.
  - [x] **P3.T1.2:** Confirm the diff contains no sim, save, dependency, or generated-artifact change.
- [x] **P3.T2: Capture the responsive interaction matrix** — covers: AC-3, AC-5, NFR-2
  - [x] **P3.T2.1:** Exercise all panel opening orders at `393×852`, `852×393`, and `1440×900`.
  - [x] **P3.T2.2:** Verify focus/Escape, rotation/default reconciliation, hit-test reachability, no h-scroll, and zero console errors.
  - [x] **P3.T2.3:** Commit viewport stills and record integrated evidence.

## Phase R1: Review Fixes

- **Goal:** Resolve review finding F1 without changing panel behavior.
- **Depends on:** Phase 3
- **Covers:** F1
- **Touches:** apps/client/src/hud/shell.ts, apps/client/src/hud/shell.test.ts, .conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js, conductor/tracks/20261128-ranch-overflow-dock/verification/phase-R1.md, conductor/tracks/20261128-ranch-overflow-dock/verification/phase-3-*.png
- **Verification:** Scoped HUD tests and Biome, full `bun run verify && bun run build`, refreshed browser matrix with desktop toggle-focus retention and phone hidden-content focus recovery.
- **Status:** verified

**Result:** verified
**Checkpoint:** 2e5c6eeb
**Evidence:** conductor/tracks/20261128-ranch-overflow-dock/verification/phase-R1.md

- [x] **R1.T1: Preserve visible toggle focus while recovering hidden panel content** — covers: F1, FR-3, AC-3
  - [x] **R1.T1.1:** Add regression coverage for desktop creature/Actions close and phone programmatic close.
  - [x] **R1.T1.2:** Fix focus recovery to distinguish visible toggles from hidden descendants.
  - [x] **R1.T1.3:** Re-run scoped checks, full gate/build, and browser matrix; record evidence.

## Phase R2: Review Fixes

- **Goal:** Close F2 by exempting only currently visible panel controls from stranded-focus recovery.
- **Depends on:** Phase R1
- **Covers:** F2, FR-3, AC-3
- **Touches:** apps/client/src/hud/shell.ts, apps/client/src/hud/shell.test.ts, .conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js, conductor/tracks/20261128-ranch-overflow-dock/verification/phase-R2.md, conductor/tracks/20261128-ranch-overflow-dock/verification/phase-3-*.png
- **Verification:** Scoped HUD tests and Biome, full `bun run verify && bun run build`, refreshed browser matrix covering visible desktop toggles and hidden phone controls.
- **Status:** verified

**Result:** verified
**Checkpoint:** 010b2e8e
**Evidence:** conductor/tracks/20261128-ranch-overflow-dock/verification/phase-R2.md

- [x] **R2.T1: Gate the visible-control exemption on current layout visibility** — covers: F2, FR-3, AC-3
  - [x] **R2.T1.1:** Add regressions for phone programmatic close and desktop-to-phone reconciliation with the creature toggle focused.
  - [x] **R2.T1.2:** Require layout rects and non-hidden computed visibility before exempting a registered control.
  - [x] **R2.T1.3:** Re-run scoped checks, full gate/build, and browser matrix; record evidence.
