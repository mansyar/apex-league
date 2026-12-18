/**
 * Local UI-regression run over the production client build.
 *
 * `bun run test:ui` builds the client, then this command serves `dist/` from an
 * in-process loopback server and drives five scenarios (fresh ranch, mature
 * ranch, accordion, modal focus and the spar arena) in three viewports through
 * the local `playwright` library. Every cell gets its own browser context and
 * isolated storage, writes its screenshot plus mid-flow stills, and contributes
 * one entry to the JSON report under `.conductor/evidence/`, so no run can
 * inherit a previous one's state. `mature-ranch` seeds a fresh copy of the
 * committed v26 fixture before boot; the other scenarios start on empty storage.
 *
 * `--tier smoke|pr|mature|all` narrows that matrix to a named cell set, and
 * `UI_SCENARIO`/`UI_VIEWPORT` accept comma-separated lists that intersect it.
 * `UI_CONCURRENCY` bounds how many cells run in parallel.
 *
 * Exit 0: every cell passed. Exit 1: any cell, an unknown selection value, an
 * empty filter entry, an unknown tier, or the build setup failed.
 */

import { mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { SAVE_KEY } from "../../packages/sim/src/index"
import {
  type ConsoleReport,
  isBrowserAborted,
  type RequestLine,
  statusOk,
  transportViolations,
  violations,
} from "../smoke/smoke"
import { type A11yProbeResult, a11yProbePage } from "./a11y-probe"
import {
  A11Y_SCHEMA,
  type A11yCell,
  type A11yPair,
  a11yProbeViolations,
} from "./a11y-report"
import {
  type ActionName,
  type ActionOutcome,
  careAction,
  runRanchAction,
} from "./actions"
import {
  type BrowserContextHandle,
  type BrowserHandle,
  type BrowserLauncher,
  captureTransport,
  launchChromium,
  type PageLike,
  type TransportCapture,
  withTimeout,
} from "./browser"
import {
  loadMatureFixture,
  parseMatureFixture,
  seedStorageState,
} from "./fixture"
import { probePage, type UiProbe } from "./probe"
import {
  batchedOrderViolations,
  calloutViolations,
  type HintObservation,
  type ModalObservation,
  matureViolations,
  modalCloseViolations,
  modalOpenViolations,
  openingOrders,
  PANEL_KEYS,
  type PanelKey,
  type PanelObservation,
  panelCloseViolations,
  panelStepViolations,
} from "./ranch"
import { type RanchProbe, ranchProbePage } from "./ranch-probe"
import {
  artifactName,
  buildReport,
  exitCode,
  type RunResult,
  SCENARIO_ORDER,
} from "./report"
import { type BuildServer, startBuildServer } from "./server"
import {
  arenaViolations,
  armViolations,
  exitViolations,
  returnViolations,
  type SparObservation,
  setupViolations,
} from "./spar"
import {
  runSparAction as executeSparAction,
  type SparActionName,
} from "./spar-actions"
import { sparProbePage } from "./spar-probe"

export type { ActionOutcome } from "./actions"
export type { CareControl, UiProbe } from "./probe"
export type { RanchProbe } from "./ranch-probe"

const BOOT_TIMEOUT_MS = 60_000
const DRAFT_TIMEOUT_MS = 30_000
/**
 * A paced bout finishes in well under a minute on a dev box, but a two-core CI
 * runner plays the same animation frames about three times slower; this only
 * bounds how long a cell waits for the exit control, it does not relax any
 * assertion.
 */
const BOUT_TIMEOUT_MS = 180_000
const POLL_INTERVAL_MS = 250
/**
 * Weekly league cups only pay on a win, and the fixture must reach Silver on a
 * fresh save with no artificial state, so the number of cups a cell needs is
 * luck. Eight cycles reached Silver on most runs but lost a few, which turned
 * `mature-ranch` into a coin flip; the loop still stops the moment the gift
 * appears, so the extra headroom only costs time on an unlucky run.
 */
const MAX_CUP_CYCLES = 16

/**
 * Cells run in isolated browser contexts, so a bounded worker pool can overlap
 * them. The default stays small so a two-core CI runner is not oversubscribed;
 * `UI_CONCURRENCY` overrides it within a fixed ceiling. Report order is the
 * matrix order regardless of completion order.
 */
export const DEFAULT_CELL_CONCURRENCY = 2
export const MAX_CELL_CONCURRENCY = 8

const EVIDENCE_DIR = resolve(
  import.meta.dir,
  "../../.conductor/evidence/20261130-responsive-ui-regression",
)
const REPORT_FILE_NAME = "report.json"
const A11Y_FILE_NAME = "a11y.json"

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

interface Gathered {
  readonly probe: UiProbe
  readonly ranch: RanchProbe
  readonly console: ConsoleReport
  readonly requests: RequestLine[]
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

function log(message: string): void {
  console.log(`ui: ${message}`)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}

async function waitFor(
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

export function layoutViolations(state: UiProbe, spec: ViewportSpec): string[] {
  const found: string[] = []
  const actual = `${state.viewport.width}x${state.viewport.height}`
  const expected = `${spec.width}x${spec.height}`
  if (actual !== expected) {
    found.push(`viewport ${actual}, expected ${expected}`)
  }
  if (state.layout.horizontalOverflow) {
    found.push(
      `horizontal overflow: scrollWidth ${state.layout.scrollWidth} > clientWidth ${state.layout.clientWidth}`,
    )
  }
  if (spec.touch && (!state.media.coarsePointer || !state.media.noHover)) {
    found.push("touch emulation was not active (pointer/hover media)")
  }
  if (!spec.touch && state.media.coarsePointer) {
    found.push("desktop run unexpectedly had a coarse pointer")
  }
  return found
}

export function pickerViolations(state: UiProbe, spec: ViewportSpec): string[] {
  const visible = state.starter.cards.filter((card) => card.visible)
  if (visible.length === 0) {
    return ["no visible starter card in the draft picker"]
  }
  const usable = visible.filter(
    (card) =>
      card.hitTestable &&
      (!spec.touch || (card.width >= 40 && card.height >= 40)),
  )
  if (usable.length === 0) return ["no hit-testable starter card"]
  return []
}

export function careViolations(state: UiProbe, spec: ViewportSpec): string[] {
  const found: string[] = []
  if (state.dock.expanded !== "true") found.push("the action dock did not open")
  const ready = state.dock.care.filter((control) => control.ready)
  if (ready.length === 0) found.push("no ready care action after drafting")
  const usable = ready.filter(
    (control) =>
      control.hitTestable &&
      (!spec.touch || (control.width >= 40 && control.height >= 40)),
  )
  if (usable.length === 0) found.push("no hit-testable ready care action")
  if (state.ap.total === 0 || state.ap.filled >= state.ap.total) {
    found.push("the care action did not spend an AP")
  }
  return found
}

function toResult(
  spec: ViewportSpec,
  scenario: string,
  gathered: Gathered,
  found: string[],
  screenshot: string | null,
): RunResult {
  return {
    scenario,
    viewport: spec.name,
    pass: found.length === 0,
    violations: found,
    screenshot,
    console: {
      total: gathered.console.total,
      errors: gathered.console.errors,
      warnings: gathered.console.warnings,
      appWarnings: gathered.console.appWarnings,
      noiseWarnings: gathered.console.noiseWarnings,
    },
    requests: {
      total: gathered.requests.length,
      failed: gathered.requests.filter(
        (line) => !statusOk(line.status) && !isBrowserAborted(line),
      ).length,
      aborted: gathered.requests.filter((line) => isBrowserAborted(line))
        .length,
    },
    layout: {
      width: gathered.probe.viewport.width,
      height: gathered.probe.viewport.height,
      overflow: gathered.probe.layout.horizontalOverflow,
    },
    touch: spec.touch,
  }
}

function emptyProbe(): UiProbe {
  return {
    title: "",
    bootPlate: true,
    starterOverlay: false,
    canvas: null,
    hudStack: false,
    hudNodes: 0,
    starter: { cards: [] },
    viewport: { width: 0, height: 0 },
    layout: { clientWidth: 0, scrollWidth: 0, horizontalOverflow: false },
    media: { coarsePointer: false, noHover: false },
    creature: { expanded: null },
    dock: { expanded: null, care: [] },
    ap: { total: 0, filled: 0 },
  }
}

function emptyRanchProbe(): RanchProbe {
  const panel = () => ({
    open: false,
    visible: false,
    hit: false,
    rect: { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
    toggleVisible: false,
    toggleHit: false,
    toggleFocused: false,
    focusInside: false,
  })
  return {
    panels: { creature: panel(), overflow: panel(), dock: panel() },
    pickerVisible: false,
    focusHidden: false,
    focusLabel: "",
    focusOnBody: false,
    focusVisible: false,
    focusFocusable: false,
    modal: {
      open: false,
      label: null,
      ariaModal: false,
      focusInModal: false,
      focusHidden: false,
      focusLabel: "",
      scrimHit: false,
      backgroundCount: 0,
      inertCount: 0,
      ariaHiddenCount: 0,
      restoredCount: 0,
    },
    ranch: {
      starterOverlay: false,
      day: null,
      giftPending: false,
      stage: null,
      generation: 0,
      lineageVisible: false,
      hudNodes: 0,
      graduateVisible: false,
      calloutVisible: false,
      tier: "",
      cupOpen: false,
      cupScreen: null,
      cupReady: false,
      rewardText: [],
      stableCount: 0,
    },
    layout: { clientWidth: 0, scrollWidth: 0, horizontalOverflow: false },
    viewport: { width: 0, height: 0 },
  }
}

function emptyResult(
  spec: ViewportSpec,
  scenario: string,
  reason: string,
): RunResult {
  return toResult(
    spec,
    scenario,
    {
      probe: emptyProbe(),
      ranch: emptyRanchProbe(),
      console: {
        total: 0,
        errors: 0,
        warnings: 0,
        appWarnings: 0,
        noiseWarnings: 0,
        lines: [],
      },
      requests: [],
    },
    [reason],
    null,
  )
}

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

/** A phone panel swap must not keep focus inside the panel it just hid. */
export function focusSwapViolations(state: {
  readonly focusInsideBefore: boolean
  readonly overflowOpen: boolean
  readonly dockOpen: boolean
  readonly focusHidden: boolean
  readonly focusOnBody: boolean
  readonly survivorVisible: boolean
  readonly survivorFocusable: boolean
}): string[] {
  const found: string[] = []
  if (!state.focusInsideBefore) {
    found.push("focus was not inside More before Actions opened")
  }
  if (state.overflowOpen) found.push("More stayed open when Actions opened")
  if (!state.dockOpen) {
    found.push("Actions did not open when it replaced More")
  }
  if (state.focusHidden) {
    found.push(
      "focus remained on a CSS-hidden control after Actions replaced More",
    )
  }
  if (state.focusOnBody) {
    found.push("focus fell back to the document body after the swap")
  }
  if (!state.survivorVisible) {
    found.push("focus did not survive on a visible control after the swap")
  }
  if (!state.survivorFocusable) {
    found.push("focus survived on a non-focusable element after the swap")
  }
  return found
}

/** A viewport round trip must land on the requested width with focus intact. */
export function tierRoundTripViolations(state: {
  readonly width: number
  readonly expectedWidth: number
  readonly focusHidden: boolean
  readonly focusOnBody: boolean
  readonly survivorVisible: boolean
  readonly survivorFocusable: boolean
}): string[] {
  const found: string[] = []
  if (state.width !== state.expectedWidth) {
    found.push(
      `the viewport stayed at ${state.width}px instead of ${state.expectedWidth}px after the tier round trip`,
    )
  }
  if (state.focusHidden) {
    found.push("focus stayed on a CSS-hidden control after the tier round trip")
  }
  if (state.focusOnBody) {
    found.push("focus fell back to the document body after the tier round trip")
  }
  if (!state.survivorVisible || !state.survivorFocusable) {
    found.push(
      "focus did not move to a visible focusable control after the tier round trip",
    )
  }
  return found
}

/**
 * The focused control is only hidden once the phone tier stops laying its plate
 * out. A folded class alone is not proof: the plate's head row stays laid out
 * when collapsed, so the guard reads the painted box too.
 */
export function foldViolations(panel: {
  readonly open: boolean
  readonly visible: boolean
}): string[] {
  if (panel.open || panel.visible) {
    return [
      "the phone tier kept the focused creature plate laid out, so the hidden-focus case was not exercised",
    ]
  }
  return []
}

/** Turn a focus-swap outcome into violations, naming a failed action once. */
export function swapViolations(outcome: ActionOutcome): string[] {
  if (outcome.failed) return [`focus swap could not run: ${outcome.failed}`]
  if (outcome.clicked === false) {
    return [`focus swap could not run: ${outcome.reason ?? "unknown reason"}`]
  }
  return focusSwapViolations({
    focusInsideBefore: outcome.focusInsideBefore ?? false,
    overflowOpen: outcome.overflowOpen ?? true,
    dockOpen: outcome.dockOpen ?? false,
    focusHidden: outcome.focusHidden ?? true,
    focusOnBody: outcome.focusOnBody ?? true,
    survivorVisible: outcome.survivorVisible ?? false,
    survivorFocusable: outcome.survivorFocusable ?? false,
  })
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

function panelObservation(
  state: RanchProbe,
  target: PanelKey,
): PanelObservation {
  return {
    target,
    panels: state.panels,
    pickerVisible: state.pickerVisible,
    focusHidden: state.focusHidden,
    overflow: state.layout.horizontalOverflow,
    viewport: state.viewport,
  }
}

function modalObservation(state: RanchProbe): ModalObservation {
  return {
    open: state.modal.open,
    label: state.modal.label,
    ariaModal: state.modal.ariaModal,
    focusInModal: state.modal.focusInModal,
    focusHidden: state.modal.focusHidden || state.focusHidden,
    focusLabel: state.modal.focusLabel || state.focusLabel,
    backgroundCount: state.modal.backgroundCount,
    inertCount: state.modal.inertCount,
    ariaHiddenCount: state.modal.ariaHiddenCount,
    restoredCount: state.modal.restoredCount,
    scrimHit: state.modal.scrimHit,
    invokerLabel: null,
    returnFocusLabel: null,
  }
}

export async function driveCell(
  browser: BrowserHandle,
  url: string,
  spec: ViewportSpec,
  scenario: string,
  evidenceDir: string,
  emit: (message: string) => void = log,
  seedSave: string | null = null,
): Promise<CellRun> {
  let context: BrowserContextHandle | null = null
  let page: PageLike | null = null
  let transport: TransportCapture | null = null
  let opened = false
  const seedPayload = scenario === "mature-ranch" ? seedSave : null
  if (scenario === "mature-ranch" && seedPayload === null) {
    return {
      result: emptyResult(
        spec,
        scenario,
        "the mature-ranch fixture was not loaded",
      ),
      a11y: { pairs: [], skippedRules: [], error: null },
    }
  }
  const seeded = seedPayload !== null

  const requirePage = (): PageLike => {
    if (page === null) throw new Error("the browser page is not open")
    return page
  }
  const probe = (): Promise<UiProbe> => probePage(requirePage())
  const ranchProbe = (): Promise<RanchProbe> => ranchProbePage(requirePage())
  const sparProbe = (): Promise<SparObservation> => sparProbePage(requirePage())
  const runAction = (name: ActionName): Promise<ActionOutcome> =>
    runRanchAction(requirePage(), name)
  const runSparAction = (name: SparActionName): Promise<ActionOutcome> =>
    executeSparAction(requirePage(), name)
  const gather = async (): Promise<Gathered> => {
    const active = requirePage()
    if (transport === null) throw new Error("transport capture is not attached")
    return {
      probe: await probePage(active),
      ranch: await ranchProbePage(active),
      console: transport.consoleReport(),
      requests: transport.requests(),
    }
  }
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

  // The onboarding callout is a real overlay that intercepts taps. All
  // generated actions tap its Got it button first; direct gestures need the
  // same treatment after each screen transition.
  const hints: HintObservation[] = []
  const clearCallouts = async (stage: string): Promise<void> => {
    await runAction("dismiss-hints")
    await waitFor(
      `callouts to be dismissed after ${stage}`,
      DRAFT_TIMEOUT_MS,
      async () => !(await ranchProbe()).ranch.calloutVisible,
    )
    const after = await ranchProbe()
    hints.push({ stage, visible: Boolean(after.ranch.calloutVisible) })
  }

  let last: Gathered | null = null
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
  const sampleA11y = async (): Promise<void> => {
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
  let a11y: A11yProbe = { pairs: [], skippedRules: [], error: null }
  let reason: string | null = null
  const scenarioFound: string[] = []
  let screenshot: string | null = null
  const shoot = async (): Promise<void> => {
    if (!opened || page === null) return
    const target = resolve(
      evidenceDir,
      `${artifactName(scenario, spec.name)}.png`,
    )
    screenshot = target
    try {
      await page.screenshot({ path: target })
    } catch (error) {
      emit(`${scenario}/${spec.name}: screenshot failed: ${messageOf(error)}`)
      screenshot = null
    }
  }
  /**
   * A mid-flow still, so the evidence shows the screen under test rather than
   * only where the cell ended. Failure here is logged and never fails the cell.
   */
  const shot = async (label: string): Promise<void> => {
    if (!opened || page === null) return
    try {
      await page.screenshot({
        path: resolve(evidenceDir, `${label}__${spec.name}.png`),
      })
    } catch (error) {
      emit(
        `${scenario}/${spec.name}: ${label} still failed: ${messageOf(error)}`,
      )
    }
  }

  try {
    context = await browser.newContext({
      viewport: { width: spec.width, height: spec.height },
      hasTouch: spec.touch,
      isMobile: spec.touch,
      ...(seedPayload !== null
        ? { storageState: seedStorageState(url, seedPayload) }
        : {}),
    })
    page = await withTimeout(
      context.newPage(),
      BOOT_TIMEOUT_MS,
      "opening the browser page",
    )
    transport = captureTransport(page)
    await withTimeout(
      page.goto(url),
      BOOT_TIMEOUT_MS,
      "loading the production build",
    )
    opened = true

    if (seedPayload !== null) {
      const stored = await page.evaluate(
        (key) => ({
          length: window.localStorage.length,
          raw: window.localStorage.getItem(key),
        }),
        SAVE_KEY,
      )
      if (stored.length !== 1 || stored.raw !== seedPayload) {
        throw new Error(
          `the seeded mature context did not keep the fixture in localStorage: ${stored.length} item(s), ${stored.raw === null ? "missing" : "different"} ${SAVE_KEY}`,
        )
      }
    } else {
      const stored = await page.evaluate(() => window.localStorage.length)
      if (stored !== 0) {
        throw new Error(
          `the browser context was not empty: ${stored} localStorage item(s)`,
        )
      }
    }

    await waitFor("the ranch to boot", BOOT_TIMEOUT_MS, async () => {
      const state = await probe()
      return !state.bootPlate && state.canvas !== null
    })
    if (seeded) {
      await waitFor(
        "the seeded mature ranch to boot",
        BOOT_TIMEOUT_MS,
        async () => {
          const state = await probe()
          return (
            !state.starterOverlay && state.hudStack && state.canvas !== null
          )
        },
      )
      // The seeded flow reaches the cup much sooner than a fresh save. Let
      // the ranch music bed finish streaming before the cup crossfade pauses
      // it, so parallel cells do not record an aborted media request.
      const activeTransport = transport
      if (activeTransport === null) {
        throw new Error("the browser transport was not captured")
      }
      await waitFor(
        "the ranch music bed request to finish",
        BOOT_TIMEOUT_MS,
        async () => {
          const suffix = "/audio/music/ranch.ogg"
          if (activeTransport.finished().some((url) => url.endsWith(suffix))) {
            return true
          }
          return activeTransport
            .requests()
            .some((line) => line.url.endsWith(suffix) && !statusOk(line.status))
        },
      )
    } else {
      await waitFor(
        "the starter picker to open",
        BOOT_TIMEOUT_MS,
        async () => (await probe()).starterOverlay,
      )

      const picker = await probe()
      const pickerFound = pickerViolations(picker, spec)
      if (pickerFound.length > 0) throw new Error(pickerFound.join("; "))

      // Enter drafts (and hatches) the focused first species card: no species
      // name, fixed index or save fixture is involved.
      await requirePage().keyboard.press("Enter")
      await waitFor(
        "the drafted starter to reach the ranch",
        DRAFT_TIMEOUT_MS,
        async () => {
          const state = await probe()
          return (
            !state.starterOverlay && state.hudStack && state.canvas !== null
          )
        },
      )
    }

    const openDock = async (): Promise<void> => {
      const initial = await probe()
      if (initial.dock.expanded !== "true") {
        // On phone tiers the expanded creature plate hides the whole dock
        // (:has in ranch.css), so its head cannot be tapped until the plate
        // folds. This is a real user gesture, not a state injection.
        if (spec.touch && initial.creature.expanded === "true") {
          await requirePage()
            .locator(".creature-plate .collapse-toggle")
            .click({ timeout: DRAFT_TIMEOUT_MS })
          await waitFor(
            "the creature plate to fold",
            DRAFT_TIMEOUT_MS,
            async () => (await probe()).creature.expanded === "false",
          )
        }
        await requirePage()
          .locator(".dock-head")
          .click({ timeout: DRAFT_TIMEOUT_MS })
        await waitFor(
          "the action dock to open",
          DRAFT_TIMEOUT_MS,
          async () => (await probe()).dock.expanded === "true",
        )
      }
    }

    const care = async (): Promise<void> => {
      await openDock()
      const before = (await probe()).ap.filled
      const action = await careAction(requirePage())
      if (action.index < 0)
        throw new Error("no ready care action was clickable")
      await waitFor(
        "the care action to spend AP",
        DRAFT_TIMEOUT_MS,
        async () => (await probe()).ap.filled === before - 1,
      )
    }

    await clearCallouts(seeded ? "seeded" : "draft")

    if (scenario === "starter-ranch" || scenario === "mature-ranch") {
      await care()
      await clearCallouts("care")
    }

    if (scenario === "mature-ranch") {
      const training = await runAction("assign-training")
      if (!training.assigned) {
        throw new Error(
          `scenario blocker: ${training.failed ?? "no training plan was assigned"}`,
        )
      }
      await clearCallouts("training")
      let cupCycles = 0
      let cupEntered = false
      let giftObserved = false
      let hatchClicked = false
      let stableBefore = 0
      let stableAfter = 0
      let giftCleared = false
      let blocker: string | null = null

      let advances = 0
      // Care and advance in real days so the pet stays healthy and enters the
      // second cup day as a trained juvenile, skipping the day-7 cup that a
      // day-1 starter cannot win. Consecutive days ride one browser round trip
      // so the suite stays inside its runtime target.
      const dailyToCup = async (targetDay: number): Promise<void> => {
        const start = (await ranchProbe()).ranch.day
        if (start == null) {
          throw new Error("scenario blocker: no visible day number")
        }
        for (let step = 0; step < 12; step += 1) {
          const current = (await ranchProbe()).ranch.day
          if (current != null && current >= targetDay) return
          const from = current ?? start
          const days = Math.min(7, targetDay - from)
          const routine = await runAction(`advance-days-${days}` as ActionName)
          if (routine.failed) {
            throw new Error(`scenario blocker: ${routine.failed}`)
          }
          if (routine.day !== from + days) {
            throw new Error(
              "scenario blocker: the real daily routine did not advance the requested days",
            )
          }
          advances += days
          await clearCallouts("daily routine")
        }
        throw new Error(
          "scenario blocker: the daily routine did not reach a cup day",
        )
      }

      const clickCup = async (name: ActionName): Promise<boolean> => {
        for (let attempt = 0; attempt < 8; attempt += 1) {
          if ((await runAction(name)).clicked !== false) return true
          await sleep(POLL_INTERVAL_MS * 2)
        }
        return false
      }

      const giftPendingSoon = async (): Promise<boolean> => {
        const deadline = Date.now() + 3_000
        while (Date.now() < deadline) {
          if ((await ranchProbe()).ranch.giftPending) return true
          await sleep(POLL_INTERVAL_MS)
        }
        return false
      }

      const playOneCup = async (): Promise<void> => {
        const cup = await runAction("play-full-cup")
        if (!cup.played) {
          throw new Error(
            `scenario blocker: ${cup.failed ?? "the cup could not be played"}`,
          )
        }
        cupEntered = true
        await waitFor(
          "the cup overlay to close",
          DRAFT_TIMEOUT_MS,
          async () => !(await ranchProbe()).ranch.cupOpen,
        )
        cupCycles += 1
      }

      /**
       * Short landscape seats the open More panel under the expanded lineage
       * plate, which puts its last chip (Stable) behind the bottom-left
       * creature plate. Folding the lineage plate first is a real user gesture
       * and lets the panel re-seat above the plate; desktop and portrait never
       * overlap, so they keep the plain click.
       */
      const openStable = async (): Promise<ActionOutcome> => {
        if (spec.touch && spec.height <= 500) {
          const summary = requirePage().locator(".lineage-summary")
          if (
            (await summary.count()) > 0 &&
            (await summary.isVisible()) &&
            (await summary.getAttribute("aria-expanded")) === "true"
          ) {
            await summary.click()
            await waitFor(
              "the lineage plate to fold",
              DRAFT_TIMEOUT_MS,
              async () =>
                (await requirePage()
                  .locator(".lineage-summary")
                  .getAttribute("aria-expanded")) !== "true",
            )
          }
        }
        return runAction("open-stable")
      }

      let cupTarget = 56
      while (cupCycles < MAX_CUP_CYCLES && !giftObserved) {
        if (advances > MAX_CUP_CYCLES * 7 + 63) {
          throw new Error(
            "scenario blocker: the cup chip never became ready before the day budget ran out",
          )
        }
        await dailyToCup(cupTarget)
        cupTarget += 7
        await playOneCup()
        await clearCallouts("cup")
        giftObserved = await giftPendingSoon()
        await clearCallouts("cup rewards")
      }

      if (!giftObserved) {
        blocker =
          `no Silver league gift after ${cupCycles} real cup cycles; ` +
          "missing stage: Silver tier promotion"
      } else {
        const baselineOpened = await openStable()
        if (baselineOpened.clicked === false) {
          scenarioFound.push(
            "the stable could not be opened for the hatch baseline",
          )
        } else {
          await waitFor(
            "the stable to open for the baseline",
            DRAFT_TIMEOUT_MS,
            async () => (await ranchProbe()).modal.open,
          )
          await sampleA11y()
          // A fresh save has one partner, so the stable list may legitimately
          // hold zero rows: the baseline is whatever the painted list shows.
          stableBefore = (await ranchProbe()).ranch.stableCount ?? 0
          await requirePage().keyboard.press("Escape")
          await waitFor(
            "the stable to close after the baseline",
            DRAFT_TIMEOUT_MS,
            async () => !(await ranchProbe()).modal.open,
          )
        }
        // A Silver promotion can grant several species eggs at once, so
        // hatch every pending gift the same way a player would.
        for (
          let egg = 0;
          egg < 6 && (await ranchProbe()).ranch.giftPending;
          egg += 1
        ) {
          if (!(await clickCup("open-gift"))) {
            throw new Error(
              "scenario blocker: the pending gift chip could not be clicked",
            )
          }
          await waitFor(
            "the gift modal to open",
            DRAFT_TIMEOUT_MS,
            async () => {
              const state = await ranchProbe()
              return (
                state.modal.open && (state.modal.label ?? "").includes("Reward")
              )
            },
          )
          await sampleA11y()
          const hatched = (await runAction("hatch-gift")).clicked === true
          hatchClicked = hatchClicked || hatched
          if (!hatched) {
            throw new Error(
              "scenario blocker: the visible Hatch the egg control could not be clicked",
            )
          }
          await waitFor(
            "the gift modal to close after hatching",
            DRAFT_TIMEOUT_MS,
            async () => !(await ranchProbe()).modal.open,
          )
        }
        giftCleared = !(await ranchProbe()).ranch.giftPending
        const stableOpened = await openStable()
        if (stableOpened.clicked !== false) {
          await waitFor("the stable to open", DRAFT_TIMEOUT_MS, async () => {
            const state = await ranchProbe()
            return state.modal.open && (state.ranch.stableCount ?? 0) > 0
          })
          await sampleA11y()
          stableAfter = (await ranchProbe()).ranch.stableCount ?? 0
          await requirePage().keyboard.press("Escape")
          await waitFor(
            "the stable to close",
            DRAFT_TIMEOUT_MS,
            async () => !(await ranchProbe()).modal.open,
          )
        }
        await clearCallouts("hatch")
      }

      // Re-run the fresh ranch geometry/care checks on the grown ranch.
      await care()
      await runAction("open-lineage")
      await waitFor(
        "the lineage plate to open",
        DRAFT_TIMEOUT_MS,
        async () => (await ranchProbe()).ranch.lineageVisible,
      )
      const mature = await ranchProbe()
      scenarioFound.push(
        ...matureViolations({
          ...mature.ranch,
          cupCycles,
          cupEntered,
          giftPending: giftObserved,
          stableBefore,
          stableAfter,
          hatchClicked,
          giftCleared,
          blocker,
        }),
      )
      // The Hall of Fame opens from the expanded lineage plate; sample it while
      // it is on screen, then Escape back to the ranch.
      const hallOpened = await runAction("open-hall")
      if (hallOpened.clicked) {
        await waitFor(
          "the Hall of Fame to open",
          DRAFT_TIMEOUT_MS,
          async () => (await ranchProbe()).modal.open,
        )
        await sampleA11y()
        await requirePage().keyboard.press("Escape")
        await waitFor(
          "the Hall of Fame to close",
          DRAFT_TIMEOUT_MS,
          async () => !(await ranchProbe()).modal.open,
        )
      }
    }

    if (scenario === "ranch-accordion") {
      if (!spec.touch) {
        for (const key of PANEL_KEYS) {
          const openedPanel = await runAction(`panel-open-${key}`)
          if (openedPanel.clicked === false) {
            scenarioFound.push(`${key} toggle could not be clicked open`)
            continue
          }
          await waitFor(
            `${key} panel to open`,
            DRAFT_TIMEOUT_MS,
            async () => (await ranchProbe()).panels[key].open,
          )
          scenarioFound.push(
            ...panelStepViolations(
              panelObservation(await ranchProbe(), key),
              false,
            ),
          )
          const closedPanel = await runAction(`panel-close-${key}`)
          if (closedPanel.clicked === false) {
            scenarioFound.push(`${key} toggle could not be clicked closed`)
            continue
          }
          await waitFor(
            `${key} panel to close`,
            DRAFT_TIMEOUT_MS,
            async () => !(await ranchProbe()).panels[key].open,
          )
          scenarioFound.push(
            ...panelCloseViolations(
              panelObservation(await ranchProbe(), key),
              false,
            ),
          )
        }
        // The only live tier change in the matrix: open the plate and the dock,
        // focus a control the phone tier hides (the plate's rename button),
        // shrink, then grow back, so setTier and keepFocusVisible have to rescue
        // focus for real.
        // A loaded runner can move focus a frame after the resize lands, so give
        // the rescue a bounded window before judging; if it never arrives the
        // verdict below is unchanged.
        const settleFocus = async () => {
          const deadline = Date.now() + 20_000
          while (Date.now() < deadline) {
            const state = await ranchProbe()
            if (
              !state.focusOnBody &&
              state.focusFocusable &&
              state.focusVisible
            )
              return
            await sleep(POLL_INTERVAL_MS)
          }
        }
        const hiddenFocus = await runAction("focus-hidden-control")
        if (!hiddenFocus.focused || !hiddenFocus.visible) {
          scenarioFound.push(
            "the rename control could not take focus before the tier round trip",
          )
        }
        await requirePage().setViewportSize({ width: 393, height: 852 })
        await waitFor(
          "the phone tier to apply",
          DRAFT_TIMEOUT_MS,
          async () => (await ranchProbe()).viewport.width === 393,
        )
        await settleFocus()
        const shrunk = await ranchProbe()
        scenarioFound.push(...foldViolations(shrunk.panels.creature))
        scenarioFound.push(
          ...tierRoundTripViolations({
            width: shrunk.viewport.width,
            expectedWidth: 393,
            focusHidden: shrunk.focusHidden,
            focusOnBody: shrunk.focusOnBody,
            survivorVisible: shrunk.focusVisible,
            survivorFocusable: shrunk.focusFocusable,
          }),
        )
        scenarioFound.push(...swapViolations(await runAction("focus-swap")))
        await requirePage().setViewportSize({
          width: spec.width,
          height: spec.height,
        })
        await waitFor(
          "the desktop tier to return",
          DRAFT_TIMEOUT_MS,
          async () => (await ranchProbe()).viewport.width === spec.width,
        )
        await settleFocus()
        const restored = await ranchProbe()
        scenarioFound.push(
          ...tierRoundTripViolations({
            width: restored.viewport.width,
            expectedWidth: spec.width,
            focusHidden: restored.focusHidden,
            focusOnBody: restored.focusOnBody,
            survivorVisible: restored.focusVisible,
            survivorFocusable: restored.focusFocusable,
          }),
        )
      } else {
        // One action runs all six orders with real locator clicks and in-page
        // observations; the pure assertions below stay unchanged.
        const matrix = await runAction("accordion-orders")
        if ((matrix.rows?.length ?? 0) !== openingOrders().length) {
          scenarioFound.push(
            "the batched accordion run did not cover all six opening orders",
          )
        }
        scenarioFound.push(
          ...batchedOrderViolations(
            { rows: matrix.rows ?? [], failed: matrix.failed ?? null },
            true,
          ),
        )
        // Phone tiers keep one surface open. The swap action opens More, proves
        // focus landed inside it, then clicks only the dock head, so the
        // accordion - not the harness - closes More and rescues focus.
        scenarioFound.push(...swapViolations(await runAction("focus-swap")))
      }
    }

    if (scenario === "modal-focus") {
      const modalFlow = async (): Promise<string> => {
        await clearCallouts("before Spar")
        const openedModal = await runAction("open-spar")
        if (!openedModal.clicked) {
          throw new Error(
            "scenario blocker: the Spar chip could not open the setup modal",
          )
        }
        await waitFor(
          "the ranch modal to open",
          DRAFT_TIMEOUT_MS,
          async () => (await ranchProbe()).modal.open,
        )
        await clearCallouts("Spar setup")
        scenarioFound.push(
          ...modalOpenViolations(modalObservation(await ranchProbe())),
        )
        await sampleA11y()
        await requirePage().keyboard.press("Tab")
        if (!(await ranchProbe()).modal.focusInModal) {
          scenarioFound.push("Tab escaped the modal focus trap")
        }
        return openedModal.label || "Spar"
      }

      const firstInvoker = await modalFlow()
      await requirePage().keyboard.press("Escape")
      await waitFor(
        "the modal to close on Escape",
        DRAFT_TIMEOUT_MS,
        async () => !(await ranchProbe()).modal.open,
      )
      const escaped = await ranchProbe()
      scenarioFound.push(
        ...modalCloseViolations(
          {
            ...modalObservation(escaped),
            returnFocusLabel: escaped.focusLabel,
          },
          firstInvoker,
        ),
      )

      const secondInvoker = await modalFlow()
      await runAction("click-scrim")
      await waitFor(
        "the modal to close on the scrim",
        DRAFT_TIMEOUT_MS,
        async () => !(await ranchProbe()).modal.open,
      )
      const scrimmed = await ranchProbe()
      scenarioFound.push(
        ...modalCloseViolations(
          {
            ...modalObservation(scrimmed),
            returnFocusLabel: scrimmed.focusLabel,
          },
          secondInvoker,
        ),
      )

      // Settings, the nested reset confirm and the Handbook are only reachable
      // from the ranch HUD, so sample each while it is open.
      const settingsOpened = await runAction("open-settings")
      if (!settingsOpened.clicked) {
        throw new Error(
          "scenario blocker: the Settings chip could not open the settings modal",
        )
      }
      await waitFor(
        "the settings modal to open",
        DRAFT_TIMEOUT_MS,
        async () => (await ranchProbe()).modal.open,
      )
      await sampleA11y()
      const resetOpened = await runAction("open-reset")
      if (!resetOpened.clicked) {
        throw new Error(
          "scenario blocker: the New game chip could not open the reset confirm",
        )
      }
      await sampleA11y()
      await requirePage().keyboard.press("Escape")
      // Escape returns to Settings, which is still open, so sample that state.
      await sampleA11y()
      await requirePage().keyboard.press("Escape")
      await waitFor(
        "the settings modal to close",
        DRAFT_TIMEOUT_MS,
        async () => !(await ranchProbe()).modal.open,
      )
      const handbookOpened = await runAction("open-handbook")
      if (!handbookOpened.clicked) {
        throw new Error(
          "scenario blocker: the Handbook chip could not open the handbook",
        )
      }
      await waitFor(
        "the handbook to open",
        DRAFT_TIMEOUT_MS,
        async () => (await ranchProbe()).modal.open,
      )
      await sampleA11y()
      await requirePage().keyboard.press("Escape")
      await waitFor(
        "the handbook to close",
        DRAFT_TIMEOUT_MS,
        async () => !(await ranchProbe()).modal.open,
      )
      const detailOpened = await runAction("open-detail")
      if (!detailOpened.clicked) {
        throw new Error(
          "scenario blocker: the partner-details head could not be clicked",
        )
      }
      await waitFor(
        "the partner details to open",
        DRAFT_TIMEOUT_MS,
        async () => (await ranchProbe()).modal.open,
      )
      await sampleA11y()
      // Partner details has four tabs; the dialog opens on Stats, so sample
      // Growth, Training and Moves before closing it.
      for (const tab of ["#detail-tab-1", "#detail-tab-2", "#detail-tab-3"]) {
        await requirePage().locator(tab).click({ timeout: DRAFT_TIMEOUT_MS })
        await sampleA11y()
      }
      await requirePage().keyboard.press("Escape")
      await waitFor(
        "the partner details to close",
        DRAFT_TIMEOUT_MS,
        async () => !(await ranchProbe()).modal.open,
      )
    }

    if (scenario === "spar-arena") {
      await clearCallouts("before Spar")
      const openedSpar = await runAction("open-spar")
      if (!openedSpar.clicked) {
        throw new Error(
          "scenario blocker: the Spar chip could not open the setup modal",
        )
      }
      await waitFor(
        "the Spar setup modal to open",
        DRAFT_TIMEOUT_MS,
        async () => (await sparProbe()).overlayOpen,
      )
      await sampleA11y()
      const setup = await sparProbe()
      const setupFound = setupViolations(setup)
      scenarioFound.push(...setupFound)
      // A broken setup cannot be armed or launched; the violations above are
      // the evidence, and the remaining steps would only pile on noise.
      if (setupFound.length === 0) {
        const tactic = await runSparAction("spar-arm")
        if (!tactic.clicked) {
          throw new Error(
            `scenario blocker: ${
              tactic.reason ?? "no other tactic could be armed"
            }`,
          )
        }
        const rule = await runSparAction("spar-rule")
        if (!rule.clicked) {
          throw new Error(
            `scenario blocker: ${
              rule.reason ?? "no coach's note could be picked"
            }`,
          )
        }
        scenarioFound.push(
          ...armViolations(
            setup,
            await sparProbe(),
            tactic.label ?? "",
            rule.label ?? "",
          ),
        )
        await shot("spar-setup")
        const started = await runSparAction("spar-start")
        if (!started.clicked) {
          throw new Error(
            "scenario blocker: the Start bout control did not start the bout",
          )
        }
        await waitFor("the arena HUD", DRAFT_TIMEOUT_MS, async () => {
          const state = await sparProbe()
          return state.arena && state.hudVisible
        })
        scenarioFound.push(...arenaViolations(await sparProbe()))
        await shot("spar-bout")
        // The exit only exists after the verdict; the real fast-forward pill
        // shortens the paced playback without skipping an event.
        await runSparAction("spar-speed")
        await waitFor(
          "the bout to finish and offer the exit",
          BOUT_TIMEOUT_MS,
          async () => (await sparProbe()).exitVisible,
        )
        scenarioFound.push(...exitViolations(await sparProbe()))
        const exited = await runSparAction("spar-exit")
        if (!exited.clicked) {
          throw new Error(
            `scenario blocker: ${
              exited.reason ?? "the in-battle exit did not return to the ranch"
            }`,
          )
        }
        await waitFor(
          "the ranch to return after the bout",
          DRAFT_TIMEOUT_MS,
          async () => {
            const state = await sparProbe()
            return !state.arena && !state.overlayOpen
          },
        )
        await clearCallouts("return to the ranch")
        scenarioFound.push(...returnViolations(await sparProbe()))
      }
    }

    await settleAnimations()
    last = await gather()
    await sampleA11y()
    await shoot()
    hints.push({
      stage: "final",
      visible: Boolean(last.ranch.ranch.calloutVisible),
    })
    const found = [
      ...violations(last),
      ...layoutViolations(last.probe, spec),
      ...calloutViolations(hints),
      ...scenarioFound,
    ]
    if (scenario === "starter-ranch" || scenario === "mature-ranch") {
      found.push(...careViolations(last.probe, spec))
    }
    if (found.length > 0) reason = found.join("; ")
  } catch (error) {
    reason = messageOf(error)
    await shoot()
    if (last === null && page !== null && transport !== null) {
      try {
        last = await gather()
        // A cup owns the screen while it runs and hides the ranch HUD on
        // purpose, so the ranch rules do not describe this state; the console
        // and request rules still do.
        const found = last.ranch.ranch.cupOpen
          ? [
              ...transportViolations(last),
              ...layoutViolations(last.probe, spec),
              ...scenarioFound,
            ]
          : [
              ...violations(last),
              ...layoutViolations(last.probe, spec),
              ...scenarioFound,
            ]
        if (found.length > 0) reason = `${reason} - ${found.join("; ")}`
      } catch (caught) {
        emit(
          `${scenario}/${spec.name}: could not gather evidence: ${messageOf(caught)}`,
        )
      }
    }
  } finally {
    if (context !== null) {
      try {
        await context.close()
      } catch (error) {
        emit(
          `${scenario}/${spec.name}: could not close session: ${messageOf(error)}`,
        )
      }
    }
  }

  a11y = {
    pairs: [...a11yPairs.values()],
    skippedRules: [...a11ySkipped],
    error: a11yErrors.length > 0 ? a11yErrors.join("; ") : null,
  }
  const gathered: Gathered = last ?? {
    probe: emptyProbe(),
    ranch: emptyRanchProbe(),
    console: {
      total: 0,
      errors: 0,
      warnings: 0,
      appWarnings: 0,
      noiseWarnings: 0,
      lines: [],
    },
    requests: [],
  }
  return {
    result: toResult(
      spec,
      scenario,
      gathered,
      reason === null ? [] : [reason],
      screenshot,
    ),
    a11y,
  }
}

/** Injectable seams so harness logic can be tested without a real browser. */
export interface HarnessDeps {
  readonly launch?: BrowserLauncher
  readonly startServer?: () => BuildServer | Promise<BuildServer>
  readonly evidenceDir?: string
  readonly driveCell?: (
    browser: BrowserHandle,
    url: string,
    spec: ViewportSpec,
    scenario: string,
    evidenceDir: string,
  ) => Promise<CellRun>
  /** Reads and validates the mature-ranch fixture before browser launch. */
  readonly readFixture?: () => string
  readonly log?: (message: string) => void
  /** Terminal JSON line; injectable so tests stay quiet and can assert it. */
  readonly print?: (line: string) => void
}

export async function main(
  argv: readonly string[] = process.argv.slice(2),
  env: Record<string, string | undefined> = process.env,
  deps: HarnessDeps = {},
): Promise<number> {
  const evidenceDir = deps.evidenceDir ?? EVIDENCE_DIR
  const emit = deps.log ?? log
  mkdirSync(evidenceDir, { recursive: true })

  let server: BuildServer | null = null
  let setupError: string | null = null
  try {
    server = await (deps.startServer ? deps.startServer() : startBuildServer())
  } catch (error) {
    setupError = messageOf(error)
  }
  const url = (server?.url ?? "").replace(/\/$/, "")
  let concurrency = DEFAULT_CELL_CONCURRENCY
  if (server !== null) {
    try {
      const page = await fetch(`${url}/`)
      if (!page.ok) {
        throw new Error(
          `the production build has no index.html (${page.status})`,
        )
      }
      const html = await page.text()
      if (!/<script[^>]+type="module"/.test(html)) {
        throw new Error("the production index.html has no module script")
      }
      concurrency = parseConcurrency(env.UI_CONCURRENCY)
    } catch (error) {
      setupError = messageOf(error)
    }
  }

  const forceFailTarget = parseForceFail(env.UI_FORCE_FAIL)
  let selection: Selection | null = null
  let selectionError: string | null = null
  try {
    selection = resolveSelection(
      env.UI_SCENARIO,
      env.UI_VIEWPORT,
      forceFailTarget,
      parseTierArgv(argv),
    )
  } catch (error) {
    selectionError = messageOf(error)
  }

  let fixturePayload: string | null = null
  if (setupError === null && selection !== null) {
    const needsMatureFixture = selection.cells.some(
      (cell) => cell.scenario === "mature-ranch",
    )
    if (needsMatureFixture) {
      try {
        const raw = (deps.readFixture ?? loadMatureFixture)()
        parseMatureFixture(raw)
        fixturePayload = raw
      } catch (error) {
        setupError = messageOf(error)
      }
    }
  }

  let browser: BrowserHandle | null = null
  if (setupError === null && selection !== null) {
    try {
      browser = await (deps.launch ?? launchChromium)()
    } catch (error) {
      setupError = messageOf(error)
    }
  }

  const a11yOrdered: (A11yCell | undefined)[] = []
  const skippedRules = new Set<string>()
  const results: RunResult[] = []
  try {
    if (
      setupError === null &&
      browser !== null &&
      selection !== null &&
      server !== null
    ) {
      const activeBrowser = browser
      const activeUrl = url
      const forceFail = forceFailTarget
      if (forceFail) {
        emit(`forcing failure for ${forceFail.scenario}/${forceFail.viewport}`)
      }
      const cells = selection.cells
      const ordered: RunResult[] = new Array(cells.length)
      let next = 0
      const worker = async (): Promise<void> => {
        for (;;) {
          const index = next
          next += 1
          if (index >= cells.length) return
          const cell = cells[index]
          if (!cell) return
          const { scenario, viewport: spec } = cell
          const cellStarted = Date.now()
          let cellRun: CellRun
          try {
            cellRun = deps.driveCell
              ? await deps.driveCell(
                  activeBrowser,
                  activeUrl,
                  spec,
                  scenario,
                  evidenceDir,
                )
              : await driveCell(
                  activeBrowser,
                  activeUrl,
                  spec,
                  scenario,
                  evidenceDir,
                  emit,
                  scenario === "mature-ranch" ? fixturePayload : null,
                )
          } catch (error) {
            cellRun = {
              result: emptyResult(spec, scenario, messageOf(error)),
              a11y: { pairs: [], skippedRules: [], error: null },
            }
          }
          const a11yFound = a11yProbeViolations(cellRun.a11y)
          const withA11y =
            a11yFound.length === 0
              ? cellRun.result
              : {
                  ...cellRun.result,
                  pass: false,
                  violations: [...cellRun.result.violations, ...a11yFound],
                }
          const result = applyForcedFailure(withA11y, forceFail)
          ordered[index] = result
          a11yOrdered[index] = {
            scenario,
            viewport: spec.name,
            pairs: cellRun.a11y.pairs,
          }
          for (const rule of cellRun.a11y.skippedRules) skippedRules.add(rule)
          emit(
            `${scenario}/${spec.name}: ${result.pass ? "pass" : "fail"} ` +
              `${((Date.now() - cellStarted) / 1000).toFixed(1)}s`,
          )
        }
      }
      await Promise.all(Array.from({ length: concurrency }, () => worker()))
      results.push(...ordered)
    } else {
      const reason =
        setupError ?? selectionError ?? "the browser did not launch"
      for (const scenario of SCENARIO_ORDER) {
        for (const spec of VIEWPORTS) {
          results.push(emptyResult(spec, scenario, reason))
        }
      }
    }
  } finally {
    if (browser !== null) {
      try {
        await browser.close()
      } catch (error) {
        emit(`could not close the browser: ${messageOf(error)}`)
      }
    }
    if (server !== null) {
      try {
        await server.stop()
      } catch (error) {
        emit(`could not stop the static server: ${messageOf(error)}`)
      }
    }
  }

  const reportFile = resolve(evidenceDir, REPORT_FILE_NAME)
  const a11yFile = resolve(evidenceDir, A11Y_FILE_NAME)
  const report = buildReport(results)
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`)
  const a11y = {
    schema: A11Y_SCHEMA,
    results: a11yOrdered.filter(
      (entry): entry is A11yCell => entry !== undefined,
    ),
    skippedRules: [...skippedRules].sort(),
  }
  writeFileSync(a11yFile, `${JSON.stringify(a11y, null, 2)}\n`)
  emit(
    `a11y ${a11y.results.length} cells, ` +
      `${a11y.results.reduce((total, entry) => total + entry.pairs.length, 0)} pairs`,
  )
  emit(`target ${url}`)
  emit(
    `RESULT ${report.status} ${report.summary.passed}/${report.summary.total}`,
  )
  for (const failure of report.failures) {
    emit(
      `${failure.scenario}/${failure.viewport}: ${failure.violations.join("; ")}`,
    )
  }
  const terminal = JSON.stringify({
    ui: report.status,
    summary: report.summary,
    failures: report.failures.map((item) => ({
      scenario: item.scenario,
      viewport: item.viewport,
      violations: item.violations,
    })),
    report: reportFile,
  })
  if (deps.print) deps.print(terminal)
  else console.log(terminal)
  return exitCode(report)
}

if (import.meta.main) process.exit(await main())
