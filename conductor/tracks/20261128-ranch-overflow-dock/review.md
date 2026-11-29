# Review: Make mobile ranch panels mutually exclusive

- **Track:** `20261128-ranch-overflow-dock`
- **Type:** `bug`
- **Branch:** `fix/20261128-ranch-overflow-dock`
- **Range:** `46e78d86b1680b649b850610bf8f04d3fe4fb77a..c7863e1321fb54e06e42a96b32ac4cf9908395fe`
- **Date:** `2026-11-29T14:46:00+11:00`
- **Verdict:** `BLOCK`

## Summary

The accordion, viewport/session reconciliation, ARIA synchronization, and CSS hit-layer repairs are implemented and verified. Round 2 confirms F1 is fixed, but the control-identity exemption introduces F2: a creature collapse control that becomes CSS-hidden at phone width can retain focus inside the hidden plate. Strict review requires fix round 2.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `bun run verify` | pass — 4740 pass, 1 skip, 0 fail, 685693 expects | `.conductor/evidence/20261128-ranch-overflow-dock/phase-R1-primary-verify.log` |
| coverage | `bun run verify` (configured gate) | pass | `.conductor/evidence/20261128-ranch-overflow-dock/phase-R1-primary-verify.log` |
| lint/format | `bunx biome check` on eight HUD/CSS files | pass — 8 files, no fixes | `verification/phase-R1.md` |
| typecheck | `bun run verify` | pass | `.conductor/evidence/20261128-ranch-overflow-dock/phase-R1-primary-verify.log` |
| determinism | `bun run verify` | pass | `.conductor/evidence/20261128-ranch-overflow-dock/phase-R1-primary-verify.log` |
| build | `bun run build` | pass — existing >500 kB advisory only | `.conductor/evidence/20261128-ranch-overflow-dock/phase-R1-primary-verify.log` |
| visual/interaction | `playwright-cli run-code --filename=.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js` | pass — 47/47 snapshots, 36/36 checks, zero pointer failures, console messages, h-scroll states, or offscreen captured interactives; F2 case not yet covered | `.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix-results.json` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1, P1.T2, P2.T1 | `panel-accordion.test.ts`, `shell.test.ts`, browser matrix | covered |
| FR-2 | P1.T1, P1.T2, P2.T1 | `panel-accordion.test.ts`, `shell.test.ts`, browser matrix | covered |
| FR-3 | P2.T1, P2.T2, P3.T2, R1.T1 | `shell.test.ts`, browser matrix | partial — F2 |
| FR-4 | P1.T2, P2.T1, P2.T2 | `panel-accordion.test.ts`, `shell.test.ts` | covered |
| FR-5 | P1.T1, P1.T2, P2.T1, P2.T2 | `panel-accordion.test.ts`, `shell.test.ts`, `dock-collapse.test.ts`, browser matrix | covered |
| NFR-1 | P3.T1 | module-size test, full gate, code scope audit | covered |
| NFR-2 | P3.T2 | browser matrix, `verification/phase-3.md` | covered |
| AC-1 | P1.T1, P1.T2, P2.T1, P3.T2 | `panel-accordion.test.ts`, browser matrix | covered |
| AC-2 | P1.T1, P1.T2, P2.T1, P2.T2, P3.T2 | `panel-accordion.test.ts`, `dock-collapse.test.ts`, browser matrix | covered |
| AC-3 | P2.T1, P2.T2, P3.T2, R1.T1 | `shell.test.ts`, browser matrix | partial — F2 |
| AC-4 | P2.T1, P2.T2, P3.T2 | `panel-accordion.test.ts`, browser matrix | covered |
| AC-5 | P3.T2 | browser matrix, `verification/phase-3.md` | covered |
| AC-6 | P3.T1 | full gate/build, seven committed stills | covered |

## Findings

### Critical

- <none>

### High

- **F2 — Hidden creature toggle can retain focus at phone width**
  - **File:** `apps/client/src/hud/shell.ts:235-243`
  - **What:** The `active !== surface.control` exemption does not check current visibility. At `393×852`, CSS can hide the entire creature plate while its collapse toggle remains focused.
  - **Why:** Programmatically opening Actions from an open creature panel, or desktop-to-phone reconciliation with the toggle focused, leaves `document.activeElement` inside a `display:none` subtree. This violates FR-3/AC-3 and is introduced by the F1 patch.
  - **Fix:** Exempt the registered control only when it has layout rects and is not CSS-hidden after reconciliation; hidden controls remain eligible for survivor focus recovery.
  - **Requirement:** FR-3, AC-3
  - **Test gap:** Focus `.collapse-toggle` at `393×852`, programmatically open Actions, assert focus leaves `.creature-plate` and lands in the dock; cover desktop-to-phone reconciliation with the creature toggle focused.

### Medium

- **F1 — Desktop closes move focus off the still-visible toggle (fixed in R1)**
  - **File:** `apps/client/src/hud/shell.ts:235-240`
  - **What:** `keepFocusVisible` treats every focused descendant of a closed panel as stranded. Closing creature or Actions on desktop therefore focuses a different surviving panel even though the original collapse control remains visible.
  - **Why:** Keyboard users lose focus on the toggle they just activated, so activating it again no longer reopens the same panel. This regresses the existing focus behavior required by FR-3 and AC-3.
  - **Fix:** Recover focus only when the active element is actually hidden, or exempt the visible `collapseButton`/`dockHead`. Retain the surviving-panel fallback for hidden content and phone layouts where CSS removes the inactive plate.
  - **Requirement:** FR-3, AC-3
  - **Test gap:** Assert keyboard-closing creature and Actions at `1440×900` retains focus on `.collapse-toggle`/`.dock-head`; assert programmatic creature-to-More/Actions close at `393×852` moves focus outside the hidden creature plate.

### Low

- <none>

## Overrides

- <none>

## Plan compliance

All three baseline phases and six tasks are marked verified with result, checkpoint, and evidence fields. Phase 3 rework 1 repaired the two diagnosed CSS declarations with two source assertions. Phase R1 fixed desktop toggle focus and is marked verified, but its identity-only exemption is incomplete because F2 remains. Review fix Phase R2 is required before another review round.

## Out of scope

- <none>

## Debt

- <none; strict review requires F2 to be fixed and does not permit deferral>

## Doc sync

`updated` — pre-review tech-stack documentation records the accordion architecture. Post-review sync will be recorded after the fix round.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 0 | 0 |
| 2 | BLOCK | 0 | 1 | 0 | 0 | 0 — F1 fixed; F2 introduced |
