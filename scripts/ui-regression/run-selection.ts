import { type RunResult, SCENARIO_ORDER } from "./report"
import {
  DEFAULT_CELL_CONCURRENCY,
  MAX_CELL_CONCURRENCY,
  VIEWPORTS,
  type ViewportSpec,
} from "./run-matrix"

/** One cell named by `UI_FORCE_FAIL="<scenario>/<viewport>"`. */
export interface ForceFailTarget {
  readonly scenario: string
  readonly viewport: string
}

export interface SelectedCell {
  readonly scenario: string
  readonly viewport: ViewportSpec
}

export interface Selection {
  readonly cells: readonly SelectedCell[]
}

export type TierName = "smoke" | "pr" | "mature" | "all"

const TIER_NAMES: readonly TierName[] = ["smoke", "pr", "mature", "all"]

/**
 * The named cell sets the local scripts and CI shards share. `all` is not a
 * table: it means no tier restriction, so the full cartesian product stays the
 * default and `bun run test:ui` keeps covering every cell.
 *
 * The smoke tier is deliberately not a rectangle: its three cells span three
 * scenarios and two viewports, which no scenario x viewport cross product can
 * express. That is why a selection is a list of cells rather than two filters.
 */
export const TIERS: Record<
  "smoke" | "pr" | "mature",
  readonly { scenario: string; viewport: string }[]
> = {
  smoke: [
    { scenario: "starter-ranch", viewport: "desktop" },
    { scenario: "ranch-accordion", viewport: "phone-portrait" },
    { scenario: "spar-arena", viewport: "phone-portrait" },
  ],
  pr: SCENARIO_ORDER.filter((scenario) => scenario !== "mature-ranch").flatMap(
    (scenario) => VIEWPORTS.map((spec) => ({ scenario, viewport: spec.name })),
  ),
  mature: VIEWPORTS.map((spec) => ({
    scenario: "mature-ranch",
    viewport: spec.name,
  })),
}

/** Read `--tier <value>` or `--tier=<value>`; an absent flag keeps all cells. */
export function parseTierArgv(argv: readonly string[]): TierName {
  let value: string | undefined
  const at = argv.indexOf("--tier")
  if (at !== -1) {
    value = argv[at + 1]
  } else {
    // `--tier=smoke` is the other spelling people type. Ignoring it would run
    // all 15 cells while the caller believes the tier applied, so it is read and
    // validated exactly like the spaced form.
    const joined = argv.find((entry) => entry.startsWith("--tier="))
    if (joined === undefined) return "all"
    value = joined.slice("--tier=".length)
  }
  if (value === undefined) {
    throw new Error(
      `--tier needs a value; expected one of ${TIER_NAMES.join(", ")}`,
    )
  }
  const tier = TIER_NAMES.find((name) => name === value)
  if (tier === undefined) {
    throw new Error(
      `unknown --tier "${value}"; expected one of ${TIER_NAMES.join(", ")}`,
    )
  }
  return tier
}

/** Read `UI_CONCURRENCY`; absent keeps the bounded default. */
export function parseConcurrency(value: string | undefined): number {
  if (value === undefined || value.trim() === "") {
    return DEFAULT_CELL_CONCURRENCY
  }
  const parsed = Number(value.trim())
  if (
    !Number.isInteger(parsed) ||
    parsed < 1 ||
    parsed > MAX_CELL_CONCURRENCY
  ) {
    throw new Error(
      `UI_CONCURRENCY "${value}" must be an integer between 1 and ${MAX_CELL_CONCURRENCY}`,
    )
  }
  return parsed
}

/**
 * A comma-separated filter. `undefined` means no filter; an empty entry is a
 * setup error rather than a silently ignored token, so `"a,,b"` cannot widen
 * into something the caller did not ask for.
 */
function parseList(
  value: string | undefined,
  label: string,
): string[] | undefined {
  if (value === undefined) return undefined
  const entries = value.split(",").map((entry) => entry.trim())
  if (entries.some((entry) => entry.length === 0)) {
    throw new Error(
      `${label} "${value}" has an empty entry; expected a comma-separated list of names`,
    )
  }
  return [...new Set(entries)]
}

