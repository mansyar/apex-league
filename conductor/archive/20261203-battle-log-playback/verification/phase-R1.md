# Phase R1 evidence — Review round 1 fixes

- Track: `20261203-battle-log-playback`
- Branch: `feat/20261203-battle-log-playback`
- Phase base: `ce4b2e56`
- Findings: F1 High, F2 Medium, F3 Medium, F4 Medium (F5/F6 are the primary's)
- Covers: FR-1, FR-4, FR-5, FR-8, NFR-2, AC-4, AC-8

## What changed

| Finding | Fix |
| --- | --- |
| F1 | `battlePause.ts` gains `setInstant(next)` (flag + re-render only). `cup/screens/battle-chips.ts` gains `markInstant(instant)` that calls it and never touches `replayButton`. `cup.ts` now arms the chrome **before** `beginBattle` and applies `markInstant(true)` after an instant path. |
| F2 | `spar.ts` wraps its presenter sink with `handlers.onPause?.(paused)`; `cup/screens/battle-chips.ts` calls its new optional `onPause` argument in the same sink. `SparHandlers` / `CupHandlers` declare the optional callback, and `app/screens.ts` wires both factories to `deps.scene.setPaused` + `deps.staging.setPaused`. |
| F3 | `spar/log-view.ts`: every count button carries `data-row-id`; `paint` remembers the focused row id before a rebuild/tail patch and refocuses the rebuilt button (queried by `data-row-id`) when that row still exists. |
| F4 | `spar/panel.test.ts` now instantiates `createLogView` against the existing `FakeElement`/`document` stub and proves the count row, the autoscroll gate and `clear` behaviourally. |

Idempotency check for the F2 double-drive: `scene.setPaused` returns early when the
value is unchanged (`scene/frame.ts:132`) and `staging.setPaused` reaches
`EffectLoop.pause/resume`, which also return early in the same state
(`fx/loop.ts:114` and `:126`). No workaround was needed. The runtime's
hidden-tab fan-out is untouched.

## RED (real output, before implementation)

```text
$ bun test --check --parallel=4 --timeout 120000 apps/client/src/battleUI.test.ts apps/client/src/spar/panel.test.ts apps/client/src/cup/battle-chips.test.ts apps/client/src/battle-session.test.ts
bun test v1.4.5 (a7733435c) 4x PARALLEL
<error file="apps/client/src/battleUI.test.ts" line="314" column="11" code="TS2339">
Property 'setInstant' does not exist on type '{ paused: () => boolean; start(nextInstant?: boolean): void; set(next: boolean): void; finish(): void; resume: () => void; }'.
<error file="apps/client/src/cup/battle-chips.test.ts" line="97" column="54" code="TS2554">
Expected 1 arguments, but got 2.
<error file="apps/client/src/cup/battle-chips.test.ts" line="247" column="12" code="TS2339">
Property 'markInstant' does not exist on type 'BattleChips'.
<error file="apps/client/src/spar/panel.test.ts" line="866" column="27" code="TS2769">
No overload matches this call. Argument of type 'FakeElement | undefined' is not assignable to parameter of type 'FakeElement | null'.
Found 5 errors in 3 files, checked 266 files [160.30ms]
Exit code: 1
```

The last two panel errors were typing slips in the new test harness (fixed with
`?? null`); the `setInstant` / `markInstant` / `onPause` errors are the real red
for F1 and F2. One intermediate run also failed on the new F2 source seam with
`ENOENT ... apps/client/app/screens.ts` because the seam helper resolves relative
to `apps/client/src`; corrected to `cssFor("app/screens.ts")` (a test-path bug,
not product behaviour).

## GREEN

```text
$ bun test --check --parallel=4 --timeout 120000 apps/client/src/battleUI.test.ts apps/client/src/spar/panel.test.ts apps/client/src/cup/battle-chips.test.ts apps/client/src/battle-session.test.ts
 99 pass
 0 fail
 311 expect() calls
Ran 99 tests across 4 files. [468.00ms]
Exit code: 0

$ bun test --check --timeout 120000 apps/client/src/module-size.test.ts
 5 pass
 0 fail
 15 expect() calls
Ran 5 tests across 1 file. [323.00ms]
Exit code: 0
```

## Requirement → proof

| ID | Proved by |
| --- | --- |
| F1 / FR-4 / FR-8 | `cup/battle-chips.test.ts` › "an instant dump applied after the verdict keeps Replay (F1)": `start(); finish(); markInstant(true)` leaves `replay.hidden === false`, `pause.hidden === true`, and a later `start()` clears the flag. `battleUI.test.ts` › "setInstant hides the pill without clearing a finished verdict (F1)" pins the presenter half. |
| F2 / FR-1 | `cup/battle-chips.test.ts` › "the pause sink also reaches the scene/staging handler (FR-1, F2)": both the pill click and `pause.set` call the handler once each. `spar/panel.test.ts` › "a manual pause also holds the scene and staging (FR-1, F2)" pins the spar sink call and the two `onPause` wirings in `app/screens.ts`. |
| F3 / NFR-2 / AC-4 | `spar/panel.test.ts` › "toggling a count row hands focus to the rebuilt button (F3)" and "a tail repeat keeps focus on the rebuilt tail row (F3)": the rebuilt button carries the same `data-row-id` and is `document.activeElement`. |
| F4 / AC-8 | `spar/panel.test.ts` › "three identical lines paint one x3 count row that keeps its count", "autoscroll writes scrollTop only when the reader was at the bottom", "clear empties the box and forgets the stream". The existing source-seam assertions are kept. |

## Biome

`bunx biome check` on the touched files was denied by the shell permission layer
(`{"error":{"type":"permission.rejected","message":"Permission denied: shell"}}`),
so formatting/lint was matched by hand to `biome.json` (80 columns, double
quotes, no semicolons). The primary should run:

```text
bunx biome check apps/client/src/battlePause.ts apps/client/src/cup/screens/battle-chips.ts apps/client/src/cup.ts apps/client/src/spar.ts apps/client/src/spar/log-view.ts apps/client/src/app/screens.ts apps/client/src/battleUI.test.ts apps/client/src/spar/panel.test.ts apps/client/src/cup/battle-chips.test.ts apps/client/src/cup/shared.ts apps/client/src/spar/types.ts
```

## Deviations

- `apps/client/src/cup/shared.ts` and `apps/client/src/spar/types.ts` were needed
  because the optional `onPause` belongs on the handler bags `CupHandlers` /
  `SparHandlers` those files declare (both were outside the brief's Touches list).
- `apps/client/src/battleUI.ts` is in Touches but needed no edit: it already
  re-exports `createPausePresenter`, so the new `setInstant` flows through.
- No `plan.md`, `spec.md`, `metadata.json`, `tracks.md` or `review.md` change.
  No push, merge, reset or branch switch. `bun run test:ui` was not run.

## Left for the primary

- Run biome as above (denied here).
- F5/F6 and the browser matrix (not part of this phase).

## Primary verification (accepted)

- Biome on the 11 touched files: `Checked 11 files in 56ms. No fixes applied.`
  (one warning, pre-existing style note).
- Scoped: 99 pass / 0 fail / 311 expect() across the four suites; module-size
  5 pass / 0 fail (cup.ts trimmed under the 12 KB cap).
- Full gate: 4963 pass / 1 skip / 0 fail, 686595 expect(), 4964 tests across
  455 files; Biome 1092 files clean; `verify-exit=0`, `build-exit=0`
  (`.conductor/evidence/20261203-battle-log-playback/phase-R1-verify.log`).

### F1 re-proven in the browser (the finding's own scenario)

Reduced-motion seeded day-7 cup (`settings.reducedMotion = true`), 393x852:
the bout finished instantly and the chrome read

- `Pause` — hidden, no box, `disabled=true`;
- `Replay` — visible, 65x28 at x316..351, enabled, chips visible.

Pressing `Replay` ran the bout again and left `Pause` visible (61x28) with
`Replay` still offered; `scrollWidth === innerWidth`; zero console/page errors.
Before the fix this exact state had `Replay` hidden. Stills:
`phase-R1-cup-instant-393x852.png`.

### F2 wiring inspected (not just asserted)

`createSparScreen`/`createCupScreen` now pass `onPause` from `ScreenDeps`, and
both fan out to `deps.scene.setPaused` and `deps.staging.setPaused`. The
subagent checked idempotency in source rather than assuming it:
`scene/frame.ts` early-returns on an unchanged value and `fx/loop.ts`
`pause`/`resume` do the same, so the runtime's visibility fan-out repeating the
same value is harmless.
