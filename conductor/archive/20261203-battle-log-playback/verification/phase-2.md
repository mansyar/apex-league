# Phase 2 evidence — Pause and replay on both battle chromes

- Track: `20261203-battle-log-playback`
- Branch: `feat/20261203-battle-log-playback`
- Phase base: `0e39f1da`
- Covers: FR-1, FR-2, FR-3, FR-4, FR-8, NFR-1, NFR-2, NFR-4

## What shipped

One shared presenter (`apps/client/src/battlePause.ts`, re-exported from
`battleUI.ts` so both chromes import one surface):

- `buildPlaybackPill(label, className)` — the pill button both surfaces build.
- `pauseButtonView({ paused, finished, instant })` → `{ label, pressed, disabled, hidden }`:
  `Pause` / `aria-pressed=false` running, `Resume` / `true` held, `disabled` at a
  verdict, `hidden` in a reduced-motion instant dump.
- `renderPauseButton(button, state)` — paints that one view (`textContent`,
  `aria-pressed`, `disabled`, `hidden`) and returns it.
- `createPausePresenter({ button, session })` — owns the single paused flag for
  that surface and calls `session.setPaused`; `start(instant?)` for a fresh run
  or a replay, `set(paused)` for the runtime tab-hide path, `finish()` clears the
  hold and disables the pill, `resume()` is the teardown guard. The presenter
  also binds the pill's click.

Wiring:

- **Spar** (`spar/panel.ts`, `spar.ts`): the chips row is now
  `pause → speed → replay → log → close`. The replay pill is labelled `Replay`
  (the old reduced-motion "Replay slowly" is now the general replay) and is
  shown after **every** finish. `runBattle` calls `pause.start(path === "instant")`
  so an instant dump hides the pill; `onFinish` calls `pause.finish()`; replay
  calls `pause.start()` before `session.replay()`; every stop path
  (`teardown`, `runBattle`, `open`, `fightGhost`) goes through `stopBattle()`,
  which resumes before stopping.
- **Cup** (`cup/screens/battle-chips.ts`, `cup.ts`): the chrome row is
  `pause → speed → replay`, built against a late session getter (the arena
  creates the session after the chips exist). `cup.ts` wraps `battle.begin`
  (start/instant), `battle.replay` (cancel the walk home, clear the stamp),
  `battle.hold.begin` (the verdict keeps the chrome up for the stamp hold so the
  finished bout is replayable, then hides it on exit) and `driver.stop`
  (resume-before-stop). Replay is never gated on the cup session status, so an
  eliminated final replays; a forfeit with no resolved bout leaves the driver's
  own `lastRun` guard to no-op safely.

