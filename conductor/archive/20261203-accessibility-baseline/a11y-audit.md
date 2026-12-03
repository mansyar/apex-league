# Accessibility Audit — Phase 1 (regenerated in R1)

> Measurement record. Approved fix list: A11Y-1…7. Raw pairs:
> `a11y-audit.json` (15 cells, 1,260 pairs) and `a11y-manual.json` (five
> handbook tabs, 110 pairs). Rendered table:
> `.conductor/evidence/a11y-manual/rendered-audit.md`.

## Method

- **Collector:** `scripts/ui-regression/a11y-probe.js` walks every visible text
  node, aggregates by rendered style, composites every background layer
  (including kit-plate `linear-gradient` fills and Chromium `color(srgb …)`),
  and keeps the worse ratio against a black and a white scene. Ancestor opacity
  is folded into the foreground.
- **States:** default, selected and disabled from the DOM; `:hover`, `:focus`
  and `:focus-visible` rules resolved from `document.styleSheets`. Unsupported
  selectors (`:not(...)`, pseudo-elements) are named in `skippedRules`.
- **Matrix pass:** 15 cells (5 scenarios × 1440×900, 393×852, 852×393).
  `bun run test:ui` → 15/15, 1,260 pairs.
- **Manual pass:** all five handbook tabs at 1280×720 → 110 pairs.
- **Canvas-backed text:** the ranch and arena canvases are not text nodes; the
  collector measures DOM text over the composited UI backgrounds.
- **Thresholds:** WCAG AA — 4.5:1 body, 3:1 large (≥24px, or ≥18.66px bold) and
  UI boundaries.
- **Exemption:** `[disabled]`, `[aria-disabled="true"]`, `.is-disabled` — WCAG
  1.4.3 (inactive controls). Locked spar moves carry `disabled`.

## Summary

| Measure | Count |
| --- | ---: |
| Rendered pairs (matrix + manual) | 1,370 |
| Pass | 1,283 |
| Fail | **0** |
| Exempt — disabled (WCAG 1.4.3) | 87 |
| Unmeasured | 0 |
| Skipped pseudo-state rules | 13 (25 matrix + manual rows) |

State coverage: **1,344 default / 6 hover / 20 selected**. Matrix pairs inside
dialogs: **633**.

### Exemptions

| Surface | Rows | Reason |
| --- | ---: | --- |
| `.spar-kit-move` (locked) | 48 | `disabled` on the button — WCAG 1.4.3 |
| `.command-dock` (disabled care) | 39 | `disabled` — WCAG 1.4.3 |

### Skipped rules (named, not silent)

- **Inherited-hover colour (8):** `.collapse-toggle:hover`, `.dock-head:hover`,
  `.lineage-summary:hover`, `.rename-button:hover`, `.spar-kit-reset:hover`,
  `.spar-log-count:hover`, `.spar-log-toggle:hover`, `.spar-tactic:hover` — the
  rule recolours a container whose text lives in descendant nodes; those
  descendants keep their own default rows.
- **Unsupported pseudo-class (3):** `.kit-button:hover:not(:disabled)`,
  `.starter-card:hover:not(:disabled)`, `.train-entry:hover:not(:disabled)`.
- **Pseudo-element (2):** `.kit-button[data-reason]:focus-visible::after`,
  `.kit-button[data-reason]:hover::after`.

Thirteen rules, 25 rows across the matrix and manual evidence (the manual pass
does not contain `.spar-log-count`). Each row names the reason rather than
dropping it.

## Contrast fixes this audit drove

| ID | What | Before | After |
| --- | --- | --- | --- |
| A11Y-1 | `.ui-announcer` was unstyled black-on-black | 1.00:1 | visually hidden, not measured; `aria-live` preserved |
| R1 | `.spar-kit-chosen .kit-move-stat` inherited the muted token on the gold chosen row | 1.53:1 | `color: inherit` → **11.66:1** |

No other non-exempt failure exists in the regenerated set.

## Dialog coverage

Eight roots are sampled while open in a real cell:

| Root | Sample point |
| --- | --- |
| Settings | `modal-focus` → `open-settings` |
| Reset confirm | `modal-focus` → `open-reset` |
| Coach's Handbook | `modal-focus` → `open-handbook` |
| Spar | `modal-focus` and `spar-arena` → setup |
| Stable | `mature-ranch` baseline and grown |
| League Reward (gift) | `mature-ranch` → gift open |
| Hall of Fame | `mature-ranch` → `open-lineage` → `open-hall` |
| Partner details | `modal-focus` → `open-detail`, all four tabs (Stats/Growth/Training/Moves) |
| Cup bracket | not sampled (see below) |

Eight roots are unreachable without a champion, a live server or a boot failure.
They are **not** claimed as rendered; each is covered by a DOM/source test:

| Root | Why unreachable | Test |
| --- | --- | --- |
| Give up | needs an in-battle cup session | `cup/screens/giveup.test.ts` |
| Nursery | needs the retirement ceremony | `graduation/nursery-vm.test.ts` |
| Graduation confirm | same ceremony | `graduation/modal.test.ts` |
| Recovery | needs an unreadable save at boot | `recovery.test.ts` |
| Replace save | needs the file picker | `save-transfer.test.ts` |
| Live invite | needs a live server/socket | `live/panel.test.ts` |
| Board panel | `VITE_API_ORIGIN` unset in the harness build | `board/panel.test.ts` |
| Trainer cloud | same build-time gate | `cloud/panel.test.ts` |

The cup bracket is not sampled separately: the batched cup flow owns the
transition, and a direct `.cup-button` click at 852×393 is not actionable before
the batch runs. The bracket's text uses the same measured `.cup-*` / `.kit-*`
components; it is listed here rather than claimed.

## What is not a finding

- 87 disabled rows are exempt under WCAG 1.4.3 and still read as disabled
  (opacity + `disabled`), so no change is proposed.
- The black-on-black announcer was a real hiding bug, now fixed.
- No sampled surface is unmeasured; the eight unrendered roots and the
  unsampled cup bracket are enumerated above with their reasons.
