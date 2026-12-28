import type { ActionName, ActionOutcome } from "./actions"
import { matureViolations } from "./ranch"
import type { CellFlowContext } from "./run-cell-support"
import {
  DRAFT_TIMEOUT_MS,
  MAX_CUP_CYCLES,
  POLL_INTERVAL_MS,
  sleep,
  waitFor,
} from "./run-matrix"
import { probeCupBattleWhile } from "./spar-probe"

/** Drive the mature-ranch cell through real days, cups, gifts and hatching. */
export async function runMatureScenario(ctx: CellFlowContext): Promise<void> {
  const {
    clearCallouts,
    care,
    ranchProbe,
    requirePage,
    runAction,
    sampleA11y,
    scenarioFound,
  } = ctx

  const training = await runAction("assign-training")
  if (!training.assigned) {
    throw new Error(
      `scenario blocker: ${training.failed ?? "no training plan was assigned"}`,
    )
  }
  await clearCallouts("training")
  let cupCycles = 0
  let cupEntered = false
  let giftObserved = false
  let hatchClicked = false
  let stableBefore = 0
  let stableAfter = 0
  let giftCleared = false
  let blocker: string | null = null

  let advances = 0
  // Care and advance in real days so the pet stays healthy and enters the
  // second cup day as a trained juvenile, skipping the day-7 cup that a
  // day-1 starter cannot win. Consecutive days ride one browser round trip
  // so the suite stays inside its runtime target.
  const dailyToCup = async (targetDay: number): Promise<void> => {
    const start = (await ranchProbe()).ranch.day
    if (start == null) {
      throw new Error("scenario blocker: no visible day number")
    }
    for (let step = 0; step < 12; step += 1) {
      const current = (await ranchProbe()).ranch.day
      if (current != null && current >= targetDay) return
      const from = current ?? start
      const days = Math.min(7, targetDay - from)
      const routine = await runAction(`advance-days-${days}` as ActionName)
      if (routine.failed) {
        throw new Error(`scenario blocker: ${routine.failed}`)
      }
      if (routine.day !== from + days) {
        throw new Error(
          "scenario blocker: the real daily routine did not advance the requested days",
        )
      }
      advances += days
      await clearCallouts("daily routine")
    }
    throw new Error(
      "scenario blocker: the daily routine did not reach a cup day",
    )
  }

  const clickCup = async (name: ActionName): Promise<boolean> => {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      if ((await runAction(name)).clicked !== false) return true
      await sleep(POLL_INTERVAL_MS * 2)
    }
    return false
  }

  const giftPendingSoon = async (): Promise<boolean> => {
    const deadline = Date.now() + 3_000
    while (Date.now() < deadline) {
      if ((await ranchProbe()).ranch.giftPending) return true
      await sleep(POLL_INTERVAL_MS)
    }
    return false
  }

  const playOneCup = async (): Promise<void> => {
    // Probe the live Cup battle in parallel with the real action flow:
    // overlay collisions and undersized touch targets are scenario failures.
    const cup = await probeCupBattleWhile(requirePage(), scenarioFound, () =>
      runAction("play-full-cup"),
    )
    if (!cup.played) {
      throw new Error("scenario blocker: the cup could not be played")
    }
    cupEntered = true
    await waitFor(
      "the cup overlay to close",
      DRAFT_TIMEOUT_MS,
      async () => !(await ranchProbe()).ranch.cupOpen,
    )
    cupCycles += 1
  }

  const openStable = async (): Promise<ActionOutcome> =>
    runAction("open-stable")

  let cupTarget = 56
  while (cupCycles < MAX_CUP_CYCLES && !giftObserved) {
    if (advances > MAX_CUP_CYCLES * 7 + 63) {
      throw new Error(
        "scenario blocker: the cup chip never became ready before the day budget ran out",
      )
    }
    await dailyToCup(cupTarget)
    cupTarget += 7
    await playOneCup()
    await clearCallouts("cup")
    giftObserved = await giftPendingSoon()
    await clearCallouts("cup rewards")
  }

  if (!giftObserved) {
    blocker =
      `no Silver league gift after ${cupCycles} real cup cycles; ` +
      "missing stage: Silver tier promotion"
  } else {
    const baselineOpened = await openStable()
    if (baselineOpened.clicked === false) {
      scenarioFound.push(
        "the stable could not be opened for the hatch baseline",
      )
    } else {
      await waitFor(
        "the stable to open for the baseline",
        DRAFT_TIMEOUT_MS,
        async () => (await ranchProbe()).modal.open,
      )
      await sampleA11y()
      // A fresh save has one partner, so the stable list may legitimately
      // hold zero rows: the baseline is whatever the painted list shows.
      stableBefore = (await ranchProbe()).ranch.stableCount ?? 0
      await requirePage().keyboard.press("Escape")
      await waitFor(
        "the stable to close after the baseline",
        DRAFT_TIMEOUT_MS,
        async () => !(await ranchProbe()).modal.open,
      )
    }
    // A Silver promotion can grant several species eggs at once, so
    // hatch every pending gift the same way a player would.
    for (
      let egg = 0;
      egg < 6 && (await ranchProbe()).ranch.giftPending;
      egg += 1
    ) {
      if (!(await clickCup("open-gift"))) {
        throw new Error(
          "scenario blocker: the pending gift chip could not be clicked",
        )
      }
      await waitFor("the gift modal to open", DRAFT_TIMEOUT_MS, async () => {
        const state = await ranchProbe()
        return state.modal.open && (state.modal.label ?? "").includes("Reward")
      })
      await sampleA11y()
      const hatched = (await runAction("hatch-gift")).clicked === true
      hatchClicked = hatchClicked || hatched
      if (!hatched) {
        throw new Error(
          "scenario blocker: the visible Hatch the egg control could not be clicked",
        )
      }
      await waitFor(
        "the gift modal to close after hatching",
        DRAFT_TIMEOUT_MS,
        async () => !(await ranchProbe()).modal.open,
      )
    }
    giftCleared = !(await ranchProbe()).ranch.giftPending
    const stableOpened = await openStable()
    if (stableOpened.clicked !== false) {
      await waitFor("the stable to open", DRAFT_TIMEOUT_MS, async () => {
        const state = await ranchProbe()
        return state.modal.open && (state.ranch.stableCount ?? 0) > 0
      })
      await sampleA11y()
      stableAfter = (await ranchProbe()).ranch.stableCount ?? 0
      await requirePage().keyboard.press("Escape")
      await waitFor(
        "the stable to close",
        DRAFT_TIMEOUT_MS,
        async () => !(await ranchProbe()).modal.open,
      )
    }
    await clearCallouts("hatch")
  }

  // Re-run the fresh ranch geometry/care checks on the grown ranch.
  await care()
  await runAction("open-lineage")
  await waitFor(
    "the lineage plate to open",
    DRAFT_TIMEOUT_MS,
    async () => (await ranchProbe()).ranch.lineageVisible,
  )
  const mature = await ranchProbe()
  scenarioFound.push(
    ...matureViolations({
      ...mature.ranch,
      cupCycles,
      cupEntered,
      giftPending: giftObserved,
      stableBefore,
      stableAfter,
      hatchClicked,
      giftCleared,
      blocker,
    }),
  )
  // The Hall of Fame opens from the expanded lineage plate; sample it while
  // it is on screen, then Escape back to the ranch.
  const hallOpened = await runAction("open-hall")
  if (hallOpened.clicked) {
    await waitFor(
      "the Hall of Fame to open",
      DRAFT_TIMEOUT_MS,
      async () => (await ranchProbe()).modal.open,
    )
    await sampleA11y()
    await requirePage().keyboard.press("Escape")
    await waitFor(
      "the Hall of Fame to close",
      DRAFT_TIMEOUT_MS,
      async () => !(await ranchProbe()).modal.open,
    )
  }
}
