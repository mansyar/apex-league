# Phase 6 — Visual proof and integration

- Track: `20261203-accessibility-baseline`
- Phase: 6 — Visual proof and integration
- Date: 2026-12-03
- Branch: `refactor/20261203-accessibility-baseline`
- Base: `f236abf2`
- Result: **verified**

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `bun run verify` | 0 | 5,042 pass / 1 skip / 0 fail; Biome clean; determinism pass |
| build | `bun run build` | 0 | client bundle built |
| visual | `bun run test:ui` | 0 | full 15-cell matrix: **15/15**, 555 pairs, 0 contrast failures |
| visual subset | `UI_SCENARIO=modal-focus bun run test:ui` | 0 | 3/3 after the probe alignment fix |

## Visual matrix

| Viewport | Surfaces captured | Overflow | Console |
| --- | --- | --- | --- |
| 1440×900 | ranch, Settings, reset-confirm, handbook tabs, handbook Moves | none | 0 errors / 0 warnings |
| 393×852 | ranch, Settings, handbook | none | 0 errors / 0 warnings |
| 852×393 | ranch, Settings, handbook | none | 0 errors / 0 warnings |

Captures live in `.conductor/media/20261203-accessibility-baseline/` (11 PNGs,
not committed). Vision inspection of the Settings and handbook captures
confirmed: the dialog is readable, secondary labels remain visibly subordinate
but legible, the background is dimmed behind the dialog, and no text clips or
overlaps at 393px.

## Diff audit

| Check | Result |
| --- | --- |
| `packages/**`, `docs/**`, sim, save schema | no change |
| dependency / lockfile | no change |
| production `textContent` / `innerText` / `placeholder` | **zero additions** |
| production CSS | one rule: `.ui-announcer` visually hidden |
| production ARIA | `role`/`aria-modal`/`aria-labelledby` ids only |
| module-size suite | 5 pass / 0 fail |

`apps/client/src/save-transfer.ts` appears in the diff because it is the
"Replace save" **dialog**; the save schema and sim are untouched.

## The integrated-run finding

The first full matrix run passed 12/15 and failed `modal-focus` in all three
viewports with two messages per viewport:

```text
background siblings are not inert behind the modal
background siblings are not aria-hidden behind the modal
```

Cause: Phase 3 changed background isolation from "all siblings" to "visible
siblings" (needed so a hidden reset is not inert before it opens), but
`ranch-probe.js` still counted **every** `#app` child as background. The probe
therefore expected hidden siblings to be inert too. The app behaviour is
correct; the observation was stale.

**Fix:** `ranch-probe.js` now counts background as `#app` children that are not
the modal root and do not carry `is-hidden`, matching `modalBackground`.
Recorded as a deviation: `scripts/ui-regression/ranch-probe.js` is outside the
Phase 6 `Touches` but is the smallest correct repair, and it is harness-only.

After the fix, `UI_SCENARIO=modal-focus bun run test:ui` passed **3/3**.

## Pair-count evidence for A11Y-1

The pre-fix full run collected **555** pairs (558 in the audit); the three-row
difference is exactly the `.ui-announcer` pair that the visually-hidden guard now
skips. The contrast assertion is live in the same run: a seeded `--ink-dim` made
the smoke tier fail 0/3 with real ratio messages, and the restored token passed
3/3.

## Deviations

- `scripts/ui-regression/ranch-probe.js` — align the background count with the
  visible-sibling isolation introduced in Phase 3. Harness-only, no app change.
