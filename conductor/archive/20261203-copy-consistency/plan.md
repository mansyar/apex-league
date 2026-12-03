# Copy Consistency Across Training, Moves, Stable, and the Hall of Fame - Implementation Plan

> **Branch:** `fix/20261203-copy-consistency`
> **Base:** `main` @ `<recorded at branch creation>`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Copy audit across the four domains

- **Goal:** A reviewed `copy-audit.md` lists every confirmed conflict in the four
  domains — one row per conflict with surface, current string, corrected string,
  conflict class, and affected files — with no product string changed yet.
- **Depends on:** none
- **Covers:** FR-1, AC-1
- **Touches:** `conductor/tracks/20261203-copy-consistency/copy-audit.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P1.T1: Enumerate training and move-list conflicts** - covers: FR-1
  - [x] **P1.T1.1: Sweep `hud/copy-care.ts`, `hud/copy.ts`, `hud/programs.ts`, `detail/training-tab.ts`, `hud/dock.ts` for one-fact-two-words conflicts**
  - [x] **P1.T1.2: Sweep `spar/loadout-vm.ts`, `spar/copy.ts`, `handbook/moves.ts`, `cup/coach-room.ts` for verb/noun conflicts (equip / field / pick, moves / kit)**
- [x] **P1.T2: Enumerate Stable and Hall of Fame conflicts** - covers: FR-1
  - [x] **P1.T2.1: Sweep `stable.ts`, `stable-rename.ts` and the lineage plate for the bring-forward action and perk-name casing**
  - [x] **P1.T2.2: Sweep `graduation/copy.ts`, `graduation/{hall,nursery,flow}.ts`, `hud/{copy-cup,copy-growth,plates-lineage}.ts` for retire/graduate and Hall of Fame / Hall**
- [x] **P1.T3: Write and present the conflict table** - covers: FR-1
  - [x] **P1.T3.1: Record every row with the five required fields and a conflict class; mark each row's owning phase**
  - [x] **P1.T3.2: Mark every audited-but-clean surface as checked, so silence is distinguishable from a gap**

**Result:** verified
**Checkpoint:** 2d4c1a63
**Evidence:** conductor/tracks/20261203-copy-consistency/verification/phase-1.md

## Phase 2: Training domain

- **Goal:** The unassigned-training state and the sickness/no-gain vocabulary each
  read one way across the dock, the train control, the status line, and the
  Training tab.
- **Depends on:** Phase 1
- **Covers:** FR-2, FR-5, FR-7, AC-2, AC-3, AC-9
- **Touches:** `apps/client/src/hud/copy-care.ts`, `apps/client/src/hud/copy.ts`, `apps/client/src/hud/programs.ts`, `apps/client/src/hud/dock.ts`, `apps/client/src/detail/training-tab.ts`, `apps/client/src/handbook/raising.ts`, `apps/client/src/**/*.test.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P2.T1: One canonical unassigned-state string** - covers: FR-2, AC-2
  - [x] **P2.T1.1: Export the label and hint from `hud/copy-care.ts`; make the dock head, train control, and Training tab import them**
  - [x] **P2.T1.2: Update the affected assertions to the canonical wording**
- [x] **P2.T2: One sickness and no-gain vocabulary** - covers: FR-2, AC-3
  - [x] **P2.T2.1: Choose one word for the condition and one grammar for "no gain", and export both from `hud/copy-care.ts`**
  - [x] **P2.T2.2: Rewire `previewNote`, `NO_GAIN_TONIGHT`, `trainingStatus`, and `REJECTION_COPY` to the shared terms; keep each line within the tone rules**
- [x] **P2.T3: Ground the command-phase copies in the shared constant** - covers: FR-5, AC-9
  - [x] **P2.T3.1: Route every `copy.ts`/`training-tab.ts` read through the exported term rather than a literal**

**Result:** verified
**Checkpoint:** 47214362
**Evidence:** conductor/tracks/20261203-copy-consistency/verification/phase-2.md

## Phase 3: Move-list domain

- **Goal:** Choosing four of six moves uses one verb and one noun across the
  Handbook, the cup coach room, the spar setup, and the illegal-kit error.
