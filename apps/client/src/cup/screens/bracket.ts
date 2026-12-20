/**
 * The bracket board (cup_modules_per_screen split): head, three reveal
 * columns, the champion slot, the entry CTA row and the Apex-feed ticker.
 * Moved verbatim from cup-screens.ts; pure structure, no session reads.
 */

import { BRACKET_SLOTS } from "@apex/sim"
import { bracketPlan } from "../../bracket-model"
import { icons } from "../../ui/icons"

type MatchId = string

/** One bracket card on the board. */
export interface MatchCard {
  el: HTMLElement
  ribbon: HTMLElement
  slots: { a: HTMLElement; b: HTMLElement }
  /** Grid column the card lives in (for the column-head reveal states). */
  column: "qf" | "sf" | "f"
}

/** The bracket screen's writable surfaces. */
export interface BracketScreenRefs {
  screen: HTMLElement
  headActions: HTMLElement
  headTitle: HTMLElement
  headSub: HTMLElement
  colHeadEls: Record<"qf" | "sf" | "f", HTMLElement>
  cards: Map<MatchId, MatchCard>
  champ: HTMLElement
  champName: HTMLElement
  cta: HTMLElement
  ctaGhost: HTMLButtonElement
  ctaGo: HTMLButtonElement
  tickerLine: HTMLElement
}

/**
 * The bracket board: head, three reveal columns with the card plan laid
 * out from pure topology (bracket-model), the champion slot, the entry
 * CTA row and the Apex-feed ticker.
 */
