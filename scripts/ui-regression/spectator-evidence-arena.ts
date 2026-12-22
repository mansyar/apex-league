/// <reference lib="dom" />
import { rmSync } from "node:fs"
import { resolve } from "node:path"
import { captureScreenshot, toRepoRelativePath } from "./atmosphere-evidence"
import type { PageLike } from "./browser"
import {
  clickCameraExpect,
  closeSettings,
  openSettings,
} from "./spectator-evidence-browser"
import {
  type SpectatorArenaRailObservation,
  type SpectatorArenaSettingsCycle,
  type SpectatorArenaSettingsObservation,
  type SpectatorScreenshotKind,
  spectatorScreenshotName,
} from "./spectator-evidence-model"
import {
  diffPngFiles,
  type PixelMaskRect,
  type PngDiff,
} from "./spectator-evidence-png"

async function waitFrames(page: PageLike, count: number): Promise<void> {
  await page.evaluate(
    (frames) =>
      new Promise<void>((done) => {
        let left = frames
        const step = (): void => {
          left -= 1
          if (left <= 0) done()
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    count,
  )
}

async function readArenaRail(
  page: PageLike,
  kind: SpectatorScreenshotKind,
): Promise<SpectatorArenaRailObservation> {
  return await page.evaluate((captureKind) => {
    const app = document.querySelector("#app")
    const rail = document.querySelector<HTMLElement>(".hud-rail")
    const chip = document.querySelector<HTMLElement>(".hud-rail .settings-chip")
    const close = document.querySelector<HTMLElement>(".spar-close")
    const railStyle = rail ? getComputedStyle(rail) : null
    const chipStyle = chip ? getComputedStyle(chip) : null
    const closeStyle = close ? getComputedStyle(close) : null
    const rect = chip?.getBoundingClientRect()
    const closeRect = close?.getBoundingClientRect()
    const centerX = rect ? rect.left + rect.width / 2 : 0
    const centerY = rect ? rect.top + rect.height / 2 : 0
    const hit = rect ? document.elementFromPoint(centerX, centerY) : null
    const plates = [
      ...document.querySelectorAll<HTMLElement>(".battle-plate"),
    ].map((plate) => plate.getBoundingClientRect())
    const overlapsBattlePlates = Boolean(
      rect &&
        plates.some(
          (plate) =>
            rect.left < plate.right &&
            rect.right > plate.left &&
            rect.top < plate.bottom &&
            rect.bottom > plate.top,
        ),
    )
    const sparBoutLive = Boolean(
      close &&
        (closeRect?.width === 0 ||
          closeRect?.height === 0 ||
          closeStyle?.display === "none" ||
          closeStyle?.visibility === "hidden"),
    )
    const cupBoutLive = Boolean(
      document.querySelector(".cup-overlay.cup-battling"),
    )
    const midBout = Boolean(
      app?.classList.contains("app-in-arena") &&
        document.querySelector(".battle-hud") &&
        (captureKind === "cup-arena-settings" ? cupBoutLive : sparBoutLive),
    )
    return {
      visible: Boolean(
        rect &&
          rect.width > 0 &&
          rect.height > 0 &&
          railStyle?.display !== "none" &&
          chipStyle?.display !== "none" &&
          chipStyle?.visibility !== "hidden",
      ),
      pointerEvents: chipStyle?.pointerEvents ?? "",
      x: rect?.left ?? -1,
      y: rect?.top ?? -1,
      width: rect?.width ?? 0,
      height: rect?.height ?? 0,
      hitTarget: Boolean(chip && hit && (hit === chip || chip.contains(hit))),
      overlapsBattlePlates,
      midBout,
    }
  }, kind)
}

function assertRail(
  rail: SpectatorArenaRailObservation,
  viewport: string,
): void {
  if (!rail.midBout) {
    throw new Error(
      `${viewport}: mid-bout Settings probe ran outside a live bout`,
    )
  }
  if (!rail.visible) {
    throw new Error(`${viewport}: arena Settings rail opener is not visible`)
  }
  if (!rail.hitTarget) {
    throw new Error(
      `${viewport}: arena Settings rail opener is not hit-testable`,
    )
  }
  if (rail.pointerEvents !== "auto") {
    throw new Error(
      `${viewport}: arena Settings rail opener pointer-events is "${rail.pointerEvents}"`,
    )
  }
  if (rail.width < 43.5 || rail.height < 43.5) {
    throw new Error(
      `${viewport}: arena Settings target is ${rail.width}x${rail.height}, expected 44x44`,
    )
  }
  if (rail.x < -0.5 || rail.y < -0.5 || rail.x > 12 || rail.y > 12) {
    throw new Error(
      `${viewport}: arena Settings target is not docked top-left (${rail.x}, ${rail.y})`,
    )
  }
  if (rail.overlapsBattlePlates) {
    throw new Error(
      `${viewport}: arena Settings target overlaps a battle plate`,
    )
  }
}

async function readBoxMask(page: PageLike): Promise<PixelMaskRect> {
  return await page.evaluate(() => {
    const box = document.querySelector<HTMLElement>(".settings-box")
    if (!box) throw new Error("missing .settings-box")
    const rect = box.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    return {
      x: Math.floor((rect.left - 2) * dpr),
      y: Math.floor((rect.top - 2) * dpr),
      width: Math.ceil((rect.width + 4) * dpr),
      height: Math.ceil((rect.height + 4) * dpr),
    }
  })
}

function assertLiveChange(
  diff: PngDiff,
  baseline: PngDiff,
  label: string,
): void {
  const meanOk = diff.meanDelta >= baseline.meanDelta + 0.15
  const ratioOk = diff.changedRatio >= baseline.changedRatio + 0.003
  if (!meanOk || !ratioOk) {
    throw new Error(
      `${label}: live arena scene did not change enough ` +
        `(mean ${diff.meanDelta.toFixed(3)} vs baseline ${baseline.meanDelta.toFixed(3)}; ` +
        `changed ${(diff.changedRatio * 100).toFixed(2)}% vs ${(baseline.changedRatio * 100).toFixed(2)}%)`,
    )
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}

async function clickCupCta(
  page: PageLike,
  selector: string,
  label: string,
  viewport: string,
): Promise<void> {
  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    const nodes = page.locator(selector)
    const count = await nodes.count()
    for (let index = 0; index < count; index += 1) {
      const node = nodes.nth(index)
      if (!(await node.isVisible())) continue
      if (!(await node.innerText()).trim().toLowerCase().includes(label)) {
        continue
      }
      try {
        await node.click({ timeout: 4_000 })
        return
      } catch {
        // The cup bracket can re-render between visibility and click; retry.
      }
    }
    await sleep(120)
  }
  throw new Error(`${viewport}: Cup "${label}" control could not be clicked`)
}

/** Enter a Cup bout from the ranch's Cup chip through bracket and coach. */
export async function enterCupBattle(
  page: PageLike,
  viewport: string,
): Promise<void> {
  await page.waitForSelector(".cup-button", {
    state: "visible",
    timeout: 15_000,
  })
  const entry = page.locator(".cup-button")
  await entry.click({ timeout: 10_000 })
  await page.waitForFunction(
    () => {
      const overlay = document.querySelector(".cup-overlay")
      return Boolean(
        overlay &&
          !overlay.classList.contains("is-hidden") &&
          document.querySelector(".cup-screen-bracket:not(.is-hidden)"),
      )
    },
    null,
    { timeout: 15_000 },
  )
  await clickCupCta(
    page,
    ".cup-screen-bracket:not(.is-hidden) .cup-cta-go",
    "step into the arena",
    viewport,
  )
  await page.waitForFunction(
    () =>
      Boolean(
        document.querySelector(
          ".cup-screen-coach:not(.is-hidden), .cup-screen-results:not(.is-hidden)",
        ),
      ),
    null,
    { timeout: 15_000 },
  )
  await clickCupCta(
    page,
    ".cup-screen-coach:not(.is-hidden) .cup-cta-go",
    "step into the arena",
    viewport,
  )
  await page.waitForFunction(
    () => {
      const app = document.querySelector("#app")
      return Boolean(
        app?.classList.contains("app-in-arena") &&
          document.querySelector(".battle-hud") &&
          document.querySelector(".cup-overlay.cup-battling"),
      )
    },
    null,
    { timeout: 15_000 },
  )
  await sleep(900)
}

/** Open Settings mid-bout in the arena, cycle the camera twice, prove the live
 * scene behind the modal changes, and close without new console errors. */
export async function captureArenaSettings(
  page: PageLike,
  viewport: string,
  outDir: string,
  repoRoot: string,
  consoleErrors: () => number,
  kind: SpectatorScreenshotKind = "arena-settings",
): Promise<SpectatorArenaSettingsObservation> {
  // Measure plates at rest: jolt/kick transforms last ~320ms.
  try {
    await page.waitForFunction(
      () =>
        !document.querySelector(
          ".battle-plate-jolt-left, .battle-plate-jolt-right, .battle-hud-kick",
        ),
      null,
      { timeout: 3_000 },
    )
  } catch {
    // A hit landed continuously; the assertion below still checks the rects.
  }
  const rail = await readArenaRail(page, kind)
  assertRail(rail, viewport)
  const errorsBefore = consoleErrors()
  let stage = "open Settings"
  try {
    await openSettings(page, `${viewport} arena settings`)
  } catch (error) {
    throw new Error(
      `${viewport}: mid-bout Settings failed at ${stage}: ${(error as Error).message}`,
    )
  }
  if (!(await page.locator(".settings-modal").isVisible())) {
    throw new Error(`${viewport}: Settings modal is not visible mid-bout`)
  }
  await page.waitForSelector(".settings-box", {
    state: "visible",
    timeout: 5_000,
  })
  const tempPaths: string[] = []
  const temp = (name: string): string => {
    const path = resolve(outDir, `.tmp-arena-settings-${viewport}-${name}.png`)
    tempPaths.push(path)
    return path
  }
  try {
    const mask = await readBoxMask(page)
    const beforePath = temp("before")
    await captureScreenshot(page, beforePath)
    await waitFrames(page, 3)
    const controlPath = temp("control")
    await captureScreenshot(page, controlPath)
    const baseline = diffPngFiles(beforePath, controlPath, mask)

    const shotPath = resolve(outDir, spectatorScreenshotName(viewport, kind))
    const cycles: SpectatorArenaSettingsCycle[] = []
    stage = "cycle to cinematic"
    let cinematic: Awaited<ReturnType<typeof clickCameraExpect>>
    try {
      cinematic = await clickCameraExpect(
        page,
        "cinematic",
        `${viewport} arena settings cinematic`,
      )
    } catch (error) {
      throw new Error(
        `${viewport}: mid-bout Settings failed at ${stage}: ${(error as Error).message}`,
      )
    }
    await waitFrames(page, 4)
    await captureScreenshot(page, shotPath)
    const cinematicDiff = diffPngFiles(beforePath, shotPath, mask)
    assertLiveChange(cinematicDiff, baseline, `${viewport} arena cinematic`)
    cycles.push({
      mode: "cinematic",
      label: cinematic.label,
      ariaLabel: cinematic.ariaLabel,
      storedMode: cinematic.storedMode,
      changedRatio: cinematicDiff.changedRatio,
      meanDelta: cinematicDiff.meanDelta,
      maxDelta: cinematicDiff.maxDelta,
      baselineChangedRatio: baseline.changedRatio,
      baselineMeanDelta: baseline.meanDelta,
    })

    stage = "cycle to broadcast"
    let broadcast: Awaited<ReturnType<typeof clickCameraExpect>>
    try {
      broadcast = await clickCameraExpect(
        page,
        "broadcast",
        `${viewport} arena settings broadcast`,
      )
    } catch (error) {
      throw new Error(
        `${viewport}: mid-bout Settings failed at ${stage}: ${(error as Error).message}`,
      )
    }
    await waitFrames(page, 4)
    const broadcastPath = temp("after-broadcast")
    await captureScreenshot(page, broadcastPath)
    const broadcastDiff = diffPngFiles(shotPath, broadcastPath, mask)
    assertLiveChange(broadcastDiff, baseline, `${viewport} arena broadcast`)
    cycles.push({
      mode: "broadcast",
      label: broadcast.label,
      ariaLabel: broadcast.ariaLabel,
      storedMode: broadcast.storedMode,
      changedRatio: broadcastDiff.changedRatio,
      meanDelta: broadcastDiff.meanDelta,
      maxDelta: broadcastDiff.maxDelta,
      baselineChangedRatio: baseline.changedRatio,
      baselineMeanDelta: baseline.meanDelta,
    })

    stage = "cycle to spectator"
    let spectator: Awaited<ReturnType<typeof clickCameraExpect>>
    try {
      spectator = await clickCameraExpect(
        page,
        "spectator",
        `${viewport} arena settings spectator`,
      )
    } catch (error) {
      throw new Error(
        `${viewport}: mid-bout Settings failed at ${stage}: ${(error as Error).message}`,
      )
    }
    await waitFrames(page, 4)
    const afterPath = temp("after-spectator")
    await captureScreenshot(page, afterPath)
    const spectatorDiff = diffPngFiles(broadcastPath, afterPath, mask)
    assertLiveChange(spectatorDiff, baseline, `${viewport} arena spectator`)
    cycles.push({
      mode: "spectator",
      label: spectator.label,
      ariaLabel: spectator.ariaLabel,
      storedMode: spectator.storedMode,
      changedRatio: spectatorDiff.changedRatio,
      meanDelta: spectatorDiff.meanDelta,
      maxDelta: spectatorDiff.maxDelta,
      baselineChangedRatio: baseline.changedRatio,
      baselineMeanDelta: baseline.meanDelta,
    })

    stage = "close Settings"
    try {
      await closeSettings(page, `${viewport} arena settings`)
    } catch (error) {
      throw new Error(
        `${viewport}: mid-bout Settings failed at ${stage}: ${(error as Error).message}`,
      )
    }
    const stillArena = await page.evaluate(
      () =>
        document.querySelector("#app")?.classList.contains("app-in-arena") ===
        true,
    )
    if (!stillArena) {
      throw new Error(`${viewport}: closing mid-bout Settings left the arena`)
    }
    const errorsDelta = consoleErrors() - errorsBefore
    if (errorsDelta > 0) {
      throw new Error(
        `${viewport}: ${errorsDelta} console error(s) during mid-bout Settings`,
      )
    }
    return {
      screenshot: toRepoRelativePath(shotPath, repoRoot),
      capturedMode: "cinematic",
      rail,
      cycles,
      restoredMode: "spectator",
      restoredLabel: spectator.label,
      restoredAriaLabel: spectator.ariaLabel,
      restoredStoredMode: spectator.storedMode,
      consoleErrorsDelta: errorsDelta,
    }
  } finally {
    for (const path of tempPaths) rmSync(path, { force: true })
  }
}
