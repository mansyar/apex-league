# Review: Wire dead audio cues and pause music beds on hidden tabs

- **Track:** `20261230-wire-dead-audio-cues`
- **Type:** `bug`
- **Branch:** `fix/20261230-wire-dead-audio-cues`
- **Range:** `fa3d3e5cbb0a67e44787e6b93f67c6d66f63ac05..cf00e12e`
- **Date:** `2026-12-30T03:56:03Z`
- **Verdict:** `PASS WITH FINDINGS`

## Summary

Solid, well-scoped implementation across all 20 diff files with strict NFR-2 boundary compliance and 16 KB module-size compliance (NFR-1). No Critical or High defects were found. Three Medium findings (`F1` hidden-tab boot order eagerly starts the ranch bed before `createRuntime` pauses it; `F2` mirror-name cup timeout decisions can play the wrong verdict jingle; `F3` missing unit tests for `cup/arena.ts`) and three Low findings (`F4` `lastKoBellTick` latch ordering, `F5` KO replay after reduced-motion instant dump, `F6` no-op stub assertion in `hud-screen.test.ts`) will be resolved in `Phase R1` under strict mode (`review.strict: true`).

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static (typecheck) | `bun run check` | pass | Reused from `verification/integrated.md` (`06b5f588`) |
| static (lint) | `bun run lint` | pass | Reused from `verification/integrated.md` (`06b5f588`) |
| static (build) | `bun run build` | pass | Reused from `verification/integrated.md` (`06b5f588`) |
| determinism | `bun run gate:determinism` | pass | Reused from `verification/integrated.md` (`06b5f588`) |
| unit (fast lane) | `bun run test:fast` | pass | Reused from `verification/integrated.md` (`06b5f588`) |
| unit (targeted audio/app/cup/runtime/size) | `bun test ...` | pass | Reused from `verification/integrated.md` (`06b5f588`) |
| unit (balance report) | `bun test --timeout 120000 packages/sim/src/battle/continuous/balance-report.test.ts` | pass | Reused from `verification/integrated.md` (`06b5f588`) |
| unit (slow + fuzz gate slice) | `bun test --timeout 120000 packages/sim/src/rival-roster.test.ts ...` | pass | Reused from `verification/integrated.md` (`06b5f588`) |
| docs truth | `bun test scripts/doc-truth.test.ts` | pass | Reused from `verification/integrated.md` (`06b5f588`) |
| visual (UI smoke + a11y) | `bun run test:ui:smoke` | pass | Reused from `verification/integrated.md` (`06b5f588`) |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `apps/client/src/app/audio.test.ts`, `apps/client/src/audio/cues.test.ts` | covered |
| AC-1 | P1.T1 | `apps/client/src/app/audio.test.ts`, `apps/client/src/audio/cues.test.ts` | covered |
| FR-2 | P1.T2 | `apps/client/src/app/hud-screen.test.ts`, `apps/client/src/app/screens.test.ts`, `apps/client/src/cup/audio-hooks.test.ts` | covered |
| AC-2 | P1.T2 | `apps/client/src/app/hud-screen.test.ts`, `apps/client/src/app/screens.test.ts`, `apps/client/src/cup/audio-hooks.test.ts` (see F6) | covered |
| FR-3 | P1.T3 | `apps/client/src/audio/cues.test.ts`, `apps/client/src/app/audio.test.ts`, `apps/client/src/app/screens.test.ts` (see F2, F4, F5) | partial |
| AC-3 | P1.T3 | `apps/client/src/cup/audio-hooks.test.ts` missing `cup/arena.ts` direct coverage (see F3) | partial |
| FR-4 | P2.T1, P2.T2 | `apps/client/src/audio/musicBeds.test.ts`, `apps/client/src/app/runtime.test.ts` (see F1) | partial |
| AC-4 | P2.T1, P2.T2 | `apps/client/src/audio/musicBeds.test.ts`, `apps/client/src/app/runtime.test.ts` (see F1) | partial |
| NFR-1 | Phase 1–2 | `apps/client/src/module-size.test.ts` | covered |
| NFR-2 | Phase 1–2 | `git diff --stat` (conflict-guarded files untouched; `main.ts` line 353–360 only) | covered |
| NFR-3 | Phase 1–2 | `duck.test.ts`, `player.test.ts`, `audio.test.ts`, `musicBeds.test.ts` (see F5) | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- **F1 — Hidden-tab boot eagerly starts the ranch bed before `createRuntime` pauses it**
  - **File:** `apps/client/src/app/audio.ts:51`
  - **What:** `createAudioWiring` calls `beds.setScene("ranch")` at `apps/client/src/main.ts:186` while `beds.paused` is still `false`; `createRuntime` only forwards `document.hidden` via `beds?.setPaused(true)` later at `apps/client/src/main.ts:353`.
  - **Why:** On a background-tab boot (`document.hidden === true`), `MusicBeds.setScene("ranch")` eagerly creates the `<audio>` element, calls `el.play()`, and starts the fade interval before pausing 167 lines later. Per the HTMLMediaElement spec, `play()` sets `el.paused = false` synchronously before checking autoplay, latching `resumeOnUnpause = true` even though `resume()` never fired.
  - **Fix:** Initialize pause state before setting the default scene in `createAudioWiring`: `if (typeof document !== "undefined" && document.hidden) beds.setPaused(true)` immediately before `beds.setScene("ranch")`.
  - **Requirement:** FR-4, AC-4
  - **Test gap:** `apps/client/src/app/audio.test.ts` does not cover hidden-tab boot (`document.hidden === true`) during `createAudioWiring`.

