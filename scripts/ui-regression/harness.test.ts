import { describe, expect, test } from "bun:test"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { SAVE_KEY } from "../../packages/sim/src/index"
import { A11Y_SCHEMA } from "./a11y-report"
import type { BrowserHandle, ContextOptions } from "./browser"
import { loadMatureFixture } from "./fixture"
import { SCENARIO_ORDER, VIEWPORT_ORDER } from "./report"
import {
  type CellRun,
  DEFAULT_CELL_CONCURRENCY,
  driveCell,
  FORCED_VIOLATION,
  type HarnessDeps,
  MAX_CELL_CONCURRENCY,
  main,
  parseConcurrency,
  VIEWPORTS,
  type ViewportSpec,
} from "./run"
import type { BuildServer } from "./server"

const desktop: ViewportSpec = {
  name: "desktop",
  width: 1440,
  height: 900,
  touch: false,
}
const phone: ViewportSpec = {
  name: "phone-portrait",
  width: 393,
  height: 852,
  touch: true,
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "ui-harness-"))
}

function fixtureServer(options: { html?: string; status?: number } = {}): {
  server: BuildServer
  events: string[]
} {
  const events: string[] = []
  const html =
    options.html ??
    '<!doctype html><script type="module" src="/app.js"></script>'
  const status = options.status ?? 200
  const bun = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () =>
      new Response(html, {
        status,
        headers: { "content-type": "text/html" },
      }),
  })
  return {
    events,
    server: {
      url: bun.url.href,
      port: bun.port ?? 0,
      stop: async () => {
        events.push("server.stop")
        await bun.stop(true)
      },
    },
  }
}

function fakeBrowser(events: string[] = []): BrowserHandle {
  return {
    newContext: async (options: ContextOptions) => {
      events.push(
        `context:${options.viewport.width}x${options.viewport.height}:` +
          `touch=${options.hasTouch}:mobile=${options.isMobile}`,
      )
      return {
        newPage: async () => {
          throw new Error("fake page is not drivable")
        },
        close: async () => {
          events.push("context.close")
        },
      }
    },
    close: async () => {
      events.push("browser.close")
    },
  }
}

function cellRun(
  scenario: string,
  spec: ViewportSpec,
  options: {
    pass?: boolean
    violations?: string[]
    screenshot?: string | null
  } = {},
): CellRun {
  return {
    result: {
      scenario,
      viewport: spec.name,
      pass: options.pass ?? true,
      violations: options.violations ?? [],
      screenshot: options.screenshot ?? null,
      console: {
        total: 0,
        errors: 0,
        warnings: 0,
        appWarnings: 0,
        noiseWarnings: 0,
      },
      requests: { total: 0, failed: 0 },
      layout: { width: spec.width, height: spec.height, overflow: false },
      touch: spec.touch,
    },
    a11y: { pairs: [], skippedRules: [], error: null },
  }
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T
}

function logSink(): { lines: string[]; log: (line: string) => void } {
  const lines: string[] = []
  return { lines, log: (line) => lines.push(line) }
}

describe("bounded concurrency configuration", () => {
  test("defaults when unset and accepts every value in range", () => {
    expect(parseConcurrency(undefined)).toBe(DEFAULT_CELL_CONCURRENCY)
    expect(parseConcurrency("")).toBe(DEFAULT_CELL_CONCURRENCY)
    expect(parseConcurrency("   ")).toBe(DEFAULT_CELL_CONCURRENCY)
    expect(parseConcurrency("1")).toBe(1)
    expect(parseConcurrency(" 3 ")).toBe(3)
    expect(parseConcurrency(String(MAX_CELL_CONCURRENCY))).toBe(
      MAX_CELL_CONCURRENCY,
    )
  })

  test("rejects non-integers and values outside the bounded range", () => {
    for (const value of ["0", "9", "-1", "1.5", "abc", "NaN"]) {
      expect(() => parseConcurrency(value)).toThrow(
        `UI_CONCURRENCY "${value}" must be an integer between 1 and ${MAX_CELL_CONCURRENCY}`,
      )
    }
  })
})

