/**
 * The results card (cup_modules_per_screen split): verdict stamp, placement
 * plate, rewards, exit CTA. Moved verbatim from cup-screens.ts.
 */
import { icons } from "../../ui/icons"
import { buildStampView } from "../../verdict/stamp"

/** The results card's writable surfaces. */
export interface ResultsScreenRefs {
  screen: HTMLElement
  resultCard: HTMLElement
  resultKicker: HTMLElement
  resultStamp: HTMLElement
  resultTitle: HTMLElement
  resultRule: HTMLElement
  resultSub: HTMLElement
  resultPlateTab: HTMLElement
  resultPlateLine: HTMLElement
  resultRewards: HTMLElement
  resultBack: HTMLButtonElement
}

/** The results card: verdict stamp, placement plate, rewards, exit CTA. */
export function buildResultsScreen(): ResultsScreenRefs {
  const screen = document.createElement("div")
  screen.className = "cup-screen cup-screen-results"

  const resultCard = document.createElement("div")
  resultCard.className = "cup-result-card"
  const ornament = document.createElement("div")
  ornament.className = "cup-result-ornament"
  ornament.innerHTML = icons.trophy
  const resultKicker = document.createElement("p")
  resultKicker.className = "cup-result-kicker"

  const stamp = buildStampView(
    {
      root: "cup-result-stamp",
      title: "cup-result-title",
      rule: "cup-result-rule",
      sub: "cup-result-sub",
    },
    { parentChildren: true },
  )
  const resultStamp = stamp.root
  const resultTitle = stamp.title
  const resultRule = stamp.rule
  const resultSub = stamp.sub

  const resultSheet = document.createElement("div")
  resultSheet.className = "cup-result-sheet kit-surface"
  const resultPlate = document.createElement("div")
  resultPlate.className = "cup-result-plate kit-line"
  const resultPlateTab = document.createElement("span")
  resultPlateTab.className = "cup-result-tab"
  const resultPlateLine = document.createElement("span")
  resultPlateLine.className = "cup-result-line"
  resultPlate.append(resultPlateTab, resultPlateLine)
  const resultRewards = document.createElement("div")
  resultRewards.className = "cup-result-rewards"
  resultSheet.append(resultPlate, resultRewards)

  const actions = document.createElement("div")
  actions.className = "cup-result-actions"
  const resultBack = document.createElement("button")
  resultBack.type = "button"
  resultBack.className = "cup-cta-go"
  const backLabel = document.createElement("span")
  backLabel.className = "cup-cta-label"
  backLabel.textContent = "Back to the ranch"
  const backArrow = document.createElement("span")
  backArrow.className = "cup-cta-arrow"
  backArrow.innerHTML = icons.arrow
  resultBack.append(backLabel, backArrow)
  actions.append(resultBack)

  resultCard.append(ornament, resultKicker, resultStamp, resultSheet, actions)
  screen.append(resultCard)
  return {
    screen,
    resultCard,
    resultKicker,
    resultStamp,
    resultTitle,
    resultRule,
    resultSub,
    resultPlateTab,
    resultPlateLine,
    resultRewards,
    resultBack,
  }
}
