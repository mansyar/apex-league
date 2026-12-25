/**
 * The Hall of Fame panel (graduation_modules split): the archived champions
 * and the scalp ledger, in the Espresso sheet layout — a header with kicker
 * and sub line, two titled sections with their counts, and row cards with the
 * element crest, the record copy and the cups tally. Moved verbatim out of
 * graduation.ts — same rows, same copy, same empty states; the close chip
 * stays with the flow that dismisses it.
 */

import { BOSSES, type GameState, getSpecies } from "@apex/sim"
import { badge, crest, emptyState } from "../ui/kit"
import {
  HALL_OF_FAME,
  hallEntryLabel,
  hallEntryMeta,
  RETIRE_PAST,
  RETIRE_VERB,
} from "./copy"
import { modalShell } from "./modal"

/** The Hall modal's DOM and the lists its update fills in. */
export interface HallView {
  root: HTMLDivElement
  box: HTMLDivElement
  title: HTMLHeadingElement
  text: HTMLParagraphElement
  actions: HTMLDivElement
  list: HTMLUListElement
  scalpsList: HTMLUListElement
  championCount: HTMLElement
  scalpCount: HTMLElement
}

/** One titled section: a heading row with a live count and its ledger list. */
function section(title: string): {
  node: HTMLDivElement
  count: HTMLSpanElement
  list: HTMLUListElement
} {
  const node = document.createElement("div")
  node.className = "hall-section"
  const head = document.createElement("div")
  head.className = "hall-section-title"
  const label = document.createElement("h3")
  label.textContent = title
  const count = document.createElement("span")
  count.className = "hall-section-count"
  head.append(label, count)
  const list = document.createElement("ul")
  list.className = "hall-list"
  node.append(head, list)
  return { node, count, list }
}

/** Build the Hall of Fame modal (hidden) with both ledgers in place. */
export function buildHall(): HallView {
  const shell = modalShell("hall-of-fame-title", "hall-box")
  shell.kicker.textContent = "Legacy"
  shell.title.textContent = HALL_OF_FAME
  shell.text.textContent =
    "Champions of the line, and the gate bosses they conquered."

  const body = document.createElement("div")
  body.className = "hall-body"

  const champions = section("Champions")
  body.append(champions.node)

  // Scalps (silver_ladder_bosses_20261016, FR11): the boss ledger rides in
  // the Hall of Fame — the definitive list of gatekeepers this line has
  // put down, in defeat order.
  const scalps = section("Scalps")
  body.append(scalps.node)

  shell.box.append(body)
  return {
    ...shell,
    list: champions.list,
    scalpsList: scalps.list,
    championCount: champions.count,
    scalpCount: scalps.count,
  }
}

/** Mirror live state into both ledgers. */
export function renderHall(view: HallView, state: GameState): void {
  // Hall of Fame: newest first.
  const records = [...state.lineage.hallOfFame].reverse()
  view.list.replaceChildren(
    ...records.map((record) => {
      const li = document.createElement("li")
      li.className = "hall-entry"
      const badge = crest(record.element)
      const copy = document.createElement("div")
      copy.className = "hall-entry-copy"
      const label = document.createElement("span")
      label.className = "hall-entry-label"
      label.textContent = hallEntryLabel(record)
      const meta = document.createElement("span")
      meta.className = "hall-entry-meta"
      meta.textContent = hallEntryMeta(record)
      copy.append(label, meta)
      const side = document.createElement("span")
      side.className = "hall-entry-cups"
      side.textContent = `${record.cupsWon} cup${record.cupsWon === 1 ? "" : "s"}`
      li.append(badge, copy, side)
      return li
    }),
  )
  if (records.length === 0) {
    view.list.append(
      emptyState(`No ${RETIRE_PAST} champions yet.`, {
        tag: "li",
        eyebrow: HALL_OF_FAME,
        hint: `${RETIRE_VERB} a champion to begin your line.`,
        className: "hall-entry is-empty",
      }),
    )
  }
  view.championCount.textContent = `${records.length} champion${records.length === 1 ? "" : "s"}`
  // Scalps: the boss ledger, in defeat order, resolved through the
  // registry so the display can never drift from the boss roster.
  const scalps = state.bossDefeats
    .map((id) => BOSSES.find((boss) => boss.id === id))
    .filter((boss) => boss !== undefined)
  view.scalpsList.replaceChildren(
    ...scalps.map((boss) => {
      const li = document.createElement("li")
      li.className = "hall-entry"
      const species = getSpecies(boss.speciesId)
      const crestEl = species ? crest(species.element) : null
      const copy = document.createElement("div")
      copy.className = "hall-entry-copy"
      const label = document.createElement("span")
      label.className = "hall-entry-label"
      label.textContent = `${boss.name} · ${boss.milestone} gate`
      copy.append(label)
      const side = badge("Scalped", "gold", { className: "hall-entry-side" })
      if (crestEl) li.append(crestEl)
      li.append(copy, side)
      return li
    }),
  )
  if (scalps.length === 0) {
    view.scalpsList.append(
      emptyState("No gate bosses scalped yet.", {
        tag: "li",
        eyebrow: "Gate ledger",
        hint: "Win a gate bout on the ladder to claim your first scalp.",
        className: "hall-entry is-empty",
      }),
    )
  }
  view.scalpCount.textContent = `${scalps.length} of ${BOSSES.length} gate bosses`
}
