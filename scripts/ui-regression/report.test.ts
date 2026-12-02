import { describe, expect, test } from "bun:test"
import {
  artifactName,
  buildReport,
  exitCode,
  orderRuns,
  type RunResult,
  VIEWPORT_ORDER,
} from "./report"

function run(overrides: Partial<RunResult> = {}): RunResult {
  return {
    scenario: "starter-ranch",
    viewport: "desktop",
    pass: true,
    violations: [],
    screenshot: null,
    console: {
      total: 0,
      errors: 0,
      warnings: 0,
      appWarnings: 0,
      noiseWarnings: 0,
    },
    requests: { total: 12, failed: 0 },
    layout: { width: 1440, height: 900, overflow: false },
    touch: false,
    ...overrides,
  }
}

describe("report identity", () => {
  test("keeps each run's scenario and viewport in the ordered results", () => {
    const report = buildReport(
      [run({ viewport: "phone-portrait" }), run({ viewport: "desktop" })],
      "bun run test:ui",
    )
    expect(report.schema).toBe("ui-regression/v1")
    expect(report.command).toBe("bun run test:ui")
    expect(
      report.results.map((item) => `${item.scenario}/${item.viewport}`),
    ).toEqual(["starter-ranch/desktop", "starter-ranch/phone-portrait"])
  })

  test("the viewport matrix is exactly the three Phase 1 cells", () => {
    expect(VIEWPORT_ORDER).toEqual([
      "desktop",
      "phone-portrait",
      "phone-landscape",
    ])
  })

  test("refuses to report an empty run as a pass", () => {
    expect(() => buildReport([])).toThrow(
      "no cells to report: a regression run is never empty",
    )
  })
})

describe("failure ordering", () => {
  test("sorts results and failures by scenario then viewport, not input order", () => {
    const failing = (viewport: string) =>
      run({ viewport, pass: false, violations: ["a violation"] })
    const report = buildReport([
      failing("phone-landscape"),
      run({ viewport: "desktop" }),
      failing("phone-portrait"),
      failing("desktop"),
    ])
    expect(report.failures.map((item) => item.viewport)).toEqual([
      "desktop",
      "phone-portrait",
      "phone-landscape",
    ])
    expect(report.results.map((item) => item.pass)).toEqual([
      true,
      false,
      false,
      false,
    ])
  })

  test("orderRuns is deterministic and does not mutate its input", () => {
    const input = [
      run({ viewport: "phone-landscape" }),
      run({ viewport: "desktop" }),
    ]
    const ordered = orderRuns(input)
    expect(ordered.map((item) => item.viewport)).toEqual([
      "desktop",
      "phone-landscape",
    ])
    expect(input.map((item) => item.viewport)).toEqual([
      "phone-landscape",
      "desktop",
    ])
  })
})

describe("bounded artifact names", () => {
  test("uses a stable scenario__viewport slug", () => {
    expect(artifactName("starter-ranch", "desktop")).toBe(
      "starter-ranch__desktop",
    )
    expect(artifactName("starter-ranch", "desktop")).toBe(
      artifactName("starter-ranch", "desktop"),
    )
  })

  test("cannot escape the evidence directory or exceed 80 characters", () => {
    const name = artifactName(
      "../../etc/passwd && rm -rf /",
      "phone portrait; DROP TABLE runs",
    )
    expect(name).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*__[a-z0-9]+(?:-[a-z0-9]+)*$/)
    expect(name.length).toBeLessThanOrEqual(80)
    expect(name).not.toContain("/")
    expect(name).not.toContain(";")
    expect(name).not.toContain(" ")
    const long = artifactName("x".repeat(500), "y".repeat(500))
    expect(long.length).toBeLessThanOrEqual(80)
  })
})

describe("exit status", () => {
  test("is 0 only when every run passed", () => {
    expect(exitCode(buildReport([run()]))).toBe(0)
  })

  test("is 1 when any run failed, with matching summary", () => {
    const report = buildReport([
      run(),
      run({ viewport: "phone-portrait", pass: false }),
    ])
    expect(exitCode(report)).toBe(1)
    expect(report.status).toBe("fail")
    expect(report.summary).toEqual({ total: 2, passed: 1, failed: 1 })
  })
})
