# Phase 2 — Contrast

- Track: `20261203-accessibility-baseline`
- Phase: 2 — Contrast
- Date: 2026-12-03
- Branch: `refactor/20261203-accessibility-baseline`
- Base: `5b4152ce`
- Head: `38994c7a` (code); evidence committed after
- Result: **failed** — phase work is complete and the phase test leg is green.
  `bun run verify` is blocked by a pre-existing Biome formatter error in the
  primary-owned, probe-generated
  `conductor/tracks/20261203-accessibility-baseline/a11y-manual.json`,
  introduced by `914697f5`, not by this phase.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Phase test leg | `bun test scripts/ui-regression apps/client/src/ui --timeout 120000` | 0 | 210 passed, 0 failed (11 files, 863 assertions) |
| Full gate | `bun run verify` | 1 | `bun run check` and 5,022 tests green; `biome check` fails on one pre-existing formatter error in `a11y-manual.json` (details below) |
| Build | `bun run build` | 0 | 448 modules; `index` CSS 74.50 kB, JS 1,123.21 kB; chunk-size warning only |
| Rendered harness | `bun run test:ui` | — | **Not run by this agent.** The primary runs it. |

### `bun run verify` failure

```
conductor\tracks\20261203-accessibility-baseline\a11y-manual.json format
  × Formatter would have printed the following content:
    8524 8522 │   ],
    8523 8523 │   "skippedRules": []
    8524      │ - }
              │ + }
    8525      │ +
Checked 1102 files in 1780ms. No fixes applied.
Found 1 error.
Found 7 warnings.
error: script "verify" exited with code 1
```

- The file is the raw `{ pairs, skippedRules }` dump from `a11y-probe.js`; it is
  generated, committed by the primary in `914697f5` **after** Phase 1's green
  gate (`516230a3`), and unmodified in this phase (`git status` shows only the
  three files below).
- The fix is a trailing newline, but the template forbids modifying a generated
  file to make a check pass, and the file is outside this phase's `Touches`.
  Reported instead of changed.
- The 7 warnings are pre-existing lint warnings in `battleUI.test.ts` and
  `scripts/deploy/workflow.test.ts`; they do not fail the gate.

## A11Y-1 — before / after

| | Before | After |
| --- | --- | --- |
| Rule | none anywhere for `.ui-announcer` | `.ui-announcer` in `apps/client/src/base.css` |
| Rendering | unstyled `div` appended to `document.body`; inherited black text on the black body, in layout | `position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; border:0` |
| Measured | **1.00:1** at all three viewports (audit row `body` / `div.ui-announcer:nth-of-type(3)`) | intentionally visually hidden; the collector no longer measures it (primary re-measures with the live probe) |
| Accessibility tree | present (`aria-live="polite"`, `aria-atomic="true"`) | unchanged — same element, same attributes, still spoken |
| Sighted users | invisible by colour collision, could appear on palette/selection change | never presented, by rule rather than coincidence |

No other declaration, token, opacity, colour, layout or copy value changed.

## Falsification log

1. Baseline after the fix: `bun test apps/client/src/ui/announcer.test.ts --timeout 120000`
   → exit 0, `26 pass / 0 fail`, 76 assertions.
2. Removed `overflow: hidden;` from the `.ui-announcer` rule in `base.css` and
   re-ran the same command:
   ```
   (fail) ui-announcer — visually hidden, still spoken (A11Y-1) > declares overflow: hidden
   error: expect(received).toBe(expected)
   Expected: "hidden"
   Received: undefined
         at announcer.test.ts:247:51
   25 pass
   1 fail
   Exit code: 1
   ```
3. Restored `overflow: hidden;` → exit 0, `26 pass / 0 fail`.

The test is a source-seam assertion in the `hud/shell.test.ts` style: it reads
`base.css`, extracts the `.ui-announcer` body, and asserts all nine declarations
(`position`, `width`, `height`, `padding`, `margin`, `overflow`, `clip-path`,
`white-space`, `border`). Removing any one fails exactly one case.

