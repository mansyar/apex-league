/// <reference lib="dom" />
/**
 * In-process browser actions for the ranch, accordion, modal and cup scenarios.
 *
 * These used to be generated JavaScript source strings written to the evidence
 * directory and executed through a child CLI. They are now plain async
 * functions over the injectable `PageLike` adapter: same real locator clicks,
 * same waits, same timeouts, but no generated files and no child process.
 */

import type { BoxLike, LocatorLike, PageLike } from "./browser"
import type {
  HintObservation,
  MatrixRun,
  PanelKey,
  PanelObservation,
  RanchObservation,
} from "./ranch"

export interface ActionOutcome {
  readonly clicked?: boolean
  readonly label?: string
  readonly index?: number
  readonly reason?: string
  readonly failed?: string | null
  readonly day?: number | null
  readonly advances?: number
  readonly assigned?: boolean
  readonly program?: string | null
  readonly cared?: number
  readonly played?: boolean
  readonly screen?: string | null
  readonly matches?: number
  readonly rows?: MatrixRun["rows"]
  readonly dismissed?: boolean
  readonly focusInsideBefore?: boolean
  readonly focusHidden?: boolean
  readonly focusOnBody?: boolean
  readonly survivorVisible?: boolean
  readonly survivorFocusable?: boolean
  readonly overflowOpen?: boolean
  readonly dockOpen?: boolean
  readonly focusLabel?: string
  readonly focused?: boolean
  readonly visible?: boolean
  readonly speedMissed?: boolean
  readonly x?: number
  readonly y?: number
}

const TOGGLES: Record<PanelKey, string> = {
  creature: ".creature-plate .collapse-toggle",
  overflow: ".overflow-toggle",
  dock: ".dock-head",
}

const PANEL_ROOTS: Record<PanelKey, string> = {
  creature: ".creature-plate",
  overflow: ".hud-overflow",
  dock: ".command-dock",
}

/** Prepend a real Got it tap to every generated control gesture. */
export async function dismissCallout(page: PageLike): Promise<void> {
  const ok = page.locator(".hud-callout button")
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if ((await ok.count()) === 0 || !(await ok.first().isVisible())) return
    await ok.first().click()
    await page.waitForFunction(
      () => {
        const node = document.querySelector(".hud-callout")
        return (
          !node ||
          (node as HTMLElement).style.display === "none" ||
          node.getClientRects().length === 0
        )
      },
      null,
      { timeout: 3000 },
    )
  }
}

/**
 * The care action picks the first dock row whose own state reads "Ready",
 * rather than a species or a fixed button label.
 */
export async function careAction(
  page: PageLike,
): Promise<{ index: number; state: string }> {
  const buttons = page.locator(".command-dock .dock-row button")
  const count = await buttons.count()
  for (let index = 0; index < count; index += 1) {
    const button = buttons.nth(index)
    const state = await button.locator(".kit-button-state").innerText()
    if (!state.startsWith("Ready")) continue
    const box = await button.boundingBox()
    if (!box || box.width <= 0 || box.height <= 0) continue
    await button.click()
    return { index, state }
  }
  return { index: -1, state: "" }
}

async function closeOthers(page: PageLike, target: PanelKey): Promise<void> {
  for (const key of Object.keys(PANEL_ROOTS) as PanelKey[]) {
    if (key === target) continue
    const toggle = page.locator(TOGGLES[key])
    if ((await toggle.count()) === 0 || !(await toggle.isVisible())) continue
    if ((await toggle.getAttribute("aria-expanded")) !== "true") continue
    await toggle.click()
    await page.waitForFunction(
      (selector) => {
        const node = document.querySelector(selector)
        return node?.getAttribute("aria-expanded") !== "true"
      },
      TOGGLES[key],
      { timeout: 3000 },
    )
  }
}

async function panelOpen(
  page: PageLike,
  target: PanelKey,
): Promise<ActionOutcome> {
  await closeOthers(page, target)
  const toggle = page.locator(TOGGLES[target])
  if ((await toggle.count()) === 0 || !(await toggle.isVisible())) {
    return { clicked: false, reason: `${target} toggle is not visible` }
  }
  if ((await toggle.getAttribute("aria-expanded")) !== "true") {
    await toggle.click()
    await page.waitForFunction(
      (selector) =>
        document.querySelector(selector)?.getAttribute("aria-expanded") ===
        "true",
      TOGGLES[target],
      { timeout: 3000 },
    )
  }
  return { clicked: true }
}

