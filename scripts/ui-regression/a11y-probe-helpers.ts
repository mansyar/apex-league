/// <reference lib="dom" />
import type { PageLike } from "./browser"

export interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

export interface A11yBaseHelpers {
  readonly TRANSPARENT: Rgba
  readonly BLACK: Rgba
  readonly WHITE: Rgba
  readonly normalize: (color: Rgba) => Rgba
  readonly parseColor: (value: unknown) => Rgba | null
  readonly cssColor: (color: Rgba) => string
  readonly composite: (foreground: Rgba, background: Rgba) => Rgba
  readonly contrast: (first: Rgba, second: Rgba) => number
  readonly isLarge: (fontSize: number, fontWeight: number) => boolean
  readonly opacityOf: (element: Element) => number
  readonly visibleTextNode: (node: Node) => boolean
  readonly selectorOf: (element: Element) => string
  readonly surfaceOf: (element: Element) => string
}

/**
 * Install the colour, visibility and selector helpers inside the page. The
 * probe runs as bare page expressions, so helpers cannot cross the evaluate
 * boundary as closures; installing them onto the page globals keeps one copy
 * of the contrast math shared by the text rows and the hover/focus rule scan.
 */
export async function installA11yBaseHelpers(page: PageLike): Promise<void> {
  await page.evaluate(() => {
    interface Rgba {
      r: number
      g: number
      b: number
      a: number
    }
    const TRANSPARENT: Rgba = { r: 0, g: 0, b: 0, a: 0 }
    const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 }
    const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 }
    const SURFACE_NAMES = [
      "ranch",
      "command-dock",
      "compass-ribbon",
      "pet-folio",
      "train-picker",
      "hud-overflow",
      "hud-whisper",
      "hud-callout",
      "hud-identity",
      "hud-day-meter",
      "hud-rail",
      "kit-modal",
    ]
    const SURFACE_PREFIXES = [
      "hud-",
      "compass-",
      "pet-",
      "spar-",
      "stable-",
      "handbook-",
      "detail-",
      "cup-",
      "starter-",
      "gift-",
      "hall-",
      "nursery-",
      "cloud-",
      "board-",
      "live-",
      "settings-",
      "recovery-",
      "import-",
      "reset-",
      "dialog-",
      "sheet-",
    ]
    const MAX_SELECTOR_DEPTH = 5
    const clamp = (value: number, min: number, max: number): number =>
      Math.min(max, Math.max(min, value))
    const roundAlpha = (value: number): number =>
      Math.round(clamp(value, 0, 1) * 1000) / 1000

    function normalize(color: Rgba): Rgba {
      return {
        r: Math.round(clamp(color.r, 0, 255)),
        g: Math.round(clamp(color.g, 0, 255)),
        b: Math.round(clamp(color.b, 0, 255)),
        a: roundAlpha(color.a),
      }
    }

    function channelComponent(token: string): number | null {
      if (token.endsWith("%")) {
        const percent = Number(token.slice(0, -1))
        return Number.isFinite(percent) ? (percent / 100) * 255 : null
      }
      const value = Number(token)
      return Number.isFinite(value) ? value : null
    }

    function alphaComponent(token: string): number | null {
      if (token.endsWith("%")) {
        const percent = Number(token.slice(0, -1))
        return Number.isFinite(percent) ? percent / 100 : null
      }
      const value = Number(token)
      return Number.isFinite(value) ? value : null
    }

    function parseColor(value: unknown): Rgba | null {
      if (typeof value !== "string") return null
      const text = value.trim()
      if (!text) return null
      if (text.toLowerCase() === "transparent") return { ...TRANSPARENT }
      const func = /^rgba?\((.*)\)$/i.exec(text)
      if (func) {
        const parts = (func[1] || "").split(/[\s,/]+/).filter(Boolean)
        if (parts.length < 3) return null
        const r = channelComponent(parts[0] ?? "")
        const g = channelComponent(parts[1] ?? "")
        const b = channelComponent(parts[2] ?? "")
        const a = parts.length > 3 ? alphaComponent(parts[3] ?? "") : 1
        if (r === null || g === null || b === null || a === null) return null
        return normalize({ r, g, b, a })
      }
      // Chromium resolves `color-mix()` to this serialisation in computed
      // styles, so parsing it covers the mixed tokens too.
      const srgb = /^color\(\s*srgb\s+(.*)\)$/i.exec(text)
      if (srgb) {
        const parts = (srgb[1] || "").split(/[\s/]+/).filter(Boolean)
        if (parts.length < 3) return null
        const channel = (token: string): number | null => {
          if (token.endsWith("%")) return channelComponent(token)
          const value = Number(token)
          return Number.isFinite(value) ? value * 255 : null
        }
        const r = channel(parts[0] ?? "")
        const g = channel(parts[1] ?? "")
        const b = channel(parts[2] ?? "")
        const a = parts.length > 3 ? alphaComponent(parts[3] ?? "") : 1
        if (r === null || g === null || b === null || a === null) return null
        return normalize({ r, g, b, a })
      }
      const hex = /^#([0-9a-f]{3,8})$/i.exec(text)
      if (!hex) return null
      const digits = hex[1] ?? ""
      if (digits.length === 3 || digits.length === 4) {
        const cells = digits.split("")
        const r = parseInt(`${cells[0]}${cells[0]}`, 16)
        const g = parseInt(`${cells[1]}${cells[1]}`, 16)
        const b = parseInt(`${cells[2]}${cells[2]}`, 16)
        const a =
          digits.length === 4 ? parseInt(`${cells[3]}${cells[3]}`, 16) / 255 : 1
        return normalize({ r, g, b, a })
      }
      if (digits.length === 6 || digits.length === 8) {
        const r = parseInt(digits.slice(0, 2), 16)
        const g = parseInt(digits.slice(2, 4), 16)
        const b = parseInt(digits.slice(4, 6), 16)
        const a =
          digits.length === 8 ? parseInt(digits.slice(6, 8), 16) / 255 : 1
        return normalize({ r, g, b, a })
      }
      return null
    }

    function cssColor(color: Rgba): string {
      const value = normalize(color)
      if (value.a >= 1) return `rgb(${value.r}, ${value.g}, ${value.b})`
      return `rgba(${value.r}, ${value.g}, ${value.b}, ${value.a})`
    }

    function composite(foreground: Rgba, background: Rgba): Rgba {
      const front = normalize(foreground)
      const back = normalize(background)
      const alpha = front.a + back.a * (1 - front.a)
      if (alpha === 0) return { ...TRANSPARENT }
      return normalize({
        r: (front.r * front.a + back.r * back.a * (1 - front.a)) / alpha,
        g: (front.g * front.a + back.g * back.a * (1 - front.a)) / alpha,
        b: (front.b * front.a + back.b * back.a * (1 - front.a)) / alpha,
        a: alpha,
      })
    }

    function linearChannel(channel: number): number {
      const value = channel / 255
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    }

    function luminance(color: Rgba): number {
      const value = normalize(color)
      return (
        0.2126 * linearChannel(value.r) +
        0.7152 * linearChannel(value.g) +
        0.0722 * linearChannel(value.b)
      )
    }

    function contrast(first: Rgba, second: Rgba): number {
      const a = luminance(first)
      const b = luminance(second)
      const light = Math.max(a, b)
      const dark = Math.min(a, b)
      return (light + 0.05) / (dark + 0.05)
    }

    function isLarge(fontSize: number, fontWeight: number): boolean {
      if (!Number.isFinite(fontSize)) return false
      return fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700)
    }

    function opacityOf(element: Element): number {
      let value = 1
      let node: Element | null = element
      while (node && node.nodeType === 1) {
        const opacity = Number.parseFloat(getComputedStyle(node).opacity)
        if (Number.isFinite(opacity)) value *= opacity
        node = node.parentElement
      }
      return value
    }

    /**
     * The standard visually-hidden recipe (`.ui-announcer`, `.kit-sr-only`):
     * out of layout, clipped, still in the accessibility tree. WCAG treats that
     * text as not presented visually, so measuring its colour would invent a
     * contrast failure. The clip requirement keeps ordinary absolutely
     * positioned text in scope.
     */
    function visuallyHidden(style: CSSStyleDeclaration): boolean {
      if (style.position !== "absolute") return false
      const width = Number.parseFloat(style.width)
      const height = Number.parseFloat(style.height)
      if (!Number.isFinite(width) || !Number.isFinite(height)) return false
      if (width > 1 || height > 1) return false
      if (style.overflow !== "hidden") return false
      const clipped =
        (style.clipPath && style.clipPath !== "none") ||
        (style.clip && style.clip !== "auto")
      return Boolean(clipped)
    }

    function visibleTextNode(node: Node): boolean {
      const element = node.parentElement
      if (!element) return false
      if (!node.nodeValue?.trim()) return false
      if (
        element.closest(
          '[aria-hidden="true"], [inert], script, style, noscript, canvas, template',
        )
      ) {
        return false
      }
      const own = getComputedStyle(element)
      if (own.display === "none") return false
      if (own.visibility === "hidden" || own.visibility === "collapse") {
        return false
      }
      let ancestor: Element | null = element
      while (ancestor && ancestor.nodeType === 1) {
        const style = getComputedStyle(ancestor)
        if (style.display === "none") return false
        const contentVisibility = (
          style as CSSStyleDeclaration & { contentVisibility?: string }
        ).contentVisibility
        if (contentVisibility === "hidden") return false
        if (Number.parseFloat(style.opacity) === 0) return false
        if (visuallyHidden(style)) return false
        ancestor = ancestor.parentElement
      }
      const range = document.createRange()
      range.selectNodeContents(node)
      return Array.from(range.getClientRects()).some(
        (rect) => rect.width > 0 && rect.height > 0,
      )
    }

    function surfaceClass(element: Element): string | null {
      for (const name of Array.from(element.classList)) {
        if (SURFACE_NAMES.includes(name)) return name
        if (SURFACE_PREFIXES.some((prefix) => name.startsWith(prefix))) {
          return name
        }
      }
      return null
    }

    function surfaceOf(element: Element): string {
      let node: Element | null = element
      while (node && node.nodeType === 1) {
        const name = surfaceClass(node)
        if (name) return `.${name}`
        node = node.parentElement
      }
      return "body"
    }

    function segmentOf(element: Element): string {
      const tag = element.tagName.toLowerCase()
      const id = element.id ? `#${element.id}` : ""
      const classes = Array.from(element.classList)
        .filter((name) => !name.startsWith("is-"))
        .slice(0, 2)
      let segment = tag + id + classes.map((name) => `.${name}`).join("")
      const parent = element.parentElement
      if (parent) {
        const sameTag = Array.from(parent.children).filter(
          (child) => child.tagName === element.tagName,
        )
        if (sameTag.length > 1) {
          segment += `:nth-of-type(${sameTag.indexOf(element) + 1})`
        }
      }
      return segment
    }

    function selectorOf(element: Element): string {
      const parts: string[] = []
      let node: Element | null = element
      let depth = 0
      while (
        node &&
        node.nodeType === 1 &&
        node !== document.body &&
        depth < MAX_SELECTOR_DEPTH
      ) {
        parts.unshift(segmentOf(node))
        if (surfaceClass(node)) break
        node = node.parentElement
        depth += 1
      }
      return parts.join(" > ") || "body"
    }
    const scope = globalThis as unknown as { __apexA11yBase?: unknown }
    scope.__apexA11yBase = {
      TRANSPARENT,
      BLACK,
      WHITE,
      normalize,
      parseColor,
      cssColor,
      composite,
      contrast,
      isLarge,
      opacityOf,
      visibleTextNode,
      selectorOf,
      surfaceOf,
    }
  })
}
