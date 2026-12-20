import { resolve } from "node:path"
import type { A11yPair } from "./a11y-report"
import type { RunResult } from "./report"

export const BOOT_TIMEOUT_MS = 60_000
export const DRAFT_TIMEOUT_MS = 30_000
/**
 * A paced bout finishes in well under a minute on a dev box, but a two-core CI
 * runner plays the same animation frames about three times slower; this only
 * bounds how long a cell waits for the exit control, it does not relax any
 * assertion.
 */
export const BOUT_TIMEOUT_MS = 180_000
export const POLL_INTERVAL_MS = 250
/**
 * Weekly league cups only pay on a win, and the fixture must reach Silver on a
 * fresh save with no artificial state, so the number of cups a cell needs is
 * luck. Eight cycles reached Silver on most runs but lost a few, which turned
 * `mature-ranch` into a coin flip; the loop still stops the moment the gift
 * appears, so the extra headroom only costs time on an unlucky run.
 */
export const MAX_CUP_CYCLES = 16

/**
 * Cells run in isolated browser contexts, so a bounded worker pool can overlap
 * them. The default stays small so a two-core CI runner is not oversubscribed;
 * `UI_CONCURRENCY` overrides it within a fixed ceiling. Report order is the
 * matrix order regardless of completion order.
 */
export const DEFAULT_CELL_CONCURRENCY = 2
export const MAX_CELL_CONCURRENCY = 8

export const EVIDENCE_DIR = resolve(
  import.meta.dir,
  "../../.conductor/evidence/20261130-responsive-ui-regression",
)
export const REPORT_FILE_NAME = "report.json"
export const A11Y_FILE_NAME = "a11y.json"

export interface A11yProbe {
  readonly pairs: readonly A11yPair[]
  readonly skippedRules: readonly string[]
  /** Set when the collector crashed; the cell fails but still reports pairs. */
  readonly error: string | null
}

export interface CellRun {
  readonly result: RunResult
  readonly a11y: A11yProbe
}

export interface ViewportSpec {
  readonly name: string
  readonly width: number
  readonly height: number
  readonly touch: boolean
}

/** The exact three-cell browser matrix Phase 1 owns. */
export const VIEWPORTS: readonly ViewportSpec[] = [
  { name: "desktop", width: 1440, height: 900, touch: false },
  { name: "phone-portrait", width: 393, height: 852, touch: true },
  { name: "phone-landscape", width: 852, height: 393, touch: true },
]

export function log(message: string): void {
  console.log(`ui: ${message}`)
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}

export async function waitFor(
  label: string,
  timeoutMs: number,
  attempt: () => Promise<boolean>,
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    if (await attempt()) return
    if (Date.now() > deadline) {
      throw new Error(`${label} did not happen within ${timeoutMs / 1000}s`)
    }
    await sleep(POLL_INTERVAL_MS)
  }
}