async function panelClose(
  page: PageLike,
  target: PanelKey,
): Promise<ActionOutcome> {
  const toggle = page.locator(TOGGLES[target])
  if ((await toggle.count()) === 0 || !(await toggle.isVisible())) {
    return { clicked: false, reason: `${target} toggle is not visible` }
  }
  if ((await toggle.getAttribute("aria-expanded")) === "true") {
    await toggle.click()
    await page.waitForFunction(
      (selector) =>
        document.querySelector(selector)?.getAttribute("aria-expanded") !==
        "true",
      TOGGLES[target],
      { timeout: 3000 },
    )
  }
  return { clicked: true }
}

async function clickLabel(
  page: PageLike,
  selector: string,
  label: string,
): Promise<ActionOutcome> {
  const controls = page.locator(selector)
  const wanted = label.toLowerCase()
  const count = await controls.count()
  for (let index = 0; index < count; index += 1) {
    const control = controls.nth(index)
    if (!(await control.isVisible())) continue
    const text = (await control.innerText()).trim()
    if (wanted && !text.toLowerCase().includes(wanted)) continue
    const box = await control.boundingBox()
    if (!box || box.width <= 0 || box.height <= 0) continue
    await control.click()
    return { label: text, clicked: true }
  }
  return { label: "", clicked: false }
}

async function revealMore(page: PageLike): Promise<void> {
  const more = page.locator(".overflow-toggle")
  if (
    (await more.count()) > 0 &&
    (await more.isVisible()) &&
    (await more.getAttribute("aria-expanded")) !== "true"
  ) {
    await more.click()
  }
}

async function clickLabelWithMore(
  page: PageLike,
  selector: string,
  label: string,
): Promise<ActionOutcome> {
  await revealMore(page)
  return clickLabel(page, selector, label)
}

/**
 * Open More, prove focus landed inside it, then click only the dock head. The
 * accordion - not the harness - has to close More and rescue focus.
 */
async function focusSwap(page: PageLike): Promise<ActionOutcome> {
  const more = page.locator(".overflow-toggle")
  const dock = page.locator(".dock-head")
  if ((await more.count()) === 0 || !(await more.isVisible())) {
    return { clicked: false, reason: "the More toggle is not visible" }
  }
  if ((await more.getAttribute("aria-expanded")) !== "true") {
    await more.click()
  }
  await page.waitForFunction(
    () =>
      document
        .querySelector(".overflow-toggle")
        ?.getAttribute("aria-expanded") === "true",
    null,
    { timeout: 5000 },
  )
  const before = await page.evaluate(() => {
    const panel = document.querySelector(".hud-overflow")
    const active = document.activeElement
    return {
      inside: Boolean(panel && active && panel.contains(active)),
      label: active ? (active.textContent ?? "").trim().slice(0, 40) : "",
    }
  })
  if ((await dock.count()) === 0 || !(await dock.isVisible())) {
    return {
      clicked: false,
      focusInsideBefore: before.inside,
      reason: "the Actions head is not visible",
    }
  }
  // A real click would focus the dock head itself and hide the stand-in
  // evidence; dispatch the same bubbled event without moving focus.
  await page.evaluate(() => {
    const head = document.querySelector(".dock-head")
    if (!head) return
    head.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        view: window,
      }),
    )
  })
  await page
    .waitForFunction(
      () =>
        document
          .querySelector(".overflow-toggle")
          ?.getAttribute("aria-expanded") !== "true",
      null,
      { timeout: 5000 },
    )
    .catch(() => undefined)
  const after = await page.evaluate(() => {
    const panel = document.querySelector(".hud-overflow")
    const active = document.activeElement
    return {
      overflowOpen:
        document
          .querySelector(".overflow-toggle")
          ?.getAttribute("aria-expanded") === "true",
      dockOpen:
        document.querySelector(".dock-head")?.getAttribute("aria-expanded") ===
        "true",
      focusHidden: !active || active.getClientRects().length === 0,
      focusOnBody: !active || active === document.body,
      survivorVisible: Boolean(
        active &&
          active !== document.body &&
          active.getClientRects().length > 0 &&
          getComputedStyle(active).visibility !== "hidden" &&
          !panel?.contains(active),
      ),
      survivorFocusable: Boolean(
        active &&
          active !== document.body &&
          typeof active.matches === "function" &&
          active.matches(
            "a[href], button, input, select, textarea, [tabindex]",
          ),
      ),
    }
  })
  return {
    clicked: true,
    focusInsideBefore: before.inside,
    focusLabel: before.label,
    ...after,
  }
}

/**
 * Open the creature plate and the Actions dock without the harness's
 * close-others step, then focus the plate's rename button - a control the phone
 * tier hides once it folds the plate.
 */
