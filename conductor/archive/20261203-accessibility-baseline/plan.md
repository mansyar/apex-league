# Accessibility Baseline — Implementation Plan

> **Branch:** `refactor/20261203-accessibility-baseline`
> **Base:** `main` @ `34b72649`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Measure

- **Goal:** An approved audit of every rendered text pair, every dialog root, and every long surface — no fix code.
- **Depends on:** none
- **Covers:** FR-1, AC-1, AC-3
- **Touches:** `scripts/ui-regression/**`, `conductor/tracks/20261203-accessibility-baseline/a11y-audit.md`, `conductor/tracks/20261203-accessibility-baseline/verification/phase-1.md`
- **Verification:** `bun test scripts/ui-regression --timeout 120000 && bun run test:ui`
- **Status:** verified

- [x] **P1.T1: Pure contrast math** — covers: FR-1
  - [x] **P1.T1.1:** Parse `rgb()`/`rgba()`/hex, composite alpha over a background, and compute WCAG relative luminance and ratio.
  - [x] **P1.T1.2:** Encode the AA thresholds (4.5 body, 3.0 large/UI) and the large-text rule (≥24px, or ≥18.66px and bold).
  - [x] **P1.T1.3:** Unit-test known pairs, including a translucent foreground and a translucent panel over a scene colour.
- [x] **P1.T2: Rendered collector** — covers: FR-1
  - [x] **P1.T2.1:** Walk every visible text node in the live page, read its computed colour, size, weight and effective background chain.
  - [x] **P1.T2.2:** Classify state (default/hover/focus/selected/disabled) and record viewport and scenario.
  - [x] **P1.T2.3:** Emit JSON with no screenshots and no pass/fail judgement — measurement only.
- [x] **P1.T3: Dialog inventory** — covers: FR-1
  - [x] **P1.T3.1:** Enumerate every `role="dialog"`/`aria-modal` root and its owning module.
  - [x] **P1.T3.2:** Record accessible name, description, focus target, trap owner, Escape policy, return-focus and background isolation per root; mark unproven.
- [x] **P1.T4: Long-surface inventory** — covers: FR-1
  - [x] **P1.T4.1:** List every surface longer than one viewport (handbook panels, Hall, Stable, move list, breeding pickers).
  - [x] **P1.T4.2:** Record heading structure, focus order, scroll behaviour on tab/section change, and any skip/link path.
- [x] **P1.T5: Audit artifact** — covers: FR-1, AC-1
  - [x] **P1.T5.1:** Write `a11y-audit.md` as three tables (text pairs, dialogs, long surfaces) with exemptions named by WCAG reason.
  - [x] **P1.T5.2:** Present the tables for owner approval; the phase is not verified until the audit is approved.

**Result:** verified
**Checkpoint:** abfb7593
**Evidence:** conductor/tracks/20261203-accessibility-baseline/verification/phase-1.md

## Phase 2: Contrast

- **Goal:** Every approved non-exempt failure is fixed without flattening the hierarchy.
- **Depends on:** Phase 1
- **Covers:** FR-2, FR-3, AC-2, AC-4
- **Touches:** `apps/client/src/**/*.css`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P2.T1: Token corrections** — covers: FR-2
  - [x] **P2.T1.1:** Fix every shared token that fails on its own surface.
  - [x] **P2.T1.2:** Replace opacity-based de-emphasis on non-disabled text with an explicit secondary-text colour.
- [x] **P2.T2: Local declarations** — covers: FR-2
  - [x] **P2.T2.1:** Fix each audited per-surface declaration (handbook stats, gift labels, and the rest of the approved rows).
  - [x] **P2.T2.2:** Leave disabled/inactive styling exempt, but prove the state still reads as disabled.
- [x] **P2.T3: Hierarchy proof** — covers: FR-3, AC-4
  - [x] **P2.T3.1:** Assert secondary text is ≤ primary in measured contrast and type size on each affected surface.
  - [x] **P2.T3.2:** Confirm no primary value changed unless it independently failed.
- [x] **P2.T4: Re-measure** — covers: AC-2
  - [x] **P2.T4.1:** Re-run the collector and attach before/after ratios to every fixed row.
  - [x] **P2.T4.2:** Confirm no row moved from pass to fail.