/** Reject every unknown token at once, naming the accepted values. */
function rejectUnknown(
  label: string,
  tokens: readonly string[],
  accepted: readonly string[],
): void {
  const unknown = tokens.filter((token) => !accepted.includes(token))
  if (unknown.length === 0) return
  throw new Error(
    `unknown ${label} ${unknown.map((token) => `"${token}"`).join(", ")}; expected one of ${accepted.join(", ")}`,
  )
}

function filterName(filter: readonly string[] | undefined): string {
  if (filter === undefined) return '"any"'
  return filter.map((name) => `"${name}"`).join(", ")
}

/**
 * The cells a run covers: the tier set intersected with the scenario and
 * viewport filters, in matrix order. A zero-cell result is a setup error, not
 * an empty matrix: a zero-cell run used to report `pass 0/0` and exit 0, which
 * made a mistyped filter or forced target look like evidence of a pass.
 */
export function resolveSelection(
  onlyScenario: string | undefined,
  onlyViewport: string | undefined,
  forceFail: ForceFailTarget | null,
  tier: TierName,
): Selection {
  const scenarioFilter = parseList(onlyScenario, "UI_SCENARIO")
  const viewportFilter = parseList(onlyViewport, "UI_VIEWPORT")
  rejectUnknown("UI_SCENARIO", scenarioFilter ?? [], SCENARIO_ORDER)
  rejectUnknown(
    "UI_VIEWPORT",
    viewportFilter ?? [],
    VIEWPORTS.map((spec) => spec.name),
  )

  const tierCells =
    tier === "all"
      ? null
      : new Set(TIERS[tier].map((cell) => `${cell.scenario}/${cell.viewport}`))
  const cells: SelectedCell[] = []
  for (const scenario of SCENARIO_ORDER) {
    if (scenarioFilter && !scenarioFilter.includes(scenario)) continue
    for (const spec of VIEWPORTS) {
      if (viewportFilter && !viewportFilter.includes(spec.name)) continue
      if (tierCells && !tierCells.has(`${scenario}/${spec.name}`)) continue
      cells.push({ scenario, viewport: spec })
    }
  }
  if (cells.length === 0) {
    throw new Error(
      `tier "${tier}" with UI_SCENARIO ${filterName(scenarioFilter)} and UI_VIEWPORT ${filterName(viewportFilter)} selected no cells; the matrix is never empty`,
    )
  }
  if (
    forceFail &&
    !cells.some(
      (cell) =>
        cell.scenario === forceFail.scenario &&
        cell.viewport.name === forceFail.viewport,
    )
  ) {
    throw new Error(
      `UI_FORCE_FAIL "${forceFail.scenario}/${forceFail.viewport}" is not part of this run`,
    )
  }
  return { cells }
}

/** The one violation a forced cell adds, so the evidence is unmistakable. */
export const FORCED_VIOLATION = "forced failure for evidence"

/**
 * Parse the controlled-failure selector. Malformed values are ignored rather
 * than guessed at: the harness only fails a cell it can name exactly.
 */
export function parseForceFail(
  value: string | undefined,
): ForceFailTarget | null {
  if (!value) return null
  const parts = value.split("/")
  if (parts.length !== 2) return null
  const scenario = (parts[0] ?? "").trim()
  const viewport = (parts[1] ?? "").trim()
  if (!scenario || !viewport) return null
  return { scenario, viewport }
}

/**
 * Add the forced violation to the matching cell only. The cell keeps the
 * screenshot and counters its normal flow gathered; the report and exit code
 * see one precise failure.
 */
export function applyForcedFailure(
  result: RunResult,
  target: ForceFailTarget | null,
): RunResult {
  if (!target) return result
  if (
    result.scenario !== target.scenario ||
    result.viewport !== target.viewport
  ) {
    return result
  }
  return {
    ...result,
    pass: false,
    violations: [...result.violations, FORCED_VIOLATION],
  }
}
