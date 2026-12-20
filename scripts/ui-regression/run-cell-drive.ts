import { resolve } from "node:path"
import { SAVE_KEY } from "../../packages/sim/src/index"
import { statusOk, transportViolations, violations } from "../smoke/smoke"
import {
  type ActionName,
  type ActionOutcome,
  careAction,
  runRanchAction,
} from "./actions"
import {
  type BrowserContextHandle,
  type BrowserHandle,
  captureTransport,
  type PageLike,
  type TransportCapture,
  withTimeout,
} from "./browser"
import { accordionSeedPayload, seedStorageState } from "./fixture"
import { probePage, type UiProbe } from "./probe"
import { calloutViolations, type HintObservation } from "./ranch"
import { type RanchProbe, ranchProbePage } from "./ranch-probe"
import { artifactName } from "./report"
import { createA11ySampler } from "./run-cell-a11y"
import { runAccordionScenario } from "./run-cell-accordion"
import { runMatureScenario } from "./run-cell-mature"
import { runModalScenario } from "./run-cell-modal"
import { runSparScenario } from "./run-cell-spar"
import {
  type CellFlowContext,
  emptyProbe,
  emptyRanchProbe,
  emptyResult,
  type Gathered,
  toResult,
} from "./run-cell-support"
import {
  BOOT_TIMEOUT_MS,
  type CellRun,
  DRAFT_TIMEOUT_MS,
  log,
  messageOf,
  type ViewportSpec,
  waitFor,
} from "./run-matrix"
import {
  careViolations,
  layoutViolations,
  pickerViolations,
} from "./run-violations"
import type { SparObservation } from "./spar"
import {
  runSparAction as executeSparAction,
  type SparActionName,
} from "./spar-actions"
import { sparProbePage } from "./spar-probe"

