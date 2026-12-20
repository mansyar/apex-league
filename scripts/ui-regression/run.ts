/**
 * Local UI-regression run over the production client build.
 *
 * `bun run test:ui` builds the client, then this command serves `dist/` from an
 * in-process loopback server and drives five scenarios (fresh ranch, mature
 * ranch, accordion, modal focus and the spar arena) in three viewports through
 * the local `playwright` library. Every cell gets its own browser context and
 * isolated storage, writes its screenshot plus mid-flow stills, and contributes
 * one entry to the JSON report under `.conductor/evidence/`, so no run can
 * inherit a previous one's state. `mature-ranch` seeds a fresh copy of the
 * committed v26 fixture before boot; the other scenarios start on empty storage.
 *
 * `--tier smoke|pr|mature|all` narrows that matrix to a named cell set, and
 * `UI_SCENARIO`/`UI_VIEWPORT` accept comma-separated lists that intersect it.
 * `UI_CONCURRENCY` bounds how many cells run in parallel.
 *
 * Exit 0: every cell passed. Exit 1: any cell, an unknown selection value, an
 * empty filter entry, an unknown tier, or the build setup failed.
 */

import { mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { A11Y_SCHEMA, type A11yCell, a11yProbeViolations } from "./a11y-report"
import {
  type BrowserHandle,
  type BrowserLauncher,
  launchChromium,
} from "./browser"
import { loadMatureFixture, parseMatureFixture } from "./fixture"
import { buildReport, exitCode, type RunResult, SCENARIO_ORDER } from "./report"
import { driveCell } from "./run-cell-drive"
import { emptyResult } from "./run-cell-support"
import {
  A11Y_FILE_NAME,
  type CellRun,
  DEFAULT_CELL_CONCURRENCY,
  EVIDENCE_DIR,
  log,
  messageOf,
  REPORT_FILE_NAME,
  VIEWPORTS,
  type ViewportSpec,
} from "./run-matrix"
import {
  applyForcedFailure,
  parseConcurrency,
  parseForceFail,
  parseTierArgv,
  resolveSelection,
  type Selection,
} from "./run-selection"
import { type BuildServer, startBuildServer } from "./server"

export type { ActionOutcome } from "./actions"
export type { CareControl, UiProbe } from "./probe"
export type { RanchProbe } from "./ranch-probe"
export {
  type A11yProbe,
  DEFAULT_CELL_CONCURRENCY,
  MAX_CELL_CONCURRENCY,
  VIEWPORTS,
} from "./run-matrix"
export {
  applyForcedFailure,
  FORCED_VIOLATION,
  type ForceFailTarget,
  parseConcurrency,
  parseForceFail,
  parseTierArgv,
  resolveSelection,
  type SelectedCell,
  type Selection,
  TIERS,
  type TierName,
} from "./run-selection"
export {
  careViolations,
  focusSwapViolations,
  foldViolations,
  layoutViolations,
  pickerViolations,
  swapViolations,
  tierRoundTripViolations,
} from "./run-violations"
export type { CellRun, ViewportSpec }
export { driveCell }

/** Injectable seams so harness logic can be tested without a real browser. */
export interface HarnessDeps {
  readonly launch?: BrowserLauncher
  readonly startServer?: () => BuildServer | Promise<BuildServer>
  readonly evidenceDir?: string
  readonly driveCell?: (
    browser: BrowserHandle,
    url: string,
    spec: ViewportSpec,
    scenario: string,
    evidenceDir: string,
  ) => Promise<CellRun>
  /** Reads and validates the mature-ranch fixture before browser launch. */
  readonly readFixture?: () => string
  readonly log?: (message: string) => void
  /** Terminal JSON line; injectable so tests stay quiet and can assert it. */
  readonly print?: (line: string) => void
}

export async function main(
  argv: readonly string[] = process.argv.slice(2),
  env: Record<string, string | undefined> = process.env,
  deps: HarnessDeps = {},
): Promise<number> {
  const evidenceDir = deps.evidenceDir ?? EVIDENCE_DIR
  const emit = deps.log ?? log
  mkdirSync(evidenceDir, { recursive: true })

  let server: BuildServer | null = null
  let setupError: string | null = null
  try {
    server = await (deps.startServer ? deps.startServer() : startBuildServer())
  } catch (error) {
    setupError = messageOf(error)
  }
  const url = (server?.url ?? "").replace(/\/$/, "")
  let concurrency = DEFAULT_CELL_CONCURRENCY
  if (server !== null) {
    try {
      const page = await fetch(`${url}/`)
      if (!page.ok) {
        throw new Error(
          `the production build has no index.html (${page.status})`,
        )
      }
      const html = await page.text()
      if (!/<script[^>]+type="module"/.test(html)) {
        throw new Error("the production index.html has no module script")
      }
      concurrency = parseConcurrency(env.UI_CONCURRENCY)
    } catch (error) {
      setupError = messageOf(error)
    }
  }

  const forceFailTarget = parseForceFail(env.UI_FORCE_FAIL)
  let selection: Selection | null = null
  let selectionError: string | null = null
  try {
    selection = resolveSelection(
      env.UI_SCENARIO,
      env.UI_VIEWPORT,
      forceFailTarget,
      parseTierArgv(argv),
    )
  } catch (error) {
    selectionError = messageOf(error)
  }

  let fixturePayload: string | null = null
  if (setupError === null && selection !== null) {
    const needsMatureFixture = selection.cells.some(
      (cell) =>
        cell.scenario === "mature-ranch" || cell.scenario === "ranch-accordion",
    )
    if (needsMatureFixture) {
      try {
        const raw = (deps.readFixture ?? loadMatureFixture)()
        parseMatureFixture(raw)
        fixturePayload = raw
      } catch (error) {
        setupError = messageOf(error)
      }
    }
  }

  let browser: BrowserHandle | null = null
  if (setupError === null && selection !== null) {
    try {
      browser = await (deps.launch ?? launchChromium)()
    } catch (error) {
      setupError = messageOf(error)
    }
  }

  const a11yOrdered: (A11yCell | undefined)[] = []
  const skippedRules = new Set<string>()
  const results: RunResult[] = []
  try {
    if (
      setupError === null &&
      browser !== null &&
      selection !== null &&
      server !== null
    ) {
      const activeBrowser = browser
      const activeUrl = url
      const forceFail = forceFailTarget
      if (forceFail) {
        emit(`forcing failure for ${forceFail.scenario}/${forceFail.viewport}`)
      }
      const cells = selection.cells
      const ordered: RunResult[] = new Array(cells.length)
      let next = 0
      const worker = async (): Promise<void> => {
        for (;;) {
          const index = next
          next += 1
          if (index >= cells.length) return
          const cell = cells[index]
          if (!cell) return
          const { scenario, viewport: spec } = cell
          const cellStarted = Date.now()
          let cellRun: CellRun
          try {
            cellRun = deps.driveCell
              ? await deps.driveCell(
                  activeBrowser,
                  activeUrl,
                  spec,
                  scenario,
                  evidenceDir,
                )
              : await driveCell(
                  activeBrowser,
                  activeUrl,
                  spec,
                  scenario,
                  evidenceDir,
                  emit,
                  scenario === "mature-ranch" || scenario === "ranch-accordion"
                    ? fixturePayload
                    : null,
                )
          } catch (error) {
            cellRun = {
              result: emptyResult(spec, scenario, messageOf(error)),
              a11y: { pairs: [], skippedRules: [], error: null },
            }
          }
          const a11yFound = a11yProbeViolations(cellRun.a11y)
          const withA11y =
            a11yFound.length === 0
              ? cellRun.result
              : {
                  ...cellRun.result,
                  pass: false,
                  violations: [...cellRun.result.violations, ...a11yFound],
                }
          const result = applyForcedFailure(withA11y, forceFail)
          ordered[index] = result
          a11yOrdered[index] = {
            scenario,
            viewport: spec.name,
            pairs: cellRun.a11y.pairs,
          }
          for (const rule of cellRun.a11y.skippedRules) skippedRules.add(rule)
          emit(
            `${scenario}/${spec.name}: ${result.pass ? "pass" : "fail"} ` +
              `${((Date.now() - cellStarted) / 1000).toFixed(1)}s`,
          )
        }
      }
      await Promise.all(Array.from({ length: concurrency }, () => worker()))
      results.push(...ordered)
    } else {
      const reason =
        setupError ?? selectionError ?? "the browser did not launch"
      for (const scenario of SCENARIO_ORDER) {
        for (const spec of VIEWPORTS) {
          results.push(emptyResult(spec, scenario, reason))
        }
      }
    }
  } finally {
    if (browser !== null) {
      try {
        await browser.close()
      } catch (error) {
        emit(`could not close the browser: ${messageOf(error)}`)
      }
    }
    if (server !== null) {
      try {
        await server.stop()
      } catch (error) {
        emit(`could not stop the static server: ${messageOf(error)}`)
      }
    }
  }

  const reportFile = resolve(evidenceDir, REPORT_FILE_NAME)
  const a11yFile = resolve(evidenceDir, A11Y_FILE_NAME)
  const report = buildReport(results)
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`)
  const a11y = {
    schema: A11Y_SCHEMA,
    results: a11yOrdered.filter(
      (entry): entry is A11yCell => entry !== undefined,
    ),
    skippedRules: [...skippedRules].sort(),
  }
  writeFileSync(a11yFile, `${JSON.stringify(a11y, null, 2)}\n`)
  emit(
    `a11y ${a11y.results.length} cells, ` +
      `${a11y.results.reduce((total, entry) => total + entry.pairs.length, 0)} pairs`,
  )
  emit(`target ${url}`)
  emit(
    `RESULT ${report.status} ${report.summary.passed}/${report.summary.total}`,
  )
  for (const failure of report.failures) {
    emit(
      `${failure.scenario}/${failure.viewport}: ${failure.violations.join("; ")}`,
    )
  }
  const terminal = JSON.stringify({
    ui: report.status,
    summary: report.summary,
    failures: report.failures.map((item) => ({
      scenario: item.scenario,
      viewport: item.viewport,
      violations: item.violations,
    })),
    report: reportFile,
  })
  if (deps.print) deps.print(terminal)
  else console.log(terminal)
  return exitCode(report)
}

if (import.meta.main) process.exit(await main())