The shared session publishes **no** paused read (`BattleSession` forwards
`setPaused` only, and `battle-session.ts` was outside this phase's `Touches`).
Per the brief, the one flag lives in the chrome that owns the button: one
presenter per surface, and only one surface is ever live for a given session.
Teardown always resumes first, so the flag cannot outlive its chrome.

## RED (written first, real output)

```text
$ bun test --check --parallel=4 --timeout 120000 apps/client/src/battleUI.test.ts apps/client/src/spar/panel.test.ts apps/client/src/cup/battle-chips.test.ts apps/client/src/battle-session.test.ts
bun test v1.4.5 (a7733435c) 4x PARALLEL
<error battleUI.test.ts> TS2305: Module '"./battleUI"' has no exported member 'createPausePresenter'.
<error battleUI.test.ts> TS2305: ... has no exported member 'pauseButtonView'.
<error battleUI.test.ts> TS2305: ... has no exported member 'PauseSession'.
<error cup/battle-chips.test.ts> TS2307: Cannot find module './battle-chips' (the chrome module did not exist yet as a testable unit).
<error spar/panel.test.ts> TS2339: Property 'pauseButton' does not exist on type 'SparPanelSetupRefs'.
Found 9 errors in 3 files, checked 262 files [154.87ms]
Exit code: 1
```

An implementation run also went red for the right reason before the last fix:
`expected "false", received undefined` for the pause pill's `aria-pressed`
before the presenter was bound in the panel test.

## GREEN (scoped command, final)

```text
$ bun test --check --parallel=4 --timeout 120000 apps/client/src/battleUI.test.ts apps/client/src/spar/panel.test.ts apps/client/src/cup/battle-chips.test.ts apps/client/src/battle-session.test.ts
bun test v1.4.5 (a7733435c) 4x PARALLEL

 82 pass
 0 fail
 229 expect() calls
Ran 82 tests across 4 files. [334.00ms]
Exit code: 0
```

Module cap check (NFR-4, run because both chrome modules sit near the cap):

```text
$ bun test --check --timeout 120000 apps/client/src/module-size.test.ts
 5 pass
 0 fail
```

`battleUI.ts` and `spar/panel.ts` crossed 12288 B with the presenter inline
(13556 B / 12678 B), so the presenter moved to `battlePause.ts` and the two
pills are built by `buildPlaybackPill`; both modules are under the cap now.

## Requirement → proof

| ID | Proved by |
| --- | --- |
| FR-1 | `battleUI.test.ts` › createPausePresenter "one click holds the shared session…"; `cup/battle-chips.test.ts` › "the pause path holds and resumes the shared session"; `spar/panel.test.ts` › "the pause pill is a plain button the real presenter can drive" |
| FR-2 | `battleUI.test.ts` › pauseButtonView running/held; presenter label + `aria-pressed`; cup + panel tests read the same fields off one presenter |
| FR-3 | `battleUI.test.ts` › "the verdict resumes a held session and disables the pill"; `cup/battle-chips.test.ts` › "a finished bout disables pause and offers replay" |
| FR-4 | `battleUI.test.ts` › "a replay starts the bout running and pausable again"; `cup/battle-chips.test.ts` › "replay restarts the shared bout running and pausable", "replay is not gated on the cup session's status"; spar replay is shown on every finish in `spar.ts` `onFinish` |
| FR-8 | `battleUI.test.ts` › "an instant dump never holds the shared session"; `cup/battle-chips.test.ts` › "the reduced-motion instant dump hides the pill"; spar `runBattle` starts the pill hidden for an instant path |
| NFR-1 | CSS pins in `spar/panel.test.ts` › "the stylesheet keeps the new pill on the chip scale…"; computed rects below; real measurement is AC-9 (primary) |
| NFR-2 | Native `<button>`s (Tab-reachable), `aria-pressed` in presenter tests, `.spar-pause:focus-visible` inside-the-plate ring, generic `button:focus-visible` covers the cup pill |
| NFR-4 | module-size test 5/5; no `packages/**`, save-format or dependency change |

AC-1/AC-2/AC-3/AC-4/AC-8 are unit-proved as above; AC-1, AC-2, AC-4 (second
verdict through the UI) and AC-9 still need the primary's browser matrix.

## Layout budget at the two phone viewports

Measured from the shipped CSS box model (font metrics ±1 px); no browser was
available to this phase, so these are computed rects, not `getBoundingClientRect`.

| Surface / viewport | Row rect | Pause pill | Speed pill | Replay pill | Overflow |
| --- | --- | --- | --- | --- | --- |
| Spar 393×852 | chips column right 20 / bottom 20, max-width 236, height ≈ 167 closed (≈ 347 with the log open) | 56×23, right edge 373 | 92×23 | 59×23 | none; open log still ends at y≈367 < 852 |
| Spar 852×393 | chips column right 20 / bottom 20, max-width 320, height ≈ 167 | 56×23 | 92×23 | 59×23 | none; column spans y≈206–373 |
| Cup 393×852 | 215×27 at top 12 / right 12 (`max-width: calc(100vw - 6cqw)`), single row, gap 6 | 52×27 | 96×27 | 55×27 | none; one row, no wrap |
| Cup 852×393 | 215×27 at top 12 / right 12, single row, gap 6 | 52×27 | 96×27 | 55×27 | none; right edge 840 |

No horizontal page scroll: the cup row adds `flex-wrap` + `max-width` so a
narrower viewport wraps rather than widening the page; the spar row is already
a right-aligned column capped at `min(320px, 60vw)`. The cup row widens leftwards
from the old single speed pill (≈96 px → ≈215 px at phone size), so the primary
should confirm in AC-9 that it does not visually bury the top-centre HUD placard
(HUD is `pointer-events: none`, so it cannot occlude a control).

## Biome

`not-run` — the shell rejected `bunx biome check …` (`Permission denied`).
Files are hand-formatted to the repo style; the primary should run:

```bash
bunx biome check apps/client/src/battleUI.ts apps/client/src/battlePause.ts apps/client/src/battleUI.test.ts apps/client/src/spar/panel.ts apps/client/src/spar/panel.test.ts apps/client/src/spar.ts apps/client/src/cup.ts apps/client/src/cup/screens/battle-chips.ts apps/client/src/cup/battle-chips.test.ts apps/client/src/spar.css apps/client/src/cup.css
```

## Left for the primary

- AC-9 browser matrix at 1440×900, 393×852, 852×393: tap and Tab to pause on
  both shells, watch the label flip, pause at the last beat before a verdict,
  replay a finished spar and a finished cup bout (including an eliminated
  final), no horizontal scroll, clean console.
- Confirm the cup verdict chrome (kept up during the 2.2 s / 0.9 s stamp hold)
  reads as intended over the stamp, and that clicking replay there reliably
  cancels the walk home on real timers.
- Run Biome as above.
- Note the deviation: new module `apps/client/src/battlePause.ts` (cap split,
  re-exported from `battleUI.ts`); `cup/arena.ts` was not touched — the cup
  verdict choreography is wrapped from `cup.ts`.

## Primary verification (accepted, 1 primary-side fix)

- `bunx biome check` on the 11 touched files: clean after one mechanical fix
  (an unused binding in `cup/battle-chips.test.ts`, `aaa917ea`).
- Full gate `bun run verify && bun run build`: 4945 pass / 1 skip / 0 fail,
  686510 expect(), 4946 tests across 455 files; Biome 1091 files clean;
  `verify-exit=0`, `build-exit=0`
  (`.conductor/evidence/20261203-battle-log-playback/phase-2-verify.log`).

### Fix the subagent could not see: the phone tap-target floor

Measured in the browser at 393x852 the new pause pill was **22 px tall** while
its two neighbours were 44 px, because `base.css` lists the phone-tier
`min-height: 44px` floor per control and `.spar-pause` did not exist when that
list was audited (F8, 2026-10). One line added to the list (and `base.css` added
to this phase's Touches) — re-measured 44 px with the same box, no overflow.

### Browser proof (AC-1..AC-4, AC-8)

| Shell / viewport | Pause | Held | Frozen | Verdict | Replay | Instant |
| --- | --- | --- | --- | --- | --- | --- |
| spar 393x852 | `Pause`, pressed=false, 57x44 at x316..373, hit self | `Resume`, pressed=true, 67x44 | log 13 -> 13 over 900 ms | pause disabled | visible, enabled; clicking it re-enables pause, disables replay, log 12 | pause hidden (no box), replay offered |
| spar 852x393 | `Pause` 57x22 at x775..832, hit self | `Resume` 67x22 | log 9 -> 9 over 900 ms | pause disabled | visible, enabled, same reset | pause hidden |
| cup 393x852 | `Pause` 61x28 at x213..274, speed 101x28 | `Resume`, pressed=true | — | pause disabled | visible 65x28 at x316..381 | n/a (paced seed) |
| cup 852x393 | `Pause` 61x28 at x672..733, speed to x840 | `Resume`, pressed=true | — | pause disabled | visible at x775..840 | n/a |

- Zero console errors and zero page errors on both cup runs and the portrait
  spar run; `scrollWidth === innerWidth` at all four configurations.
- The landscape spar run reported only Vite HMR websocket failures
  (`ws://localhost:5173` vs the `:5174` server) because two dev servers were
  alive at once; that is dev-infrastructure noise, not an application error,
  and the Phase 3 matrix runs against a single server.
- Cup chrome height stays 28 px, matching the pre-existing `.cup-speed` pill on
  that surface rather than the spar panel's 44 px floor; the pills sit inside
  the top-right corner and do not overlap each other or the scene action area.
- Stills: `phase-2-spar-finished-393x852.png`,
  `phase-2-spar-instant-393x852.png`, `phase-2-cup-finished-393x852.png`,
  `phase-2-cup-finished-852x393.png` (scratch capture scripts stay gitignored
  under `.conductor/evidence/`).
