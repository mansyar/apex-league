/// <reference lib="dom" />

import { type A11yProbeResult, a11yProbePage } from "./a11y-probe"
import type { A11yPair } from "./a11y-report"
import type { PageLike } from "./browser"
import { type A11yProbe, messageOf, type ViewportSpec } from "./run-matrix"

export interface A11ySamplerOptions {
  readonly getPage: () => PageLike | null
  readonly requirePage: () => PageLike
  readonly emit: (message: string) => void
  readonly scenario: string
  readonly spec: ViewportSpec
}

export interface A11ySampler {
  settleAnimations(): Promise<void>
  sample(): Promise<void>
  result(): A11yProbe
}

/**
 * Collect rendered contrast samples across a cell: wait out finite animations,
 * merge rows by rendered style, and finish with the error sentinel and skipped
 * rules the report expects.
 */
export function createA11ySampler(options: A11ySamplerOptions): A11ySampler {
  const { getPage, requirePage, emit, scenario, spec } = options
  /**
   * One collector round trip. A crash is kept as an error sentinel: the caller
   * fails the cell on it, while the empty pair list is still written for
   * reporting.
   */
  const readA11y = async (): Promise<A11yProbe> => {
    try {
      const parsed: A11yProbeResult = await a11yProbePage(requirePage())
      return {
        pairs: Array.isArray(parsed.pairs) ? parsed.pairs : [],
        skippedRules: Array.isArray(parsed.skippedRules)
          ? parsed.skippedRules
          : [],
        error: null,
      }
    } catch (error) {
      const message = messageOf(error)
      emit(`${scenario}/${spec.name}: a11y probe failed: ${message}`)
      return { pairs: [], skippedRules: [], error: message }
    }
  }

  /**
   * Samples accumulate across the cell: every dialog is measured while it is
   * open, then the final ranch state once at the end. The key keeps one row per
   * rendered measurement, so a selector sampled twice (Spar is opened in both
   * passes) is not double-counted, while a genuinely different measurement of
   * the same selector still reaches the report.
   */
  const a11yPairs = new Map<string, A11yPair>()
  const a11ySkipped = new Set<string>()
  const a11yErrors: string[] = []
  /**
   * Panels slide and fade in (0.5s settle animations with a short delay), and
   * the contrast collector folds ancestor opacity into the foreground. Wait for
   * finite animations to finish before measuring so a sample never catches a
   * plate mid-fade. Infinite pulses are ignored; the wait is bounded.
   */
  const settleAnimations = async (): Promise<void> => {
    const page = getPage()
    if (page === null) return
    try {
      await page.evaluate(async () => {
        const deadline = Date.now() + 5000
        const settled = (): boolean => {
          if (typeof document.getAnimations !== "function") return true
          return document.getAnimations().every((animation) => {
            if (animation.playState !== "running") return true
            const timing = animation.effect?.getComputedTiming()
            const iterations = timing?.iterations ?? 1
            return !Number.isFinite(iterations)
          })
        }
        while (!settled() && Date.now() < deadline) {
          await new Promise<void>((resolve) => {
            requestAnimationFrame(() => resolve())
          })
        }
      })
    } catch {
      // The probe that follows reports any page failure itself.
    }
  }
  const sample = async (): Promise<void> => {
    await settleAnimations()
    const probe = await readA11y()
    if (probe.error) a11yErrors.push(probe.error)
    for (const pair of probe.pairs) {
      const key = [
        pair.selector,
        pair.state,
        pair.color,
        pair.background,
        pair.fontSize,
        pair.fontWeight,
        pair.disabled,
      ].join("|")
      if (!a11yPairs.has(key)) a11yPairs.set(key, pair)
    }
    for (const rule of probe.skippedRules) a11ySkipped.add(rule)
  }
  const result = (): A11yProbe => ({
    pairs: [...a11yPairs.values()],
    skippedRules: [...a11ySkipped],
    error: a11yErrors.length > 0 ? a11yErrors.join("; ") : null,
  })
  return { settleAnimations, sample, result }
}
