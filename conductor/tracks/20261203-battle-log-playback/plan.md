# Battle log noise and pause/replay controls — Implementation Plan

> **For the implementing agent:** Execute the phases in order. Each phase has a
> bounded goal, a file scope, and a verification command. Do not begin a phase
> until the previous one is verified. `Touches` is a contract, not a suggestion:
> if a phase needs a file outside it, stop and report instead of widening scope
> silently.

## Phase 1: Pure log model (collapse, noise, cap)

- **Goal:** A DOM-free model turns a stream of log lines into rows where
  consecutive repeats are one expandable count row, no-state-change lines are
  dropped, and the list is capped with an "earlier lines" row.
- **Depends on:** none
- **Covers:** FR-5, FR-6, FR-7, NFR-4
- **Touches:** `apps/client/src/spar/log-model.ts`,
  `apps/client/src/spar/log-model.test.ts`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 apps/client/src/spar/log-model.test.ts apps/client/src/spar/log.test.ts`
- **Status:** verified
- **Result:** Accepted after 1 rework. The pure model collapses consecutive identical beats into one row with a count, drops only the hold beat (the one no-op line kind the simulator emits), keeps damage/status/position/special/KO/verdict lines, and caps at `LOG_CAP` 120 with a single `N earlier lines` row, trimming whole runs only. Scoped 26 pass / 0 fail / 71 expect; module-size 5/0; Biome clean; full gate 4923 pass / 1 skip / 0 fail, build exit 0.
- **Checkpoint:** 2cbf0776
- **Evidence:** verification/phase-1.md

- [x] **P1.T1: Model the row stream** — covers: FR-5, FR-6
  - [x] **P1.T1.1:** Write failing tests first for: three identical consecutive
        lines → one row with count 3; the same line split by a different line →
        two rows; a no-state-change line dropped while neighbouring damage and
        status lines survive; a single line → one row.
  - [x] **P1.T1.2:** Implement the pure reducer so the failing tests pass, with
        the noise rule expressed as a predicate over a line's state effect rather
        than a hard-coded list of strings where possible.
  - [x] **P1.T1.3:** Expose expand/collapse as pure state (`expanded` per row id)
        so the DOM layer never owns the truth.
- [x] **P1.T2: Cap the list** — covers: FR-7
  - [x] **P1.T2.1:** Failing test: feeding cap+5 lines yields exactly cap rows of
        content plus one `5 earlier lines` row; feeding cap-1 yields no such row.
  - [x] **P1.T2.2:** Implement trimming that keeps the newest entries and folds
        the trimmed count into the earlier-lines row.
  - [x] **P1.T2.3:** Failing test: trimming while a count row is visible keeps the
        count row's own count intact (trimming removes whole rows, never partial
        groups).
- [x] **P1.T3: Keep the module inside the cap** — covers: NFR-4
  - [x] **P1.T3.1:** Confirm `bun test --check --timeout 120000 apps/client/src/module-size.test.ts`
        still passes, and that the new module is pure (no DOM import).

## Phase 2: Pause and replay on both battle chromes

- **Goal:** One pause pill and one replay control, on the spar chrome and the cup
  chrome, each driving that shell's `BattleSession` through one presenter; pause
  clears at verdict and no-ops in an instant dump.
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-8, NFR-1, NFR-2
- **Touches:** `apps/client/src/battleUI.ts`,
  `apps/client/src/cup/screens/battle-chips.ts`, `apps/client/src/spar/panel.ts`,
  `apps/client/src/spar.ts`, `apps/client/src/cup.ts`,
  `apps/client/src/spar.css`, `apps/client/src/cup.css`,
  `apps/client/src/battleUI.test.ts`, `apps/client/src/spar/panel.test.ts`,
  `apps/client/src/cup/battle-chips.test.ts`, `apps/client/src/base.css`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 apps/client/src/battleUI.test.ts apps/client/src/spar/panel.test.ts apps/client/src/cup/battle-chips.test.ts apps/client/src/battle-session.test.ts`
