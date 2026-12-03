# Phase 4 Verification — Long-form navigation

- Track: `20261203-accessibility-baseline` — Accessibility Baseline
- Phase: 4 — Long-form navigation (FR-5, AC-6, A11Y-7)
- Date: 2026-12-03
- Branch: `refactor/20261203-accessibility-baseline`
- Base: `6cdcec0c`
- Head: `6cdcec0c` — no source change; the phase commit adds only this evidence file
- Result: **pass by proof, not by change.** The keyboard walk found no break, so
  no app code, CSS, test, copy or dependency changed. A11Y-7 is satisfied as
  written: record the contract, invent nothing.

## Commands

| # | Command | Result |
|---|---------|--------|
| 1 | `bun test apps/client/src/handbook.test.ts apps/client/src/ui --timeout 120000` | exit 0 — 98 pass, 0 fail, 622 expects, 6 files, 396 ms |
| 2 | `bun run verify` | exit 0 — typecheck 4/4 projects; 5035 pass, 1 skip, 0 fail (460 files); Biome clean (7 pre-existing warnings in `battleUI.test.ts` / `scripts/deploy/workflow.test.ts`); determinism gate OK |
| 3 | `bun run build` | exit 0 — 448 modules transformed, built in 1.65 s |

`bun run test:ui` was intentionally not run; the primary owns the browser pass.

The live walk used the dev server already running at `http://localhost:5173`
(no second server started), a fresh session, the `Bramble Ox` starter, and then
only the keyboard. Viewport 1707×735.

## Keyboard path

Opening the handbook with `.handbook-chip` lands focus on the footer button, and
the first tab is already selected (the controller paints index 0 on build). Every
row below is a single key press on the focused element; "panel" is the panel the
selected tab names.

| # | Step | Key | Active element | Selected tab | Panel |
|---|------|-----|----------------|--------------|-------|
| 1 | open via `.handbook-chip` | — | `BUTTON "Back to the ranch"` | `handbook-tab-0` | `handbook-panel-0` |
| 2 | into the strip | `Tab` | `handbook-tab-0` "Type chart" | `handbook-tab-0` | `handbook-panel-0` |
| 3 | forward | `ArrowRight` | `handbook-tab-1` "Ladder rules" | `handbook-tab-1` | `handbook-panel-1` |
| 4 | back | `ArrowLeft` | `handbook-tab-0` "Type chart" | `handbook-tab-0` | `handbook-panel-0` |
| 5 | wrap backwards | `ArrowLeft` | `handbook-tab-4` "Paths" | `handbook-tab-4` | `handbook-panel-4` |
| 6 | first | `Home` | `handbook-tab-0` "Type chart" | `handbook-tab-0` | `handbook-panel-0` |
| 7 | last | `End` | `handbook-tab-4` "Paths" | `handbook-tab-4` | `handbook-panel-4` |
| 8 | into the panel | `Tab` | `DIV#handbook-panel-4` `role=tabpanel` | `handbook-tab-4` | `handbook-panel-4` |
| 9 | back to the strip | `Shift+Tab` | `handbook-tab-4` "Paths" | `handbook-tab-4` | `handbook-panel-4` |
| 10 | backwards out of the close button | `Shift+Tab` | `DIV#handbook-panel-0` `role=tabpanel` | `handbook-tab-0` | `handbook-panel-0` |
| 11 | forwards from the panel | `Tab` | `BUTTON "Back to the ranch"` | `handbook-tab-0` | `handbook-panel-0` |
| 12 | close | `Escape` | `BUTTON.handbook-chip` "Handbook" | — | root `is-hidden` |

Rows 1–9 and 12 are one session; rows 10–11 are the trap probe in a second
session (same open, `Shift+Tab` from the initial focus).

Observations:

- Selection and focus never diverge: the controller's `select()` paints
  `aria-selected`, the roving `tabIndex` (`0` on the active tab, `-1` on the
  other four) and then focuses the active button. Rows 3–7 confirm it in one
  pass: the tab with `tabIndex 0` is always the focused one and the one with
  `aria-selected="true"`.
