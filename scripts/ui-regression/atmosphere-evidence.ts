/// <reference lib="dom" />
/**
 * Atmosphere evidence capture for the GLSL living-ranch track.
 *
 * A small standalone capture built on the existing UI-regression machinery
 * (`server.ts` / `browser.ts` / `fixture.ts` / `probe.ts` / `actions.ts`):
 * it boots the production build with the seeded mature-ranch fixture, waits
 * for the ranch HUD, dismisses the onboarding callout with the real
 * `dismiss-hints` action, records a WebGL/canvas presence probe, samples
 * rAF frame deltas over at least 120 frames, and writes a ranch screenshot
 * per viewport. The per-cell report (WebGL probe, frame-time summary mean /
 * p50 / p95 / max, console counters, screenshot path) is written as JSON so
 * before/after frame-time evidence can be compared with no CI threshold.
 *
 * Run it against a fresh production build:
 *   bun run --filter @apex/client build
 *   bun scripts/ui-regression/atmosphere-evidence.ts [--out <dir>]
 *
 * The default output directory is `.conductor/evidence/phase-1/baseline`
 * (gitignored scratch evidence, like the rest of `.conductor/evidence/`).
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { relative, resolve, sep } from "node:path"
import { runRanchAction } from "./actions"
import {
  type BrowserHandle,
  captureTransport,
  launchChromium,
  type PageLike,
  withTimeout,
} from "./browser"
import { loadMatureFixture, seedStorageState } from "./fixture"
import { probePage } from "./probe"
import { startBuildServer } from "./server"

/** Frames sampled per cell; the track asks for at least 120. */
export const FRAMES_TO_SAMPLE = 150

const REPO_ROOT = resolve(import.meta.dir, "../..")

/**
 * Serialize a path inside the repo as a forward-slash repo-relative
 * path, so evidence reports never leak absolute OS paths.
 */
export function toRepoRelativePath(filePath: string, repoRoot: string): string {
  return relative(resolve(repoRoot), resolve(filePath)).split(sep).join("/")
}

const BOOT_TIMEOUT_MS = 60_000
const SAMPLE_TIMEOUT_MS = 60_000
const POLL_INTERVAL_MS = 250

export interface FrameTimeSummary {
  readonly count: number
  readonly meanMs: number
  readonly p50Ms: number
  readonly p95Ms: number
  readonly maxMs: number
}

/**
 * Nearest-rank percentile over frame deltas (ms). Pure and allocation-light:
 * sorts a copy, never the caller's array. An empty sample reports zeros so a
 * missing WebGL probe can never masquerade as a fast frame.
 */
export function summarizeFrameTimes(
  samplesMs: readonly number[],
): FrameTimeSummary {
  if (samplesMs.length === 0) {
    return { count: 0, meanMs: 0, p50Ms: 0, p95Ms: 0, maxMs: 0 }
  }
  const sorted = [...samplesMs].sort((a, b) => a - b)
  const at = (percentile: number): number => {
    const rank = Math.ceil((percentile / 100) * sorted.length)
    return sorted[Math.max(0, Math.min(sorted.length - 1, rank - 1))] ?? 0
  }
  const total = sorted.reduce((sum, value) => sum + value, 0)
  return {
    count: sorted.length,
    meanMs: total / sorted.length,
    p50Ms: at(50),
    p95Ms: at(95),
    maxMs: sorted[sorted.length - 1] ?? 0,
  }
}

export interface WebglPresence {
  readonly canvasPresent: boolean
  readonly webglAvailable: boolean
  readonly renderer: string | null
  readonly viewport: { readonly width: number; readonly height: number }
  readonly devicePixelRatio: number
}

/** In-page WebGL/canvas presence probe (no renderer is created by us). */
export async function webglProbePage(page: PageLike): Promise<WebglPresence> {
  return await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#app canvas")
    let webglAvailable = false
    let renderer: string | null = null
    if (canvas) {
      const probe = document.createElement("canvas")
      const gl = (probe.getContext("webgl2") ??
        probe.getContext("webgl")) as WebGLRenderingContext | null
      webglAvailable = gl !== null
      if (gl) {
        const debug = gl.getExtension("WEBGL_debug_renderer_info")
        renderer = debug
          ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
          : String(gl.getParameter(gl.RENDERER))
      }
    }
    return {
      canvasPresent: canvas !== null,
      webglAvailable,
      renderer,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      devicePixelRatio: window.devicePixelRatio,
    }
  })
}