- **Depends on:** Phase 2
- **Covers:** FR-2, FR-5, FR-6, AC-4, AC-9, AC-10
- **Touches:** `apps/client/src/spar/loadout-vm.ts`, `apps/client/src/spar/copy.ts`, `apps/client/src/spar.ts`, `apps/client/src/handbook/moves.ts`, `apps/client/src/cup/coach-room.ts`, `apps/client/src/detail/kit-rows.ts`, `apps/client/src/**/*.test.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P3.T1: Pin the verb and noun** - covers: FR-2, AC-4
  - [x] **P3.T1.1: Export the choice verb, the noun, and the four-of-six phrasing from `spar/loadout-vm.ts`**
  - [x] **P3.T1.2: Rewire the Handbook rule line, the coach-room kit heading, and the spar setup prompt to them**
- [x] **P3.T2: Make refusals speak the surface's language** - covers: FR-6, AC-10
  - [x] **P3.T2.1: Rewrite `kitHintMessage`'s fallback and the progress line to the shared noun**
  - [x] **P3.T2.2: Keep the error meaningful for a real failure, not just renamed**
- [x] **P3.T3: Regression-lock the domain** - covers: FR-5, AC-9
  - [x] **P3.T3.1: Add the import-identity assertions for each rewritten surface**

**Result:** verified
**Checkpoint:** f761f43e
**Evidence:** conductor/tracks/20261203-copy-consistency/verification/phase-3.md

## Phase 4: Stable domain

- **Goal:** The Stable's intro and its row action name the same action with the
  same verb, and perk-name casing is consistent.
- **Depends on:** Phase 3
- **Covers:** FR-2, FR-5, AC-5, AC-9
- **Touches:** `apps/client/src/stable.ts`, `apps/client/src/stable-rename.ts`, `apps/client/src/graduation/copy.ts`, `apps/client/src/**/*.test.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P4.T1: One bring-forward verb** - covers: FR-2, AC-5
  - [x] **P4.T1.1: Export the action label and the intro sentence from `stable.ts` so they cannot disagree**
  - [x] **P4.T1.2: Keep the per-pet `aria-label` complete while the visible label shortens or stays**
- [x] **P4.T2: Perk-name casing** - covers: FR-2, AC-5
  - [x] **P4.T2.1: Align "Champion Stable" between the Handbook and the graduation perk labels**

**Result:** verified
**Checkpoint:** 738c0ccf
**Evidence:** conductor/tracks/20261203-copy-consistency/verification/phase-4.md

## Phase 5: Hall of Fame domain

- **Goal:** The retirement event is named "Retire" on every player-facing surface,
  and the term "Hall of Fame" is never abbreviated.
