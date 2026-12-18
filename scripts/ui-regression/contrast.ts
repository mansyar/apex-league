/**
 * Pure WCAG 2.2 contrast math for the accessibility audit.
 *
 * The in-page probe mirrors these values as plain arithmetic so the page does
 * not need to load the harness; `a11y-probe.ts` keeps the same formulas.
 * formulas in-page. Keeping them here, DOM-free, is what makes the thresholds,
 * the alpha compositing and the worst-case scene rule provable in tests.
 *
 * Colours are canonicalised before every calculation: channels are rounded to
 * integers and alpha to three decimals. That makes a pair's `color`,
 * `background` and `ratio` reproducible from its JSON serialisation.
 */

export interface Rgba {
  readonly r: number
  readonly g: number
  readonly b: number
  readonly a: number
}

/** WCAG AA for body text (SC 1.4.3). */
export const AA_BODY = 4.5
/** WCAG AA for large text and UI boundaries (SC 1.4.3, 1.4.11). */
export const AA_LARGE = 3
/** WCAG large-text floor: at least 24px. */
export const LARGE_PX = 24
/** WCAG large-text floor for bold text: at least 18.66px. */
export const LARGE_BOLD_PX = 18.66
/** 700 is the first weight WCAG treats as bold. */
export const BOLD_WEIGHT = 700

export const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 }
export const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function roundAlpha(value: number): number {
  return Math.round(clamp(value, 0, 1) * 1000) / 1000
}

/** Round channels and alpha so a computed colour has one serialisation. */
export function normalize(color: Rgba): Rgba {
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

/**
 * Read `rgb()`, `rgba()`, hex (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`) and
 * `transparent`. Anything else — a keyword, `var()`, a colour space — is
 * `null`, so the caller can name it as unresolved instead of guessing.
 */
export function parseColor(value: string): Rgba | null {
  const text = value.trim()
  if (text.length === 0) return null
  if (text.toLowerCase() === "transparent") {
    return { r: 0, g: 0, b: 0, a: 0 }
  }

  const func = /^rgba?\((.*)\)$/i.exec(text)
  if (func) {
    const parts = (func[1] ?? "").split(/[\s,/]+/).filter(Boolean)
    if (parts.length < 3) return null
    const r = channelComponent(parts[0] ?? "")
    const g = channelComponent(parts[1] ?? "")
    const b = channelComponent(parts[2] ?? "")
    const a = parts.length > 3 ? alphaComponent(parts[3] ?? "") : 1
    if (r === null || g === null || b === null || a === null) return null
    return normalize({ r, g, b, a })
  }

  const hex = /^#([0-9a-f]{3,8})$/i.exec(text)
  if (!hex) return null
  const digits = hex[1] ?? ""
  if (digits.length === 3 || digits.length === 4) {
    const cells = digits.split("")
    const r = Number.parseInt(`${cells[0]}${cells[0]}`, 16)
    const g = Number.parseInt(`${cells[1]}${cells[1]}`, 16)
    const b = Number.parseInt(`${cells[2]}${cells[2]}`, 16)
    const a =
      digits.length === 4
        ? Number.parseInt(`${cells[3]}${cells[3]}`, 16) / 255
        : 1
    return normalize({ r, g, b, a })
  }
  if (digits.length === 6 || digits.length === 8) {
    const r = Number.parseInt(digits.slice(0, 2), 16)
    const g = Number.parseInt(digits.slice(2, 4), 16)
    const b = Number.parseInt(digits.slice(4, 6), 16)
    const a =
      digits.length === 8 ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1
    return normalize({ r, g, b, a })
  }
  return null
}

/** The canonical string the probe writes into a pair. */
export function colorToCss(color: Rgba): string {
  const value = normalize(color)
  if (value.a >= 1) return `rgb(${value.r}, ${value.g}, ${value.b})`
  return `rgba(${value.r}, ${value.g}, ${value.b}, ${value.a})`
}

/** Simple alpha compositing: `foreground` painted over `background`. */
export function composite(foreground: Rgba, background: Rgba): Rgba {
  const front = normalize(foreground)
  const back = normalize(background)
  const alpha = front.a + back.a * (1 - front.a)
  if (alpha === 0) return { r: 0, g: 0, b: 0, a: 0 }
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

/** WCAG relative luminance. Pass an opaque colour; flatten alpha first. */
export function relativeLuminance(color: Rgba): number {
  const value = normalize(color)
  return (
    0.2126 * linearChannel(value.r) +
    0.7152 * linearChannel(value.g) +
    0.0722 * linearChannel(value.b)
  )
}

/** WCAG contrast ratio, 1–21. Pass opaque colours; flatten alpha first. */
export function contrastRatio(a: Rgba, b: Rgba): number {
  const first = relativeLuminance(a)
  const second = relativeLuminance(b)
  const light = Math.max(first, second)
  const dark = Math.min(first, second)
  return (light + 0.05) / (dark + 0.05)
}

/** WCAG large-text rule: ≥24px, or ≥18.66px when bold (weight ≥700). */
export function isLargeText(fontSizePx: number, fontWeight: number): boolean {
  if (!Number.isFinite(fontSizePx)) return false
  if (fontSizePx >= LARGE_PX) return true
  return fontSizePx >= LARGE_BOLD_PX && fontWeight >= BOLD_WEIGHT
}

/** The AA threshold a pair must meet. */
export function requiredRatio(large: boolean): number {
  return large ? AA_LARGE : AA_BODY
}

/**
 * The opaque backgrounds a translucent or scene-backed layer could resolve to.
 * A solid background yields itself; a translucent one is flattened over both
 * scene extremes so the caller can keep the worse ratio.
 */
export function sceneCandidates(background: Rgba): Rgba[] {
  const flat = normalize(background)
  if (flat.a >= 1) return [flat]
  return [composite(flat, BLACK), composite(flat, WHITE)]
}

export interface MeasuredPair {
  readonly ratio: number
  readonly color: Rgba
  readonly background: Rgba
}

/**
 * Measure a foreground against a possibly translucent background, keeping the
 * worse of the black/white scene composites. The returned colours are opaque
 * and canonical, so `ratio === contrastRatio(color, background)`.
 */
export function measureContrast(
  foreground: Rgba,
  background: Rgba,
): MeasuredPair {
  const candidates = sceneCandidates(background)
  const first = candidates[0] ?? BLACK
  let best: MeasuredPair = {
    ratio: contrastRatio(composite(foreground, first), first),
    color: composite(foreground, first),
    background: first,
  }
  for (const candidate of candidates.slice(1)) {
    const color = composite(foreground, candidate)
    const ratio = contrastRatio(color, candidate)
    if (ratio < best.ratio) best = { ratio, color, background: candidate }
  }
  return best
}
