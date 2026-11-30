/**
 * Local UI-regression run over the production client build.
 *
 * `bun run test:ui` builds the client, then this command serves `dist/` on an
 * ephemeral port and drives four scenarios (fresh ranch, mature ranch,
 * accordion and modal focus) in three viewports. Every cell gets its own
 * browser session, its own empty storage, its own probe log and its own
 * screenshot; the structured report is written under `.conductor/evidence/`
 * so no run can inherit a previous one's state.
 *
 * Exit 0: every cell passed. Exit 1: any cell or the build setup failed.
 */

import { mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { cli, resolveCli } from "../browser/cli"
import {
  type ConsoleReport,
  type Probe,
  parseConsoleReport,
  parseRequests,
  type RequestLine,
  resultText,
  statusOk,
  violations,
} from "../smoke/smoke"
import {
  artifactName,
  buildReport,
  exitCode,
  type RunResult,
  SCENARIO_ORDER,
} from "./report"
import {
  type ActionName,
  actionSource,
  matureViolations,
  modalCloseViolations,
  modalOpenViolations,
  type ModalObservation,
  type PanelView,
  openingOrders,
  type OrderRow,
  orderMatrixViolations,
  PANEL_KEYS,
  type PanelKey,
  type PanelObservation,
  panelCloseViolations,
  panelStepViolations,
  type RanchObservation,
} from "./ranch"
import { startBuildServer } from "./server"

const BOOT_TIMEOUT_MS = 60_000
const DRAFT_TIMEOUT_MS = 30_000
const POLL_INTERVAL_MS = 250
const MATURE_DAYS = 4

const EVIDENCE_DIR = resolve(
  import.meta.dir,
  "../../.conductor/evidence/20261130-responsive-ui-regression",
)
const PROBE_FILE = resolve(import.meta.dir, "probe.js")
const RANCH_PROBE_FILE = resolve(import.meta.dir, "ranch-probe.js")
const ACTION_FILE = resolve(EVIDENCE_DIR, "care-action.js")
const ACTION_FILES: Record<ActionName, string> = {
  "advance-day": resolve(EVIDENCE_DIR, "advance-day.js"),
  "panel-open-creature": resolve(EVIDENCE_DIR, "panel-open-creature.js"),
  "panel-open-overflow": resolve(EVIDENCE_DIR, "panel-open-overflow.js"),
  "panel-open-dock": resolve(EVIDENCE_DIR, "panel-open-dock.js"),
  "panel-close-creature": resolve(EVIDENCE_DIR, "panel-close-creature.js"),
  "panel-close-overflow": resolve(EVIDENCE_DIR, "panel-close-overflow.js"),
  "panel-close-dock": resolve(EVIDENCE_DIR, "panel-close-dock.js"),
  "open-stable": resolve(EVIDENCE_DIR, "open-stable.js"),
  "open-picker": resolve(EVIDENCE_DIR, "open-picker.js"),
  "click-scrim": resolve(EVIDENCE_DIR, "click-scrim.js"),
}
const REPORT_FILE = resolve(EVIDENCE_DIR, "report.json")

/**
 * The care action is run through `run-code --filename` rather than an inline
 * snippet: a snippet is full of cmd.exe metacharacters on Windows, and the
 * locator is chosen from the page's own "Ready" state rather than a species or
 * a fixed button label.
 */
const ACTION_SOURCE = `async (page) => {
  const buttons = page.locator(".command-dock .dock-row button")
  const count = await buttons.count()
  for (let index = 0; index < count; index += 1) {
    const button = buttons.nth(index)
    const state = await button.locator(".kit-button-state").innerText()
    if (!state.startsWith("Ready")) continue
    const box = await button.boundingBox()
    if (!box || box.width <= 0 || box.height <= 0) continue
    await button.click()
    return { index, state }
  }
  return { index: -1, state: "" }
}
`

export interface CareControl {
  readonly name: string
  readonly state: string
  readonly ready: boolean
  readonly disabled: boolean
  readonly visible: boolean
  readonly hitTestable: boolean
  readonly width: number
  readonly height: number
}

export interface UiProbe extends Probe {
  readonly starter: { readonly cards: CareControl[] }
  readonly viewport: { readonly width: number; readonly height: number }
  readonly layout: {
    readonly clientWidth: number
    readonly scrollWidth: number
    readonly horizontalOverflow: boolean
  }
  readonly media: { readonly coarsePointer: boolean; readonly noHover: boolean }
  readonly creature: { readonly expanded: string | null }
  readonly dock: {
    readonly expanded: string | null
    readonly care: CareControl[]
  }
  readonly ap: { readonly total: number; readonly filled: number }
}

export interface RanchProbe {
  readonly panels: Record<PanelKey, PanelView>
  readonly pickerVisible: boolean
  readonly focusHidden: boolean
  readonly focusLabel: string
  readonly modal: {
    readonly open: boolean
    readonly label: string | null
    readonly ariaModal: boolean
    readonly focusInModal: boolean
    readonly scrimHit: boolean
    readonly backgroundInert: boolean
  }
  readonly ranch: RanchObservation
  readonly layout: {
    readonly clientWidth: number
    readonly scrollWidth: number
    readonly horizontalOverflow: boolean
  }
  readonly viewport: { readonly width: number; readonly height: number }
}

interface Gathered {
  readonly probe: UiProbe
  readonly ranch: RanchProbe
  readonly console: ConsoleReport
  readonly requests: RequestLine[]
}

interface ActionOutcome {
  readonly clicked?: boolean
  readonly label?: string
  readonly index?: number
  readonly reason?: string
}

export interface ViewportSpec {
  readonly name: string
  readonly width: number
  readonly height: number
  readonly touch: boolean
}

/** The exact three-cell browser matrix Phase 1 owns. */
export const VIEWPORTS: readonly ViewportSpec[] = [
  { name: "desktop", width: 1440, height: 900, touch: false },
  { name: "phone-portrait", width: 393, height: 852, touch: true },
  { name: "phone-landscape", width: 852, height: 393, touch: true },
]

function log(message: string): void {
  console.log(`ui: ${message}`)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}

async function waitFor(
  label: string,
  timeoutMs: number,
  attempt: () => Promise<boolean>,
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    if (await attempt()) return
    if (Date.now() > deadline) {
      throw new Error(`${label} did not happen within ${timeoutMs / 1000}s`)
    }
    await sleep(POLL_INTERVAL_MS)
  }
}