- Arrow keys wrap at both ends (row 5: `0 → 4`; row 3/4 take `0 → 1 → 0`), and
  `Home`/`End` jump to the ends without wrapping (rows 6–7).
- Hidden panels are `display:none` (`.handbook-panel[hidden] { display:none }`),
  so only the visible panel is in the tab order — row 10 lands on panel 0, not
  on panel 4.
- `Tab` from the visible panel and `Shift+Tab` from the close button both return
  to the other end of the dialog: the trap is closed, focus cannot leave
  (rows 10–11).
- `Escape` closes and hands focus to the `.handbook-chip` opener, the dialog
  root gains `is-hidden` (row 12). Escape while focus sits inside the dialog
  root is handled by `ui/modal`; nothing in the tab controller touches it
  (`ui/tabs.test.ts` "every other key is left to the modal's focus trap").

## Panel structure

Measured on the open dialog, per panel:

| Panel | `role` | `aria-labelledby` | `tabIndex` | `overflow-y` | `scrollHeight` / `clientHeight` |
|-------|--------|-------------------|------------|--------------|-------------------------------|
| `handbook-panel-0` (Type chart) | `tabpanel` | `handbook-tab-0` | 0 | auto | 457 / 457 — fits |
| `handbook-panel-1` (Ladder rules) | `tabpanel` | `handbook-tab-1` | 0 | auto | 239 / 239 — fits |
| `handbook-panel-2` (Moves) | `tabpanel` | `handbook-tab-2` | 0 | auto | hidden at capture |
| `handbook-panel-3` (Raising) | `tabpanel` | `handbook-tab-3` | 0 | auto | hidden at capture |
| `handbook-panel-4` (Paths) | `tabpanel` | `handbook-tab-4` | 0 | auto | 2143 / 480 — 1663 px of scroll |

The dialog root is `role="dialog"`, `aria-modal="true"`,
`aria-label="Coach's Handbook"`; its `h2` is "Coach's Handbook"; the strip is
`role="tablist"` `aria-label="Handbook sections"`; each tab carries
`aria-controls` pointing at its panel and an id the panel names back. That is
the structure the audit recorded, re-read live, unchanged.

## Scroll

`handbook-panel-4` is a real scroll surface: `scrollHeight 2143`,
`clientHeight 480`, `overflow-y: auto`, `tabIndex 0`, and nothing in
`handbook.ts` / `ui/tabs.ts` reads or writes `scrollTop` — the offset is the
browser's per-element state, which is exactly why it is per panel.

- Set `handbook-panel-4.scrollTop = 600` while the Paths panel was visible.
- `Home` on the strip (tab 0, panel 0) then `End` (tab 4) returned
  `handbook-panel-4` at **600**, with `handbook-panel-0` still at `0`: each
  panel keeps its own offset and the outgoing tab's position never leaks into
  the incoming one.
- Close (`Escape`) and reopen, then `End`: `handbook-panel-4` came back at
  **618.67**, i.e. preserved rather than reset to 0, with the same ~19 px
  re-anchor drift Chrome applies when a `display:none` scroller is shown again.
  No application code sets that value.

Keyboard scrolling of the focused panel could **not** be reproduced in this
automation harness: with focus on `handbook-panel-4`, injected `ArrowDown`,
`PageDown`, `End` and `Home` left `scrollTop` unchanged, and a control probe (a
plain `div`, `tabIndex=0`, `overflow-y:auto`, 1500 px of content, focused)
behaved identically. `defaultPrevented` was `false` at both capture and bubble
and the app installs no scroll handler, so this is a limitation of the
browser-automation input path, not an app defect; the committed offsets above
establish the surface and the preservation contract. Real-input scrolling is
covered by the 15-cell UI matrix and the Phase 6 visual pass.

## Long lists

