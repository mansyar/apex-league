import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { runInNewContext } from "node:vm"
import {
  isAssetRequest,
  isBrowserAborted,
  isEnvironmentNoise,
  main,
  type Probe,
  parseConsoleReport,
  parseRequests,
  projectName,
  type RunResult,
  statusOk,
  targetUrl,
  transportViolations,
  violations,
} from "./smoke"

const HEALTHY: RunResult = {
  probe: {
    bootPlate: false,
    starterOverlay: false,
    canvas: { width: 1280, height: 720 },
    hudStack: true,
    hudNodes: 42,
    title: "Apex League",
  },
  console: {
    total: 0,
    errors: 0,
    warnings: 0,
    appWarnings: 0,
    noiseWarnings: 0,
    lines: [],
  },
  requests: [
    { url: "https://apex-league.pages.dev/", status: "200" },
    {
      url: "https://apex-league.pages.dev/assets/index-CI37K-Je.js",
      status: "200",
    },
    {
      url: "https://apex-league.pages.dev/assets/index-DdmaZZpS.css",
      status: "200",
    },
    {
      url: "https://apex-league.pages.dev/audio/music/ranch.ogg",
      status: "200",
    },
  ],
}

const withResult = (patch: Partial<RunResult>): RunResult => ({
  ...HEALTHY,
  ...patch,
})

/**
 * Verbatim from CI's first real smoke run. Chromium's software GL backend on a
 * GPU-less runner logs this through the page console; the same build on a
 * machine with a GPU emits nothing. It names the driver, not the build, so it
 * has to be forgiven — and it is the fixture that keeps that true.
 */
const DRIVER_NOISE =
  "[.WebGL-0x234007a2a00]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels @ https://apex-league.pages.dev/:0"

describe("the console and request rules survive a cup screen", () => {
  test("a console error is still named when the ranch rules are dropped", () => {
    const found = transportViolations(
      withResult({
        console: { ...HEALTHY.console, errors: 2 },
      }),
    )
    expect(found).toContain("2 console error(s)")
  })

  test("a failed request is still named", () => {
    const found = transportViolations(
      withResult({
        requests: [
          ...HEALTHY.requests,
          { url: "https://apex-league.pages.dev/pets/ray.glb", status: "404" },
        ],
      }),
    )
    expect(found).toContain(
      "asset request failed: 404 https://apex-league.pages.dev/pets/ray.glb",
    )
  })

  test("a clean run has nothing to report", () => {
    expect(transportViolations(HEALTHY)).toEqual([])
  })
})