**Result:** verified
**Checkpoint:** c2c67053
**Evidence:** conductor/tracks/20261203-accessibility-baseline/verification/phase-2.md

## Phase 3: Dialog contract

- **Goal:** Every dialog root meets the shared contract, proven per root.
- **Depends on:** Phase 1
- **Covers:** FR-4, AC-5
- **Touches:** `apps/client/src/ui/modal.ts`, `apps/client/src/spar/panel.ts`, `apps/client/src/spar.ts`, `apps/client/src/hud/settings.ts`, `apps/client/src/settings-modal.ts`, `apps/client/src/handbook.ts`, `apps/client/src/stable.ts`, `apps/client/src/creature-detail.ts`, `apps/client/src/gift.ts`, `apps/client/src/recovery.ts`, `apps/client/src/save-transfer.ts`, `apps/client/src/board/panel.ts`, `apps/client/src/cloud/panel.ts`, `apps/client/src/graduation/*.ts`, `apps/client/src/cup/entry.ts`, `apps/client/src/cup.ts`, `apps/client/src/cup/screens/giveup.ts`, `apps/client/src/live/panel.ts`, `apps/client/src/**/*.test.ts`
- **Verification:** `bun test apps/client/src/ui apps/client/src/hud --timeout 120000 && bun run verify && bun run build`
- **Status:** verified

- [x] **P3.T1: Name and describe** — covers: FR-4
  - [x] **P3.T1.1:** Give the reset-confirm dialog an accessible name; add a description where the title alone is ambiguous.
  - [x] **P3.T1.2:** Prefer `aria-labelledby` from the visible title over a duplicated literal where a title exists.
- [x] **P3.T2: Bring outliers onto the helper** — covers: FR-4
  - [x] **P3.T2.1:** For each panel that declares dialog semantics but does not use `openModal`, either move it onto the helper or prove its own trap/restore/isolation.
  - [x] **P3.T2.2:** Keep `ui/modal` the single owner; no per-dialog trap implementations.
- [x] **P3.T3: Contract tests** — covers: AC-5
  - [x] **P3.T3.1:** Assert open-focus, Tab cycle, Escape policy, return-focus and background restore for every root, including nested and blocking cases.
  - [x] **P3.T3.2:** Falsify by removing one name and one restore call; record both failures, then revert.

**Result:** verified
**Checkpoint:** 2c34e07e
**Evidence:** conductor/tracks/20261203-accessibility-baseline/verification/phase-3.md

## Phase 4: Long-form navigation

- **Goal:** Every approved long-surface finding is fixed and keyboard-verified.
- **Depends on:** Phase 1
- **Covers:** FR-5, AC-6
- **Touches:** `apps/client/src/handbook.ts`, `apps/client/src/ui/tabs.ts`, `apps/client/src/ranch.css`, `apps/client/src/**/*.test.ts`
- **Verification:** `bun test apps/client/src/handbook.test.ts apps/client/src/ui --timeout 120000 && bun run verify && bun run build`
- **Status:** verified

- [x] **P4.T1: Tab-panel behaviour** — covers: FR-5
  - [x] **P4.T1.1:** Make focus position on tab change explicit (panel or tab, consistently) and predictable by keyboard.
  - [x] **P4.T1.2:** Reset or preserve panel scroll deliberately instead of inheriting the previous tab's offset.
- [x] **P4.T2: Structure findings** — covers: FR-5
  - [x] **P4.T2.1:** Fix only the heading, landmark or skip-link gaps the audit records.
  - [x] **P4.T2.2:** Fix only the long-list focus findings the audit records.
- [x] **P4.T3: Keyboard-only proof** — covers: AC-6
  - [x] **P4.T3.1:** Walk every approved surface with Tab/Shift+Tab/arrows only and record the path.
  - [x] **P4.T3.2:** Record any split-out finding with owner approval and its own roadmap ID.

**Result:** verified
**Checkpoint:** b777affd
**Evidence:** conductor/tracks/20261203-accessibility-baseline/verification/phase-4.md

## Phase 5: Guard

- **Goal:** A seeded contrast or dialog regression fails CI; the clean tree passes.
- **Depends on:** Phases 2, 3, 4
- **Covers:** FR-6, AC-7
- **Touches:** `scripts/ui-regression/probe.js`, `scripts/ui-regression/report.ts`, `scripts/ui-regression/run.ts`, `scripts/ui-regression/*.test.ts`, `scripts/ui-regression/README.md`
- **Verification:** `bun test scripts/ui-regression --timeout 120000 && bun run test:ui:smoke`
- **Status:** verified

