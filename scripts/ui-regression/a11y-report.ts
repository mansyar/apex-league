/**
 * Markdown audit renderer for the accessibility collector's JSON.
 *
 * `renderAudit` is pure: `run.ts` writes `a11y.json`, and the primary agent
 * feeds that object back in to produce the audit tables. Keeping the decision
 * rules here means the same pair classification is testable without a browser.
 */

import { AA_BODY, AA_LARGE } from "./contrast"

/** The evidence file's schema tag. */
export const A11Y_SCHEMA = "ui-regression/a11y/v1"

export type A11yState =
  | "default"
  | "hover"
  | "focus"
  | "focus-visible"
  | "selected"

export interface A11yPair {
  readonly selector: string
  readonly surface: string
  readonly text: string
  readonly color: string
  readonly background: string
  readonly ratio: number
  readonly fontSize: number
  readonly fontWeight: number
  readonly large: boolean
  readonly disabled: boolean
  readonly state: A11yState
  readonly count: number
}

export interface A11yCell {
  readonly scenario: string
  readonly viewport: string
  readonly pairs: readonly A11yPair[]
}

export interface AuditInput {
  readonly schema: string
  readonly results: readonly A11yCell[]
  readonly skippedRules?: readonly string[]
}

export type PairStatus = "pass" | "fail" | "exempt" | "unmeasured"

export interface AuditSummary {
  readonly pairs: number
  readonly pass: number
  readonly fail: number
  readonly exempt: number
  readonly unmeasured: number
  readonly skippedRules: number
}

function thresholdOf(pair: A11yPair): number {
  return pair.large ? AA_LARGE : AA_BODY
}

function measurable(pair: A11yPair): boolean {
  return !pair.disabled && Number.isFinite(pair.ratio) && pair.ratio > 0
}

/** Classify one rendered pair. Disabled states are the WCAG 1.4.3 exemption. */
export function pairStatus(pair: A11yPair): PairStatus {
  if (pair.disabled) return "exempt"
  if (!measurable(pair)) return "unmeasured"
  return pair.ratio >= thresholdOf(pair) ? "pass" : "fail"
}

/**
 * One stable message per non-exempt pair below its AA threshold, sorted and
 * de-duplicated so a cell result is deterministic. Disabled rows are the WCAG
 * 1.4.3 exemption; non-finite or zero ratios are unmeasured, not failures.
 */
export function a11yViolations(pairs: readonly A11yPair[]): string[] {
  const found = new Set<string>()
  for (const pair of pairs) {
    if (!measurable(pair)) continue
    const required = thresholdOf(pair)
    if (pair.ratio >= required) continue
    found.add(
      `${pair.selector} [${pair.state}] ${pair.ratio.toFixed(2)}:1 < ${required.toFixed(1)}:1`,
    )
  }
  return [...found].sort()
}

/** What a collector run returns, including the crash sentinel. */
export interface A11yProbeResult {
  readonly pairs: readonly A11yPair[]
  readonly skippedRules: readonly string[]
  readonly error: string | null
}

/**
 * The cell's a11y verdict: the pair assertion plus the probe-crash sentinel.
 * A crashed collector still writes its empty pair list for reporting, but it
 * must fail the cell instead of passing with zero measured pairs.
 */
export function a11yProbeViolations(probe: A11yProbeResult): string[] {
  const found = a11yViolations(probe.pairs)
  if (probe.error) found.push(`a11y probe failed: ${probe.error}`)
  return found.sort()
}

export function summarizeAudit(input: AuditInput): AuditSummary {
  const pairs = input.results.flatMap((cell) => cell.pairs)
  const counts = { pass: 0, fail: 0, exempt: 0, unmeasured: 0 }
  for (const pair of pairs) counts[pairStatus(pair)] += 1
  return {
    pairs: pairs.length,
    ...counts,
    skippedRules: input.skippedRules?.length ?? 0,
  }
}

interface GroupedPair {
  readonly viewport: string
  readonly pair: A11yPair
}