describe("the run is clean only when everything resolved", () => {
  test("a rendered ranch with no failures passes", () => {
    expect(violations(HEALTHY)).toEqual([])
  })

  test("a 404 on a GLB fails, and is named as an asset", () => {
    const found = violations(
      withResult({
        requests: [
          ...HEALTHY.requests,
          {
            url: "https://apex-league.pages.dev/pets/draconic.glb",
            status: "404",
          },
        ],
      }),
    )
    expect(found).toEqual([
      "asset request failed: 404 https://apex-league.pages.dev/pets/draconic.glb",
    ])
  })

  test("a 404 on the bundle fails", () => {
    const found = violations(
      withResult({
        requests: [
          { url: "https://apex-league.pages.dev/assets/app.js", status: "404" },
        ],
      }),
    )
    expect(found).toHaveLength(1)
    expect(found[0]).toContain("404")
  })

  test("a browser-cancelled asset request is not a failure", () => {
    // Parallel cells tear contexts down while lazy audio loads are still in
    // flight; Chromium reports those as net::ERR_ABORTED. The asset itself
    // was served fine, so the abort alone must not fail the cell.
    const found = violations(
      withResult({
        requests: [
          ...HEALTHY.requests,
          {
            url: "https://apex-league.pages.dev/audio/sfx/care-feed.ogg",
            status: "failed",
            error: "net::ERR_ABORTED",
          },
        ],
      }),
    )
    expect(found).toEqual([])
    expect(
      isBrowserAborted({
        url: "https://apex-league.pages.dev/audio/sfx/care-feed.ogg",
        status: "failed",
        error: "net::ERR_ABORTED",
      }),
    ).toBe(true)
  })

  test("a real transport failure still fails, naming the error", () => {
    const found = violations(
      withResult({
        requests: [
          ...HEALTHY.requests,
          {
            url: "https://apex-league.pages.dev/audio/sfx/care-feed.ogg",
            status: "failed",
            error: "net::ERR_CONNECTION_REFUSED",
          },
        ],
      }),
    )
    expect(found).toEqual([
      "asset request failed: failed (net::ERR_CONNECTION_REFUSED) https://apex-league.pages.dev/audio/sfx/care-feed.ogg",
    ])
    expect(
      isBrowserAborted({
        url: "https://apex-league.pages.dev/audio/sfx/care-feed.ogg",
        status: "failed",
        error: "net::ERR_CONNECTION_REFUSED",
      }),
    ).toBe(false)
    expect(
      isBrowserAborted({
        url: "https://apex-league.pages.dev/audio/sfx/care-feed.ogg",
        status: "404",
      }),
    ).toBe(false)
  })

  test("a 500 on a non-asset request still fails", () => {
    const found = violations(
      withResult({
        requests: [
          { url: "https://apex-league.pages.dev/api/x", status: "500" },
        ],
      }),
    )
    expect(found).toEqual([
      "request failed: 500 https://apex-league.pages.dev/api/x",
    ])
  })

  test("an empty request log is a violation, not a silent pass", () => {
    // `parseRequests` returns `[]` when the CLI's listing does not match the
    // expected shape, so without this rule a CLI output change would let the
    // deploy-time smoke step print `requests 0 · failed 0` and exit 0 — a green
    // run that verified nothing about the assets AC-3 names. The console parser
    // next door already fails loud in the same situation.
    const found = violations(withResult({ requests: [] }))
    expect(found).toHaveLength(1)
    expect(found[0]).toContain("no network requests were observed")
  })

  test("one console error fails the run", () => {
    const found = violations(
      withResult({
        console: {
          total: 1,
          errors: 1,
          warnings: 0,
          appWarnings: 0,
          noiseWarnings: 0,
          lines: ["[ERROR] boom"],
        },
      }),
    )
    expect(found).toEqual(["1 console error(s)"])
  })

  test("one console warning fails the run too", () => {
    const found = violations(
      withResult({
        console: {
          total: 1,
          errors: 0,
          warnings: 1,
          appWarnings: 1,
          noiseWarnings: 0,
          lines: ["[WARNING] hm"],
        },
      }),
    )
    expect(found).toEqual(["1 console warning(s)"])
  })

  test("browser driver chatter alone does not fail the run", () => {
    // The first CI run of this check failed on exactly four of these while
    // every real signal was clean: 0 errors, 4 requests and 0 failed, canvas
    // 1280x720, 130 HUD nodes. The runner has no GPU, so the browser narrated
    // its own driver; that is not a defect in the build, and a check that
    // cannot tell the difference is one that fails on every machine but the
    // author's.
    const found = violations(
      withResult({
        console: {
          total: 1,
          errors: 0,
          warnings: 1,
          appWarnings: 0,
          noiseWarnings: 1,
          lines: [`[WARNING] ${DRIVER_NOISE}`],
        },
      }),
    )
    expect(found).toEqual([])
  })

  test("a real warning beside the noise still fails", () => {
    // The forgiveness is per line, not a switch: one genuine warning next to
    // any amount of driver chatter is still a red run.
    const found = violations(
      withResult({
        console: {
          total: 2,
          errors: 0,
          warnings: 2,
          appWarnings: 1,
          noiseWarnings: 1,
          lines: [`[WARNING] ${DRIVER_NOISE}`, "[WARNING] hm @ y.js:1"],
        },
      }),
    )
    expect(found).toEqual(["1 console warning(s)"])
  })

  test("a boot plate that never cleared fails", () => {
    const found = violations(
      withResult({ probe: { ...HEALTHY.probe, bootPlate: true } }),
    )
    expect(found).toEqual(["the boot plate never went away"])
  })

  test("a starter picker that never closed fails", () => {
    const found = violations(
      withResult({ probe: { ...HEALTHY.probe, starterOverlay: true } }),
    )
    expect(found).toEqual(["the starter picker was still open after drafting"])
  })

  test("a missing canvas fails even with a 200 page", () => {
    const found = violations(
      withResult({ probe: { ...HEALTHY.probe, canvas: null } }),
    )
    expect(found).toHaveLength(1)
    expect(found[0]).toContain("canvas did not render")
  })

  test("a zero-size canvas fails", () => {
    const found = violations(
      withResult({
        probe: { ...HEALTHY.probe, canvas: { width: 0, height: 0 } },
      }),
    )
    expect(found).toHaveLength(1)
  })

  test("a HUD with no visible nodes fails", () => {
    const found = violations(
      withResult({ probe: { ...HEALTHY.probe, hudNodes: 0 } }),
    )
    expect(found).toEqual([
      "no Espresso ranch HUD rendered (.compass-ribbon + .hud-rail with visible nodes in .hud-identity, .hud-day-meter, .hud-rail, .compass-wrap)",
    ])
  })
})

