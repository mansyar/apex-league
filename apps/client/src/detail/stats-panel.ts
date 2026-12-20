/**
 * The Partner details Stats page's row builders (stat cards and context
 * rows), split out of `creature-detail.ts` so that module keeps headroom
 * under the 12 KB cap. Pure DOM stamping — the values come from the sim's
 * `statBreakdown` and the caller's state reads.
 */
import type { StatKey, statBreakdown } from "@apex/sim"

/** The four stats, in the plate's fixed order. */
export const STAT_LABELS: Array<{ key: StatKey; label: string }> = [
  { key: "hp", label: "HP" },
  { key: "atk", label: "ATK" },
  { key: "def", label: "DEF" },
  { key: "spd", label: "SPD" },
]

/** One stat card: label + total, then the four breakdown chips beneath. */
export function statRow(
  key: StatKey,
  label: string,
  breakdown: ReturnType<typeof statBreakdown>,
): HTMLElement {
  const row = document.createElement("div")
  row.className = "detail-stat"
  const head = document.createElement("div")
  head.className = "detail-stat-head"
  const name = document.createElement("span")
  name.className = "detail-stat-label"
  name.textContent = label
  const total = document.createElement("span")
  total.className = "detail-stat-total"
  total.textContent = String(breakdown[key].total)
  head.append(name, total)
  const chips = document.createElement("div")
  chips.className = "detail-stat-chips"
  const parts: Array<[string, number | null]> = [
    ["rolled", breakdown[key].baseRolled],
    ["trained", breakdown[key].trainedBonus],
    ["evolved", breakdown[key].stageBoost],
    ["floor", breakdown[key].inheritedFloor],
  ]
  for (const [word, value] of parts) {
    const chipEl = document.createElement("span")
    chipEl.className = "detail-stat-chip"
    const shown =
      value === null
        ? "—"
        : value > 0 && word !== "rolled"
          ? `+${value}`
          : String(value)
    chipEl.textContent = `${word} ${shown}`
    chips.append(chipEl)
  }
  row.append(head, chips)
  return row
}

/** One context row: a dim label and its value. */
export function contextRow(label: string, value: string): HTMLElement {
  const row = document.createElement("div")
  row.className = "detail-context-row"
  const name = document.createElement("span")
  name.className = "detail-context-label"
  name.textContent = label
  const val = document.createElement("span")
  val.className = "detail-context-value"
  val.textContent = value
  row.append(name, val)
  return row
}
