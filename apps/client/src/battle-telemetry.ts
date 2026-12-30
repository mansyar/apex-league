/**
 * Battle telemetry DOM overlay (FR-4, FR-5, NFR-4).
 *
 * Manages a capped `pointer-events: none` floating popup pool (FIFO eviction
 * so rapid 2x/4x exchanges never bloat the DOM) and at most one brief
 * element-tinted move cut-in banner per fighter side.
 */

import {
  type CutInView,
  formatPopup,
  type PopupFormatInput,
  type TelemetrySide,
  type ViewportAnchor,
} from "./battle-telemetry-parts"

/** Maximum simultaneous floating damage popups inside the overlay layer. */
export const MAX_ACTIVE_POPUPS = 12

const POPUP_TTL_MS = 1050
const CUTIN_TTL_MS = 1350
const JITTER_X_PCT = [-6, 6, -3, 3, 0] as const

interface ActiveEntry {
  readonly el: HTMLElement
  readonly cleanup: () => void
}

export interface BattleTelemetryPopupInput extends PopupFormatInput {
  readonly side: TelemetrySide
  readonly anchor: ViewportAnchor
}

export interface BattleTelemetryOverlay {
  readonly root: HTMLDivElement
  readonly activePopupCount: number
  readonly activeCutInCount: number
  showPopup(input: BattleTelemetryPopupInput): HTMLElement
  showCutIn(cutIn: CutInView, anchor: ViewportAnchor): HTMLElement
  clear(): void
  dispose(): void
}

/**
 * Mounts a read-only `.battle-telemetry-layer` inside `host` to display
 * projected floating damage popups and special move cut-in banners.
 */
export function createBattleTelemetryOverlay(
  host: HTMLElement,
): BattleTelemetryOverlay {
  const root = document.createElement("div")
  root.className = "battle-telemetry-layer"
  root.setAttribute("aria-hidden", "true")
  host.append(root)

  const popups: ActiveEntry[] = []
  const cutIns = new Map<TelemetrySide, ActiveEntry>()
  let jitterCursor = 0

  const trackEntry = (
    el: HTMLElement,
    ttlMs: number,
    onDone: () => void,
  ): ActiveEntry => {
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const handleEnd = (): void => {
      cleanup()
    }

    const cleanup = (): void => {
      if (settled) return
      settled = true
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
      el.removeEventListener?.("animationend", handleEnd)
      el.remove()
      onDone()
    }

    el.addEventListener?.("animationend", handleEnd)
    timer = setTimeout(cleanup, ttlMs)
    return { el, cleanup }
  }

  const removePopupEntry = (entry: ActiveEntry): void => {
    const idx = popups.indexOf(entry)
    if (idx >= 0) popups.splice(idx, 1)
  }

  const showPopup = (input: BattleTelemetryPopupInput): HTMLElement => {
    while (popups.length >= MAX_ACTIVE_POPUPS) {
      const oldest = popups[0]
      if (!oldest) break
      oldest.cleanup()
    }

    const view = formatPopup(input)
    const el = document.createElement("div")
    el.className = view.className
    el.setAttribute("data-side", String(input.side))
    el.style.left = `${input.anchor.xPct}%`
    el.style.top = `${input.anchor.yPct}%`

    const jitterPct = JITTER_X_PCT[jitterCursor % JITTER_X_PCT.length] ?? 0
    jitterCursor += 1
    el.style.setProperty("--bt-jitter-x", `${jitterPct}%`)

    const value = document.createElement("span")
    value.className = "bt-popup-value"
    value.textContent = view.valueText
    el.append(value)

    if (view.tagText) {
      const tag = document.createElement("span")
      tag.className = "bt-popup-tag"
      tag.textContent = view.tagText
      el.append(tag)
    }

    if (view.extraTag) {
      const subtag = document.createElement("span")
      subtag.className = "bt-popup-subtag"
      subtag.textContent = view.extraTag
      el.append(subtag)
    }

    const entry = trackEntry(el, POPUP_TTL_MS, () => {
      removePopupEntry(entry)
    })
    popups.push(entry)
    root.append(el)
    return el
  }

  const showCutIn = (cutIn: CutInView, anchor: ViewportAnchor): HTMLElement => {
    const existing = cutIns.get(cutIn.side)
    if (existing) existing.cleanup()

    const el = document.createElement("div")
    el.className = cutIn.className
    el.textContent = cutIn.label
    el.style.left = `${anchor.xPct}%`
    el.style.top = `${anchor.yPct}%`
    el.style.setProperty("--hue", String(cutIn.hue))

    const entry = trackEntry(el, CUTIN_TTL_MS, () => {
      if (cutIns.get(cutIn.side) === entry) {
        cutIns.delete(cutIn.side)
      }
    })
    cutIns.set(cutIn.side, entry)
    root.append(el)
    return el
  }

  const clear = (): void => {
    for (const entry of [...popups]) entry.cleanup()
    for (const entry of [...cutIns.values()]) entry.cleanup()
  }

  const dispose = (): void => {
    clear()
    root.remove()
  }

  return {
    root,
    get activePopupCount() {
      return popups.length
    },
    get activeCutInCount() {
      return cutIns.size
    },
    showPopup,
    showCutIn,
    clear,
    dispose,
  }
}
