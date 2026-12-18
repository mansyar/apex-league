/**
 * Pure result model for the UI-regression harness.
 *
 * Identity, ordering, artifact naming and exit status are kept out of the
 * browser-driving code so they can be proven with failing-first tests and so
 * two runs over the same matrix produce byte-comparable reports.
 */

export interface ConsoleCounts {
  readonly total: number
  readonly errors: number
  readonly warnings: number
  readonly appWarnings: number
  readonly noiseWarnings: number
}

export interface RunResult {
  readonly scenario: string
  readonly viewport: string
  readonly pass: boolean
  readonly violations: readonly string[]
  readonly screenshot: string | null
  readonly console: ConsoleCounts
  readonly requests: {
    readonly total: number
    readonly failed: number
    /** Browser-cancelled requests, forgiven by `transportViolations`. */
    readonly aborted?: number
  }
  readonly layout: {
    readonly width: number
    readonly height: number
    readonly overflow: boolean
  }
  readonly touch: boolean
}

export interface Report {
  readonly schema: "ui-regression/v1"
  readonly command: string
  readonly results: readonly RunResult[]
  readonly failures: readonly RunResult[]
  readonly summary: {
    readonly total: number
    readonly passed: number
    readonly failed: number
  }
  readonly status: "pass" | "fail"
}

/** The five scenarios, in the order the report and the runner agree on. */
export const SCENARIO_ORDER: readonly string[] = [
  "starter-ranch",
  "mature-ranch",
  "ranch-accordion",
  "modal-focus",
  "spar-arena",
]

/** The browser matrix Phase 1 proves, in report order. */
export const VIEWPORT_ORDER: readonly string[] = [
  "desktop",
  "phone-portrait",
  "phone-landscape",
]

const MAX_ARTIFACT_NAME = 80
const MAX_SEGMENT = 35

function clip(value: string): string {
  const kept = value.slice(0, MAX_SEGMENT).replace(/-+$/, "")
  return kept.length > 0 ? kept : "unknown"
}

/** Lowercase, hyphen-separated, path-safe: usable as a filename segment. */
export function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

/** Bounded `<scenario>__<viewport>` artifact stem; never a path component. */
export function artifactName(scenario: string, viewport: string): string {
  const name = `${clip(slug(scenario))}__${clip(slug(viewport))}`
  return name.length <= MAX_ARTIFACT_NAME
    ? name
    : name.slice(0, MAX_ARTIFACT_NAME).replace(/-+$/, "")
}

function rank(order: readonly string[], value: string): number {
  const at = order.indexOf(value)
  return at === -1 ? Number.MAX_SAFE_INTEGER : at
}

/** Return a new, deterministically ordered copy of the run matrix. */
export function orderRuns(runs: readonly RunResult[]): RunResult[] {
  return runs
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      const scenario =
        rank(SCENARIO_ORDER, left.item.scenario) -
        rank(SCENARIO_ORDER, right.item.scenario)
      if (scenario !== 0) return scenario
      const viewport =
        rank(VIEWPORT_ORDER, left.item.viewport) -
        rank(VIEWPORT_ORDER, right.item.viewport)
      return viewport !== 0 ? viewport : left.index - right.index
    })
    .map(({ item }) => item)
}

export function buildReport(
  runs: readonly RunResult[],
  command = "bun run test:ui",
): Report {
  if (runs.length === 0) {
    throw new Error("no cells to report: a regression run is never empty")
  }
  const results = orderRuns(runs)
  const failures = results.filter((item) => !item.pass)
  const passed = results.length - failures.length
  return {
    schema: "ui-regression/v1",
    command,
    results,
    failures,
    summary: {
      total: results.length,
      passed,
      failed: failures.length,
    },
    status: failures.length === 0 ? "pass" : "fail",
  }
}

export function exitCode(report: Report): 0 | 1 {
  return report.status === "pass" ? 0 : 1
}
