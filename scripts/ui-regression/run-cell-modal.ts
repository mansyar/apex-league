import { modalCloseViolations, modalOpenViolations } from "./ranch"
import { type CellFlowContext, modalObservation } from "./run-cell-support"
import { DRAFT_TIMEOUT_MS, waitFor } from "./run-matrix"

/** Drive the modal-focus cell through focus traps, close paths and dialogs. */
export async function runModalScenario(ctx: CellFlowContext): Promise<void> {
  const {
    clearCallouts,
    requirePage,
    ranchProbe,
    runAction,
    sampleA11y,
    scenarioFound,
  } = ctx

  const modalFlow = async (): Promise<string> => {
    await clearCallouts("before Spar")
    const openedModal = await runAction("open-spar")
    if (!openedModal.clicked) {
      throw new Error(
        "scenario blocker: the Spar chip could not open the setup modal",
      )
    }
    await waitFor(
      "the ranch modal to open",
      DRAFT_TIMEOUT_MS,
      async () => (await ranchProbe()).modal.open,
    )
    await clearCallouts("Spar setup")
    scenarioFound.push(
      ...modalOpenViolations(modalObservation(await ranchProbe())),
    )
    await sampleA11y()
    await requirePage().keyboard.press("Tab")
    if (!(await ranchProbe()).modal.focusInModal) {
      scenarioFound.push("Tab escaped the modal focus trap")
    }
    return openedModal.label || "Spar"
  }

  const firstInvoker = await modalFlow()
  await requirePage().keyboard.press("Escape")
  await waitFor(
    "the modal to close on Escape",
    DRAFT_TIMEOUT_MS,
    async () => !(await ranchProbe()).modal.open,
  )
  const escaped = await ranchProbe()
  scenarioFound.push(
    ...modalCloseViolations(
      {
        ...modalObservation(escaped),
        returnFocusLabel: escaped.focusLabel,
      },
      firstInvoker,
    ),
  )

  const secondInvoker = await modalFlow()
  await runAction("click-scrim")
  await waitFor(
    "the modal to close on the scrim",
    DRAFT_TIMEOUT_MS,
    async () => !(await ranchProbe()).modal.open,
  )
  const scrimmed = await ranchProbe()
  scenarioFound.push(
    ...modalCloseViolations(
      {
        ...modalObservation(scrimmed),
        returnFocusLabel: scrimmed.focusLabel,
      },
      secondInvoker,
    ),
  )

  // Settings, the nested reset confirm and the Handbook are only reachable
  // from the ranch HUD, so sample each while it is open.
  const settingsOpened = await runAction("open-settings")
  if (!settingsOpened.clicked) {
    throw new Error(
      "scenario blocker: the Settings chip could not open the settings modal",
    )
  }
  await waitFor(
    "the settings modal to open",
    DRAFT_TIMEOUT_MS,
    async () => (await ranchProbe()).modal.open,
  )
  await sampleA11y()
  const resetOpened = await runAction("open-reset")
  if (!resetOpened.clicked) {
    throw new Error(
      "scenario blocker: the New game chip could not open the reset confirm",
    )
  }
  await sampleA11y()
  // New game closes Settings before opening the reset confirm; Escape
  // closes the confirm and returns focus to the Gear rail entry.
  await requirePage().keyboard.press("Escape")
  await waitFor(
    "the reset confirm to close",
    DRAFT_TIMEOUT_MS,
    async () => !(await ranchProbe()).modal.open,
  )
  await sampleA11y()
  const handbookOpened = await runAction("open-handbook")
  if (!handbookOpened.clicked) {
    throw new Error(
      "scenario blocker: the Handbook chip could not open the handbook",
    )
  }
  await waitFor(
    "the handbook to open",
    DRAFT_TIMEOUT_MS,
    async () => (await ranchProbe()).modal.open,
  )
  await sampleA11y()
  await requirePage().keyboard.press("Escape")
  await waitFor(
    "the handbook to close",
    DRAFT_TIMEOUT_MS,
    async () => !(await ranchProbe()).modal.open,
  )
  const detailOpened = await runAction("open-detail")
  if (!detailOpened.clicked) {
    throw new Error(
      "scenario blocker: the partner-details head could not be clicked",
    )
  }
  await waitFor(
    "the partner details to open",
    DRAFT_TIMEOUT_MS,
    async () => (await ranchProbe()).modal.open,
  )
  await sampleA11y()
  // Partner details has four tabs; the dialog opens on Stats, so sample
  // Growth, Training and Moves before closing it.
  for (const tab of ["#detail-tab-1", "#detail-tab-2", "#detail-tab-3"]) {
    await requirePage().locator(tab).click({ timeout: DRAFT_TIMEOUT_MS })
    await sampleA11y()
  }
  await requirePage().keyboard.press("Escape")
  await waitFor(
    "the partner details to close",
    DRAFT_TIMEOUT_MS,
    async () => !(await ranchProbe()).modal.open,
  )
  // The partner folio stays open behind the details sheet; Escape returns
  // focus to its head, then closes the folio back onto the partner plate.
  await requirePage().keyboard.press("Escape")
  await waitFor(
    "the partner folio to close",
    DRAFT_TIMEOUT_MS,
    async () =>
      (await requirePage()
        .locator(".pet-folio")
        .evaluate((node) => node.classList.contains("is-hidden"))) === true,
  )
}
