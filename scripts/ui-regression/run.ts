/**
 * Local UI-regression run over the production client build.
 *
 * `bun run test:ui` builds the client, then this command serves `dist/` on an
 * ephemeral port and drives the fresh starter-to-ranch scenario in three
 * viewports. Every cell gets its own browser session, its own empty storage,
 * its own probe log and its own screenshot; the structured report is written
 * under `.conductor/evidence/` so no run can inherit a previous one's state.
 *
 * Exit 0: every cell passed. Exit 1: any cell or the build setup failed.
 */

import { mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { cli, resolveCli } from "../browser/cli"
import { startStaticServer } from "../smoke/serve"
import {
  parseConsoleReport,
  parseRequests,
  resultText,
  statusOk,
  violations,
  type ConsoleReport,
  type Probe,
  type RequestLine,
} from "../smoke/smoke"
import {
  artifactName,
  buildReport,
  exitCode,
  type RunResult,
} from "./report"

const BOOT_TIMEOUT_MS = 60_000
const DRAFT_TIMEOUT_MS = 30_000
const POLL_INTERVAL_MS = 250

const BUILD_ROOT = resolve(import.meta.dir, "../../apps/client/dist")
const EVIDENCE_DIR = resolve(
  import.meta.dir,
  "../../.conductor/evidence/20261130-responsive-ui-regression",
)
const PROBE_FILE = resolve(import.meta.dir, "probe.js")
const ACTION_FILE = resolve(EVIDENCE_DIR, "care-action.js")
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

interface Gathered {
  readonly probe: UiProbe
  readonly console: ConsoleReport
  readonly requests: RequestLine[]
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
  gathered: Gathered,
  found: string[],
  screenshot: string | null,
): RunResult {
  return {
    scenario: "starter-ranch",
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

function emptyResult(spec: ViewportSpec, reason: string): RunResult {
  return toResult(
    spec,
    {
      probe: {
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
      },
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

async function driveCell(
  binary: string,
  url: string,
  spec: ViewportSpec,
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
  const gather = (): Gathered => ({
    probe: probe(),
    console: parseConsoleReport(call("console", "--json")),
    requests: parseRequests(call("requests", "--static", "--json")),
  })

  let opened = false
  let last: Gathered | null = null
  let reason: string | null = null
  let screenshot: string | null = null
  const shoot = (): void => {
    if (!opened) return
    screenshot = resolve(
      EVIDENCE_DIR,
      `${artifactName("starter-ranch", spec.name)}.png`,
    )
    try {
      call("screenshot", `--filename=${screenshot}`)
    } catch (error) {
      log(`${spec.name}: screenshot failed: ${messageOf(error)}`)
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
    await waitFor("the starter picker to open", BOOT_TIMEOUT_MS, async () =>
      probe().starterOverlay,
    )

    const picker = probe()
    const pickerFound = pickerViolations(picker, spec)
    if (pickerFound.length > 0) throw new Error(pickerFound.join("; "))

    // Enter drafts the focused first card: no species name or fixed index.
    call("press", "Enter")
    await waitFor(
      "the drafted starter to reach the ranch",
      DRAFT_TIMEOUT_MS,
      async () => {
        const state = probe()
        return !state.starterOverlay && state.hudStack && state.canvas !== null
      },
    )

    if (probe().dock.expanded !== "true") {
      // On phone tiers the expanded creature plate hides the whole dock
      // (:has in ranch.css), so its head cannot be tapped until the plate
      // folds. This is a real user gesture, not a state injection.
      if (spec.touch && probe().creature.expanded === "true") {
        call("click", ".creature-plate .collapse-toggle", "--json")
        await waitFor(
          "the creature plate to fold",
          DRAFT_TIMEOUT_MS,
          async () => probe().creature.expanded === "false",
        )
      }
      call("click", ".dock-head", "--json")
      await waitFor("the action dock to open", DRAFT_TIMEOUT_MS, async () =>
        probe().dock.expanded === "true",
      )
    }

    const before = probe().ap.filled
    const acted = resultText(
      call("run-code", `--filename=${ACTION_FILE}`, "--json"),
    )
    const action = JSON.parse(acted) as { index: number; state: string }
    if (action.index < 0) throw new Error("no ready care action was clickable")
    await waitFor("the care action to spend AP", DRAFT_TIMEOUT_MS, async () =>
      probe().ap.filled === before - 1,
    )

    last = gather()
    shoot()
    const found = [
      ...violations(last),
      ...layoutViolations(last.probe, spec),
      ...careViolations(last.probe, spec),
    ]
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
        ]
        if (found.length > 0) reason = `${reason} — ${found.join("; ")}`
      } catch (caught) {
        log(`${spec.name}: could not gather evidence: ${messageOf(caught)}`)
      }
    }
  } finally {
    if (opened) {
      try {
        call("close", "--json")
      } catch (error) {
        log(`${spec.name}: could not close session: ${messageOf(error)}`)
      }
    }
  }

  const gathered: Gathered =
    last ?? {
      probe: {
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
      },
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
  return toResult(spec, gathered, reason === null ? [] : [reason], screenshot)
}

export async function main(): Promise<number> {
  mkdirSync(EVIDENCE_DIR, { recursive: true })
  writeFileSync(ACTION_FILE, ACTION_SOURCE)

  const server = startStaticServer(BUILD_ROOT, 0)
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
      for (const spec of VIEWPORTS) {
        const session = `ui-${spec.name}-${Date.now().toString(36)}`
        results.push(await driveCell(binary, url, spec, session))
      }
    } else {
      for (const spec of VIEWPORTS) {
        results.push(emptyResult(spec, setupError ?? "the CLI did not resolve"))
      }
    }
  } finally {
    server.stop()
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
        viewport: item.viewport,
        violations: item.violations,
      })),
      report: REPORT_FILE,
    }),
  )
  return exitCode(report)
}

if (import.meta.main) process.exit(await main())