/** rAF frame-delta sampler: resolves with the raw deltas (ms, first skipped). */
export async function sampleFrameDeltasPage(
  page: PageLike,
  frames: number = FRAMES_TO_SAMPLE,
): Promise<number[]> {
  return await withTimeout(
    page.evaluate(async (count: number) => {
      const deltas: number[] = []
      await new Promise<void>((done) => {
        let last = -1
        const step = (t: number): void => {
          if (last >= 0) deltas.push(t - last)
          last = t
          if (deltas.length >= count) {
            done()
            return
          }
          requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      })
      return deltas
    }, frames),
    SAMPLE_TIMEOUT_MS,
    "sampling frame times",
  )
}

/** Screenshot capture helper: one PNG at `path`, returned for the report. */
export async function captureScreenshot(
  page: PageLike,
  path: string,
): Promise<string> {
  await page.screenshot({ path })
  return path
}

export interface AtmosphereViewportSpec {
  readonly name: string
  readonly width: number
  readonly height: number
  readonly touch: boolean
}

/** The two evidence viewports the brief fixes: desktop and phone portrait. */
export const ATMOSPHERE_VIEWPORTS: readonly AtmosphereViewportSpec[] = [
  { name: "desktop", width: 1280, height: 800, touch: false },
  { name: "phone", width: 393, height: 852, touch: true },
]

export interface AtmosphereCellReport {
  readonly viewport: string
  readonly width: number
  readonly height: number
  readonly screenshot: string
  readonly webgl: WebglPresence
  readonly frameTimes: FrameTimeSummary
  readonly console: {
    readonly total: number
    readonly errors: number
    readonly appWarnings: number
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}

/** Capture one seeded ranch cell: probe + frame sample + screenshot. */
export async function captureAtmosphereCell(
  browser: BrowserHandle,
  url: string,
  spec: AtmosphereViewportSpec,
  outDir: string,
  seedPayload: string,
): Promise<AtmosphereCellReport> {
  const context = await browser.newContext({
    viewport: { width: spec.width, height: spec.height },
    hasTouch: spec.touch,
    isMobile: spec.touch,
    storageState: seedStorageState(url, seedPayload),
  })
  try {
    const page = await withTimeout(
      context.newPage(),
      BOOT_TIMEOUT_MS,
      "opening the browser page",
    )
    const transport = captureTransport(page)
    await withTimeout(page.goto(url), BOOT_TIMEOUT_MS, "loading the build")
    const deadline = Date.now() + BOOT_TIMEOUT_MS
    for (;;) {
      const state = await probePage(page)
      if (!state.bootPlate && state.canvas !== null && state.hudStack) break
      if (Date.now() > deadline) {
        throw new Error(`the ranch did not boot in ${spec.name}`)
      }
      await sleep(POLL_INTERVAL_MS)
    }
    await runRanchAction(page, "dismiss-hints")
    await sleep(600)
    const webgl = await webglProbePage(page)
    const deltas = await sampleFrameDeltasPage(page)
    const screenshotPath = resolve(outDir, `ranch-${spec.name}.png`)
    await captureScreenshot(page, screenshotPath)
    const consoleReport = transport.consoleReport()
    await page.close()
    return {
      viewport: spec.name,
      width: spec.width,
      height: spec.height,
      screenshot: toRepoRelativePath(screenshotPath, REPO_ROOT),
      webgl,
      frameTimes: summarizeFrameTimes(deltas),
      console: {
        total: consoleReport.total,
        errors: consoleReport.errors,
        appWarnings: consoleReport.appWarnings,
      },
    }
  } finally {
    await context.close()
  }
}

const DEFAULT_OUT_DIR = resolve(
  REPO_ROOT,
  ".conductor/evidence/phase-1/baseline",
)
const DIST_INDEX = resolve(REPO_ROOT, "apps/client/dist/index.html")

function parseOutDir(argv: readonly string[]): string {
  const at = argv.indexOf("--out")
  if (at !== -1) {
    const value = argv[at + 1]
    if (!value) throw new Error("--out needs a directory value")
    return resolve(value)
  }
  const joined = argv.find((entry) => entry.startsWith("--out="))
  if (joined) return resolve(joined.slice("--out=".length))
  return DEFAULT_OUT_DIR
}

async function main(): Promise<void> {
  if (!existsSync(DIST_INDEX)) {
    throw new Error(
      `no production build at ${DIST_INDEX}; run: bun run --filter @apex/client build`,
    )
  }
  const outDir = parseOutDir(Bun.argv)
  mkdirSync(outDir, { recursive: true })
  const server = startBuildServer()
  const browser = await launchChromium()
  try {
    const seedPayload = loadMatureFixture()
    const cells: AtmosphereCellReport[] = []
    for (const spec of ATMOSPHERE_VIEWPORTS) {
      cells.push(
        await captureAtmosphereCell(
          browser,
          server.url,
          spec,
          outDir,
          seedPayload,
        ),
      )
    }
    const report = {
      capturedAt: new Date().toISOString(),
      approach:
        "seeded mature-ranch fixture over the in-process build server; " +
        "WebGL probe, rAF frame sampler, ranch screenshots per viewport",
      framesPerCell: FRAMES_TO_SAMPLE,
      cells,
    }
    const reportPath = resolve(outDir, "frame-times.json")
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`)
    console.log(`atmosphere evidence written to ${outDir}`)
    for (const cell of cells) {
      console.log(
        `${cell.viewport}: ${cell.frameTimes.count} frames mean ${cell.frameTimes.meanMs.toFixed(2)}ms ` +
          `p50 ${cell.frameTimes.p50Ms.toFixed(2)}ms p95 ${cell.frameTimes.p95Ms.toFixed(2)}ms ` +
          `max ${cell.frameTimes.maxMs.toFixed(2)}ms webgl ${cell.webgl.webglAvailable} ` +
          `consoleErrors ${cell.console.errors} screenshot ${cell.screenshot}`,
      )
    }
  } finally {
    await browser.close()
    await server.stop()
  }
}

if (import.meta.main) {
  try {
    await main()
  } catch (error) {
    console.error(
      `atmosphere evidence failed: ${error instanceof Error ? error.message : String(error)}`,
    )
    process.exit(1)
  }
}