/** One cell: isolated context, real scenario flow, a11y sampling and result. */
export async function driveCell(
  browser: BrowserHandle,
  url: string,
  spec: ViewportSpec,
  scenario: string,
  evidenceDir: string,
  emit: (message: string) => void = log,
  seedSave: string | null = null,
): Promise<CellRun> {
  let context: BrowserContextHandle | null = null
  let page: PageLike | null = null
  let transport: TransportCapture | null = null
  let opened = false
  const seedPayload =
    scenario === "mature-ranch"
      ? seedSave
      : scenario === "ranch-accordion" && seedSave !== null
        ? accordionSeedPayload(seedSave)
        : null
  if (scenario === "mature-ranch" && seedPayload === null) {
    return {
      result: emptyResult(
        spec,
        scenario,
        "the mature-ranch fixture was not loaded",
      ),
      a11y: { pairs: [], skippedRules: [], error: null },
    }
  }
  const seeded = seedPayload !== null

  const requirePage = (): PageLike => {
    if (page === null) throw new Error("the browser page is not open")
    return page
  }
  const probe = (): Promise<UiProbe> => probePage(requirePage())
  const ranchProbe = (): Promise<RanchProbe> => ranchProbePage(requirePage())
  const sparProbe = (): Promise<SparObservation> => sparProbePage(requirePage())
  const runAction = (name: ActionName): Promise<ActionOutcome> =>
    runRanchAction(requirePage(), name)
  const runSparAction = (name: SparActionName): Promise<ActionOutcome> =>
    executeSparAction(requirePage(), name)
  const gather = async (): Promise<Gathered> => {
    const active = requirePage()
    if (transport === null) throw new Error("transport capture is not attached")
    return {
      probe: await probePage(active),
      ranch: await ranchProbePage(active),
      console: transport.consoleReport(),
      requests: transport.requests(),
    }
  }
  const a11ySampler = createA11ySampler({
    getPage: () => page,
    requirePage,
    emit,
    scenario,
    spec,
  })

  // The onboarding callout is a real overlay that intercepts taps. All
  // generated actions tap its Got it button first; direct gestures need the
  // same treatment after each screen transition.
  const hints: HintObservation[] = []
  const clearCallouts = async (stage: string): Promise<void> => {
    await runAction("dismiss-hints")
    await waitFor(
      `callouts to be dismissed after ${stage}`,
      DRAFT_TIMEOUT_MS,
      async () => !(await ranchProbe()).ranch.calloutVisible,
    )
    const after = await ranchProbe()
    hints.push({ stage, visible: Boolean(after.ranch.calloutVisible) })
  }

  let last: Gathered | null = null
  let reason: string | null = null
  const scenarioFound: string[] = []
  let screenshot: string | null = null
  const shoot = async (): Promise<void> => {
    if (!opened || page === null) return
    const target = resolve(
      evidenceDir,
      `${artifactName(scenario, spec.name)}.png`,
    )
    screenshot = target
    try {
      await page.screenshot({ path: target })
    } catch (error) {
      emit(`${scenario}/${spec.name}: screenshot failed: ${messageOf(error)}`)
      screenshot = null
    }
  }
  /**
   * A mid-flow still, so the evidence shows the screen under test rather than
   * only where the cell ended. Failure here is logged and never fails the cell.
   */
  const shot = async (label: string): Promise<void> => {
    if (!opened || page === null) return
    try {
      await page.screenshot({
        path: resolve(evidenceDir, `${label}__${spec.name}.png`),
      })
    } catch (error) {
      emit(
        `${scenario}/${spec.name}: ${label} still failed: ${messageOf(error)}`,
      )
    }
  }

  try {
    context = await browser.newContext({
      viewport: { width: spec.width, height: spec.height },
      hasTouch: spec.touch,
      isMobile: spec.touch,
      ...(seedPayload !== null
        ? { storageState: seedStorageState(url, seedPayload) }
        : {}),
    })
    page = await withTimeout(
      context.newPage(),
      BOOT_TIMEOUT_MS,
      "opening the browser page",
    )
    transport = captureTransport(page)
    await withTimeout(
      page.goto(url),
      BOOT_TIMEOUT_MS,
      "loading the production build",
    )
    opened = true

    if (seedPayload !== null) {
      const stored = await page.evaluate(
        (key) => ({
          length: window.localStorage.length,
          raw: window.localStorage.getItem(key),
        }),
        SAVE_KEY,
      )
      if (stored.length !== 1 || stored.raw !== seedPayload) {
        throw new Error(
          `the seeded mature context did not keep the fixture in localStorage: ${stored.length} item(s), ${stored.raw === null ? "missing" : "different"} ${SAVE_KEY}`,
        )
      }
    } else {
      const stored = await page.evaluate(() => window.localStorage.length)
      if (stored !== 0) {
        throw new Error(
          `the browser context was not empty: ${stored} localStorage item(s)`,
        )
      }
    }

    await waitFor("the ranch to boot", BOOT_TIMEOUT_MS, async () => {
      const state = await probe()
      return !state.bootPlate && state.canvas !== null
    })
    if (seeded) {
      await waitFor(
        "the seeded mature ranch to boot",
        BOOT_TIMEOUT_MS,
        async () => {
          const state = await probe()
          return (
            !state.starterOverlay && state.hudStack && state.canvas !== null
          )
        },
      )
      // The seeded flow reaches the cup much sooner than a fresh save. Let
      // the ranch music bed finish streaming before the cup crossfade pauses
      // it, so parallel cells do not record an aborted media request.
      const activeTransport = transport
      if (activeTransport === null) {
        throw new Error("the browser transport was not captured")
      }
      await waitFor(
        "the ranch music bed request to finish",
        BOOT_TIMEOUT_MS,
        async () => {
          const suffix = "/audio/music/ranch.ogg"
          if (activeTransport.finished().some((url) => url.endsWith(suffix))) {
            return true
          }
          return activeTransport
            .requests()
            .some((line) => line.url.endsWith(suffix) && !statusOk(line.status))
        },
      )
    } else {
      await waitFor(
        "the starter picker to open",
        BOOT_TIMEOUT_MS,
        async () => (await probe()).starterOverlay,
      )

      const picker = await probe()
      const pickerFound = pickerViolations(picker, spec)
      if (pickerFound.length > 0) throw new Error(pickerFound.join("; "))

      // Enter drafts (and hatches) the focused first species card: no species
      // name, fixed index or save fixture is involved.
      await requirePage().keyboard.press("Enter")
      await waitFor(
        "the drafted starter to reach the ranch",
        DRAFT_TIMEOUT_MS,
        async () => {
          const state = await probe()
          return (
            !state.starterOverlay && state.hudStack && state.canvas !== null
          )
        },
      )
    }

    const openDock = async (): Promise<void> => {
      await waitFor(
        "the Compass Ribbon to be visible",
        DRAFT_TIMEOUT_MS,
        async () => (await probe()).dock.expanded === "true",
      )
    }

    const care = async (): Promise<void> => {
      await openDock()
      const before = (await probe()).ap.filled
      const action = await careAction(requirePage())
      if (action.index < 0)
        throw new Error("no ready care action was clickable")
      await waitFor(
        "the care action to spend AP",
        DRAFT_TIMEOUT_MS,
        async () => (await probe()).ap.filled === before - 1,
      )
    }

    await clearCallouts(seeded ? "seeded" : "draft")

    if (scenario === "starter-ranch" || scenario === "mature-ranch") {
      await care()
      await clearCallouts("care")
    }

    const flow: CellFlowContext = {
      spec,
      scenario,
      requirePage,
      probe,
      ranchProbe,
      sparProbe,
      runAction,
      runSparAction,
      clearCallouts,
      care,
      sampleA11y: a11ySampler.sample,
      shot,
      scenarioFound,
      emit,
    }
    if (scenario === "mature-ranch") await runMatureScenario(flow)
    if (scenario === "ranch-accordion") await runAccordionScenario(flow)
    if (scenario === "modal-focus") await runModalScenario(flow)
    if (scenario === "spar-arena") await runSparScenario(flow)

    await a11ySampler.settleAnimations()
    last = await gather()
    await a11ySampler.sample()
    await shoot()
    hints.push({
      stage: "final",
      visible: Boolean(last.ranch.ranch.calloutVisible),
    })
    const found = [
      ...violations(last),
      ...layoutViolations(last.probe, spec),
      ...calloutViolations(hints),
      ...scenarioFound,
    ]
    if (scenario === "starter-ranch" || scenario === "mature-ranch") {
      found.push(...careViolations(last.probe, spec))
    }
    if (found.length > 0) reason = found.join("; ")
  } catch (error) {
    reason = messageOf(error)
    await shoot()
    if (last === null && page !== null && transport !== null) {
      try {
        last = await gather()
        // A cup owns the screen while it runs and hides the ranch HUD on
        // purpose, so the ranch rules do not describe this state; the console
        // and request rules still do.
        const found = last.ranch.ranch.cupOpen
          ? [
              ...transportViolations(last),
              ...layoutViolations(last.probe, spec),
              ...scenarioFound,
            ]
          : [
              ...violations(last),
              ...layoutViolations(last.probe, spec),
              ...scenarioFound,
            ]
        if (found.length > 0) reason = `${reason} - ${found.join("; ")}`
      } catch (caught) {
        emit(
          `${scenario}/${spec.name}: could not gather evidence: ${messageOf(caught)}`,
        )
      }
    }
  } finally {
    if (context !== null) {
      try {
        await context.close()
      } catch (error) {
        emit(
          `${scenario}/${spec.name}: could not close session: ${messageOf(error)}`,
        )
      }
    }
  }

  const gathered: Gathered = last ?? {
    probe: emptyProbe(),
    ranch: emptyRanchProbe(),
    console: {
      total: 0,
      errors: 0,
      warnings: 0,
      appWarnings: 0,
      noiseWarnings: 0,
      lines: [],
    },
    requests: [],
  }
  return {
    result: toResult(
      spec,
      scenario,
      gathered,
      reason === null ? [] : [reason],
      screenshot,
    ),
    a11y: a11ySampler.result(),
  }
}