export function layoutViolations(state: UiProbe, spec: ViewportSpec): string[] {
  const found: string[] = []
  const actual = `${state.viewport.width}x${state.viewport.height}`
  const expected = `${spec.width}x${spec.height}`
  if (actual !== expected) {
    found.push(`viewport ${actual}, expected ${expected}`)
  }
  if (state.layout.horizontalOverflow) {
    found.push(
      `horizontal overflow: scrollWidth ${state.layout.scrollWidth} > clientWidth ${state.layout.clientWidth}`,
    )
  }
  if (spec.touch && (!state.media.coarsePointer || !state.media.noHover)) {
    found.push("touch emulation was not active (pointer/hover media)")
  }
  if (!spec.touch && state.media.coarsePointer) {
    found.push("desktop run unexpectedly had a coarse pointer")
  }
  return found
}

export function pickerViolations(state: UiProbe, spec: ViewportSpec): string[] {
  const visible = state.starter.cards.filter((card) => card.visible)
  if (visible.length === 0) {
    return ["no visible starter card in the draft picker"]
  }
  const usable = visible.filter(
    (card) =>
      card.hitTestable &&
      (!spec.touch || (card.width >= 40 && card.height >= 40)),
  )
  if (usable.length === 0) return ["no hit-testable starter card"]
  return []
}

export function careViolations(state: UiProbe, spec: ViewportSpec): string[] {
  const found: string[] = []
  if (state.dock.expanded !== "true") found.push("the action dock did not open")
  const ready = state.dock.care.filter((control) => control.ready)
  if (ready.length === 0) found.push("no ready care action after drafting")
  const usable = ready.filter(
    (control) =>
      control.hitTestable &&
      (!spec.touch || (control.width >= 40 && control.height >= 40)),
  )
  if (usable.length === 0) found.push("no hit-testable ready care action")
  if (state.ap.total === 0 || state.ap.filled >= state.ap.total) {
    found.push("the care action did not spend an AP")
  }
  return found
}