async function focusHiddenControl(page: PageLike): Promise<ActionOutcome> {
  // Bubbled events open both desktop surfaces without moving focus.
  await page.evaluate(async () => {
    const click = (selector: string) => {
      const node = document.querySelector(selector)
      if (!node) return false
      if (node.getAttribute("aria-expanded") !== "true") {
        node.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            view: window,
          }),
        )
      }
      return true
    }
    click(".creature-plate .collapse-toggle")
    click(".dock-head")
  })
  await page.waitForFunction(
    () =>
      document
        .querySelector(".creature-plate .collapse-toggle")
        ?.getAttribute("aria-expanded") === "true" &&
      document.querySelector(".dock-head")?.getAttribute("aria-expanded") ===
        "true",
    null,
    { timeout: 5000 },
  )
  const result = await page.evaluate(() => {
    const button = document.querySelector<HTMLElement>(
      ".creature-plate .rename-button",
    )
    if (!button) return { focused: false, visible: false, label: "" }
    button.focus()
    const active = document.activeElement
    const box = button.getBoundingClientRect()
    return {
      focused: active === button,
      visible: box.width > 0 && box.height > 0,
      label: (button.getAttribute("aria-label") ?? button.textContent ?? "")
        .trim()
        .slice(0, 40),
    }
  })
  return {
    focused: result.focused,
    visible: result.visible,
    label: result.label,
  }
}

