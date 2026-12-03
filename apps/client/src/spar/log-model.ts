/**
 * The spar battle log's model: a stream of announcer sentences becomes the
 * rows the panel draws. Pure and DOM-free (NFR-4), so the whole thing is
 * unit-tested without a browser and the DOM layer never owns log truth.
 *
 * The stream is exactly what `BattleSession`'s `onLine(text)` hands the
 * shell today: one present-tense announcer sentence per `BattleEvent`.
 * Collapsing, noise and the cap all happen here; the renderer only paints
 * `rows` and flips `expanded` through `toggleRow`.
 */

/** The most content rows the log keeps; one older row may stand in (FR-7). */
export const LOG_CAP = 120

/** One announcer sentence, as `onLine` delivers it. */
export type LogLine = string

/** One drawn row: a single line, a collapsed repeat, or the cap stand-in. */
export interface LogRow {
  /** Stable for a given stream prefix: `line-<first member index>` / `earlier`. */
  readonly id: string
  /** The sentence on the row (the stand-in sentence for the earlier row). */
  readonly text: string
  /** How many original lines this row stands for; `1` for a plain line. */
  readonly count: number
  /** The original lines, in arrival order; empty for the trimmed stand-in. */
  readonly lines: readonly string[]
  /** True only for the single "N earlier lines" row. */
  readonly earlier: boolean
}

export interface LogModel {
  readonly rows: readonly LogRow[]
  /** Pure per-row expansion, keyed by row id. */
  readonly expanded: Readonly<Record<string, boolean>>
  /** Lines the cap trimmed away (`0` when the stream fits). */
  readonly earlier: number
}

/**
 * The beats that change no state (FR-6): a `hold`, where the fighter does not
 * close the gap. Both engines spell it differently — the continuous one used by
 * spar and cup emits `${actor.name} holds.` for its `hold` kind, the clock
 * engine emits `${actor.name} hesitates.` — and no other line in either engine
 * is a no-op. Position changes (`closes in.` / `closes the gap.`), special
 * activation (`looses a X!`), damage, status, KO and verdict must all survive,
 * so only the two hold templates are listed.
 *
 * The stream is plain text (`onLine(text: string)`), so these templates are the
 * only signal available; `BattleEvent.kind` never reaches the renderer. One
 * documented constant, not scattered string checks.
 */
const NO_STATE_CHANGE_LINES: readonly RegExp[] = Object.freeze([
  / hesitates\.$/,
  / holds\.$/,
])

/** True when the line reports no state change (see `NO_STATE_CHANGE_LINES`). */
export function isBookkeepingLine(text: string): boolean {
  return NO_STATE_CHANGE_LINES.some((pattern) => pattern.test(text))
}

/** A surviving run before it becomes a `LogRow`. */
interface Run {
  readonly id: string
  readonly text: string
  readonly lines: string[]
}

function toRow(run: Run): LogRow {
  return {
    id: run.id,
    text: run.text,
    count: run.lines.length,
    lines: [...run.lines],
    earlier: false,
  }
}

function earlierRow(count: number): LogRow {
  return {
    id: "earlier",
    text: `${count} earlier line${count === 1 ? "" : "s"}`,
    count,
    lines: [],
    earlier: true,
  }
}

/**
 * Collapse consecutive identical beats, drop bookkeeping lines, then keep at
 * most `LOG_CAP` newest rows and fold the rest into one earlier row.
 *
 * Ids come from the first member's index in the input stream, so appending a
 * line never renumbers a row already on screen. Trimming removes whole runs —
 * a collapsed group is never split — and the earlier row counts the lines it
 * replaced, not the rows.
 */
export function buildLogModel(
  lines: readonly LogLine[],
  expanded: Readonly<Record<string, boolean>> = {},
): LogModel {
  const runs: Run[] = []
  lines.forEach((line, index) => {
    if (isBookkeepingLine(line)) return
    const last = runs[runs.length - 1]
    if (last && last.text === line) {
      last.lines.push(line)
      return
    }
    runs.push({ id: `line-${index}`, text: line, lines: [line] })
  })

  const over = Math.max(0, runs.length - LOG_CAP)
  const kept = over > 0 ? runs.slice(over) : runs
  const trimmed = over > 0 ? runs.slice(0, over) : []
  const earlier = trimmed.reduce((total, run) => total + run.lines.length, 0)
  const rows = kept.map(toRow)

  return {
    rows: earlier > 0 ? [earlierRow(earlier), ...rows] : rows,
    expanded: { ...expanded },
    earlier,
  }
}

/** Flip one row's expansion. Pure: the old model is untouched. */
export function toggleRow(model: LogModel, id: string): LogModel {
  return {
    ...model,
    expanded: { ...model.expanded, [id]: !model.expanded[id] },
  }
}
