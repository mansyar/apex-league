# Review: Make mobile ranch panels mutually exclusive

- **Track:** `20261128-ranch-overflow-dock`
- **Type:** `bug`
- **Branch:** `fix/20261128-ranch-overflow-dock`
- **Range:** `46e78d86b1680b649b850610bf8f04d3fe4fb77a..fdd60744aa2d1291959a9cb8d268211970a8342e`
- **Date:** `2026-11-29T15:05:00+11:00`
- **Verdict:** `PASS`

## Summary

The mobile ranch panels now share one accordion controller and remain mutually exclusive in phone and short-landscape tiers while desktop panels stay independent. Final review confirms F1 and F2 are closed: visible desktop toggle controls retain focus after close, while a collapse control hidden by phone CSS no longer traps focus. All requirements are covered and no Medium-or-higher finding remains.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `bun run verify` | pass — 4741 pass, 1 skip, 0 fail, 685696 expects across 448 files | `.conductor/evidence/20261128-ranch-overflow-dock/phase-R2-primary-verify.log` |
| coverage | `bun run verify` (configured gate) | pass | `.conductor/evidence/20261128-ranch-overflow-dock/phase-R2-primary-verify.log` |
| lint/format | `bunx biome check` on eight HUD/CSS files | pass — 8 files, no fixes; repo gate checked 1069 files clean | `verification/phase-R2.md` |
| typecheck | `bun run verify` | pass | `.conductor/evidence/20261128-ranch-overflow-dock/phase-R2-primary-verify.log` |
| determinism | `bun run verify` | pass | `.conductor/evidence/20261128-ranch-overflow-dock/phase-R2-primary-verify.log` |
| build | `bun run build` | pass — existing >500 kB advisory only | `.conductor/evidence/20261128-ranch-overflow-dock/phase-R2-primary-verify.log` |
| visual/interaction | `playwright-cli run-code --filename=.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js` | pass — 47/47 snapshots, 38/38 checks, zero pointer failures, console messages, h-scroll states, or offscreen captured interactives | `.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix-results.json` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1, P1.T2, P2.T1, P2.T2 | `panel-accordion.test.ts`, `shell.test.ts`, browser matrix | covered |
| FR-2 | P1.T1, P1.T2, P2.T1, P2.T2 | `panel-accordion.test.ts`, `dock-collapse.test.ts`, `shell.test.ts`, browser matrix | covered |
| FR-3 | P2.T1, P2.T2, R1.T1, R2.T1 | `shell.test.ts`, final browser focus checks, `verification/phase-R2.md` | covered |
| FR-4 | P1.T1, P1.T2, P2.T1, P2.T2 | `panel-accordion.test.ts`, `shell.test.ts`, `overflow.ts`, `dock-collapse.ts` | covered |
| FR-5 | P1.T1, P1.T2, P2.T1, P2.T2 | `panel-accordion.test.ts`, `shell.test.ts`, desktop matrix, `phase-3-desktop-independent.png` | covered |
| NFR-1 | P3.T1 | module-size test, full gate, eight-file code scope audit | covered |
| NFR-2 | P3.T2 | final browser matrix, portrait/short-landscape stills | covered |
| AC-1 | P1.T1, P1.T2, P2.T1, P2.T2, P3.T2 | `panel-accordion.test.ts`, `shell.test.ts`, browser matrix | covered |
| AC-2 | P1.T1, P1.T2, P2.T1, P2.T2, P3.T2 | `panel-accordion.test.ts`, `dock-collapse.test.ts`, browser matrix | covered |
| AC-3 | P2.T1, P2.T2, P3.T2, R1.T1, R2.T1 | `shell.test.ts`, desktop and hidden-control browser focus checks | covered |
| AC-4 | P2.T1, P2.T2, P3.T2 | `panel-accordion.test.ts`, browser matrix | covered |
| AC-5 | P3.T2 | final browser matrix, `verification/phase-3.md` | covered |
| AC-6 | P3.T1 | full gate/build, seven committed stills | covered |

## Findings

### Critical

- <none>

### High

- **F2 — Hidden creature toggle can retain focus at phone width (closed in R2)**
  - **File:** `apps/client/src/hud/shell.ts:222-258,339-355`
  - **Resolution:** The registered-control exemption now requires both layout rects and non-hidden computed visibility after `syncDom`. Phone transitions and desktop-to-phone reconciliation therefore move focus from a hidden creature control into the surviving dock.
  - **Regression proof:** Two RED browser cases passed after the fix; final matrix includes `phone-hidden-creature-toggle-focus-recovered` and `desktop-to-phone-hidden-creature-toggle-focus-recovered`.

### Medium

- **F1 — Desktop closes move focus off the still-visible toggle (closed in R1, preserved by R2)**
  - **File:** `apps/client/src/hud/shell.ts:222-258`
  - **Resolution:** Still-visible registered controls retain focus; hidden descendants still recover focus to a surviving surface.
  - **Regression proof:** `desktop-creature-click-close-keeps-toggle-focus`, `desktop-creature-key-close-keeps-toggle-focus`, and `desktop-actions-close-keeps-head-focus` pass.

### Low

- <none>

## Overrides

- <none>

## Plan compliance

All three baseline phases and six tasks are marked verified with result, checkpoint, and evidence fields. Phase 3 rework repaired the phone stack placement and short-landscape dock pointer ownership with source assertions. Phase R1 fixed desktop toggle focus. Phase R2 made that exemption visibility-aware and added both hidden-control browser regressions. All fix-phase tasks are checked. The final code scope is eight HUD source/test/CSS files; sim, server, save, dependencies, and generated assets are unchanged.

## Out of scope

- <none>

## Debt

- The pre-existing non-fatal Vite advisory for a minified chunk larger than 500 kB remains.
- No Medium-or-higher finding is deferred or waived.

## Doc sync

`complete` — `conductor/tech-stack.md` records the accordion architecture, responsive tiers, transition ordering, CSS hit-layer repairs, and visibility-aware focus recovery. Product guidelines and public behavior documentation already cover the mobile no-occlusion requirement and need no change.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 0 | 0 — F1 opened |
| 2 | BLOCK | 0 | 1 | 0 | 0 | 1 — F1 fixed; F2 introduced |
| 3 | PASS | 0 | 0 | 0 | 0 | 1 — F2 fixed; F1 preserved |
