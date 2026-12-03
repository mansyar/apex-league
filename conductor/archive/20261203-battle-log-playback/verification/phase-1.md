# Phase 1 evidence — Pure log model (collapse, noise, cap)

Phase base: `5963f92dbd45849ff5766e76947bee17f874a5e0`
Branch: `feat/20261203-battle-log-playback`
Touches: `apps/client/src/spar/log-model.ts`, `apps/client/src/spar/log-model.test.ts`

## 1. Public API

```ts
export const LOG_CAP = 120            // max content rows kept (FR-7)

export type LogLine = string          // one announcer sentence, as onLine(text) delivers it

export interface LogRow {
  readonly id: string                 // "line-<first member index>" | "earlier" — stable for a stream prefix
  readonly text: string               // the sentence (the stand-in sentence for the earlier row)
  readonly count: number              // original lines this row stands for; 1 for a plain line
  readonly lines: readonly string[]   // the original member lines (empty for the earlier row)
  readonly earlier: boolean           // true only for the single "N earlier lines" row
}

export interface LogModel {
  readonly rows: readonly LogRow[]
  readonly expanded: Readonly<Record<string, boolean>>  // pure per-row expansion, keyed by row id
  readonly earlier: number            // lines trimmed by the cap (0 when nothing was trimmed)
}

export function isBookkeepingLine(text: string): boolean
export function buildLogModel(
  lines: readonly LogLine[],
  expanded?: Readonly<Record<string, boolean>>,
): LogModel
export function toggleRow(model: LogModel, id: string): LogModel
```

The model is DOM-free and imports nothing. Its input is the plain string the
shell already receives from `BattleSession`'s `onLine(text: string)` /
`PlaybackDriver`'s `onLine`, so the Phase 3 renderer passes its sentences
straight in. The module has no timers, randomness or `Date.now()`; rebuilding
the same stream with the same `expanded` map yields the same model.

Noise rule (corrected): only one beat changes nothing — a `hold`, where the
fighter does nothing. Because the stream is plain text, the rule is one
documented constant, `NO_STATE_CHANGE_LINES`, holding the single template the
sim actually emits for a hold: `${actor.name} hesitates.`
(`packages/sim/src/battle/clock/engine.ts:202`). `BattleEvent.kind` never
reaches the renderer, so the sentence is the only signal available.

Everything else is kept, because every other template changes damage, status,
position, KO or verdict:

- `X closes in.` (`close`) — a **position** change, kept
- `X looses a <move>!` (`special`/`launch`) — the special activation that sets
  up the damage, kept
- `X reels from the blow.` (`stagger`) — status, kept
- `X strikes Y for N.` / `<move> hits Y for N.` — damage, kept
- `<move> misses Y.` — a resolved state change, kept
- `Y is knocked back.` — position, kept
- `Y is down!` / `Y goes down.` — KO, kept
- `Time's up. …` — verdict, kept

An earlier revision also dropped `closes in.` and `looses a X!`; that was a
correctness defect in FR-6 and is fixed here, pinned by the tests below against
the real templates with concrete names. Collapsing runs on the filtered stream,
so a dropped hold line between two identical beats does not split the run.

Collapse key: exact sentence text. Near-identical damage lines differ in the
number the row exists to show, so they are not the same beat.

## 2. Red → green

**Correction cycle (FR-6 noise rule).** This is the review rework: the noise
constant was narrowed to the hold template and the fixtures rewritten to the
real simulator templates. Per the rework instruction the original RED was not
recreated; the first cycle's RED stands as recorded below. Only the noise rule
and its fixtures changed — collapse, expansion, cap, ids and trimming are
untouched.

RED (first cycle, tests written first, module absent), verbatim tail:

```text
bun test v1.4.5 (a7733435c) 4x PARALLEL
<error file="apps/client/src/spar/log-model.test.ts" line="13" column="8" code="TS2307">
Cannot find module './log-model' or its corresponding type declarations.
...
Found 9 errors in 1 file, checked 3 files [2.90s]

Exit code: 1
```

