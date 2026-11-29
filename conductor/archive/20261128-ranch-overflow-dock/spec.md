# Make Mobile Ranch Panels Mutually Exclusive — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

On mobile ranch layouts, the floating **More** panel, **creature plate**, and
**Actions** dock currently have independent open state. The existing CSS only
coordinates the creature plate and dock, so More can paint over interactive
controls. This track makes the three surfaces one mobile accordion while
preserving their existing controls, focus behavior, and desktop independence.

## Problem / Motivation

At the required 393px mobile width, leaving More open while expanding Actions
can paint the floating panel over the top care buttons. The failure is
content-dependent: a fresh day-1 ranch did not overlap, while the archived
ranch-hierarchy verification captured the occluded state. Players can lose
access to care actions, and the layout violates the product guideline that no
mobile panel may occlude an interactive element.

## Goals & Success Metrics

- **Goal:** Treat the creature plate, More overflow, and Actions dock as one
  mobile accordion.
- **Metric:** At `393×852` and `852×393`, opening any panel closes the other two.
- **Metric:** Every opening direction, keyboard/focus contract, initial state,
  viewport transition, and desktop isolation has automated or browser evidence.

## Scope

### In Scope

- Shared mobile exclusivity for the creature plate, More overflow, and Actions
  dock.
- Initialization and viewport-transition reconciliation.
- Closing the training picker when its dock closes.
- Existing More focus/Escape behavior and visible-focus preservation.
- Unit/source regression coverage plus portrait, short-landscape, and desktop
  browser evidence.

### Out of Scope

- Sim, save schema, action order, handlers, copy, AP/economy, and dependencies.
- Changing tablet/desktop panel independence or initial desktop defaults.
- A broader ranch visual redesign or new persisted preferences.

## Bug Details

- **Reproduction steps:**
  1. Open the ranch at a 393px phone viewport.
  2. Open More, then expand Actions while More remains open.
  3. In the content-dependent archived state, More paints over the top care
     buttons.
- **Expected behavior:** Opening Actions closes More (and the creature plate),
  leaving one mobile panel open and every interactive reachable.
- **Actual behavior:** More and Actions can remain open together because their
  state mutations are independent and More floats outside the existing
  `.hud-stack:has(...)` coordination.
- **Root-cause hypothesis:** `view.creatureOpen`, `view.overflowOpen`, and
  `view.dockOpen` are mutated independently; the measured More seat is not part
  of the creature-plate/dock CSS mutual exclusion.
- **Regression test:** A pure accordion state test and shell integration test
  must fail before the fix because two or three panels can remain open.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | In the phone tier (`≤767.98px`) or short-landscape tier (`landscape` and `≤500px` height), opening the creature plate, More, or Actions closes the other two and updates their visible state/ARIA together. | must |
| FR-2 | Closing Actions also closes its training picker. Initial load and viewport changes must not leave multiple mobile panels open. | must |
| FR-3 | Preserve current focus contracts: More focuses its first chip when opened; Escape in More closes it and returns focus to More; picker Escape behavior stays unchanged. A panel closed programmatically must not leave focus in a hidden subtree. | must |
| FR-4 | One shared controller coordinates panel state; behavior must not depend on duplicated click-handler logic or geometry guessing. | must |
| FR-5 | Outside the two mobile tiers, the controller does not force panel closures; existing independent panel behavior and initial desktop defaults remain unchanged. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No sim/save/dependency change; client modules remain within the 12 KB cap. |
| NFR-2 | Both required mobile viewports have no horizontal page scroll, no panel/control occlusion, and a clean browser console. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | For each of the three panels, opening it from every other panel state leaves only that panel open; closing Actions clears `pickerOpen`. | FR-1, FR-2 |
| AC-2 | Initial short-landscape load and phone ↔ short-landscape ↔ desktop transitions never produce two open mobile panels. | FR-2, FR-5 |
| AC-3 | Browser checks prove More focus-on-open, More Escape/focus return, unchanged picker Escape, and no focus stranded in a closed panel. | FR-3 |
| AC-4 | At `1440×900`, More, creature plate, and Actions can remain independently open as before. | FR-5 |
| AC-5 | At `393×852` and `852×393`, all three panels are exercised alone and in every opening order with no occluded interactive, no h-scroll, and zero console errors. | FR-1, NFR-2 |
| AC-6 | Full verification/build and module-size checks pass; no sim/save/dependency diff exists. | NFR-1 |

## Edge Cases

- Opening Actions while its picker is open must not leak picker state when
  another panel closes it.
- Short landscape currently defaults the dock open while More also defaults
  open; initialization must reconcile this conflict, with Actions taking
  precedence on initial load.
- On viewport changes, entering a mobile tier keeps Actions if it is open;
  otherwise it closes conflicting panels. Leaving mobile tiers preserves
  session state and stops enforcing exclusivity.
- A programmatic close must move focus out of a panel that becomes hidden.
- Desktop initial state must still allow More, creature plate, and Actions to
  be open independently.

## Dependencies

- **Tracks:** `20261128-ranch-hierarchy` (complete and merged).
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** The mobile tiers are the existing phone width query and the
  existing short-landscape query; tablet portrait and normal desktop are out of
  scope.
- **Assumption:** Actions wins when initial short-landscape defaults conflict.
- **Assumption:** Existing session state persists when leaving a mobile tier;
  the controller simply stops forcing closures outside mobile.
- **Assumption:** The archived content-dependent reproduction remains valid
  even though a fresh day-1 state does not overlap.

## References

- `conductor/archive/20261128-ranch-hierarchy/verification/integrated.md` — R1
  overflow/dock residual.
- `conductor/archive/20261128-ranch-hierarchy/verification/phase-3.md` — prior
  mobile matrix.
- `apps/client/src/hud/shell.ts`, `overflow.ts`, `dock-collapse.ts`, `types.ts`.
- `apps/client/src/ranch.css`.
- `conductor/product-guidelines.md` — mobile bar at 393px in both orientations.
