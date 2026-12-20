/**
 * The coaching room (cup_modules_per_screen split): fighter/rival/kit
 * cards over a note + CTA foot. Moved verbatim from cup-screens.ts.
 */
import { icons } from "../../ui/icons"

/** The coaching room's writable surfaces. */
export interface CoachScreenRefs {
  screen: HTMLElement
  coachTab: HTMLElement
  fighterCard: HTMLElement
  rivalCard: HTMLElement
  kitCard: HTMLElement
  coachNote: HTMLElement
  coachBack: HTMLButtonElement
  coachGo: HTMLButtonElement
}

/** The coaching room: fighter/rival/kit cards over a note + CTA foot. */
export function buildCoachScreen(): CoachScreenRefs {
  const screen = document.createElement("div")
  screen.className = "cup-screen cup-screen-coach"

  const wrap = document.createElement("div")
  wrap.className = "cup-flow coach-wrap"

  const coachHead = document.createElement("div")
  coachHead.className = "cup-head flow__top"
  const brand = document.createElement("div")
  brand.className = "cup-head-brand"
  const headCopy = document.createElement("div")
  headCopy.className = "cup-head-copy"
  const kickerRow = document.createElement("div")
  kickerRow.className = "cup-head-kicker"
  const coachTab = document.createElement("span")
  coachTab.className = "cup-head-tab"
  kickerRow.append(coachTab)
  const coachTitle = document.createElement("span")
  coachTitle.className = "cup-head-title"
  coachTitle.textContent = "Coaching room"
  const coachSub = document.createElement("span")
  coachSub.className = "cup-head-sub"
  coachSub.textContent = "Nothing is committed until you step in."
  headCopy.append(kickerRow, coachTitle, coachSub)
  brand.append(headCopy)
  coachHead.append(brand)

  const coachBody = document.createElement("div")
  coachBody.className = "cup-coach-body coach-grid"

  const fighterCard = document.createElement("div")
  fighterCard.className = "cup-card cup-card-fighter kit-surface"
  const rivalCard = document.createElement("div")
  rivalCard.className = "cup-card cup-card-rival kit-surface"
  const kitCard = document.createElement("div")
  kitCard.className = "cup-card cup-card-kit kit-surface"
  coachBody.append(fighterCard, rivalCard, kitCard)

  const coachFoot = document.createElement("div")
  coachFoot.className = "cup-coach-foot flow__foot"
  const coachNote = document.createElement("div")
  coachNote.className = "cup-coach-note"
  coachNote.textContent = "Nothing is committed until you step in."
  const actions = document.createElement("div")
  actions.className = "cup-coach-actions"
  const coachBack = document.createElement("button")
  coachBack.type = "button"
  coachBack.className = "cup-cta-ghost kit-line"
  coachBack.textContent = "Back to bracket"
  const coachGo = document.createElement("button")
  coachGo.type = "button"
  coachGo.className = "cup-cta-go"
  const goLabel = document.createElement("span")
  goLabel.className = "cup-cta-label"
  goLabel.textContent = "Step into the arena"
  const goArrow = document.createElement("span")
  goArrow.className = "cup-cta-arrow"
  goArrow.innerHTML = icons.arrow
  coachGo.append(goLabel, goArrow)
  actions.append(coachBack, coachGo)
  coachFoot.append(coachNote, actions)

  wrap.append(coachHead, coachBody, coachFoot)
  screen.append(wrap)
  return {
    screen,
    coachTab,
    fighterCard,
    rivalCard,
    kitCard,
    coachNote,
    coachBack,
    coachGo,
  }
}
