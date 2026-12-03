/**
 * The spar battle log's DOM view: paints `buildLogModel`'s rows and owns the
 * raw line stream plus the expanded state. Collapse, noise and the cap stay in
 * `log-model`; this module only reflects them.
 */

import {
  buildLogModel,
  type LogModel,
  type LogRow,
  toggleRow,
} from "./log-model"

/** The autoscroll gate: only a reader already at the bottom follows new lines. */
export function atLogBottom(
  scrollTop: number,
  clientHeight: number,
  scrollHeight: number,
): boolean {
  return scrollHeight - scrollTop - clientHeight <= 2
}

/**
 * One model row as DOM: a plain line, the cap's "N earlier lines" row, or a
 * repeat — a real button carrying `aria-expanded` that reveals the originals
 * beneath it. Expansion truth stays in the model; the button only reports a
 * toggle request.
 */
export function logRowView(
  row: LogRow,
  expanded: boolean,
  onToggle?: (id: string) => void,
): HTMLElement {
  const entry = document.createElement("div")
  entry.className = "spar-log-entry"
  if (row.count > 1 && !row.earlier) {
    const count = document.createElement("button")
    count.type = "button"
    count.className = "spar-line spar-log-count"
    count.setAttribute("aria-expanded", String(expanded))
    count.setAttribute("data-row-id", row.id)
    count.textContent = `${row.text} x${row.count}`
    count.addEventListener("click", () => onToggle?.(row.id))
    entry.append(count)
    if (expanded) {
      const members = document.createElement("div")
      members.className = "spar-log-members"
      for (const line of row.lines) {
        const member = document.createElement("div")
        member.className = "spar-line spar-log-member"
        member.textContent = line
        members.append(member)
      }
      entry.append(members)
    }
    return entry
  }
  const line = document.createElement("div")
  line.className = row.earlier ? "spar-line spar-log-earlier" : "spar-line"
  line.textContent = row.text
  entry.append(line)
  return entry
}

export interface LogView {
  /** Add one announcer sentence and repaint (patching the tail when possible). */
  show(text: string): void
  /** Drop the stream and the empty box (new bout or replay). */
  clear(): void
}

/** A log box driven by the pure model; the box itself is the scroll owner. */
export function createLogView(log: HTMLElement): LogView {
  const lines: string[] = []
  let model: LogModel = buildLogModel([])
  let paintedIds: string[] = []

  const toggle = (id: string): void => {
    model = toggleRow(model, id)
    paint(true)
  }

  const paint = (rebuild: boolean): void => {
    // A repaint (toggle rebuild or tail patch) destroys the focused count
    // button; remember its row so focus lands on the rebuilt button (F3).
    const focusedRow =
      document.activeElement?.getAttribute("data-row-id") ?? null
    const stick =
      !log.hidden &&
      atLogBottom(log.scrollTop, log.clientHeight, log.scrollHeight)
    const rows = model.rows
    const tail = rows[rows.length - 1]
    // Same ids mean only the tail run changed: patch that one node instead of
    // re-appending the whole capped list on every beat.
    const patchTail =
      !rebuild &&
      tail !== undefined &&
      log.lastElementChild !== null &&
      rows.length === paintedIds.length &&
      rows.every((row, index) => row.id === paintedIds[index])
    if (patchTail && tail) {
      log.lastElementChild?.replaceWith(
        logRowView(tail, !!model.expanded[tail.id], toggle),
      )
    } else {
      log.replaceChildren(
        ...rows.map((row) => logRowView(row, !!model.expanded[row.id], toggle)),
      )
      paintedIds = rows.map((row) => row.id)
    }
    if (focusedRow !== null && (!patchTail || tail?.id === focusedRow)) {
      const button = log.querySelector<HTMLElement>(
        `.spar-log-count[data-row-id="${focusedRow}"]`,
      )
      // The row may have been trimmed: do not leave focus on a detached clone.
      if (button) button.focus()
      else {
        const active = document.activeElement as HTMLElement | null
        if (typeof active?.blur === "function") active.blur()
      }
    }
    if (stick) log.scrollTop = log.scrollHeight
  }

  return {
    show: (text) => {
      lines.push(text)
      model = buildLogModel(lines, model.expanded)
      paint(false)
    },
    clear: () => {
      lines.length = 0
      model = buildLogModel([])
      paintedIds = []
      log.replaceChildren()
    },
  }
}
