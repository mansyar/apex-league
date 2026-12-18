/// <reference lib="dom" />
/**
 * Browser evidence for the cloud error state and its Retry action (FR-4,
 * FR-5, FR-7, NFR-4, NFR-5).
 *
 * Builds the production client against a local fake cloud API, seeds the
 * mature-ranch fixture plus cloud credentials, lets the boot pull fail as a
 * `rejected` failure (the API's catch-all for 413/409/500), and drives the
 * real Trainer cloud dialog in desktop and phone viewports:
 *
 * - the calm error sentence is visible, with no exclamation or secret text;
 * - Retry is visible only in the error state, has an accessible name and a
 *   44px touch target, and announces through the shared polite region;
 * - keyboard focus reaches Retry and Enter activates it;
 * - a repeated failure stays in the error state and leaves the local save
 *   byte-identical;
 * - a successful retry clears the error, hides Retry and keeps the save
 *   byte-identical;
 * - the page logs no console errors or app warnings, and the rendered error
 *   dialog passes the WCAG AA contrast probe.
 *
 * Evidence is written under `.conductor/evidence/20261218-cloud-save-recovery/`.
 * Exit 0 only when every cell passes; exit 1 on any violation.
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { build as viteBuild } from "../../apps/client/node_modules/vite/dist/node/index.js"
import { isEnvironmentNoise, statusOk } from "../smoke/smoke"
import { a11yProbePage } from "./a11y-probe"
import { a11yViolations } from "./a11y-report"
import { captureTransport, launchChromium, type PageLike } from "./browser"
import {
  loadMatureFixture,
  MATURE_FIXTURE_SAVED_AT,
  seedStorageState,
} from "./fixture"
import { startBuildServer } from "./server"

const EVIDENCE_DIR = resolve(
  import.meta.dir,
  "../../.conductor/evidence/20261218-cloud-save-recovery",
)
const CLIENT_DIR = resolve(import.meta.dir, "../../apps/client")
const DIST_DIR = resolve(EVIDENCE_DIR, "cloud-error-dist")
const REPORT_PATH = resolve(EVIDENCE_DIR, "cloud-error-report.json")
const SAVE_KEY = "apex.save"
const TRAINER_KEY = "apex.trainer"
const PASS_CONFIG = {
  id: "trn_evidence",
  name: "Evidence",
  passphrase: "kestrel-evidence-42",
}
const API_PATH = `/trainers/${PASS_CONFIG.id}/save`
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
  "access-control-allow-headers": "content-type,x-trainer-passphrase",
  "access-control-max-age": "600",
}

interface ViewportCase {
  readonly name: string
  readonly width: number
  readonly height: number
  readonly hasTouch: boolean
  readonly isMobile: boolean
}

const VIEWPORTS: readonly ViewportCase[] = [
  {
    name: "desktop",
    width: 1440,
    height: 900,
    hasTouch: false,
    isMobile: false,
  },
  {
    name: "phone-portrait",
    width: 393,
    height: 852,
    hasTouch: true,
    isMobile: true,
  },
]

interface CellReport {
  readonly viewport: string
  readonly size: string
  readonly touch: boolean
  readonly errorScreenshot: string
  readonly syncedScreenshot: string
  readonly assertions: number
  readonly a11yPairs: number
  readonly console: {
    readonly total: number
    readonly errors: number
    readonly warnings: number
    readonly appWarnings: number
    readonly noiseWarnings: number
  }
  readonly requests: readonly { url: string; status: string }[]
  readonly pulls: number
  readonly violations: readonly string[]
}

interface AssertionLog {
  count: number
  readonly violations: string[]
  check(condition: boolean, message: string): void
}

function assertionLog(): AssertionLog {
  const violations: string[] = []
  let count = 0
  return {
    get count() {
      return count
    },
    get violations() {
      return violations
    },
    check(condition: boolean, message: string): void {
      count += 1
      if (!condition) violations.push(message)
    },
  }
}

function sentenceCount(text: string): number {
  return text
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter((part) => part.length > 0).length
}

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { ...CORS, "content-type": "application/json" },
  })
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}

async function waitFor(
  label: string,
  timeoutMs: number,
  attempt: () => Promise<boolean>,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    if (await attempt()) return true
    if (Date.now() > deadline) {
      void label
      return false
    }
    await sleep(50)
  }
}

async function revealCloudChip(page: PageLike): Promise<boolean> {
  const chip = page.locator(".cloud-chip")
  if (await chip.isVisible()) return true
  const more = page.locator(".overflow-toggle")
  if ((await more.count()) > 0 && (await more.isVisible())) {
    if ((await more.getAttribute("aria-expanded")) !== "true") {
      await more.click()
    }
  }
  return await waitFor("cloud chip visible", 5_000, () => chip.isVisible())
}

function seedState(url: string, fixtureRaw: string) {
  const seeded = seedStorageState(url, fixtureRaw)
  const origin = seeded.origins[0]
  if (!origin) throw new Error("fixture storage seed had no origin")
  origin.localStorage.push({
    name: TRAINER_KEY,
    value: JSON.stringify(PASS_CONFIG),
  })
  return seeded
}

async function buildCloudClient(apiOrigin: string): Promise<void> {
  const previous = process.env.VITE_API_ORIGIN
  process.env.VITE_API_ORIGIN = apiOrigin
  try {
    await viteBuild({
      root: CLIENT_DIR,
      configFile: resolve(CLIENT_DIR, "vite.config.ts"),
      logLevel: "silent",
      build: { outDir: DIST_DIR, emptyOutDir: true },
    })
  } finally {
    if (previous === undefined) delete process.env.VITE_API_ORIGIN
    else process.env.VITE_API_ORIGIN = previous
  }
}

if (import.meta.main) {
  await main()
}

async function main(): Promise<void> {
  mkdirSync(EVIDENCE_DIR, { recursive: true })
  const fixtureRaw = loadMatureFixture()

  let pullMode: "fail" | "hold" | "ok" = "fail"
  let pullCount = 0
  const heldPullReleases: Array<() => void> = []
  const apiServer = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS })
      }
      const url = new URL(request.url)
      if (request.method === "GET" && url.pathname === API_PATH) {
        pullCount += 1
        if (pullMode === "hold") {
          await new Promise<void>((resolve) => {
            heldPullReleases.push(resolve)
          })
        }
        // A 200 whose body is not JSON takes the api's `rejected` failure
        // path without Chromium logging a failed-resource console error.
        if (pullMode !== "ok") {
          return new Response("upstream unavailable", {
            status: 200,
            headers: { ...CORS, "content-type": "text/plain" },
          })
        }
        return jsonResponse({
          payload: fixtureRaw,
          savedAt: MATURE_FIXTURE_SAVED_AT,
        })
      }
      return jsonResponse({})
    },
  })
  const apiOrigin = `http://127.0.0.1:${apiServer.port}`
  const cells: CellReport[] = []
  let setupError: string | null = null
  let staticServer: ReturnType<typeof startBuildServer> | null = null
  let browser: Awaited<ReturnType<typeof launchChromium>> | null = null

  try {
    await buildCloudClient(apiOrigin)
    staticServer = startBuildServer(DIST_DIR)
    browser = await launchChromium()

    for (const viewport of VIEWPORTS) {
      pullMode = "fail"
      pullCount = 0
      heldPullReleases.length = 0
      const log = assertionLog()
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        hasTouch: viewport.hasTouch,
        isMobile: viewport.isMobile,
        storageState: seedState(staticServer.url, fixtureRaw),
      })
      const page = await context.newPage()
      const transport = captureTransport(page)
      const errorShot = resolve(
        EVIDENCE_DIR,
        `cloud-error__${viewport.name}.png`,
      )
      const syncedShot = resolve(
        EVIDENCE_DIR,
        `cloud-synced__${viewport.name}.png`,
      )
      let a11yPairs = 0
      try {
        await page.goto(staticServer.url)
        await page.waitForSelector(".cloud-chip", {
          state: "attached",
          timeout: 30_000,
        })
        const enteredError = await waitFor(
          "boot pull error",
          30_000,
          async () => {
            const sync = await page
              .locator(".cloud-chip")
              .getAttribute("data-sync")
            return sync === "error"
          },
        )
        log.check(enteredError, "the cloud chip never reached the error state")
        log.check(
          await revealCloudChip(page),
          "the cloud chip could not be opened from the HUD",
        )

        const saveBefore = await page.evaluate(
          (key) => localStorage.getItem(key),
          SAVE_KEY,
        )
        log.check(
          saveBefore === fixtureRaw,
          "the seeded local save changed before any retry",
        )

        log.check(
          !(await page.locator(".cloud-box").isVisible()),
          "the cloud panel should start hidden",
        )
        await page.locator(".cloud-chip").click()
        await page.waitForSelector(".cloud-box", {
          state: "visible",
          timeout: 5_000,
        })

        const statusText = await page.locator(".cloud-status").innerText()
        log.check(
          statusText.includes("safe on this device") &&
            statusText.includes("try again"),
          `unexpected error copy: ${JSON.stringify(statusText)}`,
        )
        log.check(
          !statusText.includes("!") && sentenceCount(statusText) <= 2,
          `error copy must be calm and at most two sentences: ${JSON.stringify(statusText)}`,
        )

        const panelText = await page.locator(".cloud-box").innerText()
        log.check(
          !panelText.includes(PASS_CONFIG.passphrase),
          "the passphrase appeared in the cloud dialog copy",
        )
        log.check(
          !panelText.includes(fixtureRaw),
          "the raw save appeared in the cloud dialog copy",
        )

        const retry = page.locator(".cloud-retry")
        log.check(await retry.isVisible(), "Retry is hidden in the error state")
        log.check(
          (await retry.getAttribute("aria-label")) === "Retry cloud sync",
          "Retry lacks its accessible name",
        )
        log.check(
          (await retry.textContent())?.trim() === "Retry",
          "Retry lacks its visible label",
        )
        const box = await retry.boundingBox()
        log.check(
          box !== null && box.width >= 44 && box.height >= 44,
          `Retry touch target is ${box ? `${box.width}x${box.height}` : "missing"}`,
        )

        const announcer = page.locator(".ui-announcer")
        log.check(
          (await announcer.getAttribute("aria-live")) === "polite" &&
            (await announcer.getAttribute("aria-atomic")) === "true",
          "the shared announcer lacks its polite/atomic attributes",
        )
        const announced = await announcer.innerText()
        log.check(
          announced.includes("safe on this device"),
          `the error copy was not announced: ${JSON.stringify(announced)}`,
        )

        const a11y = await a11yProbePage(page)
        a11yPairs = a11y.pairs.length
        const contrastIssues = a11yViolations(a11y.pairs)
        log.check(
          contrastIssues.length === 0,
          `contrast violations: ${contrastIssues.join("; ")}`,
        )

        await page.screenshot({ path: errorShot })

        let focusedRetry = false
        for (let step = 0; step < 12; step += 1) {
          await page.keyboard.press("Tab")
          const focused = await page.evaluate(
            () =>
              document.activeElement?.classList.contains("cloud-retry") ??
              false,
          )
          if (focused) {
            focusedRetry = true
            break
          }
        }
        log.check(focusedRetry, "Tab never reached the Retry control")

        const pullsBeforeKeyboard = pullCount
        pullMode = "hold"
        await page.keyboard.press("Enter")
        const keyboardPullStarted = await waitFor(
          "keyboard retry pull",
          10_000,
          async () => pullCount >= pullsBeforeKeyboard + 1,
        )
        log.check(keyboardPullStarted, "Enter on Retry did not trigger a pull")
        log.check(
          await retry.isVisible(),
          "Retry disappeared while a retry was in flight",
        )
        log.check(
          (await retry.getAttribute("aria-disabled")) === "true",
          "Retry was not aria-disabled while a retry was in flight",
        )
        const focusDuringRetry = await page.evaluate(() => {
          const dialog = document.querySelector(".cloud-box")
          return (
            dialog !== null &&
            document.activeElement !== null &&
            dialog.contains(document.activeElement)
          )
        })
        log.check(
          focusDuringRetry,
          "keyboard focus left the cloud dialog while a retry was in flight",
        )
        const releasePull = heldPullReleases.shift()
        releasePull?.()
        await page.waitForFunction(
          () => {
            const retryEl = document.querySelector(".cloud-retry")
            if (retryEl === null) return false
            if (retryEl.classList.contains("is-hidden")) return false
            if (retryEl.getAttribute("aria-disabled") !== null) return false
            return (
              document
                .querySelector(".cloud-chip")
                ?.getAttribute("data-sync") === "error"
            )
          },
          undefined,
          { timeout: 10_000 },
        )

        const stillError = await page.locator(".cloud-status").innerText()
        log.check(
          stillError.includes("safe on this device"),
          "a repeated failure left the error state early",
        )
        log.check(
          await retry.isVisible(),
          "Retry disappeared after a repeated failure",
        )
        const focusAfterFailure = await page.evaluate(() => {
          const dialog = document.querySelector(".cloud-box")
          return (
            dialog !== null &&
            document.activeElement !== null &&
            dialog.contains(document.activeElement)
          )
        })
        log.check(
          focusAfterFailure,
          "keyboard focus left the cloud dialog after a failed retry",
        )
        const saveAfterFailure = await page.evaluate(
          (key) => localStorage.getItem(key),
          SAVE_KEY,
        )
        log.check(
          saveAfterFailure === fixtureRaw,
          "the local save changed after a failed retry",
        )

        await page.keyboard.press("Escape")
        const dismissedByEscape = await waitFor(
          "Escape closes the cloud dialog",
          5_000,
          async () => !(await page.locator(".cloud-box").isVisible()),
        )
        log.check(
          dismissedByEscape,
          "Escape did not close the cloud dialog after keyboard Retry",
        )
        await page.locator(".cloud-chip").click()
        await page.waitForSelector(".cloud-box", {
          state: "visible",
          timeout: 5_000,
        })

        pullMode = "ok"
        const pullsBeforeSuccess = pullCount
        await page.locator(".cloud-retry").click()
        const successPulled = await waitFor(
          "successful retry pull",
          10_000,
          async () => pullCount >= pullsBeforeSuccess + 1,
        )
        log.check(successPulled, "the successful retry did not pull")
        await page.waitForSelector(".cloud-retry", {
          state: "hidden",
          timeout: 10_000,
        })
        await page.waitForFunction(
          () =>
            document.querySelector(".cloud-chip")?.getAttribute("data-sync") ===
            "synced",
          undefined,
          { timeout: 10_000 },
        )
        const syncedText = await page.locator(".cloud-status").innerText()
        log.check(
          syncedText.includes("up to date"),
          `unexpected synced copy: ${JSON.stringify(syncedText)}`,
        )
        log.check(
          !(await page.locator(".cloud-retry").isVisible()),
          "Retry is visible outside the error state",
        )
        const saveAfterRecovery = await page.evaluate(
          (key) => localStorage.getItem(key),
          SAVE_KEY,
        )
        log.check(
          saveAfterRecovery === fixtureRaw,
          "the local save changed after a successful retry",
        )
        await page.screenshot({ path: syncedShot })
      } finally {
        await context.close()
      }

      const consoleReport = transport.consoleReport()
      const requests = transport.requests()
      log.check(
        consoleReport.errors === 0,
        `console errors: ${consoleReport.lines.join(" | ")}`,
      )
      log.check(
        consoleReport.appWarnings === 0,
        `console app warnings: ${consoleReport.lines.join(" | ")}`,
      )
      log.check(
        consoleReport.noiseWarnings === 0 ||
          consoleReport.lines.every(
            (line) => !line.startsWith("[WARNING]") || isEnvironmentNoise(line),
          ),
        "unexpected console warning source",
      )
      const failedRequests = requests.filter(
        (line) => !statusOk(line.status) && line.error !== "net::ERR_ABORTED",
      )
      log.check(
        failedRequests.length === 0,
        `failed requests: ${failedRequests.map((line) => `${line.status} ${line.url}`).join("; ")}`,
      )

      cells.push({
        viewport: viewport.name,
        size: `${viewport.width}x${viewport.height}`,
        touch: viewport.hasTouch,
        errorScreenshot: errorShot,
        syncedScreenshot: syncedShot,
        assertions: log.count,
        a11yPairs,
        console: {
          total: consoleReport.total,
          errors: consoleReport.errors,
          warnings: consoleReport.warnings,
          appWarnings: consoleReport.appWarnings,
          noiseWarnings: consoleReport.noiseWarnings,
        },
        requests,
        pulls: pullCount,
        violations: log.violations,
      })
    }
  } catch (error) {
    setupError = error instanceof Error ? error.message : String(error)
  } finally {
    if (browser) await browser.close()
    if (staticServer) await staticServer.stop()
    await apiServer.stop(true)
  }

  const violations = cells.flatMap((cell) =>
    cell.violations.map((violation) => `${cell.viewport}: ${violation}`),
  )
  if (setupError) violations.push(`setup: ${setupError}`)
  const passed = violations.length === 0 && cells.length === VIEWPORTS.length
  const report = {
    schema: "cloud-error-evidence/v1",
    generatedAt: new Date().toISOString(),
    apiOrigin,
    status: passed ? "pass" : "fail",
    cells,
    violations,
  }
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`)

  for (const cell of cells) {
    console.log(
      `cloud-error: ${cell.viewport}: ${cell.violations.length === 0 ? "pass" : "fail"} ` +
        `${cell.assertions} assertions, a11y pairs ${cell.a11yPairs}, ` +
        `pulls ${cell.pulls}`,
    )
    for (const violation of cell.violations) {
      console.log(`cloud-error: ${cell.viewport}: ${violation}`)
    }
  }
  if (setupError) console.log(`cloud-error: setup: ${setupError}`)
  console.log(`cloud-error: report ${REPORT_PATH}`)
  console.log(`cloud-error: RESULT ${passed ? "pass" : "fail"}`)
  process.exit(passed ? 0 : 1)
}