## No-change record

| Audit row / group | Rows | This phase |
| --- | ---: | --- |
| Every shared token (`--ink`, `--ink-dim`, panel/background tokens) | — | **Unchanged.** No token failed on its own surface, so P2.T1 makes no edit. |
| Opacity-based de-emphasis (non-disabled) | 0 | **Unchanged.** No non-exempt opacity row failed; no opacity was replaced. |
| Audited passing pairs (`.command-dock` 221, `.hud-stack` 114, `.spar-button` 45, `.hud-lineage` 44, `.hud-motion` 30, `.stable-chip` 16, `.handbook-chip` 8, plus the manual 605) | 1,162 | **Unchanged.** No colour, size or weight touched; primary re-measures to confirm no pass→fail movement. |
| Disabled rows (WCAG 1.4.3 exempt) | 63 | **Unchanged.** No disabled style edited; they still read as disabled. |
| `.ui-announcer` | 1 | Only row changed: now visually hidden (above). |
| Dialogs | 17 | Out of scope for this phase; untouched. |
| Long surfaces | — | Out of scope for this phase; untouched. |

The collector change only **removes** intentionally visually-hidden text from
measurement (`.ui-announcer`, and the existing `.kit-sr-only` recipe). It does
not skip ordinary absolutely positioned text: all four hidden signals
(`position:absolute`, `width ≤ 1px`, `height ≤ 1px`, `overflow:hidden`, plus a
non-`none` `clip-path` or non-`auto` `clip`) must hold together.

## Evidence paths

- `apps/client/src/base.css` — the one new `.ui-announcer` rule.
- `apps/client/src/ui/announcer.test.ts` — source-seam visually-hidden test.
- `scripts/ui-regression/a11y-probe.js` — `visuallyHidden()` and its use in
  `visibleTextNode()`.
- Commits: `37a02d8f` (CSS + test), `38994c7a` (collector).

## Deviations

| File | Reason |
| --- | --- |
| `scripts/ui-regression/a11y-probe.js` | Outside this phase's `Touches`, but the brief (P2.T3 collector) requires the measurement to agree with WCAG "visually hidden" semantics. Smallest change: one helper plus one guard in `visibleTextNode`. Recorded here as instructed. |

No other file outside `Touches` was changed. `a11y-manual.json` was **not**
touched.

## Notes

- **Primary must re-run the live probe (`bun run test:ui`)** and re-merge the
  audit; this phase cannot prove the 1.00:1 row is gone without it.
- **Primary action needed for the gate:** add the missing trailing newline to
  `conductor/tracks/20261203-accessibility-baseline/a11y-manual.json` (or
  exclude generated track artifacts in `biome.json`), then re-run
  `bun run verify`. It failed identically at base `5b4152ce` before this
  phase's commits.
- `.kit-sr-only` already carries the same recipe in `ui/kit.css`; the new
  `.ui-announcer` rule duplicates the nine declarations rather than coupling
  `base.css` to a later-loaded stylesheet, which also keeps the source-seam
  test local to the base sheet.
- The collector's hidden-region guard is exercised only by the live probe; the
  `scripts/ui-regression` unit tests do not execute page code, and the phase
  test leg is green.
- No dependency, lockfile, copy, layout, sim, save or battle change.

## Primary verification

| Check | Result |
| --- | --- |
| Files in range vs Touches | CSS + test + collector deviation + evidence |
| `bun run verify` | exit 0 after adding the missing trailing newline to the generated `a11y-manual.json` (the subagent correctly refused to edit a generated file to pass the gate) |
| `bun run build` | exit 0 |
| Live re-measure (fresh ranch) | 60 pairs, **0** `.ui-announcer` rows, **0** failures |
| Computed style | `position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%)`; text still present for AT |
| No pass→fail movement | the other ranch pairs unchanged; the collector guard only skips the sr-only pattern |