async function advanceToCup(page: PageLike): Promise<ActionOutcome> {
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
    const dock = page.locator(".command-dock .dock-head")
    let dockVisible = (await dock.count()) > 0 && (await dock.isVisible())
    if (!dockVisible) {
      const creature = page.locator(".creature-plate .collapse-toggle")
      if (
        (await creature.count()) > 0 &&
        (await creature.isVisible()) &&
        (await creature.getAttribute("aria-expanded")) === "true"
      ) {
        await creature.click()
        await page.waitForFunction(
          () => {
            const node = document.querySelector(
              ".creature-plate .collapse-toggle",
            )
            return node?.getAttribute("aria-expanded") !== "true"
          },
          null,
          { timeout: 3000 },
        )
        dockVisible = await dock.isVisible()
      }
    }
    if (!dockVisible) {
      return {
        day: current,
        advances,
        failed: "the Actions dock could not be reached to advance the day",
      }
    }
    if ((await dock.getAttribute("aria-expanded")) !== "true") {
      await dock.click()
      await page.waitForFunction(
        () => {
          const node = document.querySelector(".command-dock .dock-head")
          return node?.getAttribute("aria-expanded") === "true"
        },
        null,
        { timeout: 3000 },
      )
    }
    const ctas = page.locator(".command-dock .kit-cta")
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

async function assignTraining(page: PageLike): Promise<ActionOutcome> {
  const train = page.locator(".dock-train button").first()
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

async function dailyRoutine(page: PageLike): Promise<ActionOutcome> {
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
  const dock = page.locator(".command-dock .dock-head")
  let dockVisible = (await dock.count()) > 0 && (await dock.isVisible())
  if (!dockVisible) {
    const creature = page.locator(".creature-plate .collapse-toggle")
    if (
      (await creature.count()) > 0 &&
      (await creature.isVisible()) &&
      (await creature.getAttribute("aria-expanded")) === "true"
    ) {
      await creature.click()
      await page.waitForFunction(
        () => {
          const node = document.querySelector(
            ".creature-plate .collapse-toggle",
          )
          return node?.getAttribute("aria-expanded") !== "true"
        },
        null,
        { timeout: 3000 },
      )
      dockVisible = await dock.isVisible()
    }
  }
  if (!dockVisible) {
    return {
      day: before,
      cared: 0,
      failed: "the Actions dock could not be reached",
    }
  }
  if ((await dock.getAttribute("aria-expanded")) !== "true") {
    await dock.click()
    await page.waitForFunction(
      () => {
        const node = document.querySelector(".command-dock .dock-head")
        return node?.getAttribute("aria-expanded") === "true"
      },
      null,
      { timeout: 3000 },
    )
  }
  const train = page.locator(".command-dock .dock-train .kit-button").first()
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
  const buttons = page.locator(".command-dock .dock-row button")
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
      const state = await button.locator(".kit-button-state").innerText()
      if (!state.startsWith("Ready")) continue
      await button.click()
      cared += 1
      break
    }
  }
  await dismissCallout(page)
  const ctas = page.locator(".command-dock .kit-cta")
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

async function advanceDays(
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

async function observePanel(
  page: PageLike,
  target: PanelKey,
): Promise<PanelObservation> {
  return await page.evaluate((selected) => {
    const one = (selector: string) => document.querySelector(selector)
    const all = (selector: string) =>
      Array.from(document.querySelectorAll(selector))
    const rectOf = (node: Element | null) => {
      if (!node)
        return {
          left: 0,
          top: 0,
          right: 0,
          bottom: 0,
          width: 0,
          height: 0,
        }
      const rect = node.getBoundingClientRect()
      return {
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        right: Math.round(rect.right),
        bottom: Math.round(rect.bottom),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      }
    }
    const visible = (node: Element | null) => {
      if (!node) return false
      const rect = node.getBoundingClientRect()
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        getComputedStyle(node).display !== "none"
      )
    }
    const hit = (node: Element | null) => {
      if (!node || !visible(node)) return false
      const rect = node.getBoundingClientRect()
      const top = document.elementFromPoint(
        rect.left + Math.min(8, rect.width / 2),
        rect.top + Math.min(8, rect.height / 2),
      )
      return Boolean(top && (top === node || node.contains(top)))
    }
    const view = (
      rootSelector: string,
      toggleSelector: string,
      isOpen: (root: Element) => boolean,
    ) => {
      const root = one(rootSelector)
      const toggle = one(toggleSelector)
      let bodyHit = false
      if (visible(root) && root) {
        for (const button of all(`${rootSelector} button`)) {
          if (hit(button)) {
            bodyHit = true
            break
          }
        }
      }
      const active = document.activeElement
      return {
        open: Boolean(root && isOpen(root)),
        visible: visible(root),
        hit: bodyHit,
        rect: rectOf(root),
        toggleVisible: visible(toggle),
        toggleHit: hit(toggle),
        toggleFocused: Boolean(toggle && active === toggle),
        focusInside: Boolean(root && active && root.contains(active)),
      }
    }
    const doc = document.documentElement
    const active = document.activeElement
    return {
      target: selected,
      panels: {
        creature: view(
          ".creature-plate",
          ".creature-plate .collapse-toggle",
          (root) => !root.classList.contains("is-collapsed"),
        ),
        overflow: view(
          ".hud-overflow",
          ".overflow-toggle",
          (root) => !root.classList.contains("is-hidden"),
        ),
        dock: view(
          ".command-dock",
          ".dock-head",
          (root) => !root.classList.contains("is-collapsed"),
        ),
      },
      pickerVisible: visible(one(".train-picker")),
      focusHidden: Boolean(
        active &&
          active !== document.body &&
          active.getClientRects().length === 0,
      ),
      overflow: doc.scrollWidth > doc.clientWidth + 1,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      calloutVisible: visible(one(".hud-callout")),
    }
  }, target)
}

async function accordionOrders(page: PageLike): Promise<ActionOutcome> {
  const openToggle = async (key: PanelKey): Promise<boolean> => {
    const toggle = page.locator(TOGGLES[key])
    if ((await toggle.count()) === 0 || !(await toggle.isVisible()))
      return false
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click()
      // aria-expanded flips at the start of the CSS transition, so sampling the
      // panel right away reads a half-slid rect on a slow runner. Wait (bounded)
      // for the opened panel to be laid out inside the viewport; if it never is,
      // fall through and let the step assertion name it precisely.
      await page
        .waitForFunction(
          (args) => {
            const toggle = document.querySelector(args.toggle)
            if (toggle?.getAttribute("aria-expanded") !== "true") return false
            const root = document.querySelector(args.root)
            if (!root) return false
            const rect = root.getBoundingClientRect()
            const inside =
              rect.left >= -1 &&
              rect.top >= -1 &&
              rect.right <= window.innerWidth + 1
            if (!inside) return false
            // aria-expanded flips at the start of the slide, so require the same
            // rect on two consecutive frames: a panel still travelling is not
            // yet the panel the step is asserting.
            const key = [
              Math.round(rect.left),
              Math.round(rect.top),
              Math.round(rect.right),
              Math.round(rect.bottom),
            ].join(",")
            const scope = window as unknown as { __panelRect?: string }
            const settled = scope.__panelRect === key
            scope.__panelRect = key
            return settled
          },
          { toggle: TOGGLES[key], root: PANEL_ROOTS[key] },
          { timeout: 20000 },
        )
        .then(() => true)
        .catch(() => false)
    }
    return true
  }
  const closeToggle = async (key: PanelKey): Promise<boolean> => {
    const toggle = page.locator(TOGGLES[key])
    if ((await toggle.count()) === 0 || !(await toggle.isVisible()))
      return false
    if ((await toggle.getAttribute("aria-expanded")) === "true") {
      await toggle.click()
      await page.waitForFunction(
        (selector) => {
          const node = document.querySelector(selector)
          return node?.getAttribute("aria-expanded") !== "true"
        },
        TOGGLES[key],
        { timeout: 3000 },
      )
    }
    return true
  }
  const closeOthersFor = async (target: PanelKey): Promise<void> => {
    for (const key of Object.keys(TOGGLES) as PanelKey[]) {
      if (key === target) continue
      await closeToggle(key)
    }
  }
  const orders: PanelKey[][] = [
    ["creature", "overflow", "dock"],
    ["creature", "dock", "overflow"],
    ["overflow", "creature", "dock"],
    ["overflow", "dock", "creature"],
    ["dock", "creature", "overflow"],
    ["dock", "overflow", "creature"],
  ]
  const rows: MatrixRun["rows"][number][] = []
  for (const order of orders) {
    const opens: PanelObservation[] = []
    for (const key of order) {
      await dismissCallout(page)
      await closeOthersFor(key)
      if (!(await openToggle(key))) {
        return { rows, failed: `${key} toggle is not visible` }
      }
      opens.push(await observePanel(page, key))
      if (key === "dock") {
        const train = page.locator(".dock-train .kit-button")
        if ((await train.count()) > 0 && (await train.isVisible())) {
          await train.click()
          await page.waitForFunction(
            () => {
              const picker = document.querySelector(".train-picker")
              return Boolean(
                picker && (picker as HTMLElement).style.display !== "none",
              )
            },
            null,
            { timeout: 3000 },
          )
        }
      }
      await dismissCallout(page)
    }
    const last = order[order.length - 1] ?? "dock"
    if (!(await closeToggle(last))) {
      return { rows, failed: `${last} toggle could not be closed` }
    }
    await page.waitForFunction(
      (selector) =>
        document.querySelector(selector)?.getAttribute("aria-expanded") !==
        "true",
      TOGGLES[last],
      { timeout: 3000 },
    )
    await dismissCallout(page)
    rows.push({ order, opens, close: await observePanel(page, last) })
  }
  return { rows, failed: null }
}