- **F2 — Mirror-name cup time decisions can play the wrong verdict jingle**
  - **File:** `apps/client/src/cup/arena.ts:129`
  - **What:** For mirror-name matches (`owned.name === rival.name`), `currentOutcome` uses `winningSideKey(verdict.battle) === mem.fightNow.owned.key`, which compares raw `finalHp` instead of `pointsWinner`'s HP percentage, poise damage, and seed tiebreak.
  - **Why:** A mirror-name cup timeout won on HP%, poise, or seed parity with lower raw HP (or lost with higher raw HP) plays the inverted verdict jingle.
  - **Fix:** When `verdict.battle.winner !== null` and a `time` event exists, compare that `time` event's `actorKey === mem.fightNow.owned.key` (since `resolveContinuous` keys mirror side 0 as `name` and side 1 as `name#1`), falling back to `winningSideKey` only when no `time` event exists.
  - **Requirement:** FR-3
  - **Test gap:** No test exercises mirror-name timeout outcome mapping against `pointsWinner`.

- **F3 — No unit tests cover `cup/arena.ts` verdict dedup, replay reset, outcome mapping, or confirm cue**
  - **File:** `apps/client/src/cup/arena.ts:175`
  - **What:** `cup/audio-hooks.test.ts` covers `createEntry`, `createBoard`, and `createCoachRoom`, while `app/screens.test.ts` tests `createCupHandlers.onVerdict` directly; nothing invokes `createArena` from `cup/arena.ts`.
  - **Why:** `verdictPlayed` dedup between `onStep("judge")` and `onFinish`, `onReplayStart` reset, KO verdict fallback in `onFinish`, `currentOutcome` derivation, and fight-launch `confirm` cue are untested at their production call site.
  - **Fix:** Add unit tests in `apps/client/src/cup/audio-hooks.test.ts` covering `fight()` `confirm` cue, single verdict fire on `judge` + `onFinish`, KO verdict fire in `onFinish`, `onReplayStart` resetting `verdictPlayed`, and win/loss/draw/mirror outcomes.
  - **Requirement:** AC-3
  - **Test gap:** Missing direct unit coverage for `apps/client/src/cup/arena.ts`.

