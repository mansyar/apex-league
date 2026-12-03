# Battle log noise and pause/replay controls — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Every bout in Apex League can be watched, but it cannot be **held**: there is no
pause control anywhere in the client, even though the playback driver has
implemented `setPaused` and `replay` since the playback work and `runtime.ts`
already forwards pause into the scene, staging, spar and cup. At the same time
the spar battle log appends one raw line per beat, so a three-match cup bout or a
long spar reads as a wall of near-identical rows. This track exposes the pause
the engine already supports on both battle shells, gives every finished bout a
replay, and turns the log into a summary that collapses repeats, drops lines that
carry no state change, and stays bounded on a phone.

## Problem / Motivation

- **Pause is unreachable.** A player who wants to read the log, take a call, or
  look at a status line cannot stop the fight. The mechanism exists but no
  control binds to it, so the plumbing is dead weight and the feature is
  invisible.
- **Replay is asymmetric.** The spar offers "Replay slowly" only as a
  reduced-motion accommodation; the cup — the longer, more consequential bout,
  with three matches and a promotion on the line — has no replay at all.
- **The log is a raw stream.** Consecutive identical or same-move beats each get
  their own row, and bookkeeping lines that changed nothing still print. On a
  393px phone the log box fills within a couple of rounds, so the reader scrolls
  past noise to find the one line that mattered, and nothing bounds how many
  entries a long bout keeps alive.

If this is not solved, the log stays a debugging feed rather than a recount, and
the most interesting moments in a bout (a status landing, a streak) are buried.

## Goals & Success Metrics

- **Goal:** a player can pause and resume either battle shell with one control,
  rewatch any finished bout, and read a spar log that summarises repeats instead
  of repeating them.
- **Metric:** in a recorded 393×852 portrait cup bout, the collapsed log shows
  no two consecutive rows that describe the same repeated beat, the row count
  stays within the cap, and every hidden original is reachable by expanding its
  count row; pause and replay reachable by Tab and by tap on both shells with a
  clean console.

## Scope

### In Scope

- A pause pill on the spar battle chrome and on the cup battle chrome, driving
  the single shared session.
- Pause that clears itself when the verdict lands, so no dead control survives a
  finished bout.
- A replay control on **both** shells for every finished bout, keeping the
  existing reduced-motion replay meaning.
- A pure, unit-tested log model: consecutive-repeat collapsing with an expandable
  count row, noise-line suppression, and a length cap with an "earlier lines"
  row.
- The spar log rendering through that model, with the expand/collapse
  interaction.
- Accessibility for the new controls (Tab, `aria-pressed`, visible focus) and a
  graceful no-op for the reduced-motion instant dump.
- docs: `conductor/tech-stack.md` entry for the log model and pause contract.

### Out of Scope

- Any change to the simulation, RNG, damage, status, verdict or determinism.
- A new log box for the cup; the cup keeps its narration line and gains only
  pause and replay.
