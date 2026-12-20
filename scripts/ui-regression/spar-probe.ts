/// <reference lib="dom" />
/**
 * In-process observations for the spar-arena scenario.
 */

import type { PageLike } from "./browser"
import type { SparObservation } from "./spar"

export async function sparProbePage(page: PageLike): Promise<SparObservation> {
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
    const tactic = (node: Element) => ({
      label: (
        (node.querySelector(".spar-tactic-label")?.textContent ?? "") ||
        ""
      )
        .trim()
        .slice(0, 40),
      on: node.classList.contains("on"),
      visible: visible(node),
      hit: hit(node),
    })
    const rule = (node: Element) => ({
      label: ((node.textContent ?? "") || "").trim().slice(0, 40),
      on: node.classList.contains("on"),
      visible: visible(node),
      hit: hit(node),
    })
    const app = one("#app")
    const plate = one(".compass-ribbon")
    const overlay = one(".spar-overlay")
    const panel = one(".spar-panel")
    const footer = one(".spar-start-footer")
    const start = one(".spar-start")
    const hud = one(".battle-hud")
    const exit = one(".spar-close")
    const fast = one(".spar-fast")
    const active = document.activeElement
    const labelledBy = overlay?.getAttribute("aria-labelledby") ?? null
    const doc = document.documentElement
    return {
      arena: Boolean(app?.classList.contains("app-in-arena")),
      overlayOpen: Boolean(overlay && visible(overlay)),
      panelVisible: visible(panel),
      dialogLabel: (
        (labelledBy ? (one(`#${labelledBy}`)?.textContent ?? "") : "") || ""
      ).trim(),
      ariaModal: overlay?.getAttribute("aria-modal") === "true",
      focusInPanel: Boolean(panel && active && panel.contains(active)),
      footerVisible: visible(footer),
      footerRect: rectOf(footer),
      startVisible: visible(start),
      startHit: hit(start),
      startRect: rectOf(start),
      summary: (
        (footer?.querySelector(".spar-start-summary")?.textContent ?? "") ||
        ""
      ).trim(),
      tactics: all(".spar-tactic").map(tactic),
      rules: all(".spar-rule").map(rule),
      hudVisible: visible(hud),
      hudRect: rectOf(hud),
      plates: all(".battle-plate").map((node) => ({
        side: node.classList.contains("battle-plate-left")
          ? "left"
          : node.classList.contains("battle-plate-right")
            ? "right"
            : "other",
        visible: visible(node),
        rect: rectOf(node),
      })),
      exitVisible: visible(exit),
      exitHit: hit(exit),
      exitRect: rectOf(exit),
      fastVisible: visible(fast),
      fastPressed: fast?.getAttribute("aria-pressed") === "true",
      chipsVisible: visible(one(".spar-chips")),
      calloutVisible: visible(one(".hud-callout")),
      returnFocusLabel: labelOf(active),
      ranchHudVisible: visible(plate),
      overflow: doc.scrollWidth > doc.clientWidth + 1,
      viewport: { width: window.innerWidth, height: window.innerHeight },
    }
  })
}