function toResult(
  spec: ViewportSpec,
  scenario: string,
  gathered: Gathered,
  found: string[],
  screenshot: string | null,
): RunResult {
  return {
    scenario,
    viewport: spec.name,
    pass: found.length === 0,
    violations: found,
    screenshot,
    console: {
      total: gathered.console.total,
      errors: gathered.console.errors,
      warnings: gathered.console.warnings,
      appWarnings: gathered.console.appWarnings,
      noiseWarnings: gathered.console.noiseWarnings,
    },
    requests: {
      total: gathered.requests.length,
      failed: gathered.requests.filter((line) => !statusOk(line.status)).length,
    },
    layout: {
      width: gathered.probe.viewport.width,
      height: gathered.probe.viewport.height,
      overflow: gathered.probe.layout.horizontalOverflow,
    },
    touch: spec.touch,
  }
}

function emptyProbe(): UiProbe {
  return {
    title: "",
    bootPlate: true,
    starterOverlay: false,
    canvas: null,
    hudStack: false,
    hudNodes: 0,
    starter: { cards: [] },
    viewport: { width: 0, height: 0 },
    layout: { clientWidth: 0, scrollWidth: 0, horizontalOverflow: false },
    media: { coarsePointer: false, noHover: false },
    creature: { expanded: null },
    dock: { expanded: null, care: [] },
    ap: { total: 0, filled: 0 },
  }
}

