import type { CellFlowContext } from "./run-cell-support"
import { BOUT_TIMEOUT_MS, DRAFT_TIMEOUT_MS, sleep, waitFor } from "./run-matrix"
import {
  arenaViolations,
  armViolations,
  exitViolations,
  returnViolations,
  setupViolations,
} from "./spar"
import { arenaLayoutProbePage, arenaLayoutViolations } from "./spar-probe"

/** Drive the spar-arena cell from setup through the bout and back to the ranch. */
export async function runSparScenario(ctx: CellFlowContext): Promise<void> {
  const {
    clearCallouts,
    runAction,
    runSparAction,
    sampleA11y,
    scenarioFound,
    shot,
    sparProbe,
  } = ctx

  await clearCallouts("before Spar")
  const openedSpar = await runAction("open-spar")
  if (!openedSpar.clicked) {
    throw new Error(
      "scenario blocker: the Spar chip could not open the setup modal",
    )
  }
  await waitFor(
    "the Spar setup modal to open",
    DRAFT_TIMEOUT_MS,
    async () => (await sparProbe()).overlayOpen,
  )
  await sampleA11y()
  const setup = await sparProbe()
  const setupFound = setupViolations(setup)
  scenarioFound.push(...setupFound)
  // A broken setup cannot be armed or launched; the violations above are
  // the evidence, and the remaining steps would only pile on noise.
  if (setupFound.length === 0) {
    const tactic = await runSparAction("spar-arm")
    if (!tactic.clicked) {
      throw new Error(
        `scenario blocker: ${
          tactic.reason ?? "no other tactic could be armed"
        }`,
      )
    }
    const rule = await runSparAction("spar-rule")
    if (!rule.clicked) {
      throw new Error(
        `scenario blocker: ${rule.reason ?? "no coach's note could be picked"}`,
      )
    }
    scenarioFound.push(
      ...armViolations(
        setup,
        await sparProbe(),
        tactic.label ?? "",
        rule.label ?? "",
      ),
    )
    await shot("spar-setup")
    const started = await runSparAction("spar-start")
    if (!started.clicked) {
      throw new Error(
        "scenario blocker: the Start bout control did not start the bout",
      )
    }
    await waitFor("the arena HUD", DRAFT_TIMEOUT_MS, async () => {
      const state = await sparProbe()
      return state.arena && state.hudVisible
    })
    scenarioFound.push(...arenaViolations(await sparProbe()))
    const page = ctx.requirePage()
    scenarioFound.push(
      ...arenaLayoutViolations(await arenaLayoutProbePage(page)),
    )
    // The battle log opens in its own lane on desktop and both phone
    // orientations; assert the same overlay and 44 px guards with it open.
    const logToggle = page.locator(".spar-log-toggle")
    if (await logToggle.isVisible()) {
      await logToggle.click()
      await sleep(150)
      scenarioFound.push(
        ...arenaLayoutViolations(await arenaLayoutProbePage(page)),
      )
      await logToggle.click()
    }
    await shot("spar-bout")
    // The exit only exists after the verdict; the real fast-forward pill
    // shortens the paced playback without skipping an event.
    await runSparAction("spar-speed")
    await waitFor(
      "the bout to finish and offer the exit",
      BOUT_TIMEOUT_MS,
      async () => (await sparProbe()).exitVisible,
    )
    scenarioFound.push(...exitViolations(await sparProbe()))
    const exited = await runSparAction("spar-exit")
    if (!exited.clicked) {
      throw new Error(
        `scenario blocker: ${
          exited.reason ?? "the in-battle exit did not return to the ranch"
        }`,
      )
    }
    await waitFor(
      "the ranch to return after the bout",
      DRAFT_TIMEOUT_MS,
      async () => {
        const state = await sparProbe()
        return !state.arena && !state.overlayOpen
      },
    )
    await clearCallouts("return to the ranch")
    scenarioFound.push(...returnViolations(await sparProbe()))
  }
}
