# Accessibility Audit — Phase 1

> Measurement gate. No colour, ARIA, or navigation change lands until this
> table is approved. Raw pairs: `a11y-audit.json` (15 cells) and
> `a11y-manual.json` (8 manual surfaces). Rendered summary:
> `.conductor/evidence/a11y-manual/rendered-audit.md`.

## Method

- **Collector:** `scripts/ui-regression/a11y-probe.js` walks every visible text
  node, aggregates by rendered style, composites every translucent background
  through its ancestors, and keeps the worse ratio against a black and a white
  scene. Ancestor opacity is folded into the foreground, so a dimmed token is
  measured as it renders.
- **Matrix pass:** the existing 15-cell harness (5 scenarios × desktop 1440×900,
  phone-portrait 393×852, phone-landscape 852×393). `bun run test:ui` → 15/15
  cells pass, 558 pairs.
- **Manual pass:** headless Chromium at 1280×720 over the surfaces the matrix
  does not open — ranch, all five handbook tabs, Settings, reset-confirm.
  605 pairs.
- **Thresholds:** WCAG AA — 4.5:1 body, 3:1 large (≥24px, or ≥18.66px bold).
- **States:** default, selected, and disabled from the DOM; `:hover`, `:focus`
  and `:focus-visible` overrides resolved from `document.styleSheets` without
  sampling animation. 0 rules skipped.
- **Exemption:** `[disabled]`, `[aria-disabled="true"]` or `.is-disabled` —
  WCAG 1.4.3 (inactive controls).

## Summary

| Measure | Count |
| --- | ---: |
| Rendered pairs (matrix + manual) | 1,163 |
| Pass | 1,097 |
| Fail (distinct selectors) | 1 (3 cells) |
| Exempt — disabled (WCAG 1.4.3) | 63 |
| Unmeasured | 0 |
| Skipped pseudo-state rules | 0 |

### Coverage by surface (matrix)

| Surface | Pairs | Failures |
| --- | ---: | ---: |
| `.command-dock` | 221 | 0 |
| `.hud-stack` | 114 | 0 |
| `body` | 80 | 3 |
| `.spar-button` | 45 | 0 |
| `.hud-lineage` | 44 | 0 |
| `.hud-motion` | 30 | 0 |
| `.stable-chip` | 16 | 0 |
| `.handbook-chip` | 8 | 0 |

Manual surfaces (605 pairs, 0 failures): ranch, handbook Type chart, Ladder
rules, Moves, Raising, Paths, Settings, reset-confirm.

## The one contrast failure

| Surface | Selector | State | Worst ratio | Required | Viewports | Cause |
| --- | --- | --- | ---: | ---: | --- | --- |
| `body` | `div.ui-announcer:nth-of-type(3)` | default | **1.00** | 4.5 | all 3 | `createAnnouncer(document.body)` appends an unstyled live-region div; it inherits black text on the black body. |

It is not intentionally hidden: there is no `.ui-announcer` rule anywhere. It
renders black-on-black, so it is invisible by coincidence, stays in layout, and
becomes visible the moment the body palette changes or the text is selected.
The live region must be visually hidden deliberately, not by colour collision.

**Proposed fix (A11Y-1):** add one `.ui-announcer` rule using the standard
visually-hidden technique (`position:absolute; width:1px; height:1px;
padding:0; margin:-1px; overflow:hidden; clip-path:inset(50%);
white-space:nowrap; border:0`). Screen readers keep the live region; sighted
users were never meant to see it. This removes the only contrast failure.

## Dialog inventory

17 roots declare dialog semantics. The shared helper already owns focus trap,
Escape, scrim and return-focus; the gaps are naming and background isolation.