describe("the CLI reports are read as printed", () => {
  test("the console header and its lines", () => {
    const report = parseConsoleReport(
      '{"result":"Total messages: 2 (Errors: 1, Warnings: 1)\\n\\n[ERROR] bad @ x.js:0\\n[WARNING] hm @ y.js:1"}',
    )
    expect(report).toEqual({
      total: 2,
      errors: 1,
      warnings: 1,
      appWarnings: 1,
      noiseWarnings: 0,
      lines: ["[ERROR] bad @ x.js:0", "[WARNING] hm @ y.js:1"],
    })
  })

  test("noise is counted apart from the warnings that fail", () => {
    const report = parseConsoleReport(
      `{"result":"Total messages: 2 (Errors: 0, Warnings: 2)\\n\\n[WARNING] ${DRIVER_NOISE}\\n[WARNING] hm @ y.js:1"}`,
    )
    // The header total is preserved for the report, the noise is named, and
    // the remainder is what `violations` acts on.
    expect(report.warnings).toBe(2)
    expect(report.noiseWarnings).toBe(1)
    expect(report.appWarnings).toBe(1)
  })

  test("noise is the browser's, never the app's", () => {
    // The property that makes the forgiveness safe: a warning worth seeing
    // cannot match the noise list. If this ever returns true for app text, the
    // check has started lying about its own results.
    expect(isEnvironmentNoise(DRIVER_NOISE)).toBe(true)
    expect(isEnvironmentNoise("[WARNING] hm @ y.js:1")).toBe(false)
    expect(
      isEnvironmentNoise("[ERROR] Uncaught TypeError: x is undefined"),
    ).toBe(false)
  })

  test("an empty console", () => {
    const report = parseConsoleReport(
      '{"result":"Total messages: 0 (Errors: 0, Warnings: 0)\\n"}',
    )
    expect(report.total).toBe(0)
    expect(report.lines).toEqual([])
  })

  test("a report with no header is an error, not a silent pass", () => {
    expect(() => parseConsoleReport("something else entirely")).toThrow()
  })

  test("the request log", () => {
    const lines = parseRequests(
      '{"result":"1. [GET] https://h/ => [200] \\n2. [GET] https://h/a.js => [404] "}',
    )
    expect(lines).toEqual([
      { url: "https://h/", status: "200" },
      { url: "https://h/a.js", status: "404" },
    ])
  })

  test("only asset extensions count as assets", () => {
    expect(isAssetRequest("https://h/assets/app.js")).toBe(true)
    expect(isAssetRequest("https://h/audio/sfx/fire-0.ogg")).toBe(true)
    expect(isAssetRequest("https://h/pets/draconic.glb")).toBe(true)
    expect(isAssetRequest("https://h/fonts/kit.woff2")).toBe(true)
    expect(isAssetRequest("https://h/")).toBe(false)
    expect(isAssetRequest("https://h/api/state")).toBe(false)
  })

  test("2xx and 3xx are fine, everything else is not", () => {
    expect(statusOk("200")).toBe(true)
    expect(statusOk("304")).toBe(true)
    expect(statusOk("404")).toBe(false)
    expect(statusOk("500")).toBe(false)
    expect(statusOk("(failed)")).toBe(false)
    expect(statusOk("")).toBe(false)
  })
})

describe("the target URL comes from the one place it is written", () => {
  const config =
    '{\n  "name": "apex-league",\n  "pages_build_output_dir": "x"\n}'

  test("the flag wins", () => {
    expect(
      targetUrl(
        ["--url", "http://127.0.0.1:4173/"],
        { SMOKE_URL: "https://a" },
        config,
      ),
    ).toBe("http://127.0.0.1:4173")
  })

  test("then the environment", () => {
    expect(
      targetUrl([], { SMOKE_URL: "https://staging.pages.dev" }, config),
    ).toBe("https://staging.pages.dev")
  })

  test("then the Pages project name", () => {
    expect(targetUrl([], {}, config)).toBe("https://apex-league.pages.dev")
  })

  test("a non-http target is rejected", () => {
    expect(() => targetUrl(["--url", "file:///tmp/x"], {}, config)).toThrow()
  })

  test("a url flag with no value is rejected", () => {
    // `indexOf` matches a bare trailing `--url`, where `argv[at + 1]` is
    // `undefined` — the lookup then fell through to `SMOKE_URL`, or, with
    // neither set, to the production Pages URL. A mistyped flag must not smoke
    // production while the operator believes they pointed at a local build.
    expect(() => targetUrl(["--url"], {}, config)).toThrow(
      "--url needs a value",
    )
  })

  test("a config with no name is an error", () => {
    expect(() => projectName("{ }")).toThrow()
  })
})

