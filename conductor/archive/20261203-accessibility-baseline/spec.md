# Accessibility Baseline — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Three accessibility concerns share one root cause: no one has measured the
rendered game. The shared modal helper already owns focus, Escape, scrim and
return-focus, and the tab strip already has roving keyboard navigation — but
secondary text is dimmed with opacity until it drops under WCAG AA, one dialog
has no accessible name, and "long-form navigation" has never been defined for
the handbook's long panels. This track measures every player-facing pair first,
then fixes only what the measurement proves, and adds a rendered-style guard to
the existing 15-cell UI regression harness so the fix cannot silently rot.

## Problem / Motivation

- Secondary text is de-emphasised with `opacity`, which composites over the
  panel and the scene. `--ink-dim` is 8.56:1 on the solid panel token, but at
  `opacity: 0.65` it measures 4.24:1 and at `0.45` only 2.66:1. Some of those
  rules are disabled states (exempt under WCAG 1.4.3); some are informational
  labels that are not exempt.
- 14 overlay roots declare `aria-modal`, but the reset-confirm dialog in
  `hud/settings.ts` is the one without an accessible name, and two panels that
  declare dialog semantics do not use `openModal`, so their trap/restore
  behaviour is unproven.
- The roadmap names "long-form navigation" without defining it, so no acceptance
  criterion can currently test it.
- Nothing in CI can see a contrast regression: there is no axe, pa11y, or
  rendered-style assertion in the 15-cell browser matrix.
- If unfixed: players with low vision lose state, labels and costs; keyboard and
  screen-reader users hit an unnamed dialog; future colour tweaks can regress
  the whole game with every unit test green.

## Goals & Success Metrics

- **Goal:** every non-exempt player-facing text pair meets WCAG AA at the three
  supported viewports, every dialog meets the shared modal contract, and the
  approved long-form navigation findings are fixed.
- **Metric:** 100% of audited pairs pass (4.5:1 body, 3:1 large text and UI
  boundaries); 0 dialog contract failures; the rendered probe fails when one
  seeded violation is introduced and passes after the fix.

## Scope

### In Scope

- A measured audit of every player-facing text style: foreground, effective
  background (composited through translucent panels to the scene), state
  (default/hover/focus/selected/disabled), and viewport.
- Contrast fixes to tokens, opacity rules, and individual declarations where
  the audit proves a non-exempt failure.
- Accessible name and description for every dialog root; verified focus trap,
  Escape policy, return-focus, and background isolation.
- Long-form navigation: inventory and fix only the findings the approved audit
  records. Handbook tab-panel behaviour is the first candidate.
- A rendered-style guard added to the existing UI regression probes.
- Visual evidence at 1440×900, 393×852, and 852×393.

### Out of Scope

- Manual screen-reader testing with NVDA/JAWS/VoiceOver (no AT in the
  environment; DOM and automated evidence instead).
- Palette redesign, colour-blind simulation, or new iconography — colour is
  already never the sole carrier.
- Motion, animation, and reduced-motion behaviour (already shipped).
- Redesigns. If the audit finds a surface that needs a structural redesign, it
  is recorded as a follow-up and split out with owner approval, not silently
  expanded into this track.
