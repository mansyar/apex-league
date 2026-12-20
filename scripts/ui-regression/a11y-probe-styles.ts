/// <reference lib="dom" />
import type { A11yBaseHelpers, Rgba } from "./a11y-probe-helpers"
import type { PageLike } from "./browser"

export interface A11yStyleHelpers {
  readonly splitTopLevel: (value: string, separator: string) => string[]
  readonly flatLayerColor: (layer: string) => Rgba | null
  readonly backgroundCandidates: (
    element: Element,
    skipRule: (selector: string, reason: string) => void,
    override?: string,
  ) => Rgba[]
  readonly measure: (
    element: Element,
    skipRule: (selector: string, reason: string) => void,
    override?: { color?: string; background?: string },
  ) => {
    ratio: number
    color: Rgba
    background: Rgba
    fontSize: number
    fontWeight: number
    large: boolean
  } | null
  readonly isDisabled: (element: Element) => boolean
  readonly isSelected: (element: Element) => boolean
}

/** Install the background compositing and measurement helpers onto the page. */
export async function installA11yStyleHelpers(page: PageLike): Promise<void> {
  await page.evaluate(() => {
    interface Rgba {
      r: number
      g: number
      b: number
      a: number
    }
    const scope = globalThis as unknown as {
      __apexA11yBase?: A11yBaseHelpers
      __apexA11yStyle?: unknown
    }
    const base = scope.__apexA11yBase
    if (!base) throw new Error("a11y base helpers were not installed")
    const {
      TRANSPARENT,
      BLACK,
      WHITE,
      normalize,
      parseColor,
      composite,
      contrast,
      isLarge,
      opacityOf,
      selectorOf,
    } = base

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

    function backgroundCandidates(
      element: Element,
      skipRule: (selector: string, reason: string) => void,
      override?: string,
    ): Rgba[] {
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
      skipRule: (selector: string, reason: string) => void,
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
        skipRule,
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
    scope.__apexA11yStyle = {
      splitTopLevel,
      flatLayerColor,
      backgroundCandidates,
      measure,
      isDisabled,
      isSelected,
    }
  })
}