interface AuditRow {
  readonly surface: string
  readonly selector: string
  readonly state: string
  readonly status: PairStatus
  readonly worst: number | null
  readonly required: number
  readonly viewports: readonly string[]
  readonly count: number
}

function groupPairs(input: AuditInput): AuditRow[] {
  const groups = new Map<string, GroupedPair[]>()
  for (const cell of input.results) {
    for (const pair of cell.pairs) {
      const key = `${pair.surface}\u0000${pair.selector}\u0000${pair.state}`
      const bucket = groups.get(key)
      if (bucket) bucket.push({ viewport: cell.viewport, pair })
      else groups.set(key, [{ viewport: cell.viewport, pair }])
    }
  }

  const rows: AuditRow[] = []
  for (const bucket of groups.values()) {
    const first = bucket[0]
    if (!first) continue
    const measured = bucket.filter((entry) => measurable(entry.pair))
    const exempt = bucket.every((entry) => entry.pair.disabled)
    const failing = new Set<string>()
    for (const entry of measured) {
      if (pairStatus(entry.pair) === "fail") failing.add(entry.viewport)
    }
    let worst: AuditRow["worst"] = null
    let required = AA_BODY
    let status: PairStatus = exempt ? "exempt" : "unmeasured"
    if (measured.length > 0) {
      const lowest = measured.reduce((left, right) =>
        right.pair.ratio < left.pair.ratio ? right : left,
      )
      worst = lowest.pair.ratio
      required = thresholdOf(lowest.pair)
      status = failing.size > 0 ? "fail" : "pass"
    }
    rows.push({
      surface: first.pair.surface,
      selector: first.pair.selector,
      state: first.pair.state,
      status,
      worst,
      required,
      viewports: [...failing].sort(),
      count: bucket.reduce((total, entry) => total + entry.pair.count, 0),
    })
  }

  return rows.sort((left, right) => {
    if (left.surface !== right.surface) {
      return left.surface < right.surface ? -1 : 1
    }
    if (left.selector !== right.selector) {
      return left.selector < right.selector ? -1 : 1
    }
    if (left.state !== right.state) return left.state < right.state ? -1 : 1
    return 0
  })
}

function cell(value: string): string {
  const text = value.replace(/\\/g, "\\\\").replace(/\|/g, "\\|")
  const collapsed = text.replace(/\s+/g, " ").trim()
  return collapsed.length > 0 ? collapsed : "—"
}

function ratioText(value: number | null): string {
  return value === null ? "—" : value.toFixed(2)
}

/** Render the summary and one row per surface/selector/state. */
export function renderAudit(input: AuditInput): string {
  const summary = summarizeAudit(input)
  const rows = groupPairs(input)
  const lines: string[] = [
    "# Accessibility contrast audit",
    "",
    "## Summary",
    "",
    "| Measure | Count |",
    "| --- | ---: |",
    `| Pairs | ${summary.pairs} |`,
    `| Pass | ${summary.pass} |`,
    `| Fail | ${summary.fail} |`,
    `| Exempt (WCAG 1.4.3 disabled) | ${summary.exempt} |`,
    `| Unmeasured | ${summary.unmeasured} |`,
    `| Skipped rules | ${summary.skippedRules} |`,
    "",
    "## Pairs",
    "",
    "| Surface | Selector | State | Status | Worst ratio | Required | Failing viewports | Nodes |",
    "| --- | --- | --- | --- | ---: | ---: | --- | ---: |",
  ]
  for (const row of rows) {
    lines.push(
      `| ${cell(row.surface)} | ${cell(row.selector)} | ${cell(row.state)} ` +
        `| ${row.status} | ${ratioText(row.worst)} | ${row.required.toFixed(1)} ` +
        `| ${row.viewports.length === 0 ? "—" : row.viewports.map(cell).join(", ")} ` +
        `| ${row.count} |`,
    )
  }
  return `${lines.join("\n")}\n`
}