| Root | Module | Name | Isolation | Finding |
| --- | --- | --- | --- | --- |
| Settings | `settings-modal.ts` | `aria-label="Settings"` | no | background reachable to AT |
| Reset confirm | `hud/settings.ts` | **none** | no | **A11Y-2** |
| Handbook | `handbook.ts` | `aria-label` | no | background reachable |
| Stable | `stable.ts` | `aria-label="Stable"` | no | background reachable |
| Partner details | `creature-detail.ts` | `aria-label` | no | background reachable |
| League Reward | `gift.ts` | `aria-label` | no | background reachable |
| Save recovery | `recovery.ts` | `aria-label` | no | blocking; background reachable |
| Replace save | `save-transfer.ts` | `aria-label` | no | background reachable |
| Board panel | `board/panel.ts` | `aria-label` | no | background reachable |
| Trainer cloud | `cloud/panel.ts` | `aria-label` | no | background reachable |
| Nursery | `graduation/nursery.ts` | `aria-label="Nursery"` | no | background reachable |
| Graduation confirm | `graduation/modal.ts` + `flow.ts` | **none** | no | **A11Y-3** visible title not wired |
| Hall of Fame | `graduation/modal.ts` + `hall.ts` | **none** | no | **A11Y-3** visible title not wired |
| Give up | `cup/screens/giveup.ts` | `aria-labelledby` on the card | no | **A11Y-4** semantics one level too deep |
| Cup entry | `cup/entry.ts` | needs audit at runtime | no | blocking; background reachable |
| Spar | `spar/panel.ts` + `spar.ts` | `aria-labelledby` | **yes** | the only isolated dialog |
| Live spar invite | `live/panel.ts` | `aria-label` | no | **A11Y-5** bypasses the helper |

Only `spar.ts` passes `background:` to `openModal`. Every other dialog leaves
the ranch and dock reachable by Tab and by assistive tech while it is open.

## Long surfaces

| Surface | Structure | Finding |
| --- | --- | --- |
| Handbook | Modal `h2`, five `tabpanel`s with `aria-labelledby`, roving tabindex + Arrow/Home/End; each panel is its own `overflow-y` scroll and a tab stop | Tab change focuses the tab button; panels keep their own scroll; no defect found |
| Stable | Modal list of pet rows, first action focused | Rows are buttons, reachable; no defect |
| Hall of Fame | Modal list of retired champions | No defect |
| Nursery | Modal grid, first tile focused | No defect |
| Move list / spar setup | Scroll column inside the spar overlay | No defect |
| Cup screens | Full-screen sections; blocking where required | No defect |

"Long-form navigation" therefore resolves to the handbook tab contract and the
long lists: both already meet the keyboard expectation (focus is predictable,
lists are reachable, each scroll surface is its own). **A11Y-6** records that
conclusion rather than inventing a change.

## Proposed fix list for approval

| ID | Phase | Fix |
| --- | --- | --- |
| A11Y-1 | 2 | Visually hide `.ui-announcer` with the standard clip technique; removes the only contrast failure. |
| A11Y-2 | 3 | Give the reset-confirm dialog an accessible name (`aria-labelledby` its visible title). |
| A11Y-3 | 3 | Wire the graduation confirm and Hall titles to `aria-labelledby` on their shells. |
| A11Y-4 | 3 | Move the give-up dialog semantics from the card to the overlay root (or label the root and keep the card presentational). |
| A11Y-5 | 3 | Bring the live invite onto the shared modal helper, or prove its own trap/Escape/return-focus. |
| A11Y-6 | 3 | Isolate the background for every `openModal` dialog (one shared background helper; `spar.ts` is the model). |
| A11Y-7 | 4 | No navigation change: record the handbook/list keyboard contract as verified. Re-open only if approval rejects that conclusion. |

## What is explicitly not a finding

- 63 disabled-state rows are exempt under WCAG 1.4.3; they still read as
  disabled (opacity + `disabled`/`aria-disabled`), so no change is proposed.
- The black-on-black announcer is not an exemption: it is a real hiding bug.
- No surface was unmeasured: 0 unmeasured rows, 0 skipped pseudo-state rules.

## Approval

Phase 2 may not start until this list is approved. Approving fixes A11Y-1…7;
rejecting a row means it stays out of the track and is recorded as a follow-up.