describe("a run that cannot start still reports a failure", () => {
  test("an unresolvable target exits 1 instead of throwing", async () => {
    // `main` resolved the config, the target and the browser CLI *before* its
    // try/catch, so a bad target or a missing `playwright-cli` escaped as an
    // uncaught stack trace instead of the documented `RESULT fail` + JSON
    // envelope. The smoke step's output is the release evidence, so it has to
    // carry the reason rather than a crash.
    expect(await main(["--url", "file:///tmp/x"])).toBe(1)
  })
})

interface MockRect {
  width: number
  height: number
}

interface MockElement {
  id?: string
  classes: string[]
  rect: MockRect
  children: MockElement[]
  classList: { contains(name: string): boolean }
  getBoundingClientRect(): MockRect
  querySelectorAll(selector: string): MockElement[]
}

function walkElements(roots: MockElement[]): MockElement[] {
  const out: MockElement[] = []
  const visit = (node: MockElement) => {
    out.push(node)
    for (const child of node.children) visit(child)
  }
  for (const root of roots) visit(root)
  return out
}

function matchesClassList(node: MockElement, selector: string): boolean {
  return selector
    .split(",")
    .map((part) => part.trim())
    .some(
      (part) => part.startsWith(".") && node.classes.includes(part.slice(1)),
    )
}

function makeElement(opts: {
  id?: string
  classes?: string[]
  width?: number
  height?: number
  children?: MockElement[]
}): MockElement {
  const classes = opts.classes ?? []
  const rect: MockRect = {
    width: opts.width ?? 100,
    height: opts.height ?? 32,
  }
  const children = opts.children ?? []
  return {
    id: opts.id,
    classes,
    rect,
    children,
    classList: { contains: (name: string) => classes.includes(name) },
    getBoundingClientRect: () => rect,
    querySelectorAll(selector: string): MockElement[] {
      const descendants = walkElements(children)
      if (selector === "*") return descendants
      return descendants.filter((el) => matchesClassList(el, selector))
    },
  }
}

function makeDocument(opts: {
  roots: MockElement[]
  canvas?: MockRect | null
  title?: string
}) {
  const all = walkElements(opts.roots)
  const canvasEl = opts.canvas
    ? makeElement({ width: opts.canvas.width, height: opts.canvas.height })
    : null
  return {
    title: opts.title ?? "Apex League",
    getElementById: (id: string) => all.find((el) => el.id === id) ?? null,
    querySelector(selector: string): MockElement | null {
      if (selector === "#app canvas") return canvasEl
      return all.find((el) => matchesClassList(el, selector)) ?? null
    },
    querySelectorAll(selector: string): MockElement[] {
      return all.filter((el) => matchesClassList(el, selector))
    },
  }
}

const PROBE_PATH = resolve(import.meta.dir, "probe.js")
const PROBE_SOURCE = readFileSync(PROBE_PATH, "utf8")

async function evaluateProbe(
  doc: ReturnType<typeof makeDocument>,
): Promise<Probe> {
  // node:vm evaluates untyped JS and returns any; probe.js is an async (page) => Probe expression.
  const probeFn = runInNewContext(`(${PROBE_SOURCE})`, {
    document: doc,
  }) as (page: { evaluate<T>(fn: () => T): Promise<T> }) => Promise<Probe>
  return await probeFn({ evaluate: async (fn) => fn() })
}

function listClientSourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...listClientSourceFiles(full))
    } else if (
      /\.(ts|css|html)$/.test(entry.name) &&
      !entry.name.endsWith(".test.ts")
    ) {
      out.push(full)
    }
  }
  return out
}