- [x] **P5.T1: Contrast assertion** — covers: FR-6
  - [x] **P5.T1.1:** Fail the cell when any non-exempt pair drops below its AA threshold, naming the element and ratio.
  - [x] **P5.T1.2:** Report exemptions explicitly so a disabled state cannot hide a real failure.
- [x] **P5.T2: Dialog assertion** — covers: FR-6
  - [x] **P5.T2.1:** In the `modal-focus` scenario, assert the name, trap, Escape and restore contract on the opened dialog.
- [x] **P5.T3: Falsification** — covers: AC-7
  - [x] **P5.T3.1:** Lower one token below AA, run the probe, and record the exact failure.
  - [x] **P5.T3.2:** Revert the token and show the same probe passing.
- [x] **P5.T4: Documentation** — covers: FR-6
  - [x] **P5.T4.1:** Document the assertion, the exemption rule and the falsification in the harness README.

**Result:** verified
**Checkpoint:** 979381e3
**Evidence:** conductor/tracks/20261203-accessibility-baseline/verification/phase-5.md

## Phase 6: Visual proof and integration

- **Goal:** Three-viewport evidence, a clean diff audit, and the full gate.
- **Depends on:** Phases 2, 3, 4, 5
- **Covers:** FR-7, AC-8, AC-9, AC-10
- **Touches:** `conductor/tracks/20261203-accessibility-baseline/verification/phase-6.md`
- **Verification:** `bun run verify && bun run build && bun run test:ui`
- **Status:** verified

- [x] **P6.T1: Visual matrix** — covers: FR-7, AC-8
  - [x] **P6.T1.1:** Capture the affected surfaces at 1440×900, 393×852 and 852×393; check overflow and console.
  - [x] **P6.T1.2:** Confirm the corrected secondary text is still visibly secondary in the captures.
- [x] **P6.T2: Diff audit** — covers: AC-9
  - [x] **P6.T2.1:** Prove no sim/save/battle/copy, dependency or lockfile change is in range.
- [x] **P6.T3: Integrated evidence** — covers: AC-10
  - [x] **P6.T3.1:** Record the full gate, the full 15-cell matrix and the falsification results in `verification/integrated.md`.

**Result:** verified
**Checkpoint:** 555d3545
**Evidence:** conductor/tracks/20261203-accessibility-baseline/verification/phase-6.md

## Phase R1: Review Fixes

- **Goal:** Resolve F1-F5: make the state collector real, sample dialogs while open, composite kit-plate backgrounds, fail on probe errors, and correct the isolation comment.
- **Depends on:** Phase 6
- **Covers:** F1, F2, F3, F4, F5
- **Touches:** `scripts/ui-regression/**`, `apps/client/src/ui/modal.ts`, `apps/client/src/**/*.css`, `conductor/tracks/20261203-accessibility-baseline/a11y-audit.md`, `conductor/tracks/20261203-accessibility-baseline/verification/phase-R1.md`
- **Verification:** `bun test scripts/ui-regression --timeout 120000 && bun run verify && bun run build`
- **Status:** verified

- [x] **R1.T1: Fix the state collector (F1)** — covers: F1
  - [x] **R1.T1.1:** Handle `selectorText`/`style` before recursing; recurse only for grouping rules or a non-empty `cssRules`.
  - [x] **R1.T1.2:** Prove hover/focus rows appear on the live page and that an unresolvable `:not()` rule lands in `skippedRules`.
- [x] **R1.T2: Sample dialogs while open (F2)** — covers: F2
  - [x] **R1.T2.1:** Accumulate a11y samples per cell instead of overwriting at the end.
  - [x] **R1.T2.2:** Sample Spar, Stable, gift, cup entry and Hall at their existing open points; add Settings, reset and Handbook to `modal-focus`.
  - [x] **R1.T2.3:** Record the roots still unreachable (champion/network) with their reason in the audit.
