/// <reference lib="dom" />
/**
 * Rendered contrast collector for the accessibility audit.
 *
 * Runs in-process through the injectable page adapter. It walks every visible
 * text node, aggregates by rendered style, resolves the effective background
 * through translucent ancestors against both scene extremes, and folds ancestor
 * opacity into the foreground so a dimmed token is measured as it renders.
 * Hover/focus overrides are resolved from `document.styleSheets` without
 * sampling any animation.
 */

import type { A11yPair, A11yState } from "./a11y-report"
import type { PageLike } from "./browser"

export interface A11yProbeResult {
  readonly pairs: A11yPair[]
  readonly skippedRules: string[]
}

export async function a11yProbePage(page: PageLike): Promise<A11yProbeResult> {
  return await page.evaluate(() => {
    interface Rgba {
      r: number
      g: number
      b: number
      a: number
    }
    interface Row {
      selector: string
      surface: string
      text: string
      color: string
      background: string
      ratio: number
      fontSize: number
      fontWeight: number
      large: boolean
      disabled: boolean
      state: A11yState
      count: number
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
    const MAX_TEXT = 40
    const MAX_SELECTOR_DEPTH = 5

    const skipped = new Set<string>()
    function skipRule(selector: string, reason: string): void {
      skipped.add(`${selector} — ${reason}`)
    }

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

    /** Split a CSS value on separators that are not inside parentheses. */
    function splitTopLevel(value: string, separator: string): string[] {
      const parts: string[] = []
      let depth = 0
      let current = ""
      for (const char of value) {
        if (char === "(") depth += 1
        if (char === ")") depth = Math.max(0, depth - 1)
        if (char === separator && depth === 0) {
          parts.push(current)
          current = ""
          continue
        }
        current += char
      }
      parts.push(current)
      return parts.map((part) => part.trim()).filter(Boolean)
    }

    /**
     * The single colour a background layer paints, or null when the layer is
     * not a uniform fill. A resolved `color-mix()` reaches computed styles as
     * `color(srgb …)`, and a stop position may trail the colour, so both forms
     * are accepted; anything else is reported through `skippedRules`.
     */
    function flatLayerColor(layer: string): Rgba | null {
      const text = layer
        .replace(/\s+(?:padding|border|content)-box\s*$/i, "")
        .trim()
      const gradient = /^linear-gradient\((.*)\)$/i.exec(text)
      if (!gradient) return null
      const colors: Rgba[] = []
      for (const arg of splitTopLevel(gradient[1] || "", ",")) {
        if (
          /^to\s/i.test(arg) ||
          /^[-+]?[\d.]+(?:deg|grad|rad|turn)$/i.test(arg)
        ) {
          continue
        }
        const color =
          parseColor(arg) ||
          parseColor(arg.replace(/\s+[-+]?[\d.]+(?:%|px|em|rem)\s*$/i, ""))
        if (!color) return null
        colors.push(color)
      }
      if (colors.length === 0) return null
      const first = colors[0]
      if (!first) return null
      for (const color of colors) {
        if (
          color.r !== first.r ||
          color.g !== first.g ||
          color.b !== first.b ||
          color.a !== first.a
        ) {
          return null
        }
      }
      return first
    }

    function backgroundCandidates(element: Element, override?: string): Rgba[] {
      const layers: Rgba[] = []
      let node: Element | null = element
      let useOverride = Boolean(override)
      while (node && node.nodeType === 1) {
        const style = getComputedStyle(node)
        if (useOverride) {
          const color = parseColor(override)
          if (color && color.a > 0) layers.push(color)
          useOverride = false
        } else {
          // The first image layer paints on top, so push in paint order and
          // composite bottom-up below; background-color sits under all images.
          const image = style.backgroundImage
          if (image && image !== "none") {
            for (const layer of splitTopLevel(image, ",")) {
              const color = flatLayerColor(layer)
              if (color) {
                if (color.a > 0) layers.push(color)
              } else {
                skipRule(
                  selectorOf(node),
                  `unresolved background layer ${layer.slice(0, 60)}`,
                )
              }
            }
          }
          const color = parseColor(style.backgroundColor)
          if (color && color.a > 0) layers.push(color)
        }
        node = node.parentElement
      }
      let flat: Rgba = { ...TRANSPARENT }
      for (let index = layers.length - 1; index >= 0; index -= 1) {
        const layer = layers[index]
        if (layer) flat = composite(layer, flat)
      }
      if (flat.a >= 1) return [flat]
      // The chain ends at the scene: judge both extremes and keep the worse.
      return [composite(flat, BLACK), composite(flat, WHITE)]
    }

    function measure(
      element: Element,
      override?: { color?: string; background?: string },
    ): {
      ratio: number
      color: Rgba
      background: Rgba
      fontSize: number
      fontWeight: number
      large: boolean
    } | null {
      const style = getComputedStyle(element)
      const opacity = opacityOf(element)
      const rawColor = override?.color ? override.color : style.color
      const parsed = parseColor(rawColor) || BLACK
      const foreground = normalize({ ...parsed, a: parsed.a * opacity })
      const candidates = backgroundCandidates(
        element,
        override?.background ? override.background : undefined,
      )
      let best: { ratio: number; color: Rgba; background: Rgba } | null = null
      for (const candidate of candidates) {
        const color = composite(foreground, candidate)
        const ratio = contrast(color, candidate)
        if (best === null || ratio < best.ratio) {
          best = { ratio, color, background: candidate }
        }
      }
      if (!best) return null
      const fontSize = Number.parseFloat(style.fontSize)
      const weightText = style.fontWeight
      const fontWeight =
        weightText === "bold"
          ? 700
          : weightText === "normal"
            ? 400
            : parseInt(weightText, 10) || 400
      return {
        ...best,
        fontSize: Number.isFinite(fontSize)
          ? Math.round(fontSize * 100) / 100
          : 0,
        fontWeight,
        large: isLarge(fontSize, fontWeight),
      }
    }

    function isDisabled(element: Element): boolean {
      return Boolean(
        element.closest('[disabled], [aria-disabled="true"], .is-disabled'),
      )
    }

    function isSelected(element: Element): boolean {
      return Boolean(
        element.closest(
          '[aria-selected="true"], [aria-pressed="true"], .is-selected',
        ),
      )
    }

    const textEntries: { element: Element; text: string }[] = []
    const countByElement = new Map<Element, number>()
    const sampleByElement = new Map<Element, string>()
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    )
    let current = walker.nextNode()
    while (current) {
      if (visibleTextNode(current)) {
        const element = current.parentElement
        if (element) {
          const text = (current.nodeValue || "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, MAX_TEXT)
          textEntries.push({ element, text })
          countByElement.set(element, (countByElement.get(element) || 0) + 1)
          if (!sampleByElement.has(element)) sampleByElement.set(element, text)
        }
      }
      current = walker.nextNode()
    }

    const rows = new Map<string, Row>()
    function add(pair: Row): void {
      const key = [
        pair.selector,
        pair.color,
        pair.background,
        pair.fontSize,
        pair.fontWeight,
        pair.disabled,
        pair.state,
      ].join("|")
      const existing = rows.get(key)
      if (existing) {
        existing.count += pair.count
        return
      }
      rows.set(key, pair)
    }

    for (const entry of textEntries) {
      const measured = measure(entry.element)
      if (!measured) continue
      add({
        selector: selectorOf(entry.element),
        surface: surfaceOf(entry.element),
        text: entry.text,
        color: cssColor(measured.color),
        background: cssColor(measured.background),
        ratio: measured.ratio,
        fontSize: measured.fontSize,
        fontWeight: measured.fontWeight,
        large: measured.large,
        disabled: isDisabled(entry.element),
        state: isSelected(entry.element) ? "selected" : "default",
        count: 1,
      })
    }

    function resolveValue(element: Element, raw: string): string | null {
      let value = raw.trim()
      if (!value) return null
      const style = getComputedStyle(element)
      for (let step = 0; step < 8 && value.includes("var("); step += 1) {
        value = value.replace(
          /var\(\s*(--[^,)]+?)\s*(?:,\s*([^)]*))?\)/g,
          (_whole: string, name: string, fallback: string | undefined) => {
            const token = style.getPropertyValue(name).trim()
            return token || (fallback || "").trim()
          },
        )
      }
      return value.includes("var(") ? null : value
    }

    function resolveColor(element: Element, raw: string): string | null {
      const value = resolveValue(element, raw)
      if (value === null) return null
      const lower = value.toLowerCase()
      if (lower === "currentcolor") return getComputedStyle(element).color
      if (lower === "inherit") {
        const parent = element.parentElement
        return parent ? getComputedStyle(parent).color : null
      }
      return value
    }

    const STATE_PATTERN =
      /:hover(?![\w-])|:focus-visible(?![\w-])|:focus(?![\w-])/

    function stateOf(selector: string): A11yState | null {
      if (/:focus-visible(?![\w-])/.test(selector)) return "focus-visible"
      if (/:focus(?![\w-])/.test(selector)) return "focus"
      if (/:hover(?![\w-])/.test(selector)) return "hover"
      return null
    }

    function addStateRows(selector: string, rule: CSSStyleRule): void {
      const state = stateOf(selector)
      if (state === null) return
      const base = selector
        .replace(/:(?:focus-visible|focus|hover)(?![\w-])/g, "")
        .trim()
      if (!base) {
        skipRule(selector, "no target element")
        return
      }
      if (base.includes("::")) {
        skipRule(selector, "pseudo-element")
        return
      }
      if (base.includes(":")) {
        skipRule(selector, "unsupported pseudo-class")
        return
      }
      let elements: Element[]
      try {
        elements = Array.from(document.querySelectorAll(base))
      } catch (_error) {
        skipRule(selector, "selector could not be matched")
        return
      }
      if (elements.length === 0) return
      const rawColor = rule.style.getPropertyValue("color")
      const rawBackground = rule.style.getPropertyValue("background-color")
      if (!rawColor && !rawBackground) return
      for (const element of elements) {
        // The rule's colour applies to this element's own text. Descendants
        // with their own colour keep their default rows; do not borrow the
        // parent's hover colour for text that does not receive it.
        const ownText =
          (countByElement.get(element) || 0) > 0
            ? sampleByElement.get(element) || ""
            : ""
        if (!ownText) {
          skipRule(selector, "hover colour inherited by descendants")
          continue
        }
        const color = rawColor ? resolveColor(element, rawColor) : ""
        const background = rawBackground
          ? resolveValue(element, rawBackground)
          : ""
        if (rawColor && color === null) {
          skipRule(selector, "unresolved color")
          continue
        }
        if (rawBackground && background === null) {
          skipRule(selector, "unresolved background")
          continue
        }
        if (color && !parseColor(color)) {
          skipRule(selector, `unsupported color ${color}`)
          continue
        }
        if (background && !parseColor(background)) {
          skipRule(selector, `unsupported background ${background}`)
          continue
        }
        const measured = measure(element, {
          color: color ?? "",
          background: background ?? "",
        })
        if (!measured) continue
        add({
          selector: selectorOf(element),
          surface: surfaceOf(element),
          text: ownText,
          color: cssColor(measured.color),
          background: cssColor(measured.background),
          ratio: measured.ratio,
          fontSize: measured.fontSize,
          fontWeight: measured.fontWeight,
          large: measured.large,
          disabled: isDisabled(element),
          state,
          count: 1,
        })
      }
    }

    function collectRule(rule: CSSRule): void {
      // A style rule exposes an empty but truthy `cssRules` list, so the
      // selector branch has to come first; only grouping rules carry nested
      // rules worth recursing into.
      const styleRule = rule as CSSStyleRule
      if (typeof styleRule.selectorText === "string" && styleRule.style) {
        if (STATE_PATTERN.test(styleRule.selectorText)) {
          for (const selector of styleRule.selectorText.split(",")) {
            addStateRows(selector.trim(), styleRule)
          }
        }
        return
      }
      let nested: CSSRuleList | null = null
      try {
        nested = (rule as CSSGroupingRule).cssRules
      } catch (_error) {
        nested = null
      }
      if (!nested || nested.length === 0) return
      if (typeof CSSMediaRule !== "undefined" && rule instanceof CSSMediaRule) {
        const condition = rule.conditionText || rule.media.mediaText
        if (!window.matchMedia(condition).matches) return
      }
      for (const child of Array.from(nested)) collectRule(child)
    }

    const sheets = Array.from(document.styleSheets)
    for (let index = 0; index < sheets.length; index += 1) {
      const sheet = sheets[index]
      if (!sheet) continue
      let rules: CSSRuleList
      try {
        rules = sheet.cssRules
      } catch (_error) {
        skipRule(`stylesheet ${index}`, "cross-origin stylesheet")
        continue
      }
      for (const rule of Array.from(rules)) collectRule(rule)
    }

    const pairs = Array.from(rows.values()).sort((left, right) => {
      if (left.surface !== right.surface) {
        return left.surface < right.surface ? -1 : 1
      }
      if (left.selector !== right.selector) {
        return left.selector < right.selector ? -1 : 1
      }
      if (left.state !== right.state) {
        return left.state < right.state ? -1 : 1
      }
      if (left.color !== right.color) return left.color < right.color ? -1 : 1
      if (left.background !== right.background) {
        return left.background < right.background ? -1 : 1
      }
      return 0
    })
    return { pairs, skippedRules: Array.from(skipped).sort() }
  })
}