describe("probe.js matches the Espresso Trailkeeper ranch HUD", () => {
  test("remains a single bare async expression with Biome format-ignore", () => {
    expect(PROBE_SOURCE).toContain("biome-ignore format:")
    const code = PROBE_SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").trimStart()
    expect(code.startsWith("async (page) =>")).toBe(true)
    expect(PROBE_SOURCE).not.toContain(".hud-stack")
  })

  test("detects the Espresso ranch shell and counts visible descendants", async () => {
    const doc = makeDocument({
      canvas: { width: 1280, height: 720 },
      roots: [
        makeElement({
          classes: ["hud-identity"],
          children: [makeElement({})],
        }),
        makeElement({
          classes: ["hud-day-meter"],
          children: [makeElement({})],
        }),
        makeElement({
          classes: ["hud-rail"],
          children: [makeElement({})],
        }),
        makeElement({
          classes: ["compass-wrap"],
          children: [makeElement({ classes: ["compass-ribbon"] })],
        }),
      ],
    })
    const probe = await evaluateProbe(doc)
    expect(probe).toEqual({
      bootPlate: false,
      starterOverlay: false,
      canvas: { width: 1280, height: 720 },
      hudStack: true,
      hudNodes: 4,
      title: "Apex League",
    })
  })

  test("returns hudStack false when .compass-ribbon is missing", async () => {
    const doc = makeDocument({
      canvas: { width: 1280, height: 720 },
      roots: [
        makeElement({
          classes: ["hud-rail"],
          children: [makeElement({})],
        }),
        makeElement({
          classes: ["compass-wrap"],
          children: [makeElement({})],
        }),
      ],
    })
    const probe = await evaluateProbe(doc)
    expect(probe.hudStack).toBe(false)
    expect(probe.hudNodes).toBe(2)
  })

  test("returns hudStack false when .hud-rail is missing", async () => {
    const doc = makeDocument({
      canvas: { width: 1280, height: 720 },
      roots: [
        makeElement({
          classes: ["hud-identity"],
          children: [makeElement({})],
        }),
        makeElement({
          classes: ["compass-wrap"],
          children: [makeElement({ classes: ["compass-ribbon"] })],
        }),
      ],
    })
    const probe = await evaluateProbe(doc)
    expect(probe.hudStack).toBe(false)
    expect(probe.hudNodes).toBe(2)
  })

  test("rejects a legacy .hud-stack-only DOM", async () => {
    const doc = makeDocument({
      canvas: { width: 1280, height: 720 },
      roots: [
        makeElement({
          classes: ["hud-stack"],
          children: [makeElement({}), makeElement({})],
        }),
      ],
    })
    const probe = await evaluateProbe(doc)
    expect(probe.hudStack).toBe(false)
    expect(probe.hudNodes).toBe(0)
  })

  test("deduplicates overlapping shell roots and excludes hidden elements", async () => {
    const sharedLeaf = makeElement({})
    const hiddenZeroWidth = makeElement({ width: 0, height: 20 })
    const hiddenZeroHeight = makeElement({ width: 20, height: 0 })
    const nestedWrap = makeElement({
      classes: ["compass-wrap"],
      children: [
        makeElement({ classes: ["compass-ribbon"] }),
        sharedLeaf,
        hiddenZeroWidth,
        hiddenZeroHeight,
      ],
    })
    const doc = makeDocument({
      canvas: { width: 1280, height: 720 },
      roots: [
        makeElement({
          classes: ["hud-rail"],
          children: [nestedWrap],
        }),
      ],
    })
    const probe = await evaluateProbe(doc)
    expect(probe.hudStack).toBe(true)
    // Unique visible descendants: nestedWrap, compass-ribbon, sharedLeaf.
    expect(probe.hudNodes).toBe(3)
  })

  test("every HUD selector referenced by probe.js exists in apps/client/src/", () => {
    const code = PROBE_SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").replace(
      /\/\/.*$/gm,
      "",
    )
    const selectorLiterals = [
      ...code.matchAll(/querySelector(?:All)?\(\s*"([^"]+)"\s*,?\s*\)/g),
    ].map((match) => match[1] ?? "")
    const hudClasses = new Set(
      selectorLiterals
        .flatMap((lit) =>
          [...lit.matchAll(/\.([a-z][a-z0-9-]*)/g)].map(
            (match) => match[1] ?? "",
          ),
        )
        .filter((cls) => cls !== "starter-overlay"),
    )
    expect(hudClasses.size).toBeGreaterThan(0)
    const clientDir = resolve(import.meta.dir, "../../apps/client/src")
    const contents = listClientSourceFiles(clientDir).map((file) =>
      readFileSync(file, "utf8"),
    )
    for (const cls of hudClasses) {
      const pattern = new RegExp(`(?<![a-z0-9-])${cls}(?![a-z0-9-])`)
      const found = contents.some((text) => pattern.test(text))
      expect(found, `selector .${cls} missing from apps/client/src/`).toBe(true)
    }
  })
})
