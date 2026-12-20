/// <reference lib="dom" />
import type { ActionOutcome } from "./action-outcome"
import type { PageLike } from "./browser"
import type { PanelKey } from "./ranch"

export const TOGGLES: Record<PanelKey, string> = {
  creature: ".pet-segment",
  overflow: ".overflow-toggle",
  dock: ".ribbon-train",
}

export const PANEL_ROOTS: Record<PanelKey, string> = {
  creature: ".pet-folio",
  overflow: ".hud-overflow",
  dock: ".picker",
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

export async function panelOpen(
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

export async function panelClose(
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

export async function clickLabel(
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

export async function clickLabelWithMore(
  page: PageLike,
  selector: string,
  label: string,
): Promise<ActionOutcome> {
  await revealMore(page)
  return clickLabel(page, selector, label)
}

/**
 * Open More, prove focus landed inside it, then click only the Tonight's
 * training control. The shell accordion - not the harness - has to close
 * More and rescue focus.
 */
export async function focusSwap(page: PageLike): Promise<ActionOutcome> {
  const more = page.locator(".overflow-toggle")
  const dock = page.locator(".ribbon-train")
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
      reason: "the Tonight's training control is not visible",
    }
  }
  // A real click would focus the training control itself and hide the
  // stand-in evidence; dispatch the same bubbled event without moving focus.
  await page.evaluate(() => {
    const head = document.querySelector(".ribbon-train")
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
        document
          .querySelector(".ribbon-train")
          ?.getAttribute("aria-expanded") === "true",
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
 * Open the partner folio and the More panel on desktop without the harness's
 * close-others step, then focus a control inside More. On the phone tier the
 * accordion keeps the folio (higher priority) and folds More away, so focus
 * has to be rescued onto a visible survivor.
 */
export async function focusHiddenControl(
  page: PageLike,
): Promise<ActionOutcome> {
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
    click(".pet-segment")
    click(".overflow-toggle")
  })
  await page.waitForFunction(
    () =>
      document.querySelector(".pet-segment")?.getAttribute("aria-expanded") ===
        "true" &&
      document
        .querySelector(".overflow-toggle")
        ?.getAttribute("aria-expanded") === "true",
    null,
    { timeout: 5000 },
  )
  const result = await page.evaluate(() => {
    const button = document.querySelector<HTMLElement>(".hud-overflow button")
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