- RM-24 (tracked screenshots) and any copy changes.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Before any fix, the track records an audit of every player-facing text style as a foreground/background pair with its measured ratio, state and viewport; the audit also inventories every dialog root and every long surface. | must |
| FR-2 | Every non-exempt player-facing text pair meets WCAG AA: 4.5:1 for body text, 3:1 for large text (≥24px, or ≥18.66px bold) and UI boundaries, measured against the composited background at all three viewports. Disabled/inactive controls are exempt but must remain perceivable as disabled. | must |
| FR-3 | Secondary text stays visually subordinate to primary text: its measured contrast and type size remain ≤ the primary text on the same surface, and no primary text value changes unless it independently fails. | must |
| FR-4 | Every dialog root has an accessible name, declares `role="dialog"` and `aria-modal="true"`, lands focus inside on open, traps Tab, closes on Escape unless explicitly blocking, returns focus to its opener, and isolates the background. The shared `ui/modal` helper stays the single owner of this behaviour. | must |
| FR-5 | Every long-form navigation finding in the approved audit is fixed. At minimum, changing a handbook tab keeps focus predictable and does not leave the panel scrolled to a stale position. | must |
| FR-6 | The existing 15-cell UI regression probe computes rendered contrast in-page and asserts the dialog contract; a seeded violation fails the run, and the same run passes without it. | must |
| FR-7 | Affected surfaces are captured at 1440×900, 393×852 and 852×393 with no horizontal overflow and no console errors. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No behaviour, layout, sim, save, battle, or copy change beyond colour, ARIA, focus and scroll behaviour. |
| NFR-2 | No new runtime or dev dependency; the probe extends the existing `@playwright/cli` harness. |
| NFR-3 | The probe is deterministic: fonts and layout settle before measurement, animated values are not sampled, and the workflow's retry limit applies. |
| NFR-4 | No existing test assertion is deleted or loosened; `bun run verify` and `bun run build` stay green. |
| NFR-5 | Keyboard-only and reduced-motion paths keep working; no focus is trapped outside a deliberately modal surface. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | The audit artifact lists every player-facing text style with a pair, ratio, state and viewport; it is approved before the first fix commit. | FR-1 |
| AC-2 | Every non-exempt pair in the final audit meets its AA threshold at 1440×900, 393×852 and 852×393. | FR-2 |
| AC-3 | The audit contains no "unmeasured" surface and names each exemption with its WCAG reason. | FR-1, FR-2 |
| AC-4 | On every affected surface, secondary text remains ≤ primary in measured contrast and type size, and no text is hidden or removed to pass. | FR-3 |
| AC-5 | Every dialog root has an accessible name and passes the open/trap/Escape/restore/isolation checks, including the reset-confirm and the two non-`openModal` panels. | FR-4 |
| AC-6 | Every approved long-form navigation finding is fixed and verified keyboard-only; any finding split out is recorded with owner approval. | FR-5 |
| AC-7 | A seeded contrast violation makes the UI regression probe fail; removing it makes the same probe pass. | FR-6 |
| AC-8 | Screenshots at the three viewports show no overflow and the console stays clean. | FR-7 |
| AC-9 | The diff contains no sim/save/battle/copy change and no dependency or lockfile change. | NFR-1, NFR-2 |
| AC-10 | `bun run verify` and `bun run build` exit 0 with all tests green. | NFR-4 |

## Edge Cases

- Translucent panel over a bright scene frame: measure against the worst-case
  composited background, not the solid panel token.
- Hover, focus-visible, selected, and disabled states each measured separately.
- Nested overlays (settings → reset, graduation → nursery) restore the correct
  opener and the correct isolation count.
- Blocking dialogs (retirement/commit) must not dismiss on Escape and must
  still restore focus when closed by their own action.
- 393×852 with long headings wrapped to three lines; 852×393 with the dock and
  modal open together.
- Browser zoom at 200% does not clip a focused control.

## Dependencies

- **Tracks:** none. RM-13 is retired; its dependency row is satisfied and is
  removed when this track is promoted.
- **External:** Chromium via `@playwright/cli` (already required by the UI
  regression harness).

## Open Questions & Assumptions

- **Assumption:** "player-facing text" excludes dev tooling, debug overlays and
  text hidden from players.
- **Assumption:** disabled/inactive controls are exempt from the ratio per WCAG
  1.4.3, but they must still read as disabled and must not be the only place a
  fact appears.
- **Assumption:** the five existing UI scenarios are the coverage set; if the
  audit finds a dialog or long surface outside them, the probe gains that step
  rather than the spec growing a new harness.
- **Assumption:** the shared modal helper already satisfies most of FR-4; the
  audit proves it per root instead of assuming it.

## References

- `conductor/roadmap.md` RM-19
- `apps/client/src/ui/modal.ts`, `apps/client/src/ui/tabs.ts`
- `scripts/ui-regression/README.md`
- WCAG 2.2 SC 1.4.3 (contrast), 2.1.2 (no keyboard trap), 2.4.3 (focus order)