### Low

- **F4 — `lastKoBellTick` latches even when muted and lacks an explicit fight/replay reset**
  - **File:** `apps/client/src/app/audio.ts:65`
  - **What:** `lastKoBellTick = step.tick` executes before checking `const bell = cueForStep({ ...step, bell: true }, settings)`, and only resets when a non-KO step flows through `playStepCue`.
  - **Why:** Unmuting mid-double-KO at tick T or playing consecutive KO steps sharing tick T without an intervening non-KO step suppresses the second bell.
  - **Fix:** Assign `lastKoBellTick = step.tick` only after `if (bell)`.
  - **Requirement:** FR-3
  - **Test gap:** `audio.test.ts` does not cover unmuting mid-double-KO.

- **F5 — Slow replay of a KO cup match after a reduced-motion dump silently drops the verdict jingle**
  - **File:** `apps/client/src/cup/arena.ts:193`
  - **What:** `cup/arena.ts` forwards `onFinish`'s `instant` flag to `handlers.onVerdict`, while pre-existing `apps/client/src/playbackDriver.ts:273,292` never clears `runInstant` inside `replay()`.
  - **Why:** Replaying a reduced-motion KO cup match slowly plays `ko` and `ko-bell` (`onStep` receives `instant = false`) but skips the verdict jingle (`onFinish` receives `instant = true`).
  - **Fix:** Track a `replaying` flag in `cup/arena.ts` (set `true` in `onReplayStart`, `false` in `fight()`) and pass `replaying ? false : instant` to `onVerdict` in `onFinish` — keeping `playbackDriver.ts` untouched.
  - **Requirement:** NFR-3
  - **Test gap:** No test replays a reduced-motion instant-dumped KO cup fight.

- **F6 — Passive-update assertion calls a no-op stub `hud.update`**
  - **File:** `apps/client/src/app/hud-screen.test.ts:255`
  - **What:** `normal.hud.update(base)` invokes the fake `{ update: () => {} }` stub rather than the real `createHudScreen` update wrappers.
  - **Why:** The assertion is a tautology and would not detect a presentation cue added to `createHudScreen`'s update path.
  - **Fix:** Replace or tighten the assertion to verify the real passive update behavior or remove the misleading stub assertion and document the handler-level boundary clearly.
  - **Requirement:** AC-2
  - **Test gap:** Passive update non-firing on `createHudScreen` wrappers is not exercised by that line.

## Overrides

- none

## Plan compliance

Matches Phase 1 and Phase 2 scope, checkpoints (`cf7e6f2d`, `06b5f588`), and NFR-1/NFR-2 boundaries. All 9 Phase 1 deviations are minimal and documented in `verification/phase-1.md`; Phase 2 has zero deviations and edits `main.ts` strictly at the `createRuntime` call site. The 3 remaining unused variant `.ogg` assets (`fire-1.ogg`, `melee-hit-1.ogg`, `melee-hit-2.ogg`) are documented for `RM-44`.

## Out of scope

- Pre-existing: `apps/client/src/main.ts` does not call `audio.beds.setMuted(store.get().settings.muted)` at boot (only `setVolume` is applied at boot; `setMuted` runs on subsequent store commits).
- Pre-existing: `apps/client/src/verdict/copy.ts` (`cupTitle`) uses the same `winningSideKey` raw-HP heuristic on mirror matches as F2.
- Pre-existing: `apps/client/src/playbackDriver.ts` does not reset `runInstant` inside `replay()` (worked around cleanly inside `cup/arena.ts` in F5).
- Deferred to `RM-44`: `fire-1.ogg`, `melee-hit-1.ogg`, `melee-hit-2.ogg` alternate combat variants.

## Debt

- none (strict mode: all 6 findings queued for `Phase R1: Review Fixes`).

## Doc sync

`pending`

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 3 | 3 | 0 |
