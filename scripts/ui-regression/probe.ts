/// <reference lib="dom" />
/**
 * The page probe the UI-regression harness polls in-process.
 *
 * Keeps the smoke probe's boot/draft signals and adds the layout, touch and
 * care signals the responsive matrix asserts against the Espresso shell.
 * It runs through the injectable page adapter, in-process, with no generated
 * snippet files.
 */

import type { Probe } from "../smoke/smoke"
import type { PageLike } from "./browser"

export interface CareControl {
  readonly name: string
  readonly state: string
  readonly ready: boolean
  readonly disabled: boolean
  readonly visible: boolean
  readonly hitTestable: boolean
  readonly width: number
  readonly height: number
}

export interface StarterCard {
  readonly name: string
  readonly visible: boolean
  readonly hitTestable: boolean
  readonly width: number
  readonly height: number
}

export interface UiProbe extends Probe {
  readonly starter: { readonly cards: StarterCard[] }
  readonly viewport: { readonly width: number; readonly height: number }
  readonly layout: {
    readonly clientWidth: number
    readonly scrollWidth: number
    readonly horizontalOverflow: boolean
  }
  readonly media: { readonly coarsePointer: boolean; readonly noHover: boolean }
  readonly creature: { readonly expanded: string | null }
  readonly dock: {
    readonly expanded: string | null
    readonly care: CareControl[]
  }
  readonly ap: { readonly total: number; readonly filled: number }
}

export async function probePage(page: PageLike): Promise<UiProbe> {
  return await page.evaluate(() => {
    const one = <T extends Element = HTMLElement>(selector: string) =>
      document.querySelector<T>(selector)
    const all = <T extends Element = HTMLElement>(selector: string) =>
      Array.from(document.querySelectorAll<T>(selector))
    const canvas = one("#app canvas")
    const box = canvas ? canvas.getBoundingClientRect() : null
    const shellRoots = all(
      ".hud-identity, .hud-day-meter, .hud-rail, .compass-wrap",
    )
    const hud = one(".compass-ribbon") && one(".hud-rail")
    const visibleNodes = new Set<Element>()
    for (const root of shellRoots) {
      for (const element of root.querySelectorAll("*")) {
        const rect = element.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) visibleNodes.add(element)
      }
    }
    const hudNodes = visibleNodes.size
    // The graduation flow reuses `starter-overlay` for its own card row, so
    // the draft picker is the one without that extra class.
    const starterOverlay = all(".starter-overlay").some(
      (element) => !element.classList.contains("graduation-overlay"),
    )
    const doc = document.documentElement
    const care = all<HTMLButtonElement>(".compass-ribbon .care-btn").map(
      (button) => {
        const rect = button.getBoundingClientRect()
        const top = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        )
        const disabled =
          button.disabled || button.getAttribute("aria-disabled") === "true"
        const state =
          button.dataset.reason ?? button.getAttribute("aria-label") ?? ""
        return {
          name: (
            button.querySelector(".kit-button-name")?.textContent ?? ""
          ).trim(),
          state,
          ready: !disabled,
          disabled,
          visible: rect.width > 0 && rect.height > 0,
          hitTestable: Boolean(top && (top === button || button.contains(top))),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        }
      },
    )
    const starterCards = all<HTMLButtonElement>(".starter-overlay button").map(
      (button) => {
        const rect = button.getBoundingClientRect()
        const top = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        )
        return {
          name: (button.textContent ?? "").trim().slice(0, 40),
          visible: rect.width > 0 && rect.height > 0,
          hitTestable: Boolean(top && (top === button || button.contains(top))),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        }
      },
    )
    const pips = all(".hud-day-meter .ap-pips .ap-pip")
    const ribbon = one(".compass-ribbon")
    const ribbonVisible = Boolean(
      ribbon &&
        ribbon.getBoundingClientRect().width > 0 &&
        getComputedStyle(ribbon).display !== "none",
    )
    return {
      title: document.title,
      bootPlate: Boolean(one("#boot-plate")),
      starterOverlay,
      canvas: box
        ? { width: Math.round(box.width), height: Math.round(box.height) }
        : null,
      hudStack: Boolean(hud),
      hudNodes,
      starter: { cards: starterCards },
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      layout: {
        clientWidth: doc.clientWidth,
        scrollWidth: doc.scrollWidth,
        horizontalOverflow: doc.scrollWidth > doc.clientWidth + 1,
      },
      media: {
        coarsePointer: window.matchMedia("(pointer: coarse)").matches,
        noHover: window.matchMedia("(hover: none)").matches,
      },
      creature: {
        expanded: one(".pet-segment")?.getAttribute("aria-expanded") ?? null,
      },
      dock: {
        expanded: ribbonVisible ? "true" : null,
        care,
      },
      ap: {
        total: pips.length,
        filled: all(".hud-day-meter .ap-pips .ap-pip:not(.is-empty)").length,
      },
    }
  })
}