(One assertion in the id-stability test was itself wrong on first green attempt —
it expected the trimmed row's id to survive; corrected the test, not the model.)

GREEN (correction cycle, after the FR-6 fix):

```text
bun test v1.4.5 (a7733435c) 4x PARALLEL

 26 pass
 0 fail
 71 expect() calls
Ran 26 tests across 2 files. [333.00ms]
```

(First cycle was `21 pass, 0 fail, 63 expect() calls`; the five new FR-6 tests
bring it to 26.)

## 3. Coverage → test names

| Requirement | Proving test(s) |
| --- | --- |
| FR-5 / AC-5 (collapse + count) | `three identical consecutive lines collapse into one row with count 3`; `a different line between two identical ones breaks the run into two rows`; `a single line is one row with count 1`; `a bookkeeping line between two identical beats does not break the run`; `members keep every original line for the expanded view` |
| FR-5 (pure expansion) | `toggleRow flips one row's pure state and leaves every other row alone`; `expanding yields the original member lines`; `a repeat arriving after expansion keeps the row expanded and its count true`; `rows keep their ids when a line is appended` (`appending a line does not renumber the rows already on screen`, `a repeat extends the same row instead of creating a new id`, `trimming shifts no surviving id`) |
| FR-6 / AC-6 (noise) | `drops the hold line while the damage and status lines around it survive`; `a position change survives: Bolt closes in.`; `a special activation survives: Bolt looses a Blaze Bolt!`; `a knockback survives: Reed is knocked back.`; `a stagger survives: Reed reels from the blow.`; `keeps KO and verdict lines`; `a real-template stream keeps every line except the hold, in order`; `isBookkeepingLine names only the hold beat` |
| FR-7 / AC-7 (cap) | `more than the cap keeps exactly the cap of newest rows plus one earlier row`; `cap-1 lines produce no earlier row`; `exactly at the cap there is nothing to stand in for`; `trimming removes whole rows, never part of a collapsed group`; `the earlier row counts the lines behind a trimmed collapsed group` |
| NFR-4 (pure, DOM-free, size) | no imports at all in `log-model.ts`; module-size suite below; `apps/client/src/spar/log.test.ts` still green |

## 4. Biome and module size

- `bun test --check --timeout 120000 apps/client/src/module-size.test.ts` —
  **PASS** (`5 pass, 0 fail`). `log-model.ts` is well under the 12 KB cap
  (the suite walks every non-test module and reports any offender).
- `bunx biome check apps/client/src/spar/log-model.ts apps/client/src/spar/log-model.test.ts`
  — **not-run**: the shell policy refused the command again in the correction
  cycle (`{"error":{"type":"permission.rejected","message":"Permission denied: shell"}}`).
  No substitute command was run. The files are hand-wrapped to the repo's
  80-column, double-quote, no-semicolon style, but Biome itself has not
  confirmed it.

## 5. For the primary to verify

- Run `bunx biome check apps/client/src/spar/log-model.ts apps/client/src/spar/log-model.test.ts`
  and apply `biome check --write` if it reports formatting; that is the only
  refused check in this phase.
- Confirm the FR-6 rule is exactly one template — the hold line
  (` hesitates\.$`) — so `closes in.` and `looses a …!` survive.
- Confirm the Phase 3 renderer feeds `onLine` sentences straight into
  `buildLogModel` and keeps `expanded` in `toggleRow`, not in DOM state.

## 6. Primary verification (accepted)

- Rework 1 of 2: the first pass dropped four line shapes from the log; the
  simulator templates show only the hold beat changes nothing. `closes in.`
  (position) and `looses a <special>!` (special activation) were being
  discarded, which FR-6 forbids. The rule was narrowed to the single hold
  template and the fixtures were rewritten to the real sim copy
  (`packages/sim/src/battle/clock/engine.ts`, `hits.ts`).
- `bunx biome check apps/client/src/spar/log-model.ts apps/client/src/spar/log-model.test.ts`
  -> `Checked 2 files in 18ms. No fixes applied.` (one mechanical import-order
  fix applied first as `2cbf0776`).
- `bun test --check --parallel=4 --timeout 120000 apps/client/src/spar/log-model.test.ts apps/client/src/spar/log.test.ts`
  -> 26 pass / 0 fail / 71 expect() calls.
- `bun test --check --timeout 120000 apps/client/src/module-size.test.ts`
  -> 5 pass / 0 fail / 15 expect() calls.
- Full gate `bun run verify && bun run build` -> 4923 pass / 1 skip / 0 fail,
  686420 expect() calls, 4924 tests across 454 files; Biome 1089 files clean;
  `verify-exit=0`, `build-exit=0`
  (`.conductor/evidence/20261203-battle-log-playback/phase-1-verify.log`).
- Diff `5963f92d..HEAD` touches only the two module files and this evidence
  file; no Conductor state, no application wiring yet (that is Phase 2/3).
