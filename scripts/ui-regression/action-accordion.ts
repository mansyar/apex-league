/// <reference lib="dom" />

import type { ActionOutcome } from "./action-outcome"
import { PANEL_ROOTS, TOGGLES } from "./action-panels"
import type { PageLike } from "./browser"
import { dismissCallout } from "./callout"
import type { MatrixRun, PanelKey, PanelObservation } from "./ranch"

export async function observePanel(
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
          ".pet-folio",
          ".pet-segment",
          (root) => !root.classList.contains("is-hidden"),
        ),
        overflow: view(
          ".hud-overflow",
          ".overflow-toggle",
          (root) => !root.classList.contains("is-hidden"),
        ),
        dock: view(
          ".picker",
          ".ribbon-train",
          (root) => getComputedStyle(root).display !== "none",
        ),
      },
      pickerVisible: visible(one(".picker")),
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

export async function accordionOrders(page: PageLike): Promise<ActionOutcome> {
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
      await dismissCallout(page)
    }
    const last = order[order.length - 1] ?? "dock"
    if (!(await closeToggle(last))) {
      return { rows, failed: `${last} toggle could not be closed` }
    }
    await page.waitForFunction(
      (args) => {
        const toggle = document.querySelector(args.toggle)
        if (toggle?.getAttribute("aria-expanded") === "true") return false
        const root = document.querySelector(args.root)
        if (!root) return true
        return getComputedStyle(root).display === "none"
      },
      { toggle: TOGGLES[last], root: PANEL_ROOTS[last] },
      { timeout: 3000 },
    )
    await dismissCallout(page)
    rows.push({ order, opens, close: await observePanel(page, last) })
  }
  return { rows, failed: null }
}
