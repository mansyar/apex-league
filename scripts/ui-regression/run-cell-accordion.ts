import {
  batchedOrderViolations,
  openingOrders,
  PANEL_KEYS,
  panelCloseViolations,
  panelStepViolations,
} from "./ranch"
import { type CellFlowContext, panelObservation } from "./run-cell-support"
import {
  DRAFT_TIMEOUT_MS,
  POLL_INTERVAL_MS,
  sleep,
  waitFor,
} from "./run-matrix"
import {
  foldViolations,
  swapViolations,
  tierRoundTripViolations,
} from "./run-violations"
import { probeCupBattleWhile } from "./spar-probe"

/** Drive the ranch-accordion cell across panel orders and the tier round trip. */
export async function runAccordionScenario(
  ctx: CellFlowContext,
): Promise<void> {
  const {
    spec,
    clearCallouts,
    requirePage,
    ranchProbe,
    runAction,
    scenarioFound,
  } = ctx

  if (!spec.touch) {
    for (const key of PANEL_KEYS) {
      const openedPanel = await runAction(`panel-open-${key}`)
      if (openedPanel.clicked === false) {
        scenarioFound.push(`${key} toggle could not be clicked open`)
        continue
      }
      await waitFor(
        `${key} panel to open`,
        DRAFT_TIMEOUT_MS,
        async () => (await ranchProbe()).panels[key].open,
      )
      scenarioFound.push(
        ...panelStepViolations(
          panelObservation(await ranchProbe(), key),
          false,
        ),
      )
      const closedPanel = await runAction(`panel-close-${key}`)
      if (closedPanel.clicked === false) {
        scenarioFound.push(`${key} toggle could not be clicked closed`)
        continue
      }
      await waitFor(
        `${key} panel to close`,
        DRAFT_TIMEOUT_MS,
        async () => !(await ranchProbe()).panels[key].open,
      )
      scenarioFound.push(
        ...panelCloseViolations(
          panelObservation(await ranchProbe(), key),
          false,
        ),
      )
    }
    // The only live tier change in the matrix: open the plate and the dock,
    // focus a control the phone tier hides (the plate's rename button),
    // shrink, then grow back, so setTier and keepFocusVisible have to rescue
    // focus for real.
    // A loaded runner can move focus a frame after the resize lands, so give
    // the rescue a bounded window before judging; if it never arrives the
    // verdict below is unchanged.
    const settleFocus = async () => {
      const deadline = Date.now() + 20_000
      while (Date.now() < deadline) {
        const state = await ranchProbe()
        if (!state.focusOnBody && state.focusFocusable && state.focusVisible)
          return
        await sleep(POLL_INTERVAL_MS)
      }
    }
    const hiddenFocus = await runAction("focus-hidden-control")
    if (!hiddenFocus.focused || !hiddenFocus.visible) {
      scenarioFound.push(
        "a control in the More panel could not take focus before the tier round trip",
      )
    }
    await requirePage().setViewportSize({ width: 393, height: 852 })
    await waitFor(
      "the phone tier to apply",
      DRAFT_TIMEOUT_MS,
      async () => (await ranchProbe()).viewport.width === 393,
    )
    await settleFocus()
    const shrunk = await ranchProbe()
    scenarioFound.push(...foldViolations(shrunk.panels.overflow))
    scenarioFound.push(
      ...tierRoundTripViolations({
        width: shrunk.viewport.width,
        expectedWidth: 393,
        focusHidden: shrunk.focusHidden,
        focusOnBody: shrunk.focusOnBody,
        survivorVisible: shrunk.focusVisible,
        survivorFocusable: shrunk.focusFocusable,
      }),
    )
    scenarioFound.push(...swapViolations(await runAction("focus-swap")))
    await requirePage().setViewportSize({
      width: spec.width,
      height: spec.height,
    })
    await waitFor(
      "the desktop tier to return",
      DRAFT_TIMEOUT_MS,
      async () => (await ranchProbe()).viewport.width === spec.width,
    )
    await settleFocus()
    const restored = await ranchProbe()
    scenarioFound.push(
      ...tierRoundTripViolations({
        width: restored.viewport.width,
        expectedWidth: spec.width,
        focusHidden: restored.focusHidden,
        focusOnBody: restored.focusOnBody,
        survivorVisible: restored.focusVisible,
        survivorFocusable: restored.focusFocusable,
      }),
    )
  } else {
    // One action runs all six orders with real locator clicks and in-page
    // observations; the pure assertions below stay unchanged.
    const matrix = await runAction("accordion-orders")
    if ((matrix.rows?.length ?? 0) !== openingOrders().length) {
      scenarioFound.push(
        "the batched accordion run did not cover all six opening orders",
      )
    }
    scenarioFound.push(
      ...batchedOrderViolations(
        { rows: matrix.rows ?? [], failed: matrix.failed ?? null },
        true,
      ),
    )
    // Phone tiers keep one surface open. The swap action opens More, proves
    // focus landed inside it, then clicks only Tonight's training, so the
    // accordion - not the harness - closes More and rescues focus.
    scenarioFound.push(...swapViolations(await runAction("focus-swap")))
  }
  // PR-tier coverage for live Cup HUD layout: this cell carries the mature
  // fixture, so a real Cup battle is reachable without advancing days.
  const cup = await probeCupBattleWhile(requirePage(), scenarioFound, () =>
    runAction("play-full-cup"),
  )
  if (!cup.played) {
    scenarioFound.push(
      `live Cup battle could not be played: ${cup.failed ?? "unknown failure"}`,
    )
  }
  await clearCallouts("cup")
}
