/// <reference lib="dom" />
import { SAVE_KEY } from "../../packages/sim/src/index"
import { runRanchAction } from "./actions"
import { type PageLike, withTimeout } from "./browser"
import { probePage } from "./probe"
import { runSparAction } from "./spar-actions"
import {
  type SpectatorMode,
  spectatorModeAccessibleLabel,
  spectatorModeLabel,
} from "./spectator-evidence-model"

export const BOOT_TIMEOUT_MS = 60_000
const POLL_INTERVAL_MS = 250

export interface ChipProbe {
  label: string
  ariaLabel: string
  rowVisible: boolean
  chipVisible: boolean
  horizontalOverflow: boolean
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}

export async function waitForRanchBoot(
  page: PageLike,
  label: string,
): Promise<void> {
  const deadline = Date.now() + BOOT_TIMEOUT_MS
  for (;;) {
    const state = await probePage(page)
    if (!state.bootPlate && state.canvas !== null && state.hudStack) return
    if (Date.now() > deadline) {
      throw new Error(`the ranch did not boot in ${label}`)
    }
    await sleep(POLL_INTERVAL_MS)
  }
}

function setSeedNow(fixed: number | null): void {
  const w = window as unknown as { arenaRealNow?: () => number }
  if (fixed === null) {
    if (w.arenaRealNow) Date.now = w.arenaRealNow
    return
  }
  w.arenaRealNow = Date.now
  Date.now = () => fixed
}

export async function readChipProbe(page: PageLike): Promise<ChipProbe> {
  return await page.evaluate(() => {
    const chip = document.querySelector<HTMLElement>(".camera-chip")
    const row = document.querySelector<HTMLElement>(".settings-camera-row")
    const label = (
      chip?.querySelector(".kit-chip-label")?.textContent ?? ""
    ).trim()
    const chipRect = chip?.getBoundingClientRect()
    const rowRect = row?.getBoundingClientRect()
    const doc = document.documentElement
    return {
      label,
      ariaLabel: chip?.getAttribute("aria-label") ?? "",
      rowVisible: Boolean(
        row &&
          rowRect &&
          rowRect.width > 0 &&
          rowRect.height > 0 &&
          getComputedStyle(row).display !== "none",
      ),
      chipVisible: Boolean(
        chip &&
          chipRect &&
          chipRect.width > 0 &&
          chipRect.height > 0 &&
          getComputedStyle(chip).display !== "none",
      ),
      horizontalOverflow: doc.scrollWidth > doc.clientWidth + 1,
    }
  })
}

export async function readStoredCamera(page: PageLike): Promise<string> {
  return await page.evaluate((key) => {
    const raw = localStorage.getItem(key)
    if (!raw) return ""
    try {
      const parsed = JSON.parse(raw) as {
        state?: { settings?: { arenaCamera?: unknown } }
      }
      const mode = parsed.state?.settings?.arenaCamera
      return typeof mode === "string" ? mode : ""
    } catch {
      return ""
    }
  }, SAVE_KEY)
}

export async function openSettings(
  page: PageLike,
  label: string,
): Promise<void> {
  const opened = await runRanchAction(page, "open-settings")
  if (!opened.clicked) {
    throw new Error(`the Settings chip could not open in ${label}`)
  }
  await page.waitForSelector(".settings-modal .camera-chip", {
    state: "visible",
    timeout: 10_000,
  })
}

export async function closeSettings(
  page: PageLike,
  label: string,
): Promise<void> {
  await page.locator(".settings-close").click()
  await page.waitForFunction(
    () =>
      document
        .querySelector(".settings-modal")
        ?.classList.contains("is-hidden") === true,
    null,
    { timeout: 5_000 },
  )
  if (await page.locator(".settings-modal").isVisible()) {
    throw new Error(`the Settings modal did not close in ${label}`)
  }
}

export function assertChip(
  probe: ChipProbe,
  storedMode: string,
  mode: SpectatorMode,
  label: string,
): void {
  if (probe.label !== spectatorModeLabel(mode)) {
    throw new Error(
      `${label}: expected "${spectatorModeLabel(mode)}", saw "${probe.label}"`,
    )
  }
  if (probe.ariaLabel !== spectatorModeAccessibleLabel(mode)) {
    throw new Error(
      `${label}: expected aria "${spectatorModeAccessibleLabel(mode)}", saw "${probe.ariaLabel}"`,
    )
  }
  if (storedMode !== mode) {
    throw new Error(
      `${label}: expected stored arenaCamera "${mode}", saw "${storedMode}"`,
    )
  }
  if (!probe.rowVisible || !probe.chipVisible) {
    throw new Error(`${label}: the Arena camera row is not visible`)
  }
  if (probe.horizontalOverflow) {
    throw new Error(`${label}: the Settings modal overflows horizontally`)
  }
}