export function buildBracketScreen(): BracketScreenRefs {
  const screen = document.createElement("div")
  screen.className = "cup-screen cup-screen-bracket"

  const wrap = document.createElement("div")
  wrap.className = "cup-flow bracket-wrap"

  const head = document.createElement("div")
  head.className = "cup-head flow__top"
  const brand = document.createElement("div")
  brand.className = "cup-head-brand"
  const sigil = document.createElement("span")
  sigil.className = "sigil cup-head-sigil"
  sigil.innerHTML = icons.trophy
  const headCopy = document.createElement("div")
  headCopy.className = "cup-head-copy"
  const kickerRow = document.createElement("div")
  kickerRow.className = "cup-head-kicker"
  const headTab = document.createElement("span")
  headTab.className = "cup-head-tab"
  headTab.textContent = "Cup day"
  kickerRow.append(headTab)
  const headTitle = document.createElement("span")
  headTitle.className = "cup-head-title"
  headTitle.textContent = "Bronze Cup"
  const headSub = document.createElement("span")
  headSub.className = "cup-head-sub"
  headCopy.append(kickerRow, headTitle, headSub)
  brand.append(sigil, headCopy)
  const headActions = document.createElement("div")
  headActions.className = "cup-head-actions"
  head.append(brand, headActions)

  const plan = bracketPlan(BRACKET_SLOTS)
  const counts: Record<"qf" | "sf" | "f", number> = { qf: 0, sf: 0, f: 0 }
  for (const entry of plan) counts[entry.column] += 1

  const bracket = document.createElement("div")
  bracket.className = "cup-bracket kit-plate"
  const cols: Record<"qf" | "sf" | "f", HTMLElement> = {
    qf: document.createElement("div"),
    sf: document.createElement("div"),
    f: document.createElement("div"),
  }
  for (const key of ["qf", "sf", "f"] as const) {
    const col = cols[key]
    col.className = `cup-col cup-col-${key}`
    const colHead = document.createElement("div")
    colHead.className = "cup-col-head"
    const colLabel = document.createElement("span")
    colLabel.className = "cup-col-label"
    colLabel.textContent =
      key === "qf" ? "Quarterfinals" : key === "sf" ? "Semifinals" : "Final"
    const colCount = document.createElement("span")
    colCount.className = "cup-col-count"
    const n = counts[key]
    colCount.textContent = `${n} match${n === 1 ? "" : "es"}`
    colHead.append(colLabel, colCount)
    const matches = document.createElement("div")
    matches.className = "cup-matches"
    col.append(colHead, matches)
    bracket.append(col)
  }

  const cards = new Map<MatchId, MatchCard>()
  const colHeadEls: Record<"qf" | "sf" | "f", HTMLElement> = {
    qf: cols.qf.querySelector(".cup-col-head") as HTMLElement,
    sf: cols.sf.querySelector(".cup-col-head") as HTMLElement,
    f: cols.f.querySelector(".cup-col-head") as HTMLElement,
  }
  const matchBoxes: Record<"qf" | "sf" | "f", HTMLElement> = {
    qf: cols.qf.querySelector(".cup-matches") as HTMLElement,
    sf: cols.sf.querySelector(".cup-matches") as HTMLElement,
    f: cols.f.querySelector(".cup-matches") as HTMLElement,
  }
  // The card plan is pure topology (bracket-model): ids, columns, labels —
  // no session needed to build the board.
  for (const entry of plan) {
    const col = entry.column
    const el = document.createElement("div")
    el.className = `cup-match kit-surface m-${entry.id}`
    el.dataset.match = entry.id
    const ribbon = document.createElement("div")
    ribbon.className = "cup-ribbon"
    ribbon.textContent = "Your match"
    const slotA = document.createElement("div")
    slotA.className = "cup-slot slot-a"
    const slotB = document.createElement("div")
    slotB.className = "cup-slot slot-b"
    el.append(ribbon, slotA, slotB)
    matchBoxes[col].append(el)
    cards.set(entry.id, {
      el,
      ribbon,
      slots: { a: slotA, b: slotB },
      column: entry.column,
    })
  }

  const champCol = document.createElement("div")
  champCol.className = "cup-col cup-col-champ"
  const champColHead = document.createElement("div")
  champColHead.className = "cup-col-head"
  const champColLabel = document.createElement("span")
  champColLabel.className = "cup-col-label"
  champColLabel.textContent = "Champion"
  champColHead.append(champColLabel)
  const champ = document.createElement("div")
  champ.className = "cup-champ"
  const champCup = document.createElement("div")
  champCup.className = "cup-champ-cup"
  champCup.innerHTML = icons.trophy
  const champLabel = document.createElement("div")
  champLabel.className = "cup-champ-label"
  champLabel.textContent = "Champion"
  const champName = document.createElement("div")
  champName.className = "cup-champ-name"
  champName.textContent = "The cup waits"
  const champSub = document.createElement("div")
  champSub.className = "cup-champ-sub"
  champSub.textContent = "Win the final to claim it."
  champ.append(champCup, champLabel, champName, champSub)
  champCol.append(champColHead, champ)
  bracket.append(champCol)

  const cta = document.createElement("div")
  cta.className = "cup-cta"
  const ctaGhost = document.createElement("button")
  ctaGhost.type = "button"
  ctaGhost.className = "cup-cta-ghost kit-line"
  ctaGhost.textContent = "Scout the rival"
  const ctaGo = document.createElement("button")
  ctaGo.type = "button"
  ctaGo.className = "cup-cta-go"
  const ctaGoLabel = document.createElement("span")
  ctaGoLabel.className = "cup-cta-label"
  ctaGoLabel.textContent = "Step into the arena"
  const ctaGoArrow = document.createElement("span")
  ctaGoArrow.className = "cup-cta-arrow"
  ctaGoArrow.innerHTML = icons.arrow
  ctaGo.append(ctaGoLabel, ctaGoArrow)
  const ctaCopy = document.createElement("p")
  ctaCopy.className = "cup-cta-copy"
  const path = [...new Set(plan.map((entry) => entry.label))].join(" · ")
  ctaCopy.textContent = `Your path: ${path} — one bout each.`
  cta.append(ctaGhost, ctaGo, ctaCopy)

  const ticker = document.createElement("div")
  ticker.className = "cup-ticker"
  const tickerTab = document.createElement("span")
  tickerTab.className = "cup-ticker-tag"
  tickerTab.textContent = "Apex feed"
  const tickerLine = document.createElement("span")
  tickerLine.className = "cup-ticker-line"
  ticker.append(tickerTab, tickerLine)

  wrap.append(head, bracket, cta, ticker)
  screen.append(wrap)
  return {
    screen,
    headActions,
    headTitle,
    headSub,
    colHeadEls,
    cards,
    champ,
    champName,
    cta,
    ctaGhost,
    ctaGo,
    tickerLine,
  }
}
