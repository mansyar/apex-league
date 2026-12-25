/// <reference lib="dom" />
/**
 * In-process observations for the mature-ranch, accordion and modal scenarios.
 */

import type { PageLike } from "./browser"
import type { PanelKey, PanelView, RanchObservation } from "./ranch"

/** The probe-visible subset of the mature ranch state; the runner fills the rest. */
export type RanchProbeState = Pick<
  RanchObservation,
  | "starterOverlay"
  | "day"
  | "stage"
  | "generation"
  | "lineageVisible"
  | "hudNodes"
  | "graduateVisible"
  | "calloutVisible"
  | "tier"
  | "cupOpen"
  | "cupScreen"
  | "cupReady"
  | "giftPending"
  | "rewardText"
  | "stableCount"
>

export interface RanchProbe {
  readonly panels: Record<PanelKey, PanelView>
  readonly pickerVisible: boolean
  readonly focusHidden: boolean
  readonly focusLabel: string
  readonly focusOnBody: boolean
  readonly focusVisible: boolean
  readonly focusFocusable: boolean
  readonly modal: {
    readonly open: boolean
    readonly label: string | null
    readonly ariaModal: boolean
    readonly focusInModal: boolean
    readonly focusHidden: boolean
    readonly focusLabel: string
    readonly scrimHit: boolean
    readonly backgroundCount: number
    readonly inertCount: number
    readonly ariaHiddenCount: number
    readonly restoredCount: number
  }
  readonly ranch: RanchProbeState
  readonly layout: {
    readonly clientWidth: number
    readonly scrollWidth: number
    readonly horizontalOverflow: boolean
  }
  readonly viewport: { readonly width: number; readonly height: number }
}

export async function ranchProbePage(page: PageLike): Promise<RanchProbe> {
  return await page.evaluate(() => {
    const one = <T extends Element = HTMLElement>(selector: string) =>
      document.querySelector<T>(selector)
    const all = <T extends Element = HTMLElement>(selector: string) =>
      Array.from(document.querySelectorAll<T>(selector))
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
    const labelOf = (node: Element | null) => {
      if (!node) return ""
      return (
        node.getAttribute("aria-label") ||
        (node.textContent || "").trim().slice(0, 40)
      )
    }
    const panelView = (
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
        toggleRect: rectOf(toggle),
        toggleFocused: Boolean(toggle && active === toggle),
        focusInside: Boolean(root && active && root.contains(active)),
      }
    }
    const panels = {
      creature: panelView(
        ".pet-folio",
        ".pet-segment",
        (root) => !root.classList.contains("is-hidden"),
      ),
      overflow: panelView(
        ".hud-overflow",
        ".overflow-toggle",
        (root) => !root.classList.contains("is-hidden"),
      ),
      dock: panelView(
        ".picker",
        ".ribbon-train",
        (root) => getComputedStyle(root).display !== "none",
      ),
    }
    // Spar is the ranch-reachable modal that really isolates its background.
    const modalRoot =
      all(".kit-modal, .spar-overlay").find(visible) ?? one(".spar-overlay")
    const modalBox =
      modalRoot?.querySelector(".kit-modal-box, .spar-panel") ?? null
    const scrimTop = document.elementFromPoint(6, 6)
    const scrimHit = Boolean(modalRoot && scrimTop === modalRoot)
    const app = one("#app")
    const background: HTMLElement[] = app
      ? Array.from(app.children)
          .map((node) => node as HTMLElement)
          .filter(
            (node) =>
              node !== modalRoot && !node.classList.contains("is-hidden"),
          )
      : []
    const inertCount = background.filter((node) => node.inert === true).length
    const ariaHiddenCount = background.filter(
      (node) => node.getAttribute("aria-hidden") === "true",
    ).length
    const restoredCount = background.filter(
      (node) =>
        node.inert !== true && node.getAttribute("aria-hidden") !== "true",
    ).length
    const label = (() => {
      if (!modalRoot) return null
      const labelledBy = modalRoot.getAttribute("aria-labelledby")
      if (labelledBy) {
        return (one(`#${labelledBy}`)?.textContent ?? "").trim() || null
      }
      return labelOf(modalRoot) || null
    })()
    const active = document.activeElement
    const modal = {
      open: Boolean(modalRoot && visible(modalRoot)),
      label,
      ariaModal: modalRoot?.getAttribute("aria-modal") === "true",
      focusInModal: Boolean(modalBox && active && modalBox.contains(active)),
      focusHidden: Boolean(
        active &&
          active !== document.body &&
          active.getClientRects().length === 0,
      ),
      focusLabel: labelOf(active),
      scrimHit,
      backgroundCount: background.length,
      inertCount,
      ariaHiddenCount,
      restoredCount,
    }
    const cupScreen =
      all(".cup-screen:not(.is-hidden)")
        .map((node) => node.className.match(/cup-screen-(\w+)/)?.[1] ?? null)
        .find((name) => name !== null) ?? null
    const doc = document.documentElement
    const dayText = (one(".score-day-num")?.textContent ?? "").trim()
    const generationMatch = (one(".lineage-meta")?.textContent ?? "").match(
      /Gen\s+(\d+)/,
    )
    const hudRoots = all(
      ".hud-identity, .hud-day-meter, .hud-rail, .compass-wrap",
    )
    const visibleNodes = new Set<Element>()
    for (const root of hudRoots) {
      for (const element of root.querySelectorAll("*")) {
        const rect = element.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) visibleNodes.add(element)
      }
    }
    const hudNodes = visibleNodes.size
    return {
      panels,
      pickerVisible: visible(one(".picker")),
      focusHidden: Boolean(
        active &&
          active !== document.body &&
          active.getClientRects().length === 0,
      ),
      focusLabel: labelOf(active),
      focusOnBody: !active || active === document.body,
      focusVisible: Boolean(
        active &&
          active !== document.body &&
          active.getClientRects().length > 0 &&
          getComputedStyle(active).visibility !== "hidden",
      ),
      focusFocusable: Boolean(
        active &&
          active !== document.body &&
          typeof active.matches === "function" &&
          active.matches(
            "a[href], button, input, select, textarea, [tabindex]",
          ),
      ),
      modal,
      ranch: {
        starterOverlay: all(".starter-overlay").some(
          (node) =>
            !node.classList.contains("graduation-overlay") && visible(node),
        ),
        day: /^\d+$/.test(dayText) ? Number(dayText) : null,
        stage:
          one(
            ".pet-folio .creature-chips > .kit-badge:not(.creature-form)",
          )?.textContent?.trim() ?? null,
        generation: generationMatch ? Number(generationMatch[1]) : 0,
        lineageVisible: all(".lineage-meta").some((node) => visible(node)),
        hudNodes,
        graduateVisible: visible(one(".dock-graduate")),
        calloutVisible: visible(one(".hud-callout")),
        tier: (one(".score-ladder-rank")?.textContent ?? "").trim(),
        cupOpen: Boolean(one(".cup-overlay:not(.is-hidden)")),
        cupScreen,
        cupReady: Boolean(one(".cup-button:not(.is-hidden):not([disabled])")),
        giftPending: all(".gift-chip").some(
          (node) => !node.classList.contains("is-hidden"),
        ),
        rewardText: all(".cup-reward-row")
          .map((node) => (node.textContent ?? "").trim())
          .slice(0, 6),
        stableCount: all(".stable-list .stable-pet-action").length,
      },
      layout: {
        clientWidth: doc.clientWidth,
        scrollWidth: doc.scrollWidth,
        horizontalOverflow: doc.scrollWidth > doc.clientWidth + 1,
      },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    }
  })
}
