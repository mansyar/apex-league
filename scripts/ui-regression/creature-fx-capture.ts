/// <reference lib="dom" />
/**
 * Deterministic waits shared by the creature-FX evidence probes.
 *
 * `main.ts` sets `#app[data-ranch-ready="true"]` only after the latest
 * `syncScene()` (creature rig + async prop scatter) has resolved, so the
 * probes wait on that DOM signal plus rendered animation frames instead of a
 * fixed sleep. Reduced-motion Spar bouts finish instantly with a verdict
 * stamp; replaying and pausing turns them back into a live arena view.
 */

import type { PageLike } from "./browser"

export const CREATURE_FX_RANCH_READY_TIMEOUT_MS = 60_000
export const CREATURE_FX_ARENA_TIMEOUT_MS = 15_000

/** Page-side predicate for the post-syncScene readiness flag on #app. */
export function pageRanchReady(): boolean {
  const app = document.querySelector<HTMLElement>("#app")
  return app?.dataset.ranchReady === "true"
}

/** Yield through rendered animation frames so the next capture sees them. */
export async function waitForRenderedFrames(
  page: PageLike,
  frames = 1,
): Promise<void> {
  await page.evaluate(async (count: number) => {
    for (let index = 0; index < count; index++) {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve())
      })
    }
  }, frames)
}

/**
 * Hold a reduced-motion fight in a live arena view: replay clears the instant
 * verdict stamp and restores the paced opening pose, then pause freezes it.
 */
export async function settleCreatureFxArenaIdle(page: PageLike): Promise<void> {
  const timeout = CREATURE_FX_ARENA_TIMEOUT_MS
  await page.waitForSelector(".spar-replay", { state: "visible", timeout })
  await page.locator(".spar-replay").click({ timeout })
  await page.waitForFunction(
    () => {
      const app = document.querySelector("#app")
      const stamp = document.querySelector(".battle-stamp")
      const pause = document.querySelector<HTMLButtonElement>(".spar-pause")
      const replay = document.querySelector<HTMLButtonElement>(".spar-replay")
      return Boolean(
        app?.classList.contains("app-in-arena") &&
          !stamp?.classList.contains("battle-stamp-show") &&
          pause &&
          !pause.hidden &&
          !pause.disabled &&
          replay?.disabled === true,
      )
    },
    null,
    { timeout },
  )
  await page.waitForSelector(".spar-pause", { state: "visible", timeout })
  await page.locator(".spar-pause").click({ timeout })
  await page.waitForFunction(
    () => {
      const pause = document.querySelector(".spar-pause")
      return (
        pause?.getAttribute("aria-pressed") === "true" &&
        pause.textContent === "Resume"
      )
    },
    null,
    { timeout },
  )
  await waitForRenderedFrames(page, 1)
}