- **Status:** verified
- **Result:** Accepted with one primary-side fix. One shared presenter (`battlePause.ts`, re-exported from `battleUI.ts`) drives Pause/Resume on both shells; the spar and cup chromes each bind it to the single shared session, replay is offered on every finished bout on both surfaces, teardown resumes before stopping, the verdict disables pause and an instant dump hides it. Fix: `base.css` was missing `.spar-pause` in the phone 44 px tap-target floor, so the new pill measured 22 px next to 44 px siblings; one line added and re-measured at 44 px. Scoped 82 pass / 0 fail / 229 expect; Biome clean on 11 files; full gate 4945 pass / 1 skip / 0 fail, build exit 0; browser proof on spar 393x852 and 852x393 plus cup 393x852 and 852x393 (pause freezes the log, Resume/aria-pressed, verdict disabled, replay works, instant hides pause, no overflow, no application console errors).
- **Checkpoint:** aaa917ea
- **Evidence:** verification/phase-2.md, verification/phase-2-*.png

- [x] **P2.T1: Shared pause/replay presenter** — covers: FR-2, FR-3
  - [x] **P2.T1.1:** Failing test: the presenter maps a session state to exactly
        one button view (`Pause` + `aria-pressed=false` while running, `Resume` +
        `true` while held, disabled at verdict, hidden for an instant dump).
  - [x] **P2.T1.2:** Implement it beside `renderSpeedButton` so both shells reuse
        one mapping instead of duplicating labels.
- [x] **P2.T2: Wire the spar chrome** — covers: FR-1, FR-4, FR-8
  - [x] **P2.T2.1:** Failing test: the spar chrome builds a pause pill and a
        replay control, and the replay control is no longer reduced-motion-only.
  - [x] **P2.T2.2:** Bind both to the session (`setPaused`, `replay`), and make
        teardown resume before stopping so a closed panel cannot leave the shared
        session held.
- [x] **P2.T3: Wire the cup chrome** — covers: FR-1, FR-2, FR-4
  - [x] **P2.T3.1:** Failing test: the cup chrome builds the same two controls
        using the shared presenter, and its pause path calls
        `shared.battle.setPaused`.
  - [x] **P2.T3.2:** Bind replay for a finished cup bout, including a bout that
        ended by forfeit or elimination.
- [x] **P2.T4: Layout and focus** — covers: NFR-1, NFR-2
  - [x] **P2.T4.1:** Chrome CSS keeps both pills inside the existing bar at
        `393×852` and `852×393` with no horizontal scroll.
  - [x] **P2.T4.2:** Both controls are Tab-reachable with the existing focus
        treatment and `aria-pressed` state; no new keyboard shortcut.

## Phase 3: Log rendering, integration proof and the full gate

- **Goal:** The spar log renders through the Phase 1 model with a working
  expand/collapse interaction, and the whole gate plus a browser matrix proves
  the track end to end.
