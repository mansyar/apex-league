# Phase 1 Verification — Harden the UI Regression Callout Dismissal

- **Track:** `20261221-ui-harness-structure`
- **Phase:** 1 — Harden the UI Regression Callout Dismissal
- **Date:** 2026-12-21
- **Branch:** `chore/20261221-ui-harness-structure`
- **Base commit:** `d190fb2820109029286e2757b10a67c546ca4c9d`
- **Head commit:** `2719091e5c09c3a10b0617c1819adadd03f561a1`
- **Result:** verified

## Commands

The phase verification command was run synchronously in the foreground as
`bun run test:fast && bun run build && UI_SCENARIO=starter-ranch bun run test:ui:pr`
(with `UI_SCENARIO=starter-ranch` exported via PowerShell for the `test:ui:pr`
segment because the shell is Windows PowerShell).

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Unit (targeted) | `bun test scripts/ui-regression/callout.test.ts scripts/ui-regression/ranch.test.ts scripts/ui-regression/spar.test.ts scripts/ui-regression/browser.test.ts` | 0 | 67 pass, 0 fail, 239 expect() calls across 4 files |
| Unit (phase lane) | `bun run test:fast` | 0 | 5133 pass, 2 skip, 0 fail across 348 files (10.23s) |
| Static (types) | `bun run check` | 0 | No type errors in 1924 files across 6 projects |
| Static (lint) | `bun run lint` | 0 | 27 pre-existing warnings, 0 errors |
| Static (build) | `bun run build` | 0 | Client production build succeeded (480 modules, built in 1.10s) |
| Visual (starter-ranch PR cells) | `UI_SCENARIO=starter-ranch bun run test:ui:pr` | 0 | 3/3 pass: phone-portrait 11.7s, desktop 13.3s, phone-landscape 7.4s; a11y 3 cells, 85 pairs |
| Verification suite | `bun run test:fast && bun run build && UI_SCENARIO=starter-ranch bun run test:ui:pr` | 0 | Combined phase verification passed |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Regression tests prove `dismissCallout` handles already-hidden/no-button, click -> next hint visible -> eventual hide, and exhausted-retry paths without an intermediate visible-state failure; `UI_SCENARIO=starter-ranch bun run test:ui:pr` passes desktop, phone portrait, and phone landscape. | `scripts/ui-regression/callout.test.ts` covers hidden/button-less/absent callouts (0 clicks, 0 waits), repainted next hint then hide (2 clicks, bounded waits, resolves), endless repaint cap (`CALLOUT_MAX_DISMISSALS` clicks), and stuck timeout exhaustion (rejections swallowed, bounded retries, resolves). `UI_SCENARIO=starter-ranch bun run test:ui:pr` passed 3/3 viewports; report and screenshots under `.conductor/evidence/20261130-responsive-ui-regression/`. | pass |

## Evidence Paths

- `scripts/ui-regression/actions.ts` — reworked `dismissCallout` with bounded
  retry loop (`CALLOUT_MAX_DISMISSALS = 5`, `CALLOUT_SETTLE_TIMEOUT_MS = 2000`),
  text-change repaint detection, and swallowed timeout on intermediate visible
  state.
- `scripts/ui-regression/callout.test.ts` — deterministic fake-`PageLike`
  regression tests with no sleeps, timers, or network.
- `.conductor/evidence/20261130-responsive-ui-regression/report.json`
- `.conductor/evidence/20261130-responsive-ui-regression/a11y.json`
- `.conductor/evidence/20261130-responsive-ui-regression/starter-ranch__desktop.png`
- `.conductor/evidence/20261130-responsive-ui-regression/starter-ranch__phone-portrait.png`
- `.conductor/evidence/20261130-responsive-ui-regression/starter-ranch__phone-landscape.png`

## Deviations

None.

## Notes

- `dismissCallout` remains exported from `scripts/ui-regression/actions.ts`;
  no module was extracted and no exported API changed beyond the two new
  callout budget constants.
- Already-hidden and button-less callouts return before reading text or
  calling `waitForFunction`; a repainted next hint is detected by callout text
  change and dismissed on the next round rather than timing out on a hide-only
  wait.
- Existing `ranch.test.ts` / `spar.test.ts` source assertions remain aligned
  (`actions.ts` still contains `.hud-callout button`, `await dismissCallout(page)`,
  and no `waitForTimeout`).
- No player-facing hint behavior or DOM changed.
- No new dependencies or lockfile changes; `bun install --frozen-lockfile` was
  run only to populate the missing local `node_modules`.

## Primary verification

- **Command:** `bun run test:fast && bun run build && UI_SCENARIO=starter-ranch bun run test:ui:pr` (run sequentially in PowerShell with `UI_SCENARIO=starter-ranch` exported for the UI segment)
- **Exit code:** 0
- **Result:** `test:fast` 5133 pass / 2 skip / 0 fail across 348 files; `build` succeeded (480 modules); `test:ui:pr` 3/3 cells pass (phone-portrait 12.5s, desktop 13.6s, phone-landscape 7.1s), 85 a11y pairs.
- **Guard:** `phase_guard.py --phase 1` reported `ok: true` with clean tree, no state/secret violations, no outside touches, and `squash_guard.can_squash: true`.
- **Review:** Diff reviewed — bounded loop, pre-click text capture, text-change repaint detection, swallowed intermediate timeouts, and deterministic fake-`PageLike` tests match FR-1/NFR-1/NFR-3/AC-1. Existing `ranch.test.ts`/`spar.test.ts` assertions remain intact.
