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

Noise rule: bookkeeping beats change no state, so they are dropped. Because the
stream is plain text, the rule is one documented constant,
`BOOKKEEPING_LINES` — the footwork/wind-up templates the sim actually emits:

- `X closes the gap.` / `X closes in.` (`close`)
- `X holds.` / `X hesitates.` (`hold`)
- `X looses <move>.` / `X looses a <move>!` (`launch`)

Damage (`strikes`/`lands`/`hits`), misses, status (`reels — guard broken`),
position (`is knocked back`), KO (`is down!`/`goes down.`) and verdict
(`Time's up. …`) lines all survive, as does any line the catalogue does not
know. Collapsing runs on the filtered stream, so a dropped bookkeeping beat
between two identical beats does not split the run.

Collapse key: exact sentence text. Near-identical damage lines differ in the
number the row exists to show, so they are not the same beat.

## 2. Red → green

RED (tests written first, module absent), verbatim tail:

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

GREEN:

```text
bun test v1.4.5 (a7733435c) 4x PARALLEL

 21 pass
 0 fail
 63 expect() calls
Ran 21 tests across 2 files. [248.00ms]
```

## 3. Coverage → test names

| Requirement | Proving test(s) |
| --- | --- |
| FR-5 / AC-5 (collapse + count) | `three identical consecutive lines collapse into one row with count 3`; `a different line between two identical ones breaks the run into two rows`; `a single line is one row with count 1`; `a bookkeeping line between two identical beats does not break the run`; `members keep every original line for the expanded view` |
| FR-5 (pure expansion) | `toggleRow flips one row's pure state and leaves every other row alone`; `expanding yields the original member lines`; `a repeat arriving after expansion keeps the row expanded and its count true`; `rows keep their ids when a line is appended` (`appending a line does not renumber the rows already on screen`, `a repeat extends the same row instead of creating a new id`, `trimming shifts no surviving id`) |
| FR-6 / AC-6 (noise) | `drops a bookkeeping line while damage and status lines around it survive`; `keeps KO and verdict lines`; `isBookkeepingLine names only footwork and wind-up beats` |
| FR-7 / AC-7 (cap) | `more than the cap keeps exactly the cap of newest rows plus one earlier row`; `cap-1 lines produce no earlier row`; `exactly at the cap there is nothing to stand in for`; `trimming removes whole rows, never part of a collapsed group`; `the earlier row counts the lines behind a trimmed collapsed group` |
| NFR-4 (pure, DOM-free, size) | no imports at all in `log-model.ts`; module-size suite below; `apps/client/src/spar/log.test.ts` still green |

## 4. Biome and module size

- `bun test --check --timeout 120000 apps/client/src/module-size.test.ts` —
  **PASS** (`5 pass, 0 fail`). `log-model.ts` is well under the 12 KB cap
  (the suite walks every non-test module and reports any offender).
- `bunx biome check apps/client/src/spar/log-model.ts apps/client/src/spar/log-model.test.ts`
  — **not-run**: the shell policy refused the command
  (`{"error":{"type":"permission.rejected","message":"Permission denied: shell"}}`).
  No substitute command was run. The files were hand-wrapped to the repo's
  80-column, double-quote, no-semicolon style, but Biome itself has not
  confirmed it.

## 5. For the primary to verify

- Run `bunx biome check apps/client/src/spar/log-model.ts apps/client/src/spar/log-model.test.ts`
  and apply `biome check --write` if it reports formatting; that is the only
  refused check in this phase.
- Confirm the Phase 3 renderer feeds `onLine` sentences straight into
  `buildLogModel` and keeps `expanded` in `toggleRow`, not in DOM state.
