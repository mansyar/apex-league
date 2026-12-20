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

import { mkdirSync } from "node:fs"
import { resolve } from "node:path"
import { isEnvironmentNoise, statusOk } from "../smoke/smoke"
import { a11yProbePage } from "./a11y-probe"
import { a11yViolations } from "./a11y-report"
import { captureTransport, launchChromium } from "./browser"
import { startFakeCloudApi } from "./cloud-error-api"
import { writeCloudErrorReport } from "./cloud-error-report"
import {
  assertionLog,
  buildCloudClient,
  type CellReport,
  DIST_DIR,
  EVIDENCE_DIR,
  PASS_CONFIG,
  revealCloudChip,
  SAVE_KEY,
  seedState,
  sentenceCount,
  VIEWPORTS,
  waitFor,
} from "./cloud-error-support"
import { loadMatureFixture } from "./fixture"
import { startBuildServer } from "./server"

async function main(): Promise<void> {
  mkdirSync(EVIDENCE_DIR, { recursive: true })
  const fixtureRaw = loadMatureFixture()

  const api = startFakeCloudApi(fixtureRaw)
  const apiOrigin = api.origin
  const cells: CellReport[] = []
  let setupError: string | null = null
  let staticServer: ReturnType<typeof startBuildServer> | null = null
  let browser: Awaited<ReturnType<typeof launchChromium>> | null = null

  try {
    await buildCloudClient(apiOrigin)
    staticServer = startBuildServer(DIST_DIR)
    browser = await launchChromium()

    for (const viewport of VIEWPORTS) {
      api.reset()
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

        const pullsBeforeKeyboard = api.pulls()
        api.setMode("hold")
        await page.keyboard.press("Enter")
        const keyboardPullStarted = await waitFor(
          "keyboard retry pull",
          10_000,
          async () => api.pulls() >= pullsBeforeKeyboard + 1,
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
        api.releaseHeldPull()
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

        api.setMode("ok")
        const pullsBeforeSuccess = api.pulls()
        await page.locator(".cloud-retry").click()
        const successPulled = await waitFor(
          "successful retry pull",
          10_000,
          async () => api.pulls() >= pullsBeforeSuccess + 1,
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
        pulls: api.pulls(),
        violations: log.violations,
      })
    }
  } catch (error) {
    setupError = error instanceof Error ? error.message : String(error)
  } finally {
    if (browser) await browser.close()
    if (staticServer) await staticServer.stop()
    await api.stop()
  }

  process.exit(writeCloudErrorReport(apiOrigin, cells, setupError))
}

if (import.meta.main) {
  await main()
}
