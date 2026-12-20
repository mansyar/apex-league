/// <reference lib="dom" />
/**
 * In-process browser actions for the spar-arena scenario.
 *
 * These replace the generated snippet files that used to be written to the
 * evidence directory and run through a child CLI. Same real locator clicks,
 * waits and timeouts over the injectable page adapter.
 */

import { type ActionOutcome, dismissCallout } from "./actions"
import type { PageLike } from "./browser"

/** Every action name the spar scenario uses. */
export type SparActionName =
  | "spar-arm"
  | "spar-rule"
  | "spar-start"
  | "spar-speed"
  | "spar-exit"

export const SPAR_ACTIONS: readonly SparActionName[] = [
  "spar-arm",
  "spar-rule",
  "spar-start",
  "spar-speed",
  "spar-exit",
]

/**
 * Arm the first tactic that is not already lit. The row is scrolled to the
 * middle of the scrollport first so the sticky footer cannot sit over the
 * button the player is tapping.
 */
async function sparArm(page: PageLike): Promise<ActionOutcome> {
  const tactics = page.locator(".spar-tactic")
  const count = await tactics.count()
  for (let index = 0; index < count; index += 1) {
    const tactic = tactics.nth(index)
    if (!(await tactic.isVisible())) continue
    if (await tactic.evaluate((node) => node.classList.contains("on"))) continue
    const label = (
      (await tactic.locator(".spar-tactic-label").textContent()) || ""
    ).trim()
    await tactic.evaluate((node) => node.scrollIntoView({ block: "center" }))
    const handle = (await tactic.elementHandle()) as Element | null
    await tactic.click()
    await page.waitForFunction(
      (node) => Boolean(node?.classList.contains("on")),
      handle,
      { timeout: 3000 },
    )
    return { clicked: true, label }
  }
  return {
    clicked: false,
    label: "",
    reason: "no other tactic could be armed",
  }
}

/** Pick the first real coach's note; "No note" stays the unarmed default. */
async function sparRule(page: PageLike): Promise<ActionOutcome> {
  const rules = page.locator(".spar-rule")
  const count = await rules.count()
  for (let index = 0; index < count; index += 1) {
    const rule = rules.nth(index)
    if (!(await rule.isVisible())) continue
    if (await rule.evaluate((node) => node.classList.contains("on"))) continue
    const label = ((await rule.textContent()) || "").trim()
    if (!label || label === "No note") continue
    await rule.evaluate((node) => node.scrollIntoView({ block: "center" }))
    const handle = (await rule.elementHandle()) as Element | null
    await rule.click()
    await page.waitForFunction(
      (node) => Boolean(node?.classList.contains("on")),
      handle,
      { timeout: 3000 },
    )
    return { clicked: true, label }
  }
  return {
    clicked: false,
    label: "",
    reason: "no coach's note could be picked",
  }
}

/** The one launch control: click Start and wait for the arena shell. */
async function sparStart(page: PageLike): Promise<ActionOutcome> {
  const start = page.locator(".spar-start")
  if ((await start.count()) === 0 || !(await start.isVisible())) {
    return {
      clicked: false,
      reason: "the Start bout control is not visible",
    }
  }
  await start.click()
  await page.waitForFunction(
    () => {
      const app = document.querySelector("#app")
      return Boolean(
        app?.classList.contains("app-in-arena") &&
          document.querySelector(".battle-hud"),
      )
    },
    null,
    { timeout: 15000 },
  )
  return { clicked: true, label: "Start bout" }
}

/** Fast-forward the paced bout; the pill is only shown on that path. */
async function sparSpeed(page: PageLike): Promise<ActionOutcome> {
  try {
    await page.waitForSelector(".spar-fast", {
      state: "visible",
      timeout: 10000,
    })
  } catch {
    // Reduced-motion runs play instantly and never show the pill.
  }
  const fast = page.locator(".spar-fast")
  if ((await fast.count()) === 0 || !(await fast.isVisible())) {
    return {
      clicked: false,
      reason: "the fast-forward control is not visible",
    }
  }
  try {
    if (
      (await fast.getAttribute("aria-pressed", { timeout: 2000 })) !== "true"
    ) {
      await fast.click({ timeout: 5000 })
    }
  } catch {
    // The pill re-renders as the bout advances; a miss only leaves the bout
    // paced, which the run still finishes, so it must not fail the cell.
    return {
      clicked: false,
      reason: "the fast-forward control did not settle",
    }
  }
  return { clicked: true, label: (await fast.innerText()).trim() }
}

/** The real in-battle exit: Back to the ranch, then the arena class drops. */
async function sparExit(page: PageLike): Promise<ActionOutcome> {
  const close = page.locator(".spar-close")
  if ((await close.count()) === 0 || !(await close.isVisible())) {
    return {
      clicked: false,
      reason: "the Back to the ranch control is not visible",
    }
  }
  await close.click()
  await page.waitForFunction(
    () => {
      const app = document.querySelector("#app")
      return Boolean(app && !app.classList.contains("app-in-arena"))
    },
    null,
    { timeout: 15000 },
  )
  return { clicked: true, label: "Back to the ranch" }
}

const SPAR_ACTION_MAP: Record<
  SparActionName,
  (page: PageLike) => Promise<ActionOutcome>
> = {
  "spar-arm": sparArm,
  "spar-rule": sparRule,
  "spar-start": sparStart,
  "spar-speed": sparSpeed,
  "spar-exit": sparExit,
}

/** Run one spar action in-process, prepending the real Got it tap. */
export async function runSparAction(
  page: PageLike,
  name: SparActionName,
): Promise<ActionOutcome> {
  await dismissCallout(page)
  return await SPAR_ACTION_MAP[name](page)
}