Stable, Hall of Fame, Nursery and the move list need a mature save (retired
champions, hatched eggs, a learned move pool) that a fresh session does not
have, so they were **not** live-walked here and nothing was faked. Their
verdict rests on the approved audit's source/DOM evidence (rows are buttons or
tiles with the first action focused, each overlay's scroll column is its own
surface, no defect) plus the 15-cell matrix — which includes the mature
scenario that renders Hall, Stable and Nursery — and the Phase 6 visual pass.
This is the split the brief names, not an omitted check.

## Test coverage decision

**No test added.** The contract the brief asks about is already pinned by name:

| Contract | Test |
|----------|------|
| Focus follows selection | `ui/tabs.test.ts` → "arrows wrap, Home/End jump, and focus follows selection" (asserts `focused` after every move) |
| `End` selects the last tab, `Home` the first, arrows wrap | `ui/tabs.test.ts` → same test, plus `nextTabIndex` → "Home and End jump to the ends", "ArrowRight advances and wraps from the last tab", "ArrowLeft steps back and wraps from the first tab" |
| Panel is labelled and tabbable | `ui/tabs.test.ts` → "wires the tablist, tabs and panels by id" (`role=tabpanel`, `aria-labelledby`, `id`, `panel.tabIndex === 0`) |
| Roving tabindex, one selected + one visible on build | `ui/tabs.test.ts` → "starts on the first tab with one selected and one visible panel" |
| Non-navigation keys go to the modal trap | `ui/tabs.test.ts` → "every other key is left to the modal's focus trap" |
| The handbook wires it to five real pages | `handbook.test.ts` → "keep five pages in order with the handbook skin", "open on the type chart, with one page visible", "ArrowRight opens the second page and hides the first", "ArrowLeft wraps to the last page and Home returns to the first" |
| Escape and return focus | `ui/modal.test.ts` (Phase 3), shared helper |

Scroll preservation deliberately has no unit test: the repo's DOM harness is a
`FakeElement` with no layout, so an assertion on `scrollTop` would be vacuous.
The guarantee is structural — no application code touches `scrollTop` — and is
recorded here as a live observation instead.

## Deviations

None. No file outside the Touches list was needed; the only write is this
evidence file.

## Notes

- This phase changed no application code. `git status` was clean at the phase
  base and stayed clean apart from this document, which is the strongest form
  the A11Y-7 "record, don't invent" outcome can take.
- The audit's row names A11Y-6 for the isolation fix and A11Y-7 for this
  navigation verdict; the brief and the fix list both map Phase 4 to A11Y-7.
- The walk was run against the dev server's HMR build, so the CSS read live is
  the working tree's `ranch.css` (`.handbook-panel` `overflow-y:auto`,
  `min-height:0`, `[hidden]{display:none}`), not a stale bundle.
- Two session mistakes worth recording so they are not repeated: pressing
  `End` before the first `Tab` does nothing because focus is still on the close
  button (the strip only handles keys when focused), and a failed selector
  click aborted one script mid-sequence; both were recovered without touching
  app state.
- `bun run verify` re-reported the same seven pre-existing Biome warnings Phase
  3 documented; none is in a file this track edits.

## Primary verification

| Check | Result |
| --- | --- |
| Files in range vs Touches | evidence only — no app, CSS, test or copy change |
| Targeted suites | 98 pass / 0 fail |
| `bun run verify` | exit 0 — 5,035 pass / 1 skip / 0 fail |
| `bun run build` | exit 0 |
| Live keyboard path | confirmed by the phase walk: focus on "Back to the ranch", Tab to the strip, ArrowLeft/Right wrap, Home/End, Tab/Shift+Tab across panel, Escape returns focus to `.handbook-chip` |
| Scroll | 600 px offset preserved across a Paths tab round trip; no app code writes `scrollTop` |
| Long lists | not live-walked (need a mature save); covered by the audit's source evidence, the mature matrix cell and Phase 6 |