- Re-skinning the battle chrome, new icons, or a control bar redesign.
- Keyboard shortcuts beyond the buttons themselves (no Space-to-pause).
- Persisting logs across bouts, exporting them, or sharing them.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | While a bout is live, a pause control is present on both the spar battle chrome and the cup battle chrome, and activating it pauses the same shared session (scene, staging and playback all hold). | must |
| FR-2 | The pause control reflects state: its label reads `Pause` while running and `Resume` while held, and its `aria-pressed` matches. Both shells show the same state for the same session. | must |
| FR-3 | Pause clears itself when the verdict is reached: the control is disabled or hidden at verdict, so a finished bout cannot be paused. | must |
| FR-4 | Every finished bout can be replayed from both shells; a replay restarts the log from empty and the bout becomes live again (and therefore pausable) until it finishes. | must |
| FR-5 | The spar battle log collapses consecutive lines that describe the same repeated beat into one count row showing the line and `xN`; activating the count row expands the original lines beneath it and activating again collapses them. | must |
| FR-6 | The log suppresses lines that carry no state change while keeping every line that changes damage, status, position, KO or verdict. | must |
| FR-7 | The log keeps at most ~120 entries; when older entries are trimmed a single `N earlier lines` row stands in their place. | must |
| FR-8 | In the reduced-motion instant dump, pause no-ops gracefully (hidden or disabled rather than lying about state) and replay keeps its existing meaning. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No horizontal page scroll and no occluded control at `393×852` or `852×393`; the new pills fit inside the existing battle chrome without reflowing it. |
| NFR-2 | Both new controls are Tab-reachable, expose state through `aria-pressed`, keep the existing visible focus treatment, and meet the existing touch-target contract. |
| NFR-3 | Presentation only: `packages/sim`, save format, results and the determinism gate are untouched, and pause or replay can never change an outcome. |
| NFR-4 | No new dependency; every touched production module stays under the 12 KB client cap; the log model is pure and DOM-free so it is unit-testable without a browser. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | With a live spar bout, tapping the pause pill holds the fight, the label flips to `Resume`, and tapping again continues from the same beat. | FR-1, FR-2 |
| AC-2 | The same hold-and-continue behaviour is proven on the cup battle chrome. | FR-1, FR-2 |
| AC-3 | When the verdict appears the pause control is gone or disabled on both shells. | FR-3 |
| AC-4 | A finished spar bout and a finished cup bout both replay from the UI, each restarting its log and running to a second verdict. | FR-4 |
| AC-5 | Three consecutive identical log lines render as one row labelled with `x3`, and expanding it reveals the three original lines. | FR-5 |
| AC-6 | A known bookkeeping line that changed nothing does not appear, while the damage/status lines around it do. | FR-6 |
| AC-7 | A log fed more than the cap of lines shows the `N earlier lines` row and keeps exactly the cap of newest entries. | FR-7 |
| AC-8 | In a reduced-motion instant dump the pause control is not shown as actionable and replay still works. | FR-8 |
| AC-9 | Browser matrix at `1440×900`, `393×852` and `852×393`: new pills visible and hit-testable, no horizontal scroll, console clean, pause and replay exercised on both shells. | NFR-1, NFR-2 |

## Edge Cases

- Pause pressed on the beat that produces the verdict (the control must not
  linger as actionable after the verdict paints).
- Panel closed, Escape pressed or scrim tapped while held: teardown must stop the
  session cleanly and never leave the shared session paused for the next bout.
- Replay requested while held: the replay must start from a running state.
- A log with a single line, or repeats separated by a different line (only
  **consecutive** repeats collapse).
- Repeats still arriving after a count row was expanded (the count and the
  expanded rows must stay consistent).
- Exactly at the cap boundary, and trimming while a count row is on screen.
- A cup bout that ends by forfeit or an eliminated bracket, and a bout whose
  verdict reason is already displayed.
- Reduced motion on, or a bout dumped instantly, where there is nothing to pause.

## Dependencies

- **Tracks:** none. Playback (`setPaused`, `replay`, `toggleSpeed`) and the
  runtime pause forwarding are already merged.
- **External:** none.

## Open Questions & Assumptions

- **Assumption (corrected at review round 1):** each shell owns its own
  `BattleSession` — `spar.ts` creates one, and `cup/arena.ts` creates another for
  the bracket — and both are driven by the same `createPausePresenter` contract,
  so one pause *shape* and one control contract serve both shells. They are never
  live at the same time, so a single pause state is still what the player sees.
- **Assumption:** "noise" is decided against the real line catalogue during
  implementation and recorded in the phase evidence; FR-6 names the rule
  (no state change) rather than hard-coding a line list in the spec, so the list
  can grow without reopening the requirement.
- **Assumption:** the log cap is ~120 entries because that is what the product
  answer chose; the exact constant is an implementation detail recorded in
  evidence, not a requirement.
- **Assumption:** the cup has no log box today (`cup/screens/battle-chips.ts`
  builds only the speed pill) and this track does not add one.

## References

- `apps/client/src/playbackDriver.ts` — `replay()`, `setPaused()`,
  `toggleSpeed()` (lines 90, 100, 296-326).
- `apps/client/src/battle-session.ts` — pause/replay delegation (134-136,
  192-196).
- `apps/client/src/app/runtime.ts` — pause forwarded to scene, staging, spar and
  cup (59-62).
- `apps/client/src/spar.ts` — `showLine` appends one `.spar-line` per beat (131-136).
- `apps/client/src/cup/screens/battle-chips.ts` — the cup chrome today.
- `conductor/roadmap.md` — RM-17.