describe("setup errors fail every cell with exit 1", () => {
  const cases: {
    name: string
    argv: string[]
    env: Record<string, string | undefined>
    reason: RegExp
  }[] = [
    {
      name: "unknown scenario filter",
      argv: [],
      env: { UI_SCENARIO: "unknown" },
      reason: /unknown UI_SCENARIO "unknown"/,
    },
    {
      name: "empty scenario filter entry",
      argv: [],
      env: { UI_SCENARIO: "starter-ranch," },
      reason: /UI_SCENARIO "starter-ranch," has an empty entry/,
    },
    {
      name: "unknown viewport filter",
      argv: [],
      env: { UI_VIEWPORT: "bogus" },
      reason: /unknown UI_VIEWPORT "bogus"/,
    },
    {
      name: "unknown tier",
      argv: ["--tier", "fast"],
      env: {},
      reason: /unknown --tier "fast"/,
    },
    {
      name: "missing tier value",
      argv: ["--tier"],
      env: {},
      reason: /--tier needs a value/,
    },
    {
      name: "zero-cell intersection",
      argv: ["--tier", "pr"],
      env: { UI_SCENARIO: "mature-ranch" },
      reason: /selected no cells/,
    },
    {
      name: "forced target outside the run",
      argv: ["--tier", "smoke"],
      env: { UI_FORCE_FAIL: "starter-ranch/phone-portrait" },
      reason: /is not part of this run/,
    },
    {
      name: "invalid concurrency",
      argv: [],
      env: { UI_CONCURRENCY: "0" },
      reason: /UI_CONCURRENCY "0" must be an integer between 1 and 8/,
    },
  ]

  for (const entry of cases) {
    test(entry.name, async () => {
      const dir = tempDir()
      try {
        const { server, events } = fixtureServer()
        const logs = logSink()
        let launched = false
        let drove = false
        const deps: HarnessDeps = {
          evidenceDir: dir,
          startServer: () => server,
          launch: async () => {
            launched = true
            return fakeBrowser(events)
          },
          driveCell: async () => {
            drove = true
            return cellRun("starter-ranch", desktop)
          },
          log: logs.log,
          print: () => {},
        }
        const exit = await main(entry.argv, entry.env, deps)
        expect(exit).toBe(1)
        expect(launched).toBe(false)
        expect(drove).toBe(false)
        expect(events).toEqual(["server.stop"])
        const report = readJson<{
          schema: string
          status: string
          summary: { total: number; passed: number; failed: number }
          results: {
            scenario: string
            viewport: string
            pass: boolean
            violations: string[]
          }[]
        }>(join(dir, "report.json"))
        expect(report.schema).toBe("ui-regression/v1")
        expect(report.status).toBe("fail")
        expect(report.summary).toEqual({ total: 15, passed: 0, failed: 15 })
        expect(
          report.results.map((r) => `${r.scenario}/${r.viewport}`),
        ).toEqual(
          SCENARIO_ORDER.flatMap((scenario) =>
            VIEWPORT_ORDER.map((viewport) => `${scenario}/${viewport}`),
          ),
        )
        for (const result of report.results) {
          expect(result.pass).toBe(false)
          expect(result.violations.join(" ")).toMatch(entry.reason)
        }
        const a11y = readJson<{
          schema: string
          results: unknown[]
          skippedRules: string[]
        }>(join(dir, "a11y.json"))
        expect(a11y.schema).toBe(A11Y_SCHEMA)
        expect(a11y.results).toEqual([])
        expect(a11y.skippedRules).toEqual([])
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
  }

  test("missing Playwright browser reports install guidance and cleans up", async () => {
    const dir = tempDir()
    try {
      const { server, events } = fixtureServer()
      const logs = logSink()
      const exit = await main(
        ["--tier", "smoke"],
        {},
        {
          evidenceDir: dir,
          startServer: () => server,
          launch: async () => {
            throw new Error(
              "Playwright Chromium is not installed. Run: bunx playwright install chromium",
            )
          },
          log: logs.log,
          print: () => {},
        },
      )
      expect(exit).toBe(1)
      expect(events).toEqual(["server.stop"])
      const report = readJson<{ failures: { violations: string[] }[] }>(
        join(dir, "report.json"),
      )
      expect(report.failures.length).toBe(15)
      expect(report.failures[0]?.violations.join(" ")).toContain(
        "bunx playwright install chromium",
      )
      expect(logs.lines.join("\n")).toContain(
        "bunx playwright install chromium",
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("a build without a module script is a setup error", async () => {
    const dir = tempDir()
    try {
      const { server, events } = fixtureServer({ html: "<html></html>" })
      let launched = false
      const exit = await main(
        ["--tier", "smoke"],
        {},
        {
          evidenceDir: dir,
          startServer: () => server,
          launch: async () => {
            launched = true
            return fakeBrowser(events)
          },
          log: () => {},
          print: () => {},
        },
      )
      expect(exit).toBe(1)
      expect(launched).toBe(false)
      expect(events).toEqual(["server.stop"])
      const report = readJson<{ failures: { violations: string[] }[] }>(
        join(dir, "report.json"),
      )
      expect(report.failures[0]?.violations.join(" ")).toContain(
        "no module script",
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("a missing index.html is a setup error", async () => {
    const dir = tempDir()
    try {
      const { server, events } = fixtureServer({ html: "missing", status: 404 })
      let launched = false
      const exit = await main(
        ["--tier", "smoke"],
        {},
        {
          evidenceDir: dir,
          startServer: () => server,
          launch: async () => {
            launched = true
            return fakeBrowser(events)
          },
          log: () => {},
          print: () => {},
        },
      )
      expect(exit).toBe(1)
      expect(launched).toBe(false)
      expect(events).toEqual(["server.stop"])
      const report = readJson<{ failures: { violations: string[] }[] }>(
        join(dir, "report.json"),
      )
      expect(report.failures[0]?.violations.join(" ")).toContain(
        "the production build has no index.html (404)",
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("forced failure and evidence", () => {
  test("UI_FORCE_FAIL fails exactly that cell, keeps its evidence, and exits 1", async () => {
    const dir = tempDir()
    try {
      const { server, events } = fixtureServer()
      const logs = logSink()
      const printed: string[] = []
      const driven: string[] = []
      const deps: HarnessDeps = {
        evidenceDir: dir,
        startServer: () => server,
        launch: async () => fakeBrowser(events),
        driveCell: async (_browser, _url, spec, scenario) => {
          driven.push(`${scenario}/${spec.name}`)
          return cellRun(scenario, spec, {
            screenshot: `${scenario}__${spec.name}.png`,
          })
        },
        log: logs.log,
        print: (line) => printed.push(line),
      }
      const exit = await main(
        ["--tier", "smoke"],
        { UI_FORCE_FAIL: "starter-ranch/desktop" },
        deps,
      )
      expect(exit).toBe(1)
      expect(driven.sort()).toEqual([
        "ranch-accordion/phone-portrait",
        "spar-arena/phone-portrait",
        "starter-ranch/desktop",
      ])
      expect(events).toEqual(["browser.close", "server.stop"])
      const report = readJson<{
        status: string
        summary: { total: number; passed: number; failed: number }
        results: {
          scenario: string
          viewport: string
          pass: boolean
          violations: string[]
          screenshot: string | null
        }[]
        failures: { scenario: string; viewport: string; violations: string[] }[]
      }>(join(dir, "report.json"))
      expect(report.status).toBe("fail")
      expect(report.summary).toEqual({ total: 3, passed: 2, failed: 1 })
      expect(report.results.map((r) => `${r.scenario}/${r.viewport}`)).toEqual([
        "starter-ranch/desktop",
        "ranch-accordion/phone-portrait",
        "spar-arena/phone-portrait",
      ])
      const forced = report.results.find(
        (r) => r.scenario === "starter-ranch" && r.viewport === "desktop",
      )
      expect(forced?.pass).toBe(false)
      expect(forced?.violations).toEqual([FORCED_VIOLATION])
      expect(forced?.screenshot).toBe("starter-ranch__desktop.png")
      expect(report.failures.length).toBe(1)
      expect(report.failures[0]?.scenario).toBe("starter-ranch")
      expect(logs.lines).toContain("forcing failure for starter-ranch/desktop")
      expect(logs.lines).toContain("RESULT fail 2/3")
      const a11y = readJson<{
        schema: string
        results: { scenario: string; viewport: string }[]
      }>(join(dir, "a11y.json"))
      expect(a11y.schema).toBe(A11Y_SCHEMA)
      expect(a11y.results.map((r) => `${r.scenario}/${r.viewport}`)).toEqual([
        "starter-ranch/desktop",
        "ranch-accordion/phone-portrait",
        "spar-arena/phone-portrait",
      ])
      const terminal = JSON.parse(printed[0] ?? "{}") as {
        ui: string
        summary: { total: number; passed: number; failed: number }
        failures: { scenario: string; viewport: string; violations: string[] }[]
        report: string
      }
      expect(terminal.ui).toBe("fail")
      expect(terminal.summary).toEqual({ total: 3, passed: 2, failed: 1 })
      expect(terminal.failures).toEqual([
        {
          scenario: "starter-ranch",
          viewport: "desktop",
          violations: [FORCED_VIOLATION],
        },
      ])
      expect(terminal.report).toBe(join(dir, "report.json"))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("parallel cells", () => {
  test("bounds concurrency, isolates work, and reports matrix order on out-of-order completion", async () => {
    const dir = tempDir()
    try {
      const { server, events } = fixtureServer()
      const logs = logSink()
      const matrix = SCENARIO_ORDER.flatMap((scenario) =>
        VIEWPORTS.map((spec) => ({ scenario, spec })),
      )
      const delays = new Map(
        matrix.map((cell, index) => [
          `${cell.scenario}/${cell.spec.name}`,
          (matrix.length - index) * 4,
        ]),
      )
      let active = 0
      let maxActive = 0
      const finished: string[] = []
      const deps: HarnessDeps = {
        evidenceDir: dir,
        startServer: () => server,
        launch: async () => fakeBrowser(events),
        driveCell: async (_browser, _url, spec, scenario) => {
          const key = `${scenario}/${spec.name}`
          active += 1
          maxActive = Math.max(maxActive, active)
          try {
            await new Promise((resolve) =>
              setTimeout(resolve, delays.get(key) ?? 0),
            )
            finished.push(key)
            if (key === "modal-focus/desktop") {
              return cellRun(scenario, spec, {
                pass: false,
                violations: ["boom"],
              })
            }
            if (key === "mature-ranch/phone-landscape") {
              throw new Error("cell exploded")
            }
            return cellRun(scenario, spec)
          } finally {
            active -= 1
          }
        },
        log: logs.log,
        print: () => {},
      }
      const exit = await main([], { UI_CONCURRENCY: "3" }, deps)
      expect(exit).toBe(1)
      expect(maxActive).toBeLessThanOrEqual(3)
      expect(maxActive).toBeGreaterThanOrEqual(2)
      expect(active).toBe(0)
      expect(events).toEqual(["browser.close", "server.stop"])
      // Completion order is not matrix order; the report must still be ordered.
      const expectedOrder = matrix.map(
        (cell) => `${cell.scenario}/${cell.spec.name}`,
      )
      expect(finished).not.toEqual(expectedOrder)
      const report = readJson<{
        status: string
        summary: { total: number; passed: number; failed: number }
        results: {
          scenario: string
          viewport: string
          pass: boolean
          violations: string[]
        }[]
        failures: { scenario: string; viewport: string; violations: string[] }[]
      }>(join(dir, "report.json"))
      expect(report.status).toBe("fail")
      expect(report.summary).toEqual({ total: 15, passed: 13, failed: 2 })
      expect(report.results.map((r) => `${r.scenario}/${r.viewport}`)).toEqual(
        expectedOrder,
      )
      const boom = report.results.find(
        (r) => r.scenario === "modal-focus" && r.viewport === "desktop",
      )
      expect(boom?.pass).toBe(false)
      expect(boom?.violations).toEqual(["boom"])
      const exploded = report.results.find(
        (r) =>
          r.scenario === "mature-ranch" && r.viewport === "phone-landscape",
      )
      expect(exploded?.pass).toBe(false)
      expect(exploded?.violations).toEqual(["cell exploded"])
      expect(report.failures.length).toBe(2)
      const a11y = readJson<{
        results: { scenario: string; viewport: string }[]
      }>(join(dir, "a11y.json"))
      expect(a11y.results.map((r) => `${r.scenario}/${r.viewport}`)).toEqual(
        expectedOrder,
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("successful run closes the browser before stopping the server", async () => {
    const dir = tempDir()
    try {
      const { server, events } = fixtureServer()
      const logs = logSink()
      const exit = await main(
        ["--tier", "smoke"],
        { UI_CONCURRENCY: "2" },
        {
          evidenceDir: dir,
          startServer: () => server,
          launch: async () => fakeBrowser(events),
          driveCell: async (_browser, _url, spec, scenario) =>
            cellRun(scenario, spec),
          log: logs.log,
          print: () => {},
        },
      )
      expect(exit).toBe(0)
      expect(events).toEqual(["browser.close", "server.stop"])
      expect(logs.lines).toContain("RESULT pass 3/3")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("cell context isolation and cleanup", () => {
  test("uses a fresh isolated context per cell and closes it when page creation fails", async () => {
    const dir = tempDir()
    try {
      const events: string[] = []
      const seen: { value: ContextOptions | null } = { value: null }
      let closed = false
      const browser: BrowserHandle = {
        newContext: async (value) => {
          seen.value = value
          return {
            newPage: async () => {
              throw new Error("page exploded")
            },
            close: async () => {
              closed = true
              events.push("context.close")
            },
          }
        },
        close: async () => {
          events.push("browser.close")
        },
      }
      const run = await driveCell(
        browser,
        "http://127.0.0.1:1",
        phone,
        "starter-ranch",
        dir,
        (message) => events.push(`log:${message}`),
      )
      expect(seen.value).toEqual({
        viewport: { width: 393, height: 852 },
        hasTouch: true,
        isMobile: true,
      })
      expect(closed).toBe(true)
      expect(events).toContain("context.close")
      expect(run.result.scenario).toBe("starter-ranch")
      expect(run.result.viewport).toBe("phone-portrait")
      expect(run.result.pass).toBe(false)
      expect(run.result.violations.join(" ")).toContain("page exploded")
      expect(run.result.screenshot).toBeNull()
      expect(run.a11y).toEqual({ pairs: [], skippedRules: [], error: null })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("desktop contexts are not touch or mobile", async () => {
    const dir = tempDir()
    try {
      const seen: { value: ContextOptions | null } = { value: null }
      const browser: BrowserHandle = {
        newContext: async (value) => {
          seen.value = value
          return {
            newPage: async () => {
              throw new Error("stop early")
            },
            close: async () => {},
          }
        },
        close: async () => {},
      }
      await driveCell(
        browser,
        "http://127.0.0.1:1",
        desktop,
        "spar-arena",
        dir,
        () => {},
      )
      expect(seen.value).toEqual({
        viewport: { width: 1440, height: 900 },
        hasTouch: false,
        isMobile: false,
      })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("a failed context creation still reports a failed cell without leaking", async () => {
    const dir = tempDir()
    try {
      const browser: BrowserHandle = {
        newContext: async () => {
          throw new Error("context refused")
        },
        close: async () => {},
      }
      const run = await driveCell(
        browser,
        "http://127.0.0.1:1",
        phone,
        "modal-focus",
        dir,
        () => {},
      )
      expect(run.result.pass).toBe(false)
      expect(run.result.violations.join(" ")).toContain("context refused")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("mature-ranch seeds a fresh copy of the fixture into its context before boot", async () => {
    const dir = tempDir()
    try {
      const raw = loadMatureFixture()
      const seen: { value: ContextOptions | null } = { value: null }
      let closed = false
      const browser: BrowserHandle = {
        newContext: async (value) => {
          seen.value = value
          return {
            newPage: async () => {
              throw new Error("page exploded")
            },
            close: async () => {
              closed = true
            },
          }
        },
        close: async () => {},
      }
      const run = await driveCell(
        browser,
        "http://127.0.0.1:4567/ranch",
        phone,
        "mature-ranch",
        dir,
        () => {},
        raw,
      )
      expect(seen.value).toEqual({
        viewport: { width: 393, height: 852 },
        hasTouch: true,
        isMobile: true,
        storageState: {
          cookies: [],
          origins: [
            {
              origin: "http://127.0.0.1:4567",
              localStorage: [{ name: SAVE_KEY, value: raw }],
            },
          ],
        },
      })
      expect(closed).toBe(true)
      expect(run.result.pass).toBe(false)
      expect(run.result.violations.join(" ")).toContain("page exploded")
      expect(loadMatureFixture()).toBe(raw)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("fresh scenarios ignore any seed payload and keep empty-storage options", async () => {
    const dir = tempDir()
    try {
      const raw = loadMatureFixture()
      const seen: { value: ContextOptions | null } = { value: null }
      const browser: BrowserHandle = {
        newContext: async (value) => {
          seen.value = value
          return {
            newPage: async () => {
              throw new Error("stop early")
            },
            close: async () => {},
          }
        },
        close: async () => {},
      }
      await driveCell(
        browser,
        "http://127.0.0.1:1",
        desktop,
        "starter-ranch",
        dir,
        () => {},
        raw,
      )
      expect(seen.value).toEqual({
        viewport: { width: 1440, height: 900 },
        hasTouch: false,
        isMobile: false,
      })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("mature-ranch without a loaded fixture fails before opening a context", async () => {
    const dir = tempDir()
    try {
      let contexts = 0
      const browser: BrowserHandle = {
        newContext: async () => {
          contexts += 1
          throw new Error("should not be called")
        },
        close: async () => {},
      }
      const run = await driveCell(
        browser,
        "http://127.0.0.1:1",
        phone,
        "mature-ranch",
        dir,
        () => {},
      )
      expect(contexts).toBe(0)
      expect(run.result.pass).toBe(false)
      expect(run.result.violations.join(" ")).toContain(
        "the mature-ranch fixture was not loaded",
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("evidence writing", () => {
  test("writes report.json and a11y.json into the evidence directory", async () => {
    const dir = tempDir()
    try {
      const { server } = fixtureServer()
      const exit = await main(
        ["--tier", "smoke"],
        {},
        {
          evidenceDir: dir,
          startServer: () => server,
          launch: async () => fakeBrowser([]),
          driveCell: async (_browser, _url, spec, scenario) =>
            cellRun(scenario, spec),
          log: () => {},
          print: () => {},
        },
      )
      expect(exit).toBe(0)
      const report = readJson<{ schema: string; results: unknown[] }>(
        join(dir, "report.json"),
      )
      const a11y = readJson<{ schema: string; results: unknown[] }>(
        join(dir, "a11y.json"),
      )
      expect(report.schema).toBe("ui-regression/v1")
      expect(report.results.length).toBe(3)
      expect(a11y.schema).toBe(A11Y_SCHEMA)
      expect(a11y.results.length).toBe(3)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("a missing build server fails as a setup error", async () => {
    const dir = tempDir()
    try {
      let launched = false
      const exit = await main(
        ["--tier", "smoke"],
        {},
        {
          evidenceDir: dir,
          startServer: async () => {
            throw new Error("server failed to start")
          },
          launch: async () => {
            launched = true
            return fakeBrowser([])
          },
          log: () => {},
          print: () => {},
        },
      )
      expect(exit).toBe(1)
      expect(launched).toBe(false)
      const report = readJson<{ failures: { violations: string[] }[] }>(
        join(dir, "report.json"),
      )
      expect(report.failures[0]?.violations.join(" ")).toContain(
        "server failed to start",
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("mature fixture setup errors", () => {
  const cases = [
    {
      name: "a wrong-version fixture",
      mutate: (raw: string) =>
        JSON.stringify({ ...(JSON.parse(raw) as object), version: 25 }),
      expected: /unsupported save version 25; expected 26/,
    },
    {
      name: "a corrupt fixture payload",
      mutate: (raw: string) => {
        const parsed = JSON.parse(raw) as { state: { day: number } }
        parsed.state.day = 0
        return JSON.stringify(parsed)
      },
      expected: /failed save validation/,
    },
    {
      name: "a fixture that is not valid JSON",
      mutate: () => "{not json",
      expected: /not valid JSON/,
    },
    {
      name: "an unreadable fixture file",
      mutate: () => {
        throw new Error("mature-ranch fixture could not be read at /missing")
      },
      expected: /could not be read/,
    },
  ]

  for (const entry of cases) {
    test(`${entry.name} fails as a setup error before browser launch`, async () => {
      const dir = tempDir()
      try {
        const { server, events } = fixtureServer()
        let launched = false
        const raw = loadMatureFixture()
        const exit = await main(
          ["--tier", "mature"],
          {},
          {
            evidenceDir: dir,
            startServer: () => server,
            readFixture: () => entry.mutate(raw),
            launch: async () => {
              launched = true
              return fakeBrowser(events)
            },
            log: () => {},
            print: () => {},
          },
        )
        expect(exit).toBe(1)
        expect(launched).toBe(false)
        expect(events).toEqual(["server.stop"])
        const report = readJson<{
          schema: string
          status: string
          summary: { total: number; passed: number; failed: number }
          results: {
            scenario: string
            viewport: string
            pass: boolean
            violations: string[]
            screenshot: string | null
          }[]
        }>(join(dir, "report.json"))
        expect(report.schema).toBe("ui-regression/v1")
        expect(report.status).toBe("fail")
        expect(report.summary).toEqual({ total: 15, passed: 0, failed: 15 })
        expect(report.results.length).toBe(15)
        expect(report.results.some((result) => result.pass)).toBe(false)
        for (const result of report.results) {
          expect(result.pass).toBe(false)
          expect(result.violations.join(" ")).toMatch(entry.expected)
          expect(result.screenshot).toBeNull()
        }
        const a11y = readJson<{
          schema: string
          results: unknown[]
          skippedRules: string[]
        }>(join(dir, "a11y.json"))
        expect(a11y.schema).toBe(A11Y_SCHEMA)
        expect(a11y.results).toEqual([])
        expect(a11y.skippedRules).toEqual([])
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
  }

  test("the smoke tier does not read or require the mature fixture", async () => {
    const dir = tempDir()
    try {
      const { server } = fixtureServer()
      let read = false
      const exit = await main(
        ["--tier", "smoke"],
        {},
        {
          evidenceDir: dir,
          startServer: () => server,
          readFixture: () => {
            read = true
            throw new Error("the smoke tier should not read the fixture")
          },
          launch: async () => fakeBrowser([]),
          driveCell: async (_browser, _url, spec, scenario) =>
            cellRun(scenario, spec),
          log: () => {},
          print: () => {},
        },
      )
      expect(exit).toBe(0)
      expect(read).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