function emptyRanchProbe(): RanchProbe {
  const panel = () => ({
    open: false,
    visible: false,
    hit: false,
    rect: { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
    toggleVisible: false,
    toggleHit: false,
    toggleFocused: false,
    focusInside: false,
  })
  return {
    panels: { creature: panel(), overflow: panel(), dock: panel() },
    pickerVisible: false,
    focusHidden: false,
    focusLabel: "",
    modal: {
      open: false,
      label: null,
      ariaModal: false,
      focusInModal: false,
      scrimHit: false,
      backgroundInert: false,
    },
    ranch: {
      starterOverlay: false,
      day: null,
      stage: null,
      generation: 0,
      lineageVisible: false,
      hudNodes: 0,
      graduateVisible: false,
    },
    layout: { clientWidth: 0, scrollWidth: 0, horizontalOverflow: false },
    viewport: { width: 0, height: 0 },
  }
}

function emptyResult(
  spec: ViewportSpec,
  scenario: string,
  reason: string,
): RunResult {
  return toResult(
    spec,
    scenario,
    {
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
    },
    [reason],
    null,
  )
}

function panelObservation(state: RanchProbe, target: PanelKey): PanelObservation {
  return {
    target,
    panels: state.panels,
    pickerVisible: state.pickerVisible,
    focusHidden: state.focusHidden,
    overflow: state.layout.horizontalOverflow,
    viewport: state.viewport,
  }
}

function modalObservation(state: RanchProbe): ModalObservation {
  return {
    open: state.modal.open,
    label: state.modal.label,
    ariaModal: state.modal.ariaModal,
    focusInModal: state.modal.focusInModal,
    focusHidden: state.focusHidden,
    focusLabel: state.focusLabel,
    backgroundInert: state.modal.backgroundInert,
    scrimHit: state.modal.scrimHit,
    invokerLabel: null,
    returnFocusLabel: null,
  }
}

async function driveCell(
  binary: string,
  url: string,
  spec: ViewportSpec,
  scenario: string,
  session: string,
): Promise<RunResult> {
  const call = (...args: string[]) => cli(binary, [`-s=${session}`, ...args])
  const probe = (): UiProbe => {
    const out = call("run-code", `--filename=${PROBE_FILE}`, "--json")
    const text = resultText(out)
    try {
      return JSON.parse(text) as UiProbe
    } catch {
      throw new Error(`could not read the page probe:\n${out}`)
    }
  }
  const ranchProbe = (): RanchProbe => {
    const out = call("run-code", `--filename=${RANCH_PROBE_FILE}`, "--json")
    const text = resultText(out)
    try {
      return JSON.parse(text) as RanchProbe
    } catch {
      throw new Error(`could not read the ranch probe:\n${out}`)
    }
  }
  const runAction = (name: ActionName): ActionOutcome => {
    const out = call("run-code", `--filename=${ACTION_FILES[name]}`, "--json")
    const text = resultText(out)
    try {
      return JSON.parse(text) as ActionOutcome
    } catch {
      throw new Error(`could not read the ${name} action:\n${out}`)
    }
  }
  const gather = (): Gathered => ({
    probe: probe(),
    ranch: ranchProbe(),
    console: parseConsoleReport(call("console", "--json")),
    requests: parseRequests(call("requests", "--static", "--json")),
  })

  let opened = false
  let last: Gathered | null = null
  let reason: string | null = null
  const scenarioFound: string[] = []
  let screenshot: string | null = null
  const shoot = (): void => {
    if (!opened) return
    screenshot = resolve(EVIDENCE_DIR, `${artifactName(scenario, spec.name)}.png`)
    try {
      call("screenshot", `--filename=${screenshot}`)
    } catch (error) {
      log(`${scenario}/${spec.name}: screenshot failed: ${messageOf(error)}`)
      screenshot = null
    }
  }

  try {
    if (spec.touch) {
      call("open", url, "--mobile", "--json")
    } else {
      call("open", url, "--json")
    }
    opened = true
    call("resize", String(spec.width), String(spec.height), "--json")

    const stored = resultText(call("localstorage-list", "--json"))
    if (!/No localStorage items found/.test(stored)) {
      throw new Error(`the browser context was not empty:\n${stored}`)
    }

    await waitFor("the ranch to boot", BOOT_TIMEOUT_MS, async () => {
      const state = probe()
      return !state.bootPlate && state.canvas !== null
    })
    await waitFor(
      "the starter picker to open",
      BOOT_TIMEOUT_MS,
      async () => probe().starterOverlay,
    )

    const picker = probe()
    const pickerFound = pickerViolations(picker, spec)
    if (pickerFound.length > 0) throw new Error(pickerFound.join("; "))

    // Enter drafts (and hatches) the focused first species card: no species
    // name, fixed index or save fixture is involved.
    call("press", "Enter")
    await waitFor(
      "the drafted starter to reach the ranch",
      DRAFT_TIMEOUT_MS,
      async () => {
        const state = probe()
        return !state.starterOverlay && state.hudStack && state.canvas !== null
      },
    )

    const openDock = async (): Promise<void> => {
      const initial = probe()
      if (initial.dock.expanded !== "true") {
        // On phone tiers the expanded creature plate hides the whole dock
        // (:has in ranch.css), so its head cannot be tapped until the plate
        // folds. This is a real user gesture, not a state injection.
        if (spec.touch && initial.creature.expanded === "true") {
          call("click", ".creature-plate .collapse-toggle", "--json")
          await waitFor(
            "the creature plate to fold",
            DRAFT_TIMEOUT_MS,
            async () => probe().creature.expanded === "false",
          )
        }
        call("click", ".dock-head", "--json")
        await waitFor(
          "the action dock to open",
          DRAFT_TIMEOUT_MS,
          async () => probe().dock.expanded === "true",
        )
      }
    }

    const care = async (): Promise<void> => {
      await openDock()
      const before = probe().ap.filled
      const acted = resultText(
        call("run-code", `--filename=${ACTION_FILE}`, "--json"),
      )
      const action = JSON.parse(acted) as { index: number; state: string }
      if (action.index < 0) throw new Error("no ready care action was clickable")
      await waitFor(
        "the care action to spend AP",
        DRAFT_TIMEOUT_MS,
        async () => probe().ap.filled === before - 1,
      )
    }

    if (scenario === "starter-ranch" || scenario === "mature-ranch") {
      await care()
    }

    if (scenario === "mature-ranch") {
      for (let day = 0; day < MATURE_DAYS; day += 1) {
        const before = ranchProbe().ranch.day
        const advanced = runAction("advance-day")
        if (!advanced.label) {
          throw new Error(
            "scenario blocker: the visible Advance Day control could not mature the ranch",
          )
        }
        await waitFor(
          "the ranch to advance a day",
          DRAFT_TIMEOUT_MS,
          async () => {
            const current = ranchProbe().ranch.day
            return current !== null && before !== null && current > before
          },
        )
      }
      // Re-run the fresh ranch geometry/care checks on the grown ranch.
      await care()
      scenarioFound.push(...matureViolations(ranchProbe().ranch))
    }

    if (scenario === "ranch-accordion") {
      if (!spec.touch) {
        for (const key of PANEL_KEYS) {
          const openedPanel = runAction(`panel-open-${key}`)
          if (openedPanel.clicked === false) {
            scenarioFound.push(`${key} toggle could not be clicked open`)
            continue
          }
          await waitFor(
            `${key} panel to open`,
            DRAFT_TIMEOUT_MS,
            async () => ranchProbe().panels[key].open,
          )
          scenarioFound.push(
            ...panelStepViolations(panelObservation(ranchProbe(), key), false),
          )
          const closedPanel = runAction(`panel-close-${key}`)
          if (closedPanel.clicked === false) {
            scenarioFound.push(`${key} toggle could not be clicked closed`)
            continue
          }
          await waitFor(
            `${key} panel to close`,
            DRAFT_TIMEOUT_MS,
            async () => !ranchProbe().panels[key].open,
          )
          scenarioFound.push(
            ...panelCloseViolations(panelObservation(ranchProbe(), key), false),
          )
        }
        // A desktop toggle that is focused when the viewport turns into a
        // phone must not become a hidden focus trap.
        call("resize", "393", "852", "--json")
        await waitFor(
          "the responsive close to settle",
          DRAFT_TIMEOUT_MS,
          async () => ranchProbe().viewport.width === 393,
        )
        if (ranchProbe().focusHidden) {
          scenarioFound.push("the desktop toggle hid focus after a phone resize")
        }
        call("resize", String(spec.width), String(spec.height), "--json")
        await waitFor(
          "the desktop viewport to return",
          DRAFT_TIMEOUT_MS,
          async () => ranchProbe().viewport.width === spec.width,
        )
      } else {
        const rows: OrderRow[] = []
        for (const order of openingOrders()) {
          const steps: string[] = []
          for (const key of order) {
            const openedPanel = runAction(`panel-open-${key}`)
            if (openedPanel.clicked === false) {
              steps.push(`${key} toggle could not be clicked open`)
            }
            await waitFor(
              `${key} panel to open`,
              DRAFT_TIMEOUT_MS,
              async () => ranchProbe().panels[key].open,
            )
            steps.push(
              ...panelStepViolations(panelObservation(ranchProbe(), key), true),
            )
            if (key === "dock") {
              const picker = runAction("open-picker")
              if (picker.clicked === false) {
                steps.push("the training picker could not be opened")
              }
              await waitFor(
                "the training picker to open",
                DRAFT_TIMEOUT_MS,
                async () => ranchProbe().pickerVisible,
              )
            }
          }
          const openState = ranchProbe()
          const openKeys = PANEL_KEYS.filter((key) => openState.panels[key].open)
          const finalOpen = openKeys.length === 1 ? openKeys[0] ?? null : null
          const lastKey = order[order.length - 1] ?? "dock"
          const closedPanel = runAction(`panel-close-${lastKey}`)
          if (closedPanel.clicked === false) {
            steps.push(`${lastKey} toggle could not be clicked closed`)
          }
          await waitFor(
            `${lastKey} panel to close`,
            DRAFT_TIMEOUT_MS,
            async () => !ranchProbe().panels[lastKey].open,
          )
          steps.push(
            ...panelCloseViolations(
              panelObservation(ranchProbe(), lastKey),
              true,
            ),
          )
          rows.push({
            order,
            finalOpen,
            steps,
            pickerVisible: openState.pickerVisible,
            overflow: openState.layout.horizontalOverflow,
          })
        }
        scenarioFound.push(...orderMatrixViolations(rows))
      }
    }

    if (scenario === "modal-focus") {
      const modalFlow = async (): Promise<string> => {
        const opened = runAction("open-stable")
        if (!opened.label) {
          throw new Error(
            "scenario blocker: the Stable chip could not open a real ranch modal",
          )
        }
        await waitFor(
          "the ranch modal to open",
          DRAFT_TIMEOUT_MS,
          async () => ranchProbe().modal.open,
        )
        scenarioFound.push(...modalOpenViolations(modalObservation(ranchProbe())))
        call("press", "Tab")
        if (!ranchProbe().modal.focusInModal) {
          scenarioFound.push("Tab escaped the modal focus trap")
        }
        return opened.label
      }

      const firstInvoker = await modalFlow()
      call("press", "Escape")
      await waitFor(
        "the modal to close on Escape",
        DRAFT_TIMEOUT_MS,
        async () => !ranchProbe().modal.open,
      )
      const escaped = ranchProbe()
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
      runAction("click-scrim")
      await waitFor(
        "the modal to close on the scrim",
        DRAFT_TIMEOUT_MS,
        async () => !ranchProbe().modal.open,
      )
      const scrimmed = ranchProbe()
      scenarioFound.push(
        ...modalCloseViolations(
          {
            ...modalObservation(scrimmed),
            returnFocusLabel: scrimmed.focusLabel,
          },
          secondInvoker,
        ),
      )
    }

    last = gather()
    shoot()
    const found = [
      ...violations(last),
      ...layoutViolations(last.probe, spec),
      ...scenarioFound,
    ]
    if (scenario === "starter-ranch" || scenario === "mature-ranch") {
      found.push(...careViolations(last.probe, spec))
    }
    if (found.length > 0) reason = found.join("; ")
  } catch (error) {
    reason = messageOf(error)
    shoot()
    if (last === null) {
      try {
        last = gather()
        const found = [
          ...violations(last),
          ...layoutViolations(last.probe, spec),
          ...scenarioFound,
        ]
        if (found.length > 0) reason = `${reason} — ${found.join("; ")}`
      } catch (caught) {
        log(`${scenario}/${spec.name}: could not gather evidence: ${messageOf(caught)}`)
      }
    }
  } finally {
    if (opened) {
      try {
        call("close", "--json")
      } catch (error) {
        log(`${scenario}/${spec.name}: could not close session: ${messageOf(error)}`)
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
  return toResult(
    spec,
    scenario,
    gathered,
    reason === null ? [] : [reason],
    screenshot,
  )
}

export async function main(): Promise<number> {
  mkdirSync(EVIDENCE_DIR, { recursive: true })
  writeFileSync(ACTION_FILE, ACTION_SOURCE)
  for (const name of Object.keys(ACTION_FILES) as ActionName[]) {
    writeFileSync(ACTION_FILES[name], actionSource(name))
  }

  const server = await startBuildServer()
  const url = server.url.replace(/\/$/, "")
  const results: RunResult[] = []
  let binary: string | null = null
  let setupError: string | null = null
  try {
    const page = await fetch(`${url}/`)
    if (!page.ok) {
      throw new Error(`the production build has no index.html (${page.status})`)
    }
    const html = await page.text()
    if (!/<script[^>]+type="module"/.test(html)) {
      throw new Error("the production index.html has no module script")
    }
    binary = resolveCli()
  } catch (error) {
    setupError = messageOf(error)
  }

  try {
    if (setupError === null && binary !== null) {
      for (const scenario of SCENARIO_ORDER) {
        for (const spec of VIEWPORTS) {
          const session = `ui-${scenario}-${spec.name}-${Date.now().toString(36)}`
          results.push(await driveCell(binary, url, spec, scenario, session))
        }
      }
    } else {
      for (const scenario of SCENARIO_ORDER) {
        for (const spec of VIEWPORTS) {
          results.push(
            emptyResult(spec, scenario, setupError ?? "the CLI did not resolve"),
          )
        }
      }
    }
  } finally {
    await server.stop()
  }

  const report = buildReport(results)
  writeFileSync(REPORT_FILE, `${JSON.stringify(report, null, 2)}\n`)
  log(`target ${url}`)
  log(
    `RESULT ${report.status} ${report.summary.passed}/${report.summary.total}`,
  )
  for (const failure of report.failures) {
    log(
      `${failure.scenario}/${failure.viewport}: ${failure.violations.join("; ")}`,
    )
  }
  console.log(
    JSON.stringify({
      ui: report.status,
      summary: report.summary,
      failures: report.failures.map((item) => ({
        scenario: item.scenario,
        viewport: item.viewport,
        violations: item.violations,
      })),
      report: REPORT_FILE,
    }),
  )
  return exitCode(report)
}

if (import.meta.main) process.exit(await main())