async function playCup(page: PageLike): Promise<ActionOutcome> {
  let occlusion: string | null = null
  const clickLabelInCup = async (
    selector: string,
    label: string,
  ): Promise<boolean> => {
    // A cup screen renders before its CTA is laid out, so waiting for the
    // selector alone races the animation; wait until a labelled node really has
    // a box before touching it.
    const ready = await page
      .waitForFunction(
        (args) => {
          const nodes = Array.from(document.querySelectorAll(args.selector))
          return nodes.some((node) => {
            const box = node.getBoundingClientRect()
            if (box.width <= 0 || box.height <= 0) return false
            const style = getComputedStyle(node)
            if (style.visibility === "hidden" || style.display === "none")
              return false
            return (node.textContent ?? "")
              .trim()
              .toLowerCase()
              .includes(args.label)
          })
        },
        { selector, label: label.toLowerCase() },
        { timeout: 10000 },
      )
      .then(() => true)
      .catch(() => false)
    if (!ready) {
      const seen = await page.evaluate((target) => {
        return Array.from(document.querySelectorAll(target))
          .map((node) => {
            const box = node.getBoundingClientRect()
            const text = (node.textContent ?? "").trim().slice(0, 24)
            return `${Math.round(box.width)}x${Math.round(box.height)} "${text}"`
          })
          .slice(0, 4)
          .join(" | ")
      }, selector)
      occlusion = `the ${label} control never became visible (${seen || "no node"})`
      return false
    }
    // A cup screen re-renders between the visibility check and the click, and a
    // loaded runner can do it repeatedly, so retry against a deadline instead of
    // counting frames: only a control that never settles is a failure.
    const deadline = Date.now() + 30000
    let lastClickError: string | null = null
    let first = true
    while (Date.now() < deadline) {
      if (!first) {
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => done(null))),
        )
      }
      first = false
      let retry = false
      const nodes = page.locator(selector)
      const count = await nodes.count()
      for (let index = 0; index < count; index += 1) {
        const node = nodes.nth(index)
        if (!(await node.isVisible())) continue
        const text = (await node.innerText()).trim().toLowerCase()
        if (!text.includes(label.toLowerCase())) continue
        try {
          await node.click({ timeout: 5000 })
          return true
        } catch (error) {
          lastClickError =
            error instanceof Error ? error.message : String(error)
          // No forced click: if the control is covered, say what covers it —
          // unless the cover is the previous cup screen still dismissing, in
          // which case wait for it to stop intercepting and try again.
          // Bounded: a re-rendered control can leave the scoped selector
          // momentarily matching nothing, and the default 30 s locator wait
          // would burn the whole settle deadline (and throw past the
          // diagnostic above). A timed-out box just means retry afresh.
          let box: BoxLike | null = null
          try {
            box = await node.boundingBox({ timeout: 3000 })
          } catch {
            box = null
          }
          if (!box) {
            retry = true
            break
          }
          const point = {
            x: box.x + box.width / 2,
            y: box.y + box.height / 2,
          }
          const hit = await page.evaluate(
            (args) => {
              const target = Array.from(
                document.querySelectorAll(args.selector),
              ).find((candidate) =>
                (candidate.textContent ?? "")
                  .trim()
                  .toLowerCase()
                  .includes(args.label),
              )
              const node = document.elementFromPoint(args.point.x, args.point.y)
              if (!node)
                return {
                  name: "nothing",
                  inCup: false,
                  targetInCup: false,
                  hitInsideTarget: false,
                }
              const name = String(node.getAttribute("class") ?? "").split(
                " ",
              )[0]
              return {
                name: `${node.tagName.toLowerCase()}${name ? `.${name}` : ""}`,
                inCup: Boolean(node.closest(".cup-overlay")),
                targetInCup: Boolean(target?.closest(".cup-overlay")),
                hitInsideTarget: Boolean(
                  target && (node === target || target.contains(node)),
                ),
              }
            },
            { selector, label: label.toLowerCase(), point },
          )
          if (!hit.targetInCup && hit.inCup) {
            // The target itself is outside the overlay (e.g. the ranch
            // `.cup-button`) while a dismissing cup overlay still covers
            // it: wait for the overlay to stop intercepting, then retry.
            await page
              .waitForFunction(
                (at) => {
                  const node = document.elementFromPoint(at.x, at.y)
                  return !node?.closest(".cup-overlay")
                },
                point,
                { timeout: 5000 },
              )
              .then(() => true)
              .catch(() => false)
            retry = true
            break
          }
          if (hit.targetInCup) {
            // The target lives inside the overlay, so waiting for the hit
            // point to leave `.cup-overlay` could never succeed. Instead
            // wait briefly for the point to land on the target itself (it
            // may already, if the click failed on stability under load) or
            // for a covering sibling screen to stop intercepting, then
            // retry against the same deadline.
            await page
              .waitForFunction(
                (args) => {
                  const target = Array.from(
                    document.querySelectorAll(args.selector),
                  ).find((candidate) =>
                    (candidate.textContent ?? "")
                      .trim()
                      .toLowerCase()
                      .includes(args.label),
                  )
                  const node = document.elementFromPoint(
                    args.point.x,
                    args.point.y,
                  )
                  return Boolean(
                    target &&
                      node &&
                      (node === target || target.contains(node)),
                  )
                },
                { selector, label: label.toLowerCase(), point },
                { timeout: 2000 },
              )
              .then(() => true)
              .catch(() => false)
            retry = true
            break
          }
          occlusion = `the ${label} control was occluded by ${hit.name}`
          return false
        }
      }
      if (retry) continue
    }
    occlusion = lastClickError
      ? `the ${label} control never settled for a click (last click error: ${lastClickError})`
      : `the ${label} control never settled for a click`
    return false
  }
  const failed = (state: string, message: string): ActionOutcome => ({
    played: false,
    screen: state,
    failed: occlusion ?? message,
  })
  const screen = async () =>
    await page.evaluate(() => {
      const shown = (selector: string) => {
        const node = document.querySelector(selector)
        return Boolean(node && !node.classList.contains("is-hidden"))
      }
      if (!shown(".cup-overlay")) return "ranch"
      if (shown(".cup-screen-results")) return "results"
      if (shown(".cup-screen-coach")) return "coach"
      if (shown(".cup-screen-bracket")) return "bracket"
      return "overlay"
    })
  const overlayOpen = await page
    .locator(".cup-overlay:not(.is-hidden)")
    .isVisible()
  if (!overlayOpen) {
    const dock = page.locator(".command-dock .dock-head")
    if (
      (await dock.count()) > 0 &&
      (await dock.isVisible()) &&
      (await dock.getAttribute("aria-expanded")) === "true"
    ) {
      await dock.click()
      await page.waitForFunction(
        () => {
          const node = document.querySelector(".command-dock .dock-head")
          return node?.getAttribute("aria-expanded") !== "true"
        },
        null,
        { timeout: 5000 },
      )
    }
  }
  if (!overlayOpen && !(await clickLabelInCup(".cup-button", "enter cup"))) {
    return failed("ranch", "the cup chip could not be clicked")
  }
  await page.waitForFunction(
    () => {
      const overlay = document.querySelector(".cup-overlay")
      return Boolean(overlay && !overlay.classList.contains("is-hidden"))
    },
    null,
    { timeout: 15000 },
  )
  const state = await screen()
  if (state === "results") {
    await clickLabelInCup(
      ".cup-screen-results:not(.is-hidden) .cup-cta-go",
      "back to the ranch",
    )
    await page.waitForFunction(
      () => {
        const node = document.querySelector(".cup-overlay")
        return (
          !node ||
          node.classList.contains("is-hidden") ||
          getComputedStyle(node).display === "none"
        )
      },
      null,
      { timeout: 15000 },
    )
    return { played: true, screen: "done", failed: null }
  }
  if (state === "bracket") {
    if (
      !(await clickLabelInCup(
        ".cup-screen-bracket:not(.is-hidden) .cup-cta-go",
        "step into the arena",
      ))
    ) {
      if (await clickLabelInCup(".cup-cta-go", "back to the ranch")) {
        await page.waitForFunction(
          () => {
            const node = document.querySelector(".cup-overlay")
            return (
              !node ||
              node.classList.contains("is-hidden") ||
              getComputedStyle(node).display === "none"
            )
          },
          null,
          { timeout: 15000 },
        )
        return { played: true, screen: "done", failed: null }
      }
      return failed(state, "the visible bracket CTA could not be clicked")
    }
    await page.waitForFunction(
      () => {
        const shown = (selector: string) => {
          const node = document.querySelector(selector)
          return Boolean(node && !node.classList.contains("is-hidden"))
        }
        return shown(".cup-screen-coach") || shown(".cup-screen-results")
      },
      null,
      { timeout: 15000 },
    )
    return { played: true, screen: await screen(), failed: null }
  }
  if (state === "coach") {
    if (
      !(await clickLabelInCup(
        ".cup-screen-coach:not(.is-hidden) .cup-cta-go",
        "step into the arena",
      ))
    ) {
      return failed(state, "the visible coach CTA could not be clicked")
    }
    const speed = page.locator(".cup-battle-chips:not(.is-hidden) .cup-speed")
    let speedMissed = false
    // The pill can re-render between reads, so every read is bounded and a
    // vanished pill reads as "no pill" rather than a 30 s locator timeout.
    const pressed = async () => {
      if ((await speed.count()) === 0) return null
      try {
        return await speed.first().getAttribute("aria-pressed", {
          timeout: 2000,
        })
      } catch {
        return null
      }
    }
    if ((await speed.count()) > 0 && (await speed.isVisible())) {
      // The pill is a two-way toggle and publishes its state: aria-pressed
      // true means the run is already fast ("Normal speed" is the way back).
      // Counting taps would flip parity, so converge instead, bounded per try
      // because a slow runner may never see it "stable". A miss is cosmetic -
      // the bout still has to finish inside the cup wait below.
      for (let tap = 0; tap < 4; tap += 1) {
        if ((await pressed()) === "true") break
        try {
          await speed.first().click({ timeout: 5000 })
        } catch {
          speedMissed = true
          break
        }
      }
      if ((await pressed()) !== "true") speedMissed = true
    }
    await page.waitForFunction(
      () => {
        const shown = (selector: string) => {
          const node = document.querySelector(selector)
          return Boolean(node && !node.classList.contains("is-hidden"))
        }
        return shown(".cup-screen-bracket") || shown(".cup-screen-results")
      },
      null,
      { timeout: 120_000 },
    )
    return { played: true, screen: await screen(), failed: null, speedMissed }
  }
  return { played: false, screen: state, failed: "no cup CTA was visible" }
}

