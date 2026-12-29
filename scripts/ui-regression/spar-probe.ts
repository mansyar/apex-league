/// <reference lib="dom" />
/**
 * In-process observations for the spar-arena scenario.
 */

import type { ActionOutcome } from "./action-outcome"
import type { PageLike } from "./browser"
import type { SparObservation } from "./spar"

/** A rendered element's rounded viewport bounding box. */
export interface ArenaBox {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly width: number
  readonly height: number
}

/** Sibling battle-HUD layers that must never share screen space (AC-4). */
export const ARENA_OVERLAY_SELECTORS = [
  ".battle-hud-lower",
  ".spar-chips",
  ".cup-battle-chips",
  ".cup-boss-intro",
  ".hud-rail",
  ".battle-plate-left",
  ".battle-plate-right",
  ".battle-hud-vs",
  '.live-modal[data-status="fighting"] .live-box',
] as const

export type ArenaOverlaySelector = (typeof ARENA_OVERLAY_SELECTORS)[number]

/** Every unordered pair of overlay layers AC-4 requires to stay disjoint. */
export const ARENA_COLLISION_PAIRS: readonly (readonly [
  ArenaOverlaySelector,
  ArenaOverlaySelector,
])[] = ARENA_OVERLAY_SELECTORS.flatMap((a, i) =>
  ARENA_OVERLAY_SELECTORS.slice(i + 1).map((b) => [a, b] as const),
)

/** Interactive arena controls, including Cup and mobile battle controls (AC-4). */
export const ARENA_TOUCH_SELECTORS = [
  ".spar-pause",
  ".spar-fast",
  ".spar-replay",
  ".spar-log-toggle",
  ".spar-close",
  ".cup-pause",
  ".cup-speed",
  ".cup-replay",
  ".cup-close",
  ".hud-rail > .settings-chip",
  ".hud-rail > .kit-chip",
  ".live-close",
  '.live-modal[data-status="fighting"] .live-match-controls .live-ghost',
] as const

/** Minimum width and height of every interactive arena control, in px. */
export const ARENA_TOUCH_MIN_PX = 44

export interface ArenaLayoutObservation {
  readonly viewport: { readonly width: number; readonly height: number }
  readonly touch: boolean
  readonly boxes: Readonly<Record<string, ArenaBox | null>>
  readonly targets: Readonly<Record<string, ArenaBox | null>>
}

function boxesOverlap(a: ArenaBox | null, b: ArenaBox | null): boolean {
  if (
    !a ||
    !b ||
    a.width <= 0 ||
    a.height <= 0 ||
    b.width <= 0 ||
    b.height <= 0
  ) {
    return false
  }
  return !(
    a.right <= b.left ||
    b.right <= a.left ||
    a.bottom <= b.top ||
    b.bottom <= a.top
  )
}

/**
 * Pure layout guard shared by the live UI matrix and the arena evidence probe:
 * any sibling-overlay intersection or undersized arena control is a violation.
 */
export function arenaLayoutViolations(obs: ArenaLayoutObservation): string[] {
  const found: string[] = []
  for (const [a, b] of ARENA_COLLISION_PAIRS) {
    if (boxesOverlap(obs.boxes[a] ?? null, obs.boxes[b] ?? null)) {
      found.push(`arena overlay collision between ${a} and ${b}`)
    }
  }
  for (const selector of ARENA_TOUCH_SELECTORS) {
    const box = obs.targets[selector]
    if (!box || box.width <= 0 || box.height <= 0) continue
    if (box.width < ARENA_TOUCH_MIN_PX || box.height < ARENA_TOUCH_MIN_PX) {
      found.push(
        `${selector} touch target is ${box.width}x${box.height} px, below ${ARENA_TOUCH_MIN_PX} px`,
      )
    }
  }
  return found
}

/** Measure all AC-4 overlay boxes and arena control boxes in the live DOM. */
export async function arenaLayoutProbePage(
  page: PageLike,
): Promise<ArenaLayoutObservation> {
  return await page.evaluate(
    (arg: { overlays: readonly string[]; targets: readonly string[] }) => {
      const boxOf = (selector: string): ArenaBox | null => {
        const node = document.querySelector<HTMLElement>(selector)
        if (!node) return null
        const style = getComputedStyle(node)
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          node.hidden
        ) {
          return null
        }
        const rect = node.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return null
        return {
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          right: Math.round(rect.right),
          bottom: Math.round(rect.bottom),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        }
      }
      return {
        viewport: { width: window.innerWidth, height: window.innerHeight },
        touch: window.matchMedia("(pointer: coarse)").matches,
        boxes: Object.fromEntries(
          arg.overlays.map((selector) => [selector, boxOf(selector)]),
        ),
        targets: Object.fromEntries(
          arg.targets.map((selector) => [selector, boxOf(selector)]),
        ),
      }
    },
    { overlays: ARENA_OVERLAY_SELECTORS, targets: ARENA_TOUCH_SELECTORS },
  )
}

/**
 * Measure the live Cup battle HUD from the moment `.cup-battle-chips` becomes
 * visible, including the boss-intro lower-third when present. Returns the
 * number of battle layouts sampled; zero means the live battle was never seen.
 */
export async function probeCupBattleLayout(
  page: PageLike,
  found: string[],
  timeoutMs = 120_000,
): Promise<number> {
  await page.waitForFunction(
    () => {
      const chips = document.querySelector(".cup-battle-chips")
      return Boolean(
        chips &&
          !chips.classList.contains("is-hidden") &&
          chips.getBoundingClientRect().width > 0,
      )
    },
    null,
    { timeout: timeoutMs },
  )
  let samples = 0
  const record = async (): Promise<void> => {
    const obs = await arenaLayoutProbePage(page)
    for (const violation of arenaLayoutViolations(obs)) {
      if (!found.includes(violation)) found.push(violation)
    }
    samples += 1
  }
  await record()
  // A boss final layers the extra `.cup-boss-intro` lower-third; measure it
  // while open and again after it clears.
  if (
    await page.evaluate(() =>
      Boolean(document.querySelector(".cup-boss-intro:not(.is-hidden)")),
    )
  ) {
    await page
      .waitForFunction(
        () => {
          const node = document.querySelector(".cup-boss-intro")
          return (
            !node ||
            node.classList.contains("is-hidden") ||
            node.getBoundingClientRect().width <= 0
          )
        },
        null,
        { timeout: 15_000 },
      )
      .catch(() => null)
    await record()
  }
  return samples
}

/**
 * Run a real Cup action while probing every live battle layout it renders.
 * A played Cup that never showed the battle HUD is itself a scenario failure.
 */
export async function probeCupBattleWhile(
  page: PageLike,
  found: string[],
  play: () => Promise<ActionOutcome>,
  timeoutMs = 120_000,
): Promise<ActionOutcome> {
  const probe = probeCupBattleLayout(page, found, timeoutMs).catch(() => 0)
  const outcome = await play()
  const samples = await probe
  if (outcome.played && samples === 0) {
    found.push("no live Cup battle layout was probed")
  }
  return outcome
}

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
