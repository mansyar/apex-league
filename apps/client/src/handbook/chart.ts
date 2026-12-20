/**
 * The 6×6 matchup page: attacker rows, defender columns, every cell read from
 * the sim's `typeFactor`, so the chart cannot drift from the battle math.
 * Espresso layout: the chart on the left, the reading/population/affinity
 * cards beside it.
 */

import {
  type Element,
  type LadderTier,
  REWARD_SPECIES,
  typeFactor,
} from "@apex/sim"
import { crestGlyph, elementHue } from "../element"
import { TIER_NAME } from "../tier-name"
import { appendGlyph, card, ELEMENT_LABELS, tip } from "./common"

/** Chart order: the guideline's fixed type hues, in broadcast order. */
const CHART_ELEMENTS: Element[] = [
  "fire",
  "plant",
  "water",
  "electric",
  "earth",
  "wind",
]

/**
 * The tiers the league pays, lowest first.
 */
const REWARD_TIERS: readonly LadderTier[] = ["silver", "gold", "legend"]

const VOWEL = /^[aeiou]/i
const withArticle = (name: string): string =>
  `${VOWEL.test(name) ? "an" : "a"} ${name}`

/**
 * One tier's reward lines, in catalog order: "a Storm Hound and a Whistlefern".
 * The connective is additive because the grant is additive: `grantLeagueRewards`
 * queues one egg per species of the tier, never a choice between them.
 */
function tierLine(tier: LadderTier): string {
  const names = REWARD_SPECIES.filter(
    (species) => species.rewardFromTier === tier,
  ).map((species) => withArticle(species.displayName))
  if (names.length === 0) return ""
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
  return `${TIER_NAME[tier]} pays ${list}`
}

/**
 * The population note: the starter trio by element, then every reward tier
 * read from the sim's own catalog — so a tier can never be credited here with
 * a line the league stopped handing out, and a new reward line needs no edit.
 *
 * The claim the note makes is the one the catalog structurally guarantees: a
 * reward is a partner the player could not have chosen at the start, because
 * `REWARD_SPECIES` and `STARTER_SPECIES` are disjoint. It deliberately makes no
 * element claim — a tier may pay a species of a starter's own element (Silver
 * pays the plant Whistlefern beside the plant starter), so any such promise
 * would be false as soon as the roster grew.
 */
export function populationNote(): string {
  const rewards = REWARD_TIERS.map(tierLine)
    .filter((line) => line !== "")
    .join("; ")
  return (
    "Fire, Plant, and Water partners roam the league today, and every reward " +
    `tier hands out a partner you did not choose at the start. ${rewards}.`
  )
}

function chartHead(tag: "rowheader" | "columnheader"): HTMLElement {
  const head = document.createElement("span")
  head.className = "handbook-chart-head"
  head.setAttribute("role", tag)
  return head
}

/** One swatch + word in the chart's reading legend. */
function legendItem(swatch: string, label: string): HTMLElement {
  const item = document.createElement("span")
  const mark = document.createElement("i")
  mark.className = `handbook-legend-mark ${swatch}`
  const text = document.createElement("span")
  text.textContent = label
  item.append(mark, text)
  return item
}

/** The "Reading the chart" card: the attacker→defender legend. */
function readingCard(): HTMLElement {
  const node = card("Reading the chart")
  const copy = document.createElement("p")
  copy.className = "handbook-note"
  copy.textContent =
    "The chart reads the attacker on the left and the defender across the top. Strong hits land at 3/2; resisted hits land at 2/3."
  const legend = document.createElement("div")
  legend.className = "handbook-legend"
  legend.append(
    legendItem("is-strong", "3/2 strong"),
    legendItem("is-even", "· even"),
    legendItem("is-weak", "2/3 resisted"),
  )
  node.append(copy, legend)
  return node
}

export function buildTypeChart(panel: HTMLElement): void {
  const layout = document.createElement("div")
  layout.className = "handbook-chart-layout"
  const grid = document.createElement("div")
  grid.className = "handbook-chart"
  grid.setAttribute("role", "table")
  grid.setAttribute("aria-label", "Type matchups")
  // Header row: attack-direction legend + defender crests.
  const headRow = document.createElement("div")
  headRow.className = "handbook-chart-row"
  headRow.setAttribute("role", "row")
  const corner = document.createElement("span")
  corner.className = "handbook-chart-corner"
  corner.setAttribute("role", "columnheader")
  corner.textContent = "↓ into"
  headRow.append(corner)
  for (const def of CHART_ELEMENTS) {
    const head = chartHead("columnheader")
    head.title = ELEMENT_LABELS[def] ?? def
    head.setAttribute("aria-label", ELEMENT_LABELS[def] ?? def)
    appendGlyph(head, crestGlyph(def))
    head.style.color = `hsl(${elementHue(def)} 70% 62%)`
    headRow.append(head)
  }
  grid.append(headRow)
  for (const atk of CHART_ELEMENTS) {
    const row = document.createElement("div")
    row.className = "handbook-chart-row"
    row.setAttribute("role", "row")
    const rowHead = chartHead("rowheader")
    rowHead.title = ELEMENT_LABELS[atk] ?? atk
    appendGlyph(rowHead, crestGlyph(atk))
    const label = document.createElement("b")
    label.textContent = ELEMENT_LABELS[atk] ?? atk
    rowHead.append(label)
    rowHead.style.color = `hsl(${elementHue(atk)} 70% 62%)`
    row.append(rowHead)
    const attack = ELEMENT_LABELS[atk] ?? atk
    for (const def of CHART_ELEMENTS) {
      const cell = document.createElement("span")
      cell.className = "handbook-chart-cell"
      const factor = typeFactor(atk, def)
      const defend = ELEMENT_LABELS[def] ?? def
      if (factor.num > factor.den) {
        cell.classList.add("is-strong")
        cell.textContent = "3/2"
        cell.setAttribute(
          "aria-label",
          `${attack} into ${defend}: strong, 3 over 2`,
        )
      } else if (factor.num < factor.den) {
        cell.classList.add("is-weak")
        cell.textContent = "2/3"
        cell.setAttribute(
          "aria-label",
          `${attack} into ${defend}: resisted, 2 over 3`,
        )
      } else {
        cell.textContent = "·"
        cell.setAttribute("aria-label", `${attack} into ${defend}: even`)
      }
      row.append(cell)
    }
    grid.append(row)
  }
  layout.append(grid)

  const side = document.createElement("div")
  side.className = "handbook-side"
  side.append(readingCard())
  const population = card("Population note")
  const note = document.createElement("p")
  note.className = "handbook-note"
  note.textContent = populationNote()
  population.append(note)
  side.append(population)

  // FR-6: the chart reads the primary type only — the secondary affinity's
  // cancel rule is spelled out here so this page stays the single place the
  // matchup math is explained.
  const affinity = card("Secondary affinities")
  affinity.append(
    tip(
      "Some partners hatch with a secondary type alongside their own — the chart above reads the primary only.",
    ),
    tip(
      "When an attack is strong into the primary but the secondary resists it, the two cancel and the hit lands even.",
    ),
  )
  side.append(affinity)

  layout.append(side)
  panel.append(layout)
}
