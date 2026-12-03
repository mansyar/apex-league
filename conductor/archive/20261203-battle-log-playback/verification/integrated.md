# Integrated verification — battle log noise and pause/replay controls

Track: `20261203-battle-log-playback`
Branch: `feat/20261203-battle-log-playback`
Base: `main` @ `67eec3c2`

## End-to-end wiring

| Piece | Where it lives | What the later phase proved |
| --- | --- | --- |
| Pure log model (collapse, noise, cap, expansion) | `apps/client/src/spar/log-model.ts` | Phase 1: 27 model tests, including a real-template stream that drops only the hold line |
| Pause presenter (one view for both shells) | `apps/client/src/battlePause.ts`, re-exported by `battleUI.ts` | Phase 2: 82 pass across the four chrome suites |
| Spar chrome wiring | `spar/panel.ts`, `spar.ts` | Phase 2: pause freezes the log for real; teardown resumes before stopping |
| Cup chrome wiring | `cup/screens/battle-chips.ts`, `cup.ts` | Phase 2 + 3: pause/replay measured at 393x852, 852x393 and 1440x900 against a seeded day-7 cup |
| Model-driven log render | `apps/client/src/spar/log-view.ts` | Phase 3: count rows expand/collapse in the live DOM at three viewports |
| Phone tap-target floor | `apps/client/src/base.css` | Phase 2: `.spar-pause` measured 44 px after the one-line fix, matching its siblings |

## Requirements

| ID | Status | Evidence |
| --- | --- | --- |
| FR-1 pause on both shells | covered | browser: spar 393/852/1440, cup 393/852/1440, all with a visible `Pause` control |
| FR-2 one presenter, both shells | covered | `battleUI.test.ts` matrix + both chrome tests import `createPausePresenter` |
| FR-3 verdict disables pause | covered | browser: `disabled=true` on both shells at the verdict |
| FR-4 replay on every finished bout | covered | browser: spar replay re-enables pause; cup replay after a real cup finish |
| FR-5 collapse repeats | covered | `log-model.test.ts` collapse cases + live `x2`…`x11` count rows expanding to members |
| FR-6 drop no-state-change lines | covered | both engine spellings (`hesitates.`, `holds.`) dropped; live matrix shows 0 hold lines |
| FR-7 cap at ~120 with an earlier row | covered | `log-model.test.ts` cap cases; live logs stay far below the cap so no stand-in appeared |
| NFR-1 no h-scroll / no occlusion | covered | `scrollWidth === innerWidth` at five browser configurations |
| NFR-2 clean console | covered | zero application console/page errors across the matrix |
| NFR-3 module caps, purity | covered | module-size 5/0; `log-model.ts` imports nothing |
| NFR-4 no new dependency | covered | track diff touches no `package.json`/lockfile |
| AC-1..AC-4 | covered | Phase 2 browser tables plus the Phase 3 cup re-measure |
| AC-5 | covered | browser: count row `aria-expanded=true` with 2 and 11 members, then 0 after collapse |
| AC-6 | covered | live logs contain only state-changing lines; hold lines are 0 at every viewport |
| AC-7 | covered | model tests (cap+5, cap-1, whole-run trimming); not reached in a live bout |
| AC-8 | covered | reduced-motion run hides pause and keeps replay |
| AC-9 | covered | 1440x900, 393x852, 852x393 for both shells |

## Scope audit

Track diff against `67eec3c2` touches only `apps/client/src/**` (pause presenter,
both chromes, both stylesheets, the log model/view and their tests) plus
Conductor artifacts and `conductor/tech-stack.md`. No `packages/**`, no save
schema, no dependency or lockfile change, no generated voxel output.

## Gate

`bun run verify` -> 4954 pass / 1 skip / 0 fail, 686553 expect(), 4955 tests
across 455 files; Biome 1092 files clean; determinism gate OK. `bun run build`
-> exit 0 (448 modules, the pre-existing chunk-size advisory only).

## Known limits, recorded rather than hidden

1. **Cup pills are 28-35 px**, matching the pre-existing `.cup-speed` pill on that
   surface rather than the spar panel's 44 px phone floor. The cup chrome sizes
   in `cqw` over the arena and predates this track; changing its scale is a
   separate decision.
2. **The cap stand-in was never seen live.** A real bout produces far fewer than
   120 rows, so `N earlier lines` is proven by model tests only.
3. **Replay stays visible during a replay** on both shells (it restarts the run
   again). Harmless, and simpler than hiding and restoring it mid-run.
