import { ACTION_POINTS_PER_DAY, type GameState } from "@apex/sim"
import { icons } from "../ui/icons"
import { meter, plate, replay } from "../ui/kit"
import { apPipPlan, climbAnnouncement, ladderRead } from "./ladder-read"

/** The day/AP sun-path meter elements the daily update writes into. */
export interface ScoreBugRefs {
  root: HTMLElement
  phaseTab: HTMLElement
  dayNum: HTMLElement
  apMeter: ReturnType<typeof meter>
  /** The truthful "3 AP left" read beside the seed pips. */
  apCount: HTMLElement
  trophy: HTMLElement
  trophyCount: HTMLElement
  rank: HTMLElement
  rankRank: HTMLElement
  rankPts: HTMLElement
  rankTitles: HTMLElement
}

/**
 * Top-center Trailkeeper day/AP sun-path meter: the big day numeral, the
 * phase/ladder sub-line, the AP seed pips and the championship tally. Pure
 * DOM — values are owned by createHud's update().
 */
export function buildScoreBug(): ScoreBugRefs {
  const root = plate({ className: "hud-day-meter day-meter" })
  root.setAttribute("role", "group")
  const dayTop = document.createElement("div")
  dayTop.className = "day-top score-day"
  const dayLabel = document.createElement("span")
  dayLabel.className = "day-label score-day-label"
  dayLabel.textContent = "Day"
  const dayNum = document.createElement("span")
  dayNum.className = "day-number score-day-num"
  dayTop.append(dayLabel, dayNum)

  const daySub = document.createElement("span")
  daySub.className = "day-sub score-day-sub"
  const phaseTab = document.createElement("span")
  phaseTab.className = "phase-tab kit-tab is-outline score-phase"
  phaseTab.textContent = "Day phase"
  const dot = document.createElement("i")
  dot.className = "day-dot"
  dot.setAttribute("aria-hidden", "true")
  // Lifetime championships (save v5): one gold tally, no silent cap.
  // role="img": without it assistive tech ignores aria-label on a
  // generic span, so the painted count would never be announced.
  const trophy = document.createElement("span")
  trophy.className = "score-trophy"
  trophy.setAttribute("role", "img")
  trophy.title = "Cup championships"
  const trophyCount = document.createElement("span")
  trophyCount.className = "score-trophy-count"
  trophy.innerHTML = icons.trophy
  trophy.append(trophyCount)
  // League ladder standing (save v8): tier + sub-tier + points, mirroring
  // the trophy's one-segment-one-fact grammar.
  const rank = document.createElement("span")
  rank.className = "score-ladder"
  rank.title = "League standing"
  const rankRank = document.createElement("span")
  rankRank.className = "score-ladder-rank"
  const rankPts = document.createElement("span")
  rankPts.className = "score-ladder-pts"
  // Legend titles (save v14): a collected-titles tally that only shows on
  // the plateau — hidden for every other tier.
  const rankTitles = document.createElement("span")
  rankTitles.className = "score-ladder-titles"
  rankTitles.hidden = true
  rank.append(rankRank, rankPts, rankTitles)
  daySub.append(phaseTab, dot, trophy, rank)

  const scoreAp = document.createElement("span")
  scoreAp.className = "ap-meter score-ap"
  const apMeter = meter(0, ACTION_POINTS_PER_DAY)
  const apCount = document.createElement("span")
  apCount.className = "ap-count"
  scoreAp.append(apMeter.root, apCount)

  root.append(dayTop, daySub, scoreAp)
  return {
    root,
    phaseTab,
    dayNum,
    apMeter,
    apCount,
    trophy,
    trophyCount,
    rank,
    rankRank,
    rankPts,
    rankTitles,
  }
}

/**
 * The one-update bookkeeping the day/AP meter paint carries between paints:
 * the AP spend flash, the climb-announcement handoff the ticker consumes,
 * and the live pip element list.
 */
export interface ScoreBugPaint {
  prevAp: number | null
  prevLadder: GameState["ladder"] | null
  climbLine: string | null
  apPips: HTMLElement[]
}

/**
 * Paint the day/AP sun-path meter: phase, day, AP seed pips and "N AP left",
 * championship tally, ladder standing, and the dock's advance label. The
 * climb announcement banks onto the paint state for the status line to
 * consume on the same update.
 */
export function paintScoreBug(
  bug: ScoreBugRefs,
  advanceLabel: HTMLElement | null,
  state: GameState,
  paint: ScoreBugPaint,
): void {
  const {
    root,
    phaseTab,
    dayNum,
    apMeter,
    apCount,
    trophy,
    trophyCount,
    rank,
    rankRank,
    rankPts,
    rankTitles,
  } = bug
  // The phase tab flips to gold on cup day.
  const cupDay = state.phase === "cup"
  const phaseText = cupDay ? "Cup day" : "Day phase"
  phaseTab.textContent = phaseText
  phaseTab.className = cupDay
    ? "phase-tab kit-tab score-phase"
    : "phase-tab kit-tab is-outline score-phase"
  dayNum.textContent = String(state.day)
  apCount.textContent = `${state.actionPoints} AP left`

  // AP seed pips. Cup bonus points extend past the daily max as bonus pips;
  // a fresh spend flashes the drained pip out.
  const { bonus, clamped, wantPips, flash } = apPipPlan(
    state.actionPoints,
    paint.prevAp,
  )
  if (paint.apPips.length !== wantPips) {
    const rebuilt = meter(clamped, ACTION_POINTS_PER_DAY, bonus)
    apMeter.root.replaceChildren(...rebuilt.pips)
    paint.apPips = rebuilt.pips
  }
  paint.apPips.forEach((pip, i) => {
    pip.classList.toggle("is-bonus", i >= ACTION_POINTS_PER_DAY)
    pip.classList.toggle("is-empty", i >= clamped)
    pip.classList.toggle("is-spent", i === flash)
  })
  paint.prevAp = state.actionPoints

  // Championship tally: designed overflow — "× N" scales to any count.
  // The count is visible text; the accessible name says what it counts
  // (FR-16), so the meaning never lives only in the tooltip.
  trophyCount.textContent = `× ${state.cupsWon}`
  trophy.style.display = state.cupsWon > 0 ? "" : "none"
  trophy.setAttribute("aria-label", `Cup championships: ${state.cupsWon}`)

  // Ladder standing (save v14): tier + sub-tier + points, matching the
  // trophy's one-fact-per-segment grammar.
  const ladder = state.ladder
  const read = ladderRead(ladder, state.legendTitles)
  rankRank.textContent = read.rank
  rank.classList.remove(
    "score-ladder--silver",
    "score-ladder--gold",
    "score-ladder--legend",
  )
  if (read.tierClass !== "bronze") {
    rank.classList.add(`score-ladder--${read.tierClass}`)
  }
  rankPts.textContent = read.points
  rankTitles.textContent = read.titles ?? ""
  rankTitles.hidden = read.titles === null
  rank.setAttribute("aria-label", read.ariaLabel)
  const announcement = climbAnnouncement(paint.prevLadder, ladder)
  if (announcement !== null) {
    paint.climbLine = announcement
    replay(rank, "chip-pop")
  }
  paint.prevLadder = ladder

  root.setAttribute(
    "aria-label",
    `Day ${state.day}, ${phaseText.toLowerCase()}, ${state.actionPoints} action points left`,
  )
  if (advanceLabel) {
    const text = state.phase === "cup" ? "Continue past cup" : "Advance Day"
    advanceLabel.textContent = text
    advanceLabel.closest("button")?.setAttribute("aria-label", text)
  }
}
