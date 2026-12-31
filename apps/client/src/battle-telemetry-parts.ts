/**
 * Pure telemetry projection, popup formatting, and move cut-in detection
 * (FR-3, FR-4, FR-5). DOM-free so tests exercise clamping, behind-camera
 * guards, tier priority, and special-only cut-ins without a browser.
 */

import {
  type EffectivenessTier,
  getMove,
  STREAM_MOVE_IDS,
  STREAM_PHASE,
  type StreamPhase,
} from "@apex/sim"
import { elementHue } from "./element"

export type TelemetrySide = 0 | 1

export type PopupTier = "normal" | "super" | "resist" | "counter" | "break"

export interface ViewportAnchor {
  readonly xPct: number
  readonly yPct: number
  readonly usedFallback: boolean
}

export interface WorldPoint {
  readonly x: number
  readonly y: number
  readonly z: number
}

/**
 * Maps a 3D world point to normalized device coordinates (`[-1, 1]`), or
 * returns `null` when camera/renderer projection is unavailable.
 */
export type WorldProjector = (
  world: WorldPoint,
) => { readonly x: number; readonly y: number; readonly z: number } | null

/** Fallback overlay anchors aligned with the left/right fighter plates. */
export const PLATE_ANCHOR_PCT: Readonly<
  Record<TelemetrySide, { readonly xPct: number; readonly yPct: number }>
> = Object.freeze({
  0: Object.freeze({ xPct: 24, yPct: 30 }),
  1: Object.freeze({ xPct: 76, yPct: 30 }),
})

/** Safe viewport margins keeping popups clear of edges and the lower third. */
export const VIEWPORT_PAD_PCT = Object.freeze({
  minX: 10,
  maxX: 90,
  minY: 16,
  maxY: 74,
})

/** Innate strike move id — excluded from special move cut-in banners. */
export const BASIC_MOVE_ID = "basic"

export interface ProjectWorldAnchorInput {
  readonly world?: WorldPoint | null
  readonly side: TelemetrySide
  readonly project?: WorldProjector | null
  readonly yOffsetPct?: number
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min
  if (value > max) return max
  return value
}

function fallbackAnchor(
  side: TelemetrySide,
  yOffsetPct: number,
): ViewportAnchor {
  const plate = PLATE_ANCHOR_PCT[side]
  return {
    xPct: clamp(plate.xPct, VIEWPORT_PAD_PCT.minX, VIEWPORT_PAD_PCT.maxX),
    yPct: clamp(
      plate.yPct + yOffsetPct,
      VIEWPORT_PAD_PCT.minY,
      VIEWPORT_PAD_PCT.maxY,
    ),
    usedFallback: true,
  }
}

/**
 * Projects a world-space point into clamped viewport percentages, falling back
 * to the fighter's plate-side anchor when projection is missing, non-finite,
 * or outside the camera clip range (`z < -1 || z > 1`).
 */
export function projectWorldAnchor(
  input: ProjectWorldAnchorInput,
): ViewportAnchor {
  const yOffsetPct = input.yOffsetPct ?? 0
  if (!input.world || !input.project) {
    return fallbackAnchor(input.side, yOffsetPct)
  }

  const ndc = input.project(input.world)
  if (
    !ndc ||
    !Number.isFinite(ndc.x) ||
    !Number.isFinite(ndc.y) ||
    !Number.isFinite(ndc.z) ||
    ndc.z < -1 ||
    ndc.z > 1
  ) {
    return fallbackAnchor(input.side, yOffsetPct)
  }

  const rawX = (ndc.x * 0.5 + 0.5) * 100
  const rawY = (-ndc.y * 0.5 + 0.5) * 100 + yOffsetPct
  return {
    xPct: clamp(rawX, VIEWPORT_PAD_PCT.minX, VIEWPORT_PAD_PCT.maxX),
    yPct: clamp(rawY, VIEWPORT_PAD_PCT.minY, VIEWPORT_PAD_PCT.maxY),
    usedFallback: false,
  }
}

export interface PopupFormatInput {
  readonly damage: number
  readonly effectiveness?: EffectivenessTier
  readonly rearCounter?: boolean
  readonly poiseBreak?: boolean
  readonly label?: string
}

export interface PopupView {
  readonly valueText: string
  readonly tagText: string | null
  readonly extraTag: string | null
  readonly tier: PopupTier
  readonly className: string
  readonly ariaLabel: string
}

function effectivenessTag(
  effectiveness: EffectivenessTier | undefined,
): string | null {
  if (effectiveness === "super") return "SUPER"
  if (effectiveness === "resist") return "RESIST"
  return null
}

/**
 * Formats one landed blow into display text, priority tier, optional secondary
 * tag, CSS class string, and screen-reader description.
 */
export function formatPopup(input: PopupFormatInput): PopupView {
  const rounded = input.damage > 0 ? Math.round(input.damage) : 0
  const valueText = String(rounded)
  const effTag = effectivenessTag(input.effectiveness)

  let tier: PopupTier = "normal"
  let tagText: string | null = null
  let extraTag: string | null = null

  if (input.poiseBreak) {
    tier = "break"
    tagText = "GUARD BREAK!"
    extraTag = input.rearCounter ? "COUNTER" : effTag
  } else if (input.rearCounter) {
    tier = "counter"
    tagText = "COUNTER"
    extraTag = effTag
  } else if (input.effectiveness === "super") {
    tier = "super"
    tagText = "SUPER"
  } else if (input.effectiveness === "resist") {
    tier = "resist"
    tagText = "RESIST"
  }

  const parts = [valueText, "damage"]
  if (tagText) parts.push(tagText)
  if (extraTag) parts.push(extraTag)
  if (input.label) parts.push(input.label)

  return {
    valueText,
    tagText,
    extraTag,
    tier,
    className: `bt-popup bt-popup-${tier}`,
    ariaLabel: parts.join(" "),
  }
}

export interface CutInInput {
  readonly side: TelemetrySide
  readonly phase: StreamPhase
  readonly prevPhase: StreamPhase
  readonly moveIdx: number
  readonly casterElement?: string
}

export interface CutInView {
  readonly side: TelemetrySide
  readonly moveId: string
  readonly label: string
  readonly element: string
  readonly hue: number
  readonly className: string
}

/**
 * Detects the rising edge of a special move entering startup/windup. Basic
 * strikes, non-startup transitions, and missing/out-of-range move indices
 * return `null`.
 */
export function detectSpecialCutIn(input: CutInInput): CutInView | null {
  if (
    input.phase !== STREAM_PHASE.startup ||
    input.prevPhase === STREAM_PHASE.startup
  ) {
    return null
  }
  if (input.moveIdx <= 0) return null

  const moveId = STREAM_MOVE_IDS[input.moveIdx - 1]
  if (!moveId || moveId === BASIC_MOVE_ID) return null

  const move = getMove(moveId)
  if (!move || move.id === BASIC_MOVE_ID) return null

  const element = move.element ?? input.casterElement ?? "fire"
  return {
    side: input.side,
    moveId: move.id,
    label: move.displayName,
    element,
    hue: elementHue(element),
    className: `bt-cutin bt-cutin-side-${input.side}`,
  }
}
