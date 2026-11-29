# Review: Make mobile ranch panels mutually exclusive

- **Track:** `20261128-ranch-overflow-dock`
- **Type:** `bug`
- **Branch:** `fix/20261128-ranch-overflow-dock`
- **Range:** `46e78d86b1680b649b850610bf8f04d3fe4fb77a..79c4391fa4ced1349ffb07243111be986e42cd2d`
- **Date:** `2026-11-29T14:17:54.0628646+11:00`
- **Verdict:** `PASS WITH FINDINGS`

## Summary

The accordion, viewport/session reconciliation, ARIA synchronization, and CSS hit-layer repairs are implemented and verified. One introduced Medium finding remains: desktop panel closes move keyboard focus away from the still-visible toggle. Review fix round 1 is required under strict review.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `bun run verify` | pass — 4739 pass, 1 skip, 0 fail, 685690 expects | `.conductor/evidence/20261128-ranch-overflow-dock/review-verify.log` |
| coverage | `bun run verify` (configured gate) | pass | `.conductor/evidence/20261128-ranch-overflow-dock/review-verify.log` |
| lint/format | `bunx biome check` on eight HUD/CSS files | pass | `verification/phase-3.md` |
| typecheck | `bun run verify` | pass | `.conductor/evidence/20261128-ranch-overflow-dock/review-verify.log` |
| determinism | `bun run verify` | pass | `.conductor/evidence/20261128-ranch-overflow-dock/review-verify.log` |
| build | `bun run build` | pass — existing >500 kB advisory only | `.conductor/evidence/20261128-ranch-overflow-dock/review-verify.log` |
| visual/interaction | `playwright-cli run-code --filename=.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js` | pass — 47/47 snapshots, 32/32 checks, zero real-click fallbacks, console messages, h-scroll states, or offscreen captured interactives | `.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix-results.json` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1, P1.T2, P2.T1 | `panel-accordion.test.ts`, `shell.test.ts`, browser matrix | covered |
| FR-2 | P1.T1, P1.T2, P2.T1 | `panel-accordion.test.ts`, `shell.test.ts`, browser matrix | covered |
| FR-3 | P2.T1, P2.T2, P3.T2 | `shell.test.ts`, browser matrix | partial |
| FR-4 | P1.T2, P2.T1, P2.T2 | `panel-accordion.test.ts`, `shell.test.ts` | covered |
| FR-5 | P1.T1, P1.T2, P2.T1, P2.T2 | `panel-accordion.test.ts`, `shell.test.ts`, `dock-collapse.test.ts`, browser matrix | covered |
| NFR-1 | P3.T1 | module-size test, full gate, code scope audit | covered |
| NFR-2 | P3.T2 | browser matrix, `verification/phase-3.md` | covered |
| AC-1 | P1.T1, P1.T2, P2.T1, P3.T2 | `panel-accordion.test.ts`, browser matrix | covered |
| AC-2 | P1.T1, P1.T2, P2.T1, P2.T2, P3.T2 | `panel-accordion.test.ts`, `dock-collapse.test.ts`, browser matrix | covered |
| AC-3 | P2.T1, P2.T2, P3.T2 | `shell.test.ts`, browser matrix | partial |
| AC-4 | P2.T1, P2.T2, P3.T2 | `panel-accordion.test.ts`, browser matrix | covered |
| AC-5 | P3.T2 | browser matrix, `verification/phase-3.md` | covered |
| AC-6 | P3.T1 | full gate/build, seven committed stills | covered |

## Findings

### Critical

- <none>

### High

- <none>

### Medium

- **F1 — Desktop closes move focus off the still-visible toggle**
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

All three baseline phases and six tasks are marked verified with result, checkpoint, and evidence fields. Phase 3 rework 1 is recorded and its source repair is limited to the two diagnosed CSS declarations plus two source assertions. The final diff stays within the approved phase touches. Review fix Phase R1 will be appended before implementation.

## Out of scope

- <none>

## Debt

- <none; strict review requires F1 to be fixed>

## Doc sync

`updated` — pre-review tech-stack documentation records the accordion architecture. Post-review sync will be recorded after the fix round.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 0 | 0 |