export async function waitForLabel(
  page: PageLike,
  label: string,
): Promise<void> {
  await page.waitForFunction(
    (expected) =>
      (
        document.querySelector(".camera-chip .kit-chip-label")?.textContent ??
        ""
      ).trim() === expected,
    label,
    { timeout: 5_000 },
  )
}

export async function clickCameraExpect(
  page: PageLike,
  mode: SpectatorMode,
  label: string,
): Promise<ChipProbe & { storedMode: string }> {
  await page.locator(".camera-chip").click()
  await page.waitForFunction(
    (expected) => {
      const chip = document.querySelector(".camera-chip")
      const text = (
        chip?.querySelector(".kit-chip-label")?.textContent ?? ""
      ).trim()
      return (
        text === expected.label &&
        chip?.getAttribute("aria-label") === expected.aria
      )
    },
    {
      label: spectatorModeLabel(mode),
      aria: spectatorModeAccessibleLabel(mode),
    },
    { timeout: 5_000 },
  )
  const probe = await readChipProbe(page)
  const storedMode = await readStoredCamera(page)
  assertChip(probe, storedMode, mode, label)
  return { ...probe, storedMode }
}

export async function waitForMusicBeds(page: PageLike): Promise<void> {
  // Reloading while the ranch bed is still streaming aborts it as
  // net::ERR_ABORTED; let any in-flight /audio/music request finish first.
  try {
    await page.waitForFunction(
      () =>
        (
          performance.getEntriesByType(
            "resource",
          ) as PerformanceResourceTiming[]
        )
          .filter((entry) => entry.name.includes("/audio/music/"))
          .every((entry) => entry.responseEnd > 0),
      null,
      { timeout: 5_000 },
    )
  } catch {
    // Best-effort settling only; real failed requests still fail the probe.
  }
}

export async function reloadRanch(
  page: PageLike,
  url: string,
  label: string,
): Promise<void> {
  await waitForMusicBeds(page)
  await withTimeout(page.goto(url), BOOT_TIMEOUT_MS, "reloading the build")
  await waitForRanchBoot(page, label)
  await waitForMusicBeds(page)
  await runRanchAction(page, "dismiss-hints")
}

export async function enterArena(
  page: PageLike,
  label: string,
  fixedNow: number,
): Promise<void> {
  await page.evaluate(setSeedNow, fixedNow)
  const opened = await runRanchAction(page, "open-spar")
  await page.evaluate(setSeedNow, null)
  if (!opened.clicked) {
    throw new Error(`the Spar setup could not open in ${label}`)
  }
  await page.waitForSelector(".spar-start", {
    state: "visible",
    timeout: 15_000,
  })
  const started = await runSparAction(page, "spar-start")
  if (!started.clicked) {
    throw new Error(`the Spar bout could not start in ${label}`)
  }
  await page.waitForFunction(
    () => {
      const app = document.querySelector("#app")
      return Boolean(
        app?.classList.contains("app-in-arena") &&
          document.querySelector(".battle-hud"),
      )
    },
    null,
    { timeout: 15_000 },
  )
  // Let the 700ms arena dissolve settle before any capture.
  await sleep(900)
}

export async function leaveArena(page: PageLike, label: string): Promise<void> {
  await runSparAction(page, "spar-speed")
  await page.waitForSelector(".spar-close", {
    state: "visible",
    timeout: 25_000,
  })
  const exited = await runSparAction(page, "spar-exit")
  if (!exited.clicked) {
    throw new Error(`the arena exit could not click in ${label}`)
  }
  await page.waitForFunction(
    () => {
      const app = document.querySelector("#app")
      const overlay = document.querySelector(".spar-overlay")
      return Boolean(
        app &&
          !app.classList.contains("app-in-arena") &&
          (!overlay || overlay.classList.contains("is-hidden")),
      )
    },
    null,
    { timeout: 15_000 },
  )
  await sleep(250)
}