- **Depends on:** Phase 1, Phase 2
- **Covers:** FR-5, FR-6, FR-7, NFR-1, NFR-2, NFR-3, AC-5, AC-6, AC-7, AC-9
- **Touches:** `apps/client/src/spar.ts`, `apps/client/src/spar.css`,
  `apps/client/src/spar/log-view.ts`,
  `apps/client/src/spar/log-model.ts`,
  `apps/client/src/spar/log-model.test.ts`,
  `apps/client/src/spar/panel.test.ts`,
  `conductor/tracks/20261203-battle-log-playback/verification/`,
  `conductor/tech-stack.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** Accepted with one primary-side correction. The spar log now renders `buildLogModel` rows through `spar/log-view.ts` (count rows are real `<button aria-expanded>` nodes that expand to their originals, a plain `N earlier lines` row, autoscroll only when already at the bottom), and the model's noise rule was extended to the continuous engine's `holds.` line after the live matrix showed it surviving — FR-6 had been applied to the wrong engine. Gate 4954 pass / 1 skip / 0 fail, build exit 0; browser matrix at 1440x900, 393x852 and 852x393 shows counts collapsing/expanding, zero hold lines, parked scroll staying parked, pause freezing the log, no horizontal scroll and no console errors; cup pause/replay re-measured at 1440x900.
- **Checkpoint:** a9f0541f
- **Evidence:** verification/phase-3.md, verification/phase-3-log-*.png

- [x] **P3.T1: Render the log through the model** — covers: FR-5, FR-6, FR-7
  - [x] **P3.T1.1:** Replace the per-beat append with a model-driven render that
        rebuilds or patches rows, keeping autoscroll only when the reader is
        already at the bottom.
  - [x] **P3.T1.2:** Make the count row a real button with `aria-expanded`, and
        keep the expanded originals in the DOM so they are reachable without
        losing the count.
  - [x] **P3.T1.3:** Prove the interaction with a test, including a repeat that
        arrives after a row was expanded.
- [x] **P3.T2: Browser proof** — covers: AC-9, NFR-1
  - [x] **P3.T2.1:** At `1440×900`, `393×852` and `852×393`: pause and resume a
        live spar, pause and resume a live cup bout, replay a finished bout on
        both shells, expand a count row, and confirm no horizontal scroll and a
        clean console.
  - [x] **P3.T2.2:** Record the evidence file with the exact commands and the
        observed numbers.
- [x] **P3.T3: Gate and docs** — covers: NFR-3
  - [x] **P3.T3.1:** Run the full gate and record the totals in the phase
        evidence.
  - [x] **P3.T3.2:** Add the dated `conductor/tech-stack.md` entry describing the
        pause/replay contract and the log model.
  - [x] **P3.T3.3:** Confirm no `packages/**`, save-format or dependency change
        appears in the track diff.

## Phase R1: Review round 1 fixes

- **Goal:** Close the review's blocking findings without widening the feature:
  replay after a reduced-motion cup bout, a manual pause that holds the scene and
  staging as FR-1 requires, a count row that keeps keyboard focus when it is
  toggled, and behavioural tests for the log view.
- **Depends on:** Phase 3
- **Covers:** FR-1, FR-4, FR-5, FR-8, NFR-2, AC-4, AC-8
- **Touches:** `apps/client/src/battlePause.ts`,
  `apps/client/src/cup/screens/battle-chips.ts`, `apps/client/src/cup.ts`,
  `apps/client/src/spar.ts`, `apps/client/src/spar/log-view.ts`,
  `apps/client/src/app/screens.ts`, `apps/client/src/battleUI.ts`,
  `apps/client/src/battleUI.test.ts`, `apps/client/src/spar/panel.test.ts`,
  `apps/client/src/cup/battle-chips.test.ts`,
  `conductor/tracks/20261203-battle-log-playback/verification/phase-R1.md`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 apps/client/src/battleUI.test.ts apps/client/src/spar/panel.test.ts apps/client/src/cup/battle-chips.test.ts apps/client/src/battle-session.test.ts`
- **Status:** verified
- **Result:** Accepted. F1 (instant cup replay) re-armed before the run and proven in the browser on a reduced-motion seeded cup; F2 wires a manual pause to scene and staging from ScreenDeps; F3 restores focus to the rebuilt count row; F4 adds behavioural createLogView tests. Scoped 99 pass / 0 fail / 311 expect; module-size 5/0; Biome clean on 11 files; full gate 4963 pass / 1 skip / 0 fail, build exit 0.
- **Checkpoint:** 72269f5e
- **Evidence:** verification/phase-R1.md, verification/phase-R1-cup-instant-393x852.png

## Phase R2: Review round 2 fixes

- **Goal:** Close the confirmation round's remaining Medium (the F1 fix was not
  regression-locked) and its two Lows (focus negatives, a stale spec sentence).
- **Depends on:** Phase R1
- **Covers:** FR-4, FR-8, AC-4, AC-8, NFR-2
- **Touches:** `apps/client/src/cup.ts`,
  `apps/client/src/cup/screens/battle-chips.ts`, `apps/client/src/cup-screens.ts`,
  `apps/client/src/cup/battle-chips.test.ts`,
  `apps/client/src/spar/panel.test.ts`,
  `conductor/tracks/20261203-battle-log-playback/verification/phase-R2.md`
- **Verification:** `bun test --check --parallel=4 --timeout 120000 apps/client/src/battleUI.test.ts apps/client/src/spar/panel.test.ts apps/client/src/cup/battle-chips.test.ts apps/client/src/battle-session.test.ts`
- **Status:** verified
- **Result:** Accepted. `beginWithChrome` is now the production path and is pinned by two order tests plus a source seam that forbids a hand-rolled wrapper again; falsified by reverting the wrapper (13 pass / 1 fail). Two negative focus tests added; the spec's last "single shared session" phrase corrected. Scoped 104 pass / 0 fail / 321 expect; module-size 5/0; Biome clean; full gate 4968 pass / 1 skip / 0 fail, build exit 0.
- **Checkpoint:** 862a5118
- **Evidence:** verification/phase-R2.md
