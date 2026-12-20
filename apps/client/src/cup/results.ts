/**
 * The cup results (cup_module_refactor_20261018 FR3): the results screen
 * assembly and the finalize hand-off to the sim. Relocated verbatim from
 * `createCup` — the copy and math live in view-models (resultsView), this
 * module only renders rows and flips the sim's phase.
 */
import { finalizeCup, leagueRewardPreview } from "@apex/sim"
import { announcer, resultsAnnouncement } from "../ui/announcer"
import type { CupShared } from "./shared"
import { resultsView } from "./view-models"

/** Create the results flow over the shared cup context. */
export function createResults(shared: CupShared): {
  showResults(): void
  conclude(): void
} {
  const { mem, handlers } = shared
  const {
    resultCard,
    resultKicker,
    resultStamp,
    resultTitle,
    resultSub,
    resultPlateTab,
    resultPlateLine,
    resultRewards,
  } = shared.results

  const showResults = (): void => {
    if (!mem.session || !mem.state) return
    const view = resultsView(
      mem.session,
      mem.state.ladder,
      mem.ladderBefore,
      mem.state.legendTitles,
      // The league reward (species roster FR-5): the grant reads as a reward
      // row naming the species whose egg waits in the nursery.
      leagueRewardPreview(mem.state)?.displayName ?? null,
    )
    // The title follows the session's status, not the placement: a drawn
    // final (double-KO) crowns the player while placement rounds survive.
    resultKicker.textContent = view.cupName
    resultTitle.textContent = view.title
    resultStamp.classList.toggle("lost", !view.won)
    resultSub.textContent = view.sub
    resultPlateTab.textContent = view.tab
    resultPlateLine.textContent = view.line
    resultRewards.replaceChildren()
    view.rows.forEach((text, i) => {
      const row = document.createElement("div")
      row.className = "cup-reward-row kit-line"
      row.textContent = text
      row.style.animationDelay = `${0.25 + i * 0.22}s`
      resultRewards.append(row)
    })
    // FR-5/F1: speak the verdict and advancement as ONE polite line. Two
    // announce() calls in one tick overwrite the verdict in the single region;
    // say() the combined line once, never stealing focus from the Back below.
    const announce = announcer()
    const opts = { reducedMotion: mem.state.settings.reducedMotion }
    const line = resultsAnnouncement(
      { title: view.title, sub: view.sub },
      { line: view.line },
      opts,
    )
    if (line !== null) announce.say(line)
    // Restart the entrance animations.
    resultCard.classList.remove("play")
    void resultCard.offsetWidth
    resultCard.classList.add("play")
    shared.showScreen("results")
    // The results screen is the only place to act: put focus on its Back.
    // preventScroll keeps the card's title at the top on short-landscape scroll tiers.
    shared.results.resultBack.focus({ preventScroll: true })
  }

  /** The bracket fully played out: finalize the placement through the sim. */
  const conclude = (): void => {
    if (!mem.session || !mem.state) return
    const next = finalizeCup(mem.state, mem.session)
    mem.state = next
    handlers.onFinalize(next, mem.session)
    showResults()
  }

  return { showResults, conclude }
}