- **Depends on:** Phase 4
- **Covers:** FR-2, FR-3, FR-4, AC-6, AC-7, AC-8
- **Touches:** `apps/client/src/graduation/copy.ts`, `apps/client/src/graduation/flow.ts`, `apps/client/src/graduation/hall.ts`, `apps/client/src/graduation/nursery.ts`, `apps/client/src/hud/copy-cup.ts`, `apps/client/src/hud/copy-growth.ts`, `apps/client/src/hud/dock.ts`, `apps/client/src/handbook/raising.ts`, `apps/client/src/**/*.test.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P5.T1: Retire everywhere** - covers: FR-3, AC-6, AC-7
  - [x] **P5.T1.1: Export the retirement verb and the confirm sentence from `graduation/copy.ts`**
  - [x] **P5.T1.2: Rewire the confirm button, dock action, cup hint, growth callout, and Hall empty state**
  - [x] **P5.T1.3: Prove no player-facing "Graduate" remains in the four domains while internal identifiers are untouched**
- [x] **P5.T2: Hall of Fame is never abbreviated** - covers: FR-4, AC-8
  - [x] **P5.T2.1: Fix the Nursery prompt and export the full term for reuse**
  - [x] **P5.T2.2: Sweep the four domains for any other abbreviation and record the result**

**Result:** verified
**Checkpoint:** 3b21fa40
**Evidence:** conductor/tracks/20261203-copy-consistency/verification/phase-5.md

## Phase 6: Enforcement, evidence, and the visual matrix

- **Goal:** The shared-constant contract is test-enforced and the four domains are
  recorded at desktop and phone widths with no overflow or new console errors.
- **Depends on:** Phase 5
- **Covers:** FR-5, NFR-1, NFR-4, NFR-5, AC-9, AC-11, AC-12
- **Touches:** `apps/client/src/**/*.test.ts`, `conductor/tracks/20261203-copy-consistency/verification/`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P6.T1: Prove the contract, not just the strings** - covers: FR-5, AC-9
  - [x] **P6.T1.1: Add a test that fails when a surface re-types a shared term instead of importing it**
  - [x] **P6.T1.2: Falsify each guard once (change a literal back) and record the failure**
- [x] **P6.T2: Record the browser matrix** - covers: NFR-1, NFR-4, NFR-5, AC-11
  - [x] **P6.T2.1: Capture the ranch dock, Training tab, spar setup, Stable modal, graduation confirm, and Nursery at 390 / 768 / 1280**
  - [x] **P6.T2.2: Check console errors and horizontal overflow on each; confirm the graduation confirm path is exercised in a real run, not by reading source**
- [x] **P6.T3: Confirm the diff is wording-only** - covers: NFR-1, NFR-2, NFR-3, AC-12
  - [x] **P6.T3.1: Prove no `packages/**`, save-schema, dependency, lockfile, generated-artifact, or CSS change**
  - [x] **P6.T3.2: Confirm no assertion was deleted or loosened**
**Result:** verified
**Checkpoint:** 4589dfbd
**Evidence:** conductor/tracks/20261203-copy-consistency/verification/phase-6.md

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1-F5: make the train control's accessible name track its state, give the three re-typed shared terms a single guarded definition, close the Hall regex hole, prove the spar call site, and correct the phase-6 evidence prose.
- **Depends on:** Phase 6
- **Covers:** F1, F2, F3, F4, F5
- **Touches:** `apps/client/src/hud/dock.ts`, `apps/client/src/hud/update.ts`, `apps/client/src/hud/dock.test.ts`, `apps/client/src/hud/copy-care.ts`, `apps/client/src/hud/copy.test.ts`, `apps/client/src/handbook/raising.ts`, `apps/client/src/hud/plates-lineage.ts`, `apps/client/src/graduation/copy-contract.test.ts`, `apps/client/src/spar/loadout-vm.test.ts`, `conductor/tracks/20261203-copy-consistency/verification/`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **R1.T1: Make the train control's accessible name track its state** - covers: F1
  - [x] **R1.T1.1: Move the label write into `hud/update.ts` and drop the build-time static attribute**
  - [x] **R1.T1.2: Pin the assigned and unassigned accessible names in `hud/dock.test.ts`**
- [x] **R1.T2: Import the Hall term at the lineage plate** - covers: F2
  - [x] **R1.T2.1: Use `HALL_OF_FAME` in `hud/plates-lineage.ts` and add the file to the contract surface list**
- [x] **R1.T3: Export the condition word and guard the Handbook** - covers: F3
  - [x] **R1.T3.1: Export `CONDITION_UNWELL` from `hud/copy-care.ts` and compose the three strings from it**
  - [x] **R1.T3.2: Import it at `handbook/raising.ts` and add the Handbook to the training seam guard**
- [x] **R1.T4: Close the Hall regex hole** - covers: F4
  - [x] **R1.T4.1: Make the retired-word pattern cover every inflection case-insensitively**
  - [x] **R1.T4.2: Falsify it with a lower-case `graduate` and record the failure**
- [x] **R1.T5: Prove the spar call site and fix the evidence prose** - covers: F5
  - [x] **R1.T5.1: Assert `kitHintMessage(` is called and the current literal is absent**
  - [x] **R1.T5.2: Correct the phase-6 evidence header that still describes P6.T2 as outstanding**
**Result:** verified
**Checkpoint:** 642e653f
**Evidence:** conductor/tracks/20261203-copy-consistency/verification/phase-R1.md

## Phase R2: Review Fixes (guards)

- **Goal:** Close the three remaining guard findings: the Hall term's re-typing guard, the over-broad technical-literal filter, and the rendered accessible-name assertion.
- **Depends on:** Phase R1
- **Covers:** F6, F7, F8
- **Touches:** `apps/client/src/graduation/copy-contract.test.ts`, `apps/client/src/hud/dock.test.ts`, `apps/client/src/hud/update.ts`, `apps/client/src/hud/dock.ts`, `conductor/tracks/20261203-copy-consistency/verification/`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **R2.T1: Guard the full Hall term against re-typing** - covers: F6
  - [x] **R2.T1.1: Add the raw-literal sweep and falsify it**
- [x] **R2.T2: Stop the filter weakening the verb sweep** - covers: F7
  - [x] **R2.T2.1: Use unfiltered literals for the surface sweeps and scan standalone forms**
  - [x] **R2.T2.2: Falsify with a standalone lower-case `retired` and revert**
- [x] **R2.T3: Assert the rendered accessible name** - covers: F8
  - [x] **R2.T3.1: Drive the paint path and assert the name contains the visible label in both states**
**Result:** verified
**Checkpoint:** e2842a97
**Evidence:** conductor/tracks/20261203-copy-consistency/verification/phase-R2.md
