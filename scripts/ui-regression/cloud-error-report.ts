import { writeFileSync } from "node:fs"
import { type CellReport, REPORT_PATH, VIEWPORTS } from "./cloud-error-support"

/**
 * Write the cloud-error report JSON, print the per-cell and summary lines, and
 * return the process exit code. Kept beside the scenario support so the main
 * module stays under the harness size cap.
 */
export function writeCloudErrorReport(
  apiOrigin: string,
  cells: readonly CellReport[],
  setupError: string | null,
): number {
  const violations = cells.flatMap((cell) =>
    cell.violations.map((violation) => `${cell.viewport}: ${violation}`),
  )
  if (setupError) violations.push(`setup: ${setupError}`)
  const passed = violations.length === 0 && cells.length === VIEWPORTS.length
  const report = {
    schema: "cloud-error-evidence/v1",
    generatedAt: new Date().toISOString(),
    apiOrigin,
    status: passed ? "pass" : "fail",
    cells,
    violations,
  }
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`)

  for (const cell of cells) {
    console.log(
      `cloud-error: ${cell.viewport}: ${cell.violations.length === 0 ? "pass" : "fail"} ` +
        `${cell.assertions} assertions, a11y pairs ${cell.a11yPairs}, ` +
        `pulls ${cell.pulls}`,
    )
    for (const violation of cell.violations) {
      console.log(`cloud-error: ${cell.viewport}: ${violation}`)
    }
  }
  if (setupError) console.log(`cloud-error: setup: ${setupError}`)
  console.log(`cloud-error: report ${REPORT_PATH}`)
  console.log(`cloud-error: RESULT ${passed ? "pass" : "fail"}`)
  return passed ? 0 : 1
}
