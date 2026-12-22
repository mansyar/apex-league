/// <reference lib="dom" />
/**
 * Spectator camera evidence capture for the arena spectator view track.
 *
 * Boots the production build with the seeded mature-ranch v27 fixture and
 * captures deterministic desktop/phone evidence: the always-visible Settings
 * Arena camera control, cycling Spectator -> Cinematic -> Broadcast, reload
 * persistence for every mode, and seeded Spar arena bouts in all three modes
 * with idle/impact Spectator screenshots plus rAF frame-time summaries and
 * console/failed-request reports.
 *
 * Run it against a fresh production build:
 *   bun run --filter @apex/client build
 *   bun scripts/ui-regression/spectator-evidence.ts [--out <dir>]
 *
 * Default output directory is `.conductor/evidence/20261222-arena-spectator-view`
 * (gitignored scratch evidence, like the rest of `.conductor/evidence/`).
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { runRanchAction } from "./actions"
import {
  summarizeArenaFrameDeltas,
  summarizeFailedRequests,
} from "./arena-evidence"
import {
  captureScreenshot,
  sampleFrameDeltasPage,
  toRepoRelativePath,
  webglProbePage,
} from "./atmosphere-evidence"
import {
  type BrowserHandle,
  captureTransport,
  launchChromium,
  type PageLike,
  withTimeout,
} from "./browser"
import { loadMatureFixture, seedStorageState } from "./fixture"
import { fxSeedDateNow } from "./fx-evidence"
import { startBuildServer } from "./server"
import { runSparAction } from "./spar-actions"
import {
  captureArenaSettings,
  enterCupBattle,
} from "./spectator-evidence-arena"
import {
  assertChip,
  BOOT_TIMEOUT_MS,
  clickCameraExpect,
  closeSettings,
  enterArena,
  leaveArena,
  openSettings,
  readChipProbe,
  readStoredCamera,
  reloadRanch,
  waitForLabel,
  waitForMusicBeds,
  waitForRanchBoot,
} from "./spectator-evidence-browser"
import {
  buildSpectatorEvidenceReport,
  cameraSeedPayload,
  isExpectedMusicBedAbort,
  SPECTATOR_FRAMES_TO_SAMPLE,
  SPECTATOR_VIEWPORTS,
  type SpectatorCellReport,
  type SpectatorCycleObservation,
  type SpectatorModeTransition,
  type SpectatorPersistenceObservation,
  type SpectatorSettingsObservation,
  type SpectatorViewportSpec,
  spectatorModeLabel,
  spectatorScreenshotName,
} from "./spectator-evidence-model"

export * from "./spectator-evidence-model"

const REPO_ROOT = resolve(import.meta.dir, "../..")

export async function captureSpectatorCell(
  browser: BrowserHandle,
  url: string,
  spec: SpectatorViewportSpec,
  outDir: string,
  seedPayload: string,
  fixedNow: number = fxSeedDateNow(1),
): Promise<SpectatorCellReport> {
  const context = await browser.newContext({
    viewport: { width: spec.width, height: spec.height },
    hasTouch: spec.touch,
    isMobile: spec.touch,
    storageState: seedStorageState(url, seedPayload),
  })
  try {
    const page = await withTimeout(
      context.newPage(),
      BOOT_TIMEOUT_MS,
      "opening the browser page",
    )
    const transport = captureTransport(page)
    await withTimeout(page.goto(url), BOOT_TIMEOUT_MS, "loading the build")
    await waitForRanchBoot(page, spec.name)
    await waitForMusicBeds(page)
    await runRanchAction(page, "dismiss-hints")
    const webgl = await webglProbePage(page)
    const { settings, cycle } = await captureSettings(page, spec, outDir)
    const persistence = await verifyReloadPersistence(page, url, spec.name)
    const { spectatorArena, arenaSettings } = await captureSpectatorArena(
      page,
      spec.name,
      outDir,
      fixedNow,
      () => transport.consoleReport().errors,
    )
    const modeTransitions = await captureModeTransitions(
      page,
      spec.name,
      outDir,
      fixedNow,
    )
    // Restore the fresh Spectator default and confirm it sticks.
    await openSettings(page, spec.name)
    await clickCameraExpect(page, "spectator", `${spec.name} restore`)
    await closeSettings(page, spec.name)
    const cupArenaSettings = await captureCupArena(
      page,
      spec.name,
      outDir,
      () => transport.consoleReport().errors,
    )

    const report = transport.consoleReport()
    const failedRequests = summarizeFailedRequests(
      transport
        .requests()
        .filter((request) => !isExpectedMusicBedAbort(request)),
    )
    await page.close()
    return {
      viewport: spec.name,
      width: spec.width,
      height: spec.height,
      touch: spec.touch,
      settings,
      cycle,
      persistence,
      spectatorArena,
      arenaSettings,
      cupArenaSettings,
      modeTransitions,
      webgl,
      console: {
        total: report.total,
        errors: report.errors,
        appWarnings: report.appWarnings,
      },
      failedRequests,
    }
  } finally {
    await context.close()
  }
}

async function captureSettings(
  page: PageLike,
  spec: SpectatorViewportSpec,
  outDir: string,
): Promise<{
  settings: SpectatorSettingsObservation
  cycle: SpectatorCycleObservation[]
}> {
  await openSettings(page, spec.name)
  const initial = await readChipProbe(page)
  const initialStored = await readStoredCamera(page)
  assertChip(initial, initialStored, "spectator", `${spec.name} initial`)
  const settingsPath = resolve(
    outDir,
    spectatorScreenshotName(spec.name, "settings"),
  )
  await captureScreenshot(page, settingsPath)
  const settings: SpectatorSettingsObservation = {
    mode: "spectator",
    ...initial,
    storedMode: initialStored,
    screenshot: toRepoRelativePath(settingsPath, REPO_ROOT),
  }
  const cycle: SpectatorCycleObservation[] = []
  for (const mode of ["cinematic", "broadcast", "spectator"] as const) {
    const observed = await clickCameraExpect(
      page,
      mode,
      `${spec.name} cycle ${mode}`,
    )
    cycle.push({
      mode,
      label: observed.label,
      ariaLabel: observed.ariaLabel,
      storedMode: observed.storedMode,
    })
  }
  return { settings, cycle }
}

async function verifyReloadPersistence(
  page: PageLike,
  url: string,
  viewport: string,
): Promise<SpectatorPersistenceObservation[]> {
  const persistence: SpectatorPersistenceObservation[] = []
  // The Settings modal is open at Spectator after the cycle.
  await page.locator(".camera-chip").click()
  await waitForLabel(page, spectatorModeLabel("cinematic"))
  await closeSettings(page, viewport)
  for (const mode of ["cinematic", "broadcast", "spectator"] as const) {
    if (mode !== "cinematic") {
      await page.locator(".camera-chip").click()
      await waitForLabel(page, spectatorModeLabel(mode))
      await closeSettings(page, viewport)
    }
    await reloadRanch(page, url, `${viewport} reload ${mode}`)
    await openSettings(page, viewport)
    const probe = await readChipProbe(page)
    const stored = await readStoredCamera(page)
    assertChip(probe, stored, mode, `${viewport} persistence ${mode}`)
    persistence.push({
      mode,
      label: probe.label,
      ariaLabel: probe.ariaLabel,
      storedMode: stored,
    })
    if (mode === "spectator") await closeSettings(page, viewport)
  }
  return persistence
}

async function captureSpectatorArena(
  page: PageLike,
  viewport: string,
  outDir: string,
  fixedNow: number,
  consoleErrors: () => number,
): Promise<{
  spectatorArena: SpectatorCellReport["spectatorArena"]
  arenaSettings: SpectatorCellReport["arenaSettings"]
}> {
  await enterArena(page, viewport, fixedNow)
  const idlePath = resolve(outDir, spectatorScreenshotName(viewport, "idle"))
  await captureScreenshot(page, idlePath)
  const arenaSettings = await captureArenaSettings(
    page,
    viewport,
    outDir,
    REPO_ROOT,
    consoleErrors,
  )
  const idleDeltas = await sampleFrameDeltasPage(
    page,
    SPECTATOR_FRAMES_TO_SAMPLE,
  )
  const idleStored = await readStoredCamera(page)
  if (idleStored !== "spectator") {
    throw new Error(`${viewport}: Spectator bout stored camera "${idleStored}"`)
  }
  await runSparAction(page, "spar-speed")
  try {
    await page.waitForFunction(
      () =>
        (document.querySelector(".spar-log")?.textContent ?? "").includes(
          "lands",
        ),
      null,
      { timeout: 8_000 },
    )
  } catch {
    // Fast-forwarded or reduced-motion bouts may not show the paced log; the
    // impact window still records the settled arena.
  }
  const impactPath = resolve(
    outDir,
    spectatorScreenshotName(viewport, "impact"),
  )
  await captureScreenshot(page, impactPath)
  const impactDeltas = await sampleFrameDeltasPage(
    page,
    SPECTATOR_FRAMES_TO_SAMPLE,
  )
  const impactStored = await readStoredCamera(page)
  if (impactStored !== "spectator") {
    throw new Error(
      `${viewport}: Spectator impact stored camera "${impactStored}"`,
    )
  }
  await leaveArena(page, viewport)
  await openSettings(page, viewport)
  const returned = await readChipProbe(page)
  const returnedStored = await readStoredCamera(page)
  assertChip(
    returned,
    returnedStored,
    "spectator",
    `${viewport} return from Spectator arena`,
  )
  await closeSettings(page, viewport)
  return {
    spectatorArena: {
      idle: {
        mode: "spectator",
        screenshot: toRepoRelativePath(idlePath, REPO_ROOT),
        storedMode: idleStored,
        frameTimes: summarizeArenaFrameDeltas(idleDeltas),
      },
      impact: {
        mode: "spectator",
        screenshot: toRepoRelativePath(impactPath, REPO_ROOT),
        storedMode: impactStored,
        frameTimes: summarizeArenaFrameDeltas(impactDeltas),
      },
      returnedLabel: returned.label,
      returnedStoredMode: returnedStored,
    },
    arenaSettings,
  }
}

async function captureCupArena(
  page: PageLike,
  viewport: string,
  outDir: string,
  consoleErrors: () => number,
): Promise<SpectatorCellReport["cupArenaSettings"]> {
  await enterCupBattle(page, viewport)
  return await captureArenaSettings(
    page,
    viewport,
    outDir,
    REPO_ROOT,
    consoleErrors,
    "cup-arena-settings",
  )
}

async function captureModeTransitions(
  page: PageLike,
  viewport: string,
  outDir: string,
  fixedNow: number,
): Promise<SpectatorModeTransition[]> {
  const modeTransitions: SpectatorModeTransition[] = []
  for (const mode of ["cinematic", "broadcast"] as const) {
    await openSettings(page, viewport)
    const selected = await clickCameraExpect(
      page,
      mode,
      `${viewport} select ${mode}`,
    )
    await closeSettings(page, viewport)
    await enterArena(page, viewport, fixedNow)
    const stored = await readStoredCamera(page)
    if (stored !== mode) {
      throw new Error(`${viewport}: ${mode} bout stored camera "${stored}"`)
    }
    const shotPath = resolve(outDir, spectatorScreenshotName(viewport, mode))
    await captureScreenshot(page, shotPath)
    await leaveArena(page, viewport)
    await openSettings(page, viewport)
    const returned = await readChipProbe(page)
    const returnedStoredMode = await readStoredCamera(page)
    assertChip(
      returned,
      returnedStoredMode,
      mode,
      `${viewport} return from ${mode} arena`,
    )
    modeTransitions.push({
      mode,
      enteredStoredMode: selected.storedMode,
      screenshot: toRepoRelativePath(shotPath, REPO_ROOT),
      returnedLabel: returned.label,
      returnedStoredMode,
    })
    await closeSettings(page, viewport)
  }
  return modeTransitions
}

const DEFAULT_OUT_DIR = resolve(
  REPO_ROOT,
  ".conductor/evidence/20261222-arena-spectator-view",
)
const DIST_INDEX = resolve(REPO_ROOT, "apps/client/dist/index.html")

function parseOutDir(argv: readonly string[]): string {
  const at = argv.indexOf("--out")
  if (at !== -1) {
    const value = argv[at + 1]
    if (!value) throw new Error("--out needs a directory value")
    return resolve(value)
  }
  const joined = argv.find((entry) => entry.startsWith("--out="))
  if (joined) return resolve(joined.slice("--out=".length))
  return DEFAULT_OUT_DIR
}

async function main(): Promise<void> {
  if (!existsSync(DIST_INDEX)) {
    throw new Error(
      `no production build at ${DIST_INDEX}; run: bun run --filter @apex/client build`,
    )
  }
  const outDir = parseOutDir(Bun.argv)
  mkdirSync(outDir, { recursive: true })
  const server = startBuildServer()
  const browser = await launchChromium()
  try {
    const rawFixture = loadMatureFixture()
    const cells: SpectatorCellReport[] = []
    for (const spec of SPECTATOR_VIEWPORTS) {
      cells.push(
        await captureSpectatorCell(
          browser,
          server.url,
          spec,
          outDir,
          cameraSeedPayload(rawFixture, "spectator"),
        ),
      )
    }
    const report = buildSpectatorEvidenceReport(cells, {
      capturedAt: new Date().toISOString(),
    })
    writeFileSync(
      resolve(outDir, "spectator-evidence.json"),
      `${JSON.stringify(report, null, 2)}\n`,
    )
    console.log(`spectator evidence written to ${outDir}`)
    for (const cell of cells) {
      console.log(
        `${cell.viewport}: settings "${cell.settings.label}" overflow ` +
          `${cell.settings.horizontalOverflow} | cycle ` +
          `${cell.cycle.map((step) => step.mode).join("->")} | reload ` +
          `${cell.persistence.map((step) => step.mode).join("->")} | ` +
          `idle mean ${cell.spectatorArena.idle.frameTimes.meanMs.toFixed(2)}ms ` +
          `p95 ${cell.spectatorArena.idle.frameTimes.p95Ms.toFixed(2)}ms | ` +
          `impact mean ${cell.spectatorArena.impact.frameTimes.meanMs.toFixed(2)}ms ` +
          `p95 ${cell.spectatorArena.impact.frameTimes.p95Ms.toFixed(2)}ms | ` +
          `arenaSettings ${cell.arenaSettings.cycles.map((step) => step.mode).join("->")} ` +
          `mean ${cell.arenaSettings.cycles.map((step) => step.meanDelta.toFixed(2)).join("/")} | ` +
          `cupArenaSettings ${cell.cupArenaSettings?.cycles.map((step) => step.mode).join("->") ?? "missing"} | ` +
          `webgl ${cell.webgl.webglAvailable} consoleErrors ` +
          `${cell.console.errors} failedRequests ${cell.failedRequests.count}`,
      )
    }
    const bad = cells.find(
      (cell) => cell.console.errors > 0 || cell.failedRequests.count > 0,
    )
    if (bad) {
      throw new Error(
        `${bad.viewport}: console errors ${bad.console.errors}, failed requests ${bad.failedRequests.count}`,
      )
    }
  } finally {
    await browser.close()
    await server.stop()
  }
}

if (import.meta.main) {
  try {
    await main()
  } catch (error) {
    console.error(
      `spectator evidence failed: ${error instanceof Error ? error.message : String(error)}`,
    )
    process.exit(1)
  }
}