- [x] **R1.T3: Composite plate backgrounds (F3)** — covers: F3
  - [x] **R1.T3.1:** Read flat `linear-gradient` colour stops and `color-mix`; keep the worst scene candidate.
  - [x] **R1.T3.2:** Re-measure and fix any non-exempt pair the corrected background exposes.
- [x] **R1.T4: Fail on a probe error (F4)** — covers: F4
  - [x] **R1.T4.1:** Return an error sentinel from `readA11y` and fail the cell while still writing the empty list.
  - [x] **R1.T4.2:** Test the sentinel path.
- [x] **R1.T5: Correct the isolation comment (F5)** — covers: F5
  - [x] **R1.T5.1:** Say the sibling list is captured once at open.
- [x] **R1.T6: Re-measure and update evidence** — covers: F1, F2, F3
  - [x] **R1.T6.1:** Re-run the audit (matrix + manual) and update `a11y-audit.md` with the honest rendered-root table.
  - [x] **R1.T6.2:** Record the new pair counts, state rows and any new failures in `verification/phase-R1.md`.

**Result:** verified
**Checkpoint:** dafceef4
**Evidence:** conductor/tracks/20261203-accessibility-baseline/verification/phase-R1.md

## Phase R2: Review Fixes (round 2)

- **Goal:** Resolve F6-F8: sample the reachable Partner details dialog, make hover rows apply only to text the rule recolours, and correct the audit's skipped-rules/count wording.
- **Depends on:** Phase R1
- **Covers:** F6, F7, F8
- **Touches:** `scripts/ui-regression/**`, `conductor/tracks/20261203-accessibility-baseline/a11y-audit.md`, `conductor/tracks/20261203-accessibility-baseline/verification/phase-R2.md`
- **Verification:** `bun test scripts/ui-regression --timeout 120000 && bun run verify && bun run build`
- **Status:** verified

- [x] **R2.T1: Sample Partner details (F6)** — covers: F6
  - [x] **R2.T1.1:** Add an `open-detail` action that clicks `button.creature-head`, sample it in `modal-focus`, and assert `.detail-*` rows land in the audit.
  - [x] **R2.T1.2:** Correct the audit to eight sampled roots, eight unreachable roots plus the unsampled cup bracket.
- [x] **R2.T2: Scope hover rows to recoloured text (F7)** — covers: F7
  - [x] **R2.T2.1:** Emit a state row only for the element's own text, not descendant text with its own colour.
- [x] **R2.T3: Correct the skipped-rules wording and encoding (F8)** — covers: F8
  - [x] **R2.T3.1:** Say five rules, each listed in both evidence files; re-encode the manual JSON as UTF-8.

**Result:** verified
**Checkpoint:** 98cae789
**Evidence:** conductor/tracks/20261203-accessibility-baseline/verification/phase-R2.md

## Phase R3: Review Fixes (round 3, owner-authorized)

- **Goal:** Resolve F9-F11: sample every Partner-details tab, name the inherited-hover skip, and fix the manual capture encoding at the source.
- **Depends on:** Phase R2
- **Covers:** F9, F10, F11
- **Touches:** `scripts/ui-regression/**`, `conductor/tracks/20261203-accessibility-baseline/a11y-manual.json`, `conductor/tracks/20261203-accessibility-baseline/a11y-audit.md`, `conductor/tracks/20261203-accessibility-baseline/verification/phase-R3.md`
- **Verification:** `bun test scripts/ui-regression --timeout 120000 && bun run verify && bun run build`
- **Status:** verified

- [x] **R3.T1: Sample all Partner-details tabs (F9)** — covers: F9
  - [x] **R3.T1.1:** Click `#detail-tab-1..3` and sample after each; record the `.detail-kit*` / growth / training rows.
  - [x] **R3.T1.2:** Replace the phase-R2 class claim with the classes actually present.
- [x] **R3.T2: Name the inherited-hover skip (F10)** — covers: F10
  - [x] **R3.T2.1:** When a state rule's element has no own text, record `hover colour inherited by descendants` instead of dropping it.
- [x] **R3.T3: Fix the manual capture encoding (F11)** — covers: F11
  - [x] **R3.T3.1:** Capture with UTF-8 console/output encoding and regenerate `a11y-manual.json`; prove zero mojibake.

**Result:** verified
**Checkpoint:** c78dc6da
**Evidence:** conductor/tracks/20261203-accessibility-baseline/verification/phase-R3.md