async function playFullCup(page: PageLike): Promise<ActionOutcome> {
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

async function advanceDay(page: PageLike): Promise<ActionOutcome> {
  const ctas = page.locator(".command-dock .kit-cta")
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

async function cupSpeed(page: PageLike): Promise<ActionOutcome> {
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

async function openLineage(page: PageLike): Promise<ActionOutcome> {
  const summary = page.locator(".lineage-summary")
  if ((await summary.count()) > 0 && (await summary.isVisible())) {
    if ((await summary.getAttribute("aria-expanded")) !== "true") {
      await summary.click()
    }
  }
  return { clicked: true }
}

async function openDetail(page: PageLike): Promise<ActionOutcome> {
  const head = page.locator("button.creature-head")
  if ((await head.count()) === 0 || !(await head.first().isVisible())) {
    return { clicked: false, reason: "the creature head is not visible" }
  }
  await head.first().click()
  return { clicked: true }
}

async function openPicker(page: PageLike): Promise<ActionOutcome> {
  const train = page.locator(".dock-train .kit-button")
  if ((await train.count()) === 0 || !(await train.isVisible())) {
    return { clicked: false, reason: "train button is not visible" }
  }
  await train.click()
  return { clicked: true }
}

async function clickScrim(page: PageLike): Promise<ActionOutcome> {
  const box = page.viewportSize()
  const x = Math.min(6, (box?.width ?? 100) - 1)
  const y = Math.min(6, (box?.height ?? 100) - 1)
  await page.mouse.click(x, y)
  return { x, y }
}

const RANCH_ACTIONS: Record<
  ActionName,
  (page: PageLike) => Promise<ActionOutcome>
> = {
  "dismiss-hints": async (page) => {
    await dismissCallout(page)
    return { dismissed: true }
  },
  "advance-to-cup": advanceToCup,
  "assign-training": assignTraining,
  "daily-routine": dailyRoutine,
  "advance-days-1": (page) => advanceDays(page, 1),
  "advance-days-2": (page) => advanceDays(page, 2),
  "advance-days-3": (page) => advanceDays(page, 3),
  "advance-days-4": (page) => advanceDays(page, 4),
  "advance-days-5": (page) => advanceDays(page, 5),
  "advance-days-6": (page) => advanceDays(page, 6),
  "advance-days-7": (page) => advanceDays(page, 7),
  "accordion-orders": accordionOrders,
  "advance-day": advanceDay,
  "panel-open-creature": (page) => panelOpen(page, "creature"),
  "panel-open-overflow": (page) => panelOpen(page, "overflow"),
  "panel-open-dock": (page) => panelOpen(page, "dock"),
  "panel-close-creature": (page) => panelClose(page, "creature"),
  "panel-close-overflow": (page) => panelClose(page, "overflow"),
  "panel-close-dock": (page) => panelClose(page, "dock"),
  "focus-swap": focusSwap,
  "focus-hidden-control": focusHiddenControl,
  "enter-cup": (page) => clickLabel(page, ".cup-button", "Enter Cup"),
  "cup-bracket-go": (page) =>
    clickLabel(
      page,
      ".cup-screen-bracket:not(.is-hidden) .cup-cta-go",
      "Step into the arena",
    ),
  "cup-coach-go": (page) =>
    clickLabel(
      page,
      ".cup-screen-coach:not(.is-hidden) .cup-cta-go",
      "Step into the arena",
    ),
  "cup-speed": cupSpeed,
  "cup-back": (page) =>
    clickLabel(
      page,
      ".cup-screen-results:not(.is-hidden) .cup-cta-go",
      "Back to the ranch",
    ),
  "play-cup": playCup,
  "play-full-cup": playFullCup,
  "open-gift": (page) =>
    clickLabelWithMore(page, ".hud-overflow .gift-chip, .gift-chip", ""),
  "open-stable": (page) => clickLabelWithMore(page, ".stable-chip", ""),
  "open-lineage": openLineage,
  "open-hall": (page) => clickLabel(page, ".lineage-hall", ""),
  "open-settings": (page) => clickLabel(page, ".settings-chip", ""),
  "open-reset": (page) => clickLabel(page, ".new-game-chip", ""),
  "open-handbook": (page) => clickLabelWithMore(page, ".handbook-chip", ""),
  "open-detail": openDetail,
  "hatch-gift": (page) =>
    clickLabel(
      page,
      '.gift-box .kit-button, [aria-label="League Reward"] button',
      "Hatch the egg",
    ),
  "open-spar": (page) =>
    clickLabelWithMore(page, ".hud-overflow .spar-button, .spar-button", ""),
  "open-picker": openPicker,
  "click-scrim": clickScrim,
}

/** Every action name the runner can dispatch. */
export type ActionName =
  | "dismiss-hints"
  | "advance-to-cup"
  | "assign-training"
  | "daily-routine"
  | `advance-days-${1 | 2 | 3 | 4 | 5 | 6 | 7}`
  | "accordion-orders"
  | "advance-day"
  | "panel-open-creature"
  | "panel-open-overflow"
  | "panel-open-dock"
  | "panel-close-creature"
  | "panel-close-overflow"
  | "panel-close-dock"
  | "enter-cup"
  | "cup-bracket-go"
  | "cup-coach-go"
  | "cup-speed"
  | "cup-back"
  | "play-cup"
  | "play-full-cup"
  | "open-gift"
  | "hatch-gift"
  | "open-stable"
  | "open-lineage"
  | "open-hall"
  | "open-settings"
  | "open-reset"
  | "open-handbook"
  | "open-detail"
  | "open-spar"
  | "open-picker"
  | "click-scrim"
  | "focus-swap"
  | "focus-hidden-control"

/** The names the action map covers, pinned by tests against `ActionName`. */
export const RANCH_ACTION_NAMES = Object.keys(RANCH_ACTIONS) as ActionName[]

/**
 * Run one ranch action in-process. Every gesture except `dismiss-hints` starts
 * with the same real Got it tap the generated scripts prepended.
 */
export async function runRanchAction(
  page: PageLike,
  name: ActionName,
): Promise<ActionOutcome> {
  const action = RANCH_ACTIONS[name]
  if (name !== "dismiss-hints") await dismissCallout(page)
  return await action(page)
}

export type { HintObservation, RanchObservation }
