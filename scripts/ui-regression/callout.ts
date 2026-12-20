/// <reference lib="dom" />
import type { PageLike } from "./browser"

/**
 * Maximum callout dismissals and the per-dismissal settle wait. Clicking
 * "Got it" can reveal the next unseen hint, repainting the same callout; five
 * bounded rounds let stacked hints clear without throwing on the intermediate
 * visible state.
 */
export const CALLOUT_MAX_DISMISSALS = 5
export const CALLOUT_SETTLE_TIMEOUT_MS = 2000

/**
 * Prepend a real Got it tap to every generated control gesture. Already-hidden
 * or button-less callouts return without waiting; a repainted next hint is
 * dismissed on the next bounded round rather than failing a hide wait.
 */
export async function dismissCallout(page: PageLike): Promise<void> {
  for (let attempt = 0; attempt < CALLOUT_MAX_DISMISSALS; attempt += 1) {
    const ok = page.locator(".hud-callout button")
    if ((await ok.count()) === 0 || !(await ok.first().isVisible())) return
    const previousText = (
      (await page
        .locator(".hud-callout .hud-callout-text")
        .first()
        .textContent()) ?? ""
    ).trim()
    await ok.first().click()
    await page
      .waitForFunction(
        (before) => {
          const node = document.querySelector(".hud-callout")
          if (
            !node ||
            (node as HTMLElement).style.display === "none" ||
            node.getClientRects().length === 0
          ) {
            return true
          }
          const text = (
            node.querySelector(".hud-callout-text")?.textContent ?? ""
          ).trim()
          return text.length > 0 && text !== before
        },
        previousText,
        { timeout: CALLOUT_SETTLE_TIMEOUT_MS },
      )
      .catch(() => undefined)
  }
}
