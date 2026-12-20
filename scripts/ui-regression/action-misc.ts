/// <reference lib="dom" />

import { playCup } from "./action-cup"
import type { ActionOutcome } from "./action-outcome"
import type { PageLike } from "./browser"

export async function playFullCup(page: PageLike): Promise<ActionOutcome> {
  let last: ActionOutcome | null = null
  for (let step = 0; step < 16; step += 1) {
    last = await playCup(page)
    if (last.failed) {
      return {
        played: false,
        screen: last.screen ?? null,
        failed: last.failed,
      }
    }
    if (last.screen === "done") {
      return { played: true, screen: "done", failed: null }
    }
  }
  return {
    played: false,
    screen: last?.screen ?? null,
    failed: "the cup did not finish within the step budget",
  }
}

export async function advanceDay(page: PageLike): Promise<ActionOutcome> {
  const ctas = page.locator(".compass-ribbon .advance-btn")
  const count = await ctas.count()
  for (let index = 0; index < count; index += 1) {
    const cta = ctas.nth(index)
    if (!(await cta.isVisible())) continue
    const label = (await cta.innerText()).trim()
    const wanted = label.toLowerCase()
    if (
      !wanted.includes("advance day") &&
      !wanted.includes("continue past cup")
    ) {
      continue
    }
    const box = await cta.boundingBox()
    if (!box || box.width <= 0 || box.height <= 0) continue
    await cta.click()
    return { label }
  }
  return { label: "" }
}

export async function cupSpeed(page: PageLike): Promise<ActionOutcome> {
  const speed = page.locator(".cup-battle-chips:not(.is-hidden) .cup-speed")
  if ((await speed.count()) === 0 || !(await speed.isVisible())) {
    return { clicked: false, reason: "cup speed control is not visible" }
  }
  // aria-pressed true means the run is already fast; counting taps would flip
  // parity. Converge instead, bounded per try for slow runners.
  for (let tap = 0; tap < 4; tap += 1) {
    if ((await speed.getAttribute("aria-pressed")) === "true") {
      return { clicked: true, fast: true } as ActionOutcome & { fast: boolean }
    }
    try {
      await speed.click({ timeout: 5000 })
    } catch {
      return {
        clicked: false,
        reason: "cup speed control was not clickable",
      }
    }
  }
  if ((await speed.getAttribute("aria-pressed")) === "true") {
    return { clicked: true, fast: true } as ActionOutcome & { fast: boolean }
  }
  return { clicked: false, reason: "cup speed control never reached fast" }
}

export async function openLineage(page: PageLike): Promise<ActionOutcome> {
  const summary = page.locator(".lineage-summary")
  if ((await summary.count()) > 0 && (await summary.isVisible())) {
    if ((await summary.getAttribute("aria-expanded")) !== "true") {
      await summary.click()
    }
  }
  return { clicked: true }
}

export async function openDetail(page: PageLike): Promise<ActionOutcome> {
  const partner = page.locator(".pet-segment")
  if ((await partner.count()) === 0 || !(await partner.first().isVisible())) {
    return { clicked: false, reason: "the partner plate is not visible" }
  }
  if ((await partner.first().getAttribute("aria-expanded")) !== "true") {
    await partner.first().click()
    await page.waitForFunction(
      () => {
        const folio = document.querySelector(".pet-folio")
        return Boolean(folio && !folio.classList.contains("is-hidden"))
      },
      null,
      { timeout: 3000 },
    )
  }
  const head = page.locator(".folio-head")
  if ((await head.count()) === 0 || !(await head.first().isVisible())) {
    return { clicked: false, reason: "the partner details head is not visible" }
  }
  await head.first().click()
  return { clicked: true }
}

export async function openPicker(page: PageLike): Promise<ActionOutcome> {
  const train = page.locator(".ribbon-train")
  if ((await train.count()) === 0 || !(await train.isVisible())) {
    return { clicked: false, reason: "train button is not visible" }
  }
  await train.click()
  return { clicked: true }
}

export async function clickScrim(page: PageLike): Promise<ActionOutcome> {
  const box = page.viewportSize()
  const x = Math.min(6, (box?.width ?? 100) - 1)
  const y = Math.min(6, (box?.height ?? 100) - 1)
  await page.mouse.click(x, y)
  return { x, y }
}
