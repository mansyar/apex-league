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
 *
 * The in-page helpers live in `a11y-probe-helpers.ts` and
 * `a11y-probe-styles.ts`; the DOM snapshot itself is still collected in one
 * page expression so text and state rows see the same rendered frame.
 */

import type { A11yBaseHelpers } from "./a11y-probe-helpers"
import { installA11yBaseHelpers } from "./a11y-probe-helpers"
import type { A11yStyleHelpers } from "./a11y-probe-styles"
import { installA11yStyleHelpers } from "./a11y-probe-styles"
import type { A11yPair, A11yState } from "./a11y-report"
import type { PageLike } from "./browser"

export interface A11yProbeResult {
  readonly pairs: A11yPair[]
  readonly skippedRules: string[]
}

export async function a11yProbePage(page: PageLike): Promise<A11yProbeResult> {
  await installA11yBaseHelpers(page)
  await installA11yStyleHelpers(page)
  return await page.evaluate(() => {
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
    const scope = globalThis as unknown as {
      __apexA11yBase?: A11yBaseHelpers
      __apexA11yStyle?: A11yStyleHelpers
    }
    const base = scope.__apexA11yBase
    const style = scope.__apexA11yStyle
    if (!base || !style) {
      throw new Error("a11y probe helpers were not installed")
    }
    delete scope.__apexA11yBase
    delete scope.__apexA11yStyle
    const { parseColor, cssColor, visibleTextNode, selectorOf, surfaceOf } =
      base
    const { measure, isDisabled, isSelected } = style
    const MAX_TEXT = 40

    const skipped = new Set<string>()
    function skipRule(selector: string, reason: string): void {
      skipped.add(`${selector} — ${reason}`)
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
      const measured = measure(entry.element, skipRule)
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
        const measured = measure(element, skipRule, {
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
