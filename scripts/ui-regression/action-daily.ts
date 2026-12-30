/// <reference lib="dom" />
import type { ActionOutcome } from "./action-outcome"
import type { LocatorLike, PageLike } from "./browser"
import { dismissCallout } from "./callout"

export async function advanceToCup(page: PageLike): Promise<ActionOutcome> {
  const day = async () =>
    await page.evaluate(() => {
      const text = (
        document.querySelector(".score-day-num")?.textContent ?? ""
      ).trim()
      return text && Number.isFinite(Number(text)) ? Number(text) : null
    })
  const start = await day()
  let advances = 0
  for (; advances < 8; advances += 1) {
    const current = await day()
    if (current === null) {
      return {
        day: null,
        advances,
        failed: "no visible day number in the score bug",
      }
    }
    if (start !== null && current % 7 === 0 && current > start) break
    const ctas = page.locator(".compass-ribbon .advance-btn")
    const count = await ctas.count()
    let clicked = false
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
      clicked = true
      break
    }
    if (!clicked) {
      return {
        day: current,
        advances,
        failed: "the visible Advance Day control could not be clicked",
      }
    }
    await dismissCallout(page)
    await page.waitForFunction(
      (before) => {
        const text = (
          document.querySelector(".score-day-num")?.textContent ?? ""
        ).trim()
        const value =
          text && Number.isFinite(Number(text)) ? Number(text) : null
        return value !== null && value > before
      },
      current,
      { timeout: 5000 },
    )
    await dismissCallout(page)
  }
  return { day: await day(), advances, failed: null }
}

export async function assignTraining(page: PageLike): Promise<ActionOutcome> {
  const train = page.locator(".ribbon-train").first()
  if ((await train.count()) === 0 || !(await train.isVisible())) {
    return { assigned: false, failed: "the training control is not visible" }
  }
  await train.click()
  await page.waitForFunction(
    () =>
      Array.from(document.querySelectorAll(".train-entry")).some((node) => {
        const rect = node.getBoundingClientRect()
        return (
          rect.width > 0 && rect.height > 0 && !node.hasAttribute("disabled")
        )
      }),
    null,
    { timeout: 5000 },
  )
  const preferred = page.locator(
    '.train-entry[data-program="ring"]:not([disabled])',
  )
  const fallback = page.locator(".train-entry:not([disabled])")
  const target =
    (await preferred.count()) > 0 ? preferred.first() : fallback.first()
  if ((await target.count()) === 0) {
    return { assigned: false, failed: "no pickable training program" }
  }
  const program = await target.getAttribute("data-program")
  await target.click()
  await page.waitForFunction(
    (selected) => {
      const node = document.querySelector(
        `.train-entry[data-program="${selected}"]`,
      )
      return node?.getAttribute("aria-checked") === "true"
    },
    program,
    { timeout: 5000 },
  )
  await page.waitForFunction(
    () => {
      const node = document.querySelector(".train-picker")
      return (
        !node ||
        (node as HTMLElement).style.display === "none" ||
        node.getClientRects().length === 0
      )
    },
    null,
    { timeout: 3000 },
  )
  return { assigned: true, program }
}

export async function dailyRoutine(page: PageLike): Promise<ActionOutcome> {
  await dismissCallout(page)
  const readDay = async () =>
    await page.evaluate(() => {
      const text = (
        document.querySelector(".score-day-num")?.textContent ?? ""
      ).trim()
      return text && Number.isFinite(Number(text)) ? Number(text) : null
    })
  const before = await readDay()
  if (before === null) {
    return {
      day: null,
      cared: 0,
      failed: "no visible day number in the score bug",
    }
  }
  const train = page.locator(".ribbon-train").first()
  if (
    (await train.count()) > 0 &&
    (await train.isVisible()) &&
    (await train.getAttribute("aria-disabled")) !== "true" &&
    !(await train.isDisabled())
  ) {
    await train.click()
    await page.waitForFunction(
      () => {
        return Array.from(document.querySelectorAll(".train-entry")).some(
          (node) => {
            return (
              node.getClientRects().length > 0 &&
              node.getAttribute("aria-disabled") !== "true"
            )
          },
        )
      },
      null,
      { timeout: 3000 },
    )
    const rows = page.locator(".train-entry")
    let target: LocatorLike | null = null
    for (let index = 0; index < (await rows.count()); index += 1) {
      const row = rows.nth(index)
      if (!(await row.isVisible())) continue
      if (await row.isDisabled()) continue
      if ((await row.getAttribute("aria-disabled")) === "true") continue
      const program = await row.getAttribute("data-program")
      if (!target || program === "ring") target = row
      if (program === "ring") break
    }
    if (target) {
      await target.click()
      await page.waitForFunction(
        () => {
          const open = Array.from(
            document.querySelectorAll(".train-entry"),
          ).some((node) => node.getClientRects().length > 0)
          const picked = document.querySelector(
            '.train-entry[aria-checked="true"]',
          )
          return !open || Boolean(picked)
        },
        null,
        { timeout: 3000 },
      )
    } else {
      await page.keyboard.press("Escape")
    }
  }
  const labels = ["treat", "feed", "play", "rest"]
  const buttons = page.locator(".compass-ribbon .care-btn")
  const count = await buttons.count()
  let cared = 0
  for (const label of labels) {
    if (cared >= 3) break
    for (let index = 0; index < count; index += 1) {
      const button = buttons.nth(index)
      if (!(await button.isVisible())) continue
      const name = (await button.locator(".kit-button-name").innerText())
        .trim()
        .toLowerCase()
      if (name !== label) continue
      const disabled =
        (await button.isDisabled()) ||
        (await button.getAttribute("aria-disabled")) === "true"
      if (disabled) continue
      await button.click()
      cared += 1
      break
    }
  }
  await dismissCallout(page)
  const ctas = page.locator(".compass-ribbon .advance-btn")
  const ctaCount = await ctas.count()
  let clicked = false
  for (let index = 0; index < ctaCount; index += 1) {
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
    clicked = true
    break
  }
  if (!clicked) {
    return {
      day: before,
      cared,
      failed: "the visible Advance Day control could not be clicked",
    }
  }
  await dismissCallout(page)
  await page.waitForFunction(
    (seen) => {
      const text = (
        document.querySelector(".score-day-num")?.textContent ?? ""
      ).trim()
      const value = text && Number.isFinite(Number(text)) ? Number(text) : null
      return value !== null && value > seen
    },
    before,
    { timeout: 5000 },
  )
  await dismissCallout(page)
  return { day: await readDay(), cared, failed: null }
}

export async function advanceDays(
  page: PageLike,
  days: number,
): Promise<ActionOutcome> {
  const steps: ActionOutcome[] = []
  const runDay = async () => await dailyRoutine(page)
  for (let step = 0; step < days; step += 1) {
    const result = await runDay()
    steps.push(result)
    if (result.failed) {
      return { day: result.day ?? null, cared: 0, failed: result.failed }
    }
  }
  const last = steps[steps.length - 1]
  return {
    day: last?.day ?? null,
    cared: steps.reduce((total, step) => total + (step.cared ?? 0), 0),
    failed: null,
  }
}
