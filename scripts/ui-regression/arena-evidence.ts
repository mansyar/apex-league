/// <reference lib="dom" />
/**
 * Arena evidence capture for the GLSL arena track.
 *
 * Boots the production build with the seeded mature-ranch fixture, opens a
 * deterministic seeded Spar bout (fixed Date.now seed), and captures the arena
 * at fixed desktop, phone, and reduced-motion viewports: idle and impact
 * screenshots, idle/impact rAF frame-time summaries, WebGL presence, console
 * counts, and failed-request summaries. Written as versioned JSON so baseline
 * and after captures compare with no CI threshold.
 *
 * Run it against a fresh production build:
 *   bun run --filter @apex/client build
 *   bun scripts/ui-regression/arena-evidence.ts [--out <dir>]
 *
 * Default output directory is `.conductor/evidence/20261221-glsl-arena-pass/baseline`
 * (gitignored scratch evidence, like the rest of `.conductor/evidence/`).
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { runRanchAction } from "./actions"
import {
  captureScreenshot,
  type FrameTimeSummary,
  sampleFrameDeltasPage,
  summarizeFrameTimes,
  toRepoRelativePath,
  type WebglPresence,
  webglProbePage,
} from "./atmosphere-evidence"
import {
  type BrowserHandle,
  captureTransport,
  launchChromium,
  type PageLike,
  withTimeout,
} from "./browser"
import { loadMatureFixture, seedStorageState } from "./fixture"
import { fxSeedDateNow, reducedMotionSeedPayload } from "./fx-evidence"
import { probePage } from "./probe"
import { startBuildServer } from "./server"
import { runSparAction } from "./spar-actions"

const REPO_ROOT = resolve(import.meta.dir, "../..")

export const ARENA_EVIDENCE_SCHEMA = "arena-evidence/v1"

/** Frames sampled per timing window (idle and impact). */
export const ARENA_FRAMES_TO_SAMPLE = 120

const BOOT_TIMEOUT_MS = 60_000
const POLL_INTERVAL_MS = 250

export interface ArenaViewportSpec {
  readonly name: string
  readonly width: number
  readonly height: number
  readonly touch: boolean
  readonly reducedMotion: boolean
}

/** Fixed evidence cells: desktop, phone, and reduced-motion views. */
export const ARENA_VIEWPORTS: readonly ArenaViewportSpec[] = [
  {
    name: "desktop",
    width: 1280,
    height: 800,
    touch: false,
    reducedMotion: false,
  },
  {
    name: "phone",
    width: 393,
    height: 852,
    touch: true,
    reducedMotion: false,
  },
  {
    name: "desktop-reduced",
    width: 1280,
    height: 800,
    touch: false,
    reducedMotion: true,
  },
  {
    name: "phone-reduced",
    width: 393,
    height: 852,
    touch: true,
    reducedMotion: true,
  },
]

export const ARENA_BEATS = ["idle", "impact"] as const
export type ArenaBeat = (typeof ARENA_BEATS)[number]

export interface FailedRequestItem {
  readonly url: string
  readonly status: string
  readonly error?: string
}

export interface FailedRequestSummary {
  readonly count: number
  readonly items: readonly FailedRequestItem[]
}

export interface ArenaConsoleSummary {
  readonly total: number
  readonly errors: number
  readonly appWarnings: number
}

export interface ArenaBeatCapture {
  readonly name: ArenaBeat
  readonly screenshot: string
}

export interface ArenaCellReport {
  readonly viewport: string
  readonly width: number
  readonly height: number
  readonly reducedMotion: boolean
  readonly beats: readonly ArenaBeatCapture[]
  readonly webgl: WebglPresence
  readonly idleFrameTimes: FrameTimeSummary
  readonly impactFrameTimes: FrameTimeSummary
  readonly console: ArenaConsoleSummary
  readonly failedRequests: FailedRequestSummary
}

export interface ArenaEvidenceReport {
  readonly schema: string
  readonly capturedAt: string
  readonly approach: string
  readonly framesPerCell: number
  readonly cells: readonly ArenaCellReport[]
}

export interface ArenaReportOptions {
  readonly capturedAt: string
  readonly framesPerCell?: number
}

/** Deterministic screenshot file name for a viewport/beat pair. */
export function arenaScreenshotName(viewport: string, beat: ArenaBeat): string {
  return `arena-${viewport}-${beat}.png`
}

/** Drop non-finite/negative frame deltas, then nearest-rank summarize. */
export function summarizeArenaFrameDeltas(
  samplesMs: readonly number[],
): FrameTimeSummary {
  const valid = samplesMs.filter(
    (value) => Number.isFinite(value) && value >= 0,
  )
  return summarizeFrameTimes(valid)
}

export interface RequestLikeRecord {
  readonly url: string
  readonly status: string
  readonly error?: string
}

/** Failed or 4xx/5xx network requests only, in capture order. */
export function summarizeFailedRequests(
  requests: readonly RequestLikeRecord[],
): FailedRequestSummary {
  const items: FailedRequestItem[] = []
  for (const request of requests) {
    const numeric = Number(request.status)
    const failed =
      request.status === "failed" ||
      (Number.isFinite(numeric) && numeric >= 400)
    if (!failed) continue
    items.push({
      url: request.url,
      status: request.status,
      ...(request.error !== undefined ? { error: request.error } : {}),
    })
  }
  return { count: items.length, items }
}

export function buildArenaEvidenceReport(
  cells: readonly ArenaCellReport[],
  options: ArenaReportOptions,
): ArenaEvidenceReport {
  return {
    schema: ARENA_EVIDENCE_SCHEMA,
    capturedAt: options.capturedAt,
    approach:
      "seeded mature-ranch fixture over the in-process build server; " +
      "seeded Spar arena bouts at fixed viewports with idle/impact " +
      "screenshots, WebGL probe, rAF frame sampler, console and failed-request summaries",
    framesPerCell: options.framesPerCell ?? ARENA_FRAMES_TO_SAMPLE,
    cells: [...cells],
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}

async function waitForRanchBoot(page: PageLike, label: string): Promise<void> {
  const deadline = Date.now() + BOOT_TIMEOUT_MS
  for (;;) {
    const state = await probePage(page)
    if (!state.bootPlate && state.canvas !== null && state.hudStack) return
    if (Date.now() > deadline) {
      throw new Error(`the ranch did not boot in ${label}`)
    }
    await sleep(POLL_INTERVAL_MS)
  }
}

function setSeedNow(fixed: number | null): void {
  const w = window as unknown as { arenaRealNow?: () => number }
  if (fixed === null) {
    if (w.arenaRealNow) Date.now = w.arenaRealNow
    return
  }
  w.arenaRealNow = Date.now
  Date.now = () => fixed
}

async function openArenaCell(
  browser: BrowserHandle,
  url: string,
  spec: ArenaViewportSpec,
  seedPayload: string,
  fixedNow: number,
) {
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
    await waitForRanchBoot(page, spec.name)
    await runRanchAction(page, "dismiss-hints")
    const webgl = await webglProbePage(page)
    await page.evaluate(setSeedNow, fixedNow)
    const opened = await runRanchAction(page, "open-spar")
    await page.evaluate(setSeedNow, null)
    if (!opened.clicked) {
      throw new Error(`the Spar setup could not open in ${spec.name}`)
    }
    await page.waitForSelector(".spar-start", {
      state: "visible",
      timeout: 15_000,
    })
    const started = await runSparAction(page, "spar-start")
    if (!started.clicked) {
      throw new Error(`the Spar bout could not start in ${spec.name}`)
    }
    await page.waitForFunction(
      () => {
        const app = document.querySelector("#app")
        return Boolean(
          app?.classList.contains("app-in-arena") &&
            document.querySelector(".battle-hud"),
        )
      },
      null,
      { timeout: 15_000 },
    )
    return { context, page, transport, webgl }
  } catch (error) {
    await context.close()
    throw error
  }
}

export async function captureArenaCell(
  browser: BrowserHandle,
  url: string,
  spec: ArenaViewportSpec,
  outDir: string,
  seedPayload: string,
  fixedNow: number = fxSeedDateNow(1),
): Promise<ArenaCellReport> {
  const { context, page, transport, webgl } = await openArenaCell(
    browser,
    url,
    spec,
    seedPayload,
    fixedNow,
  )
  try {
    // Let the 700ms arena dissolve settle before the idle sample.
    await sleep(900)
    const idlePath = resolve(outDir, arenaScreenshotName(spec.name, "idle"))
    await captureScreenshot(page, idlePath)
    const idleDeltas = await sampleFrameDeltasPage(page, ARENA_FRAMES_TO_SAMPLE)

    // Fast-forward into live combat and wait for a landed blow, then sample
    // the impact window while the bout plays out.
    await runSparAction(page, "spar-speed")
    try {
      await page.waitForFunction(
        () =>
          (document.querySelector(".spar-log")?.textContent ?? "").includes(
            "lands",
          ),
        null,
        { timeout: 8_000 },
      )
    } catch {
      // Reduced-motion bouts play instantly and may never show the paced log;
      // the impact window still records the settled arena.
    }
    const impactPath = resolve(outDir, arenaScreenshotName(spec.name, "impact"))
    await captureScreenshot(page, impactPath)
    const impactDeltas = await sampleFrameDeltasPage(
      page,
      ARENA_FRAMES_TO_SAMPLE,
    )

    const report = transport.consoleReport()
    const failedRequests = summarizeFailedRequests(transport.requests())
    await page.close()
    return {
      viewport: spec.name,
      width: spec.width,
      height: spec.height,
      reducedMotion: spec.reducedMotion,
      beats: [
        {
          name: "idle",
          screenshot: toRepoRelativePath(idlePath, REPO_ROOT),
        },
        {
          name: "impact",
          screenshot: toRepoRelativePath(impactPath, REPO_ROOT),
        },
      ],
      webgl,
      idleFrameTimes: summarizeArenaFrameDeltas(idleDeltas),
      impactFrameTimes: summarizeArenaFrameDeltas(impactDeltas),
      console: {
        total: report.total,
        errors: report.errors,
        appWarnings: report.appWarnings,
      },
      failedRequests,
    }
  } finally {
    await context.close()
  }
}

const DEFAULT_OUT_DIR = resolve(
  REPO_ROOT,
  ".conductor/evidence/20261221-glsl-arena-pass/baseline",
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
    const rawFixture = loadMatureFixture()
    const reducedFixture = reducedMotionSeedPayload(rawFixture)
    const cells: ArenaCellReport[] = []
    for (const spec of ARENA_VIEWPORTS) {
      cells.push(
        await captureArenaCell(
          browser,
          server.url,
          spec,
          outDir,
          spec.reducedMotion ? reducedFixture : rawFixture,
        ),
      )
    }
    const report = buildArenaEvidenceReport(cells, {
      capturedAt: new Date().toISOString(),
    })
    writeFileSync(
      resolve(outDir, "arena-evidence.json"),
      `${JSON.stringify(report, null, 2)}\n`,
    )
    console.log(`arena evidence written to ${outDir}`)
    for (const cell of cells) {
      console.log(
        `${cell.viewport}: idle mean ${cell.idleFrameTimes.meanMs.toFixed(2)}ms ` +
          `p95 ${cell.idleFrameTimes.p95Ms.toFixed(2)}ms | impact mean ` +
          `${cell.impactFrameTimes.meanMs.toFixed(2)}ms p95 ` +
          `${cell.impactFrameTimes.p95Ms.toFixed(2)}ms | webgl ` +
          `${cell.webgl.webglAvailable} consoleErrors ${cell.console.errors} ` +
          `failedRequests ${cell.failedRequests.count}`,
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
      `arena evidence failed: ${error instanceof Error ? error.message : String(error)}`,
    )
    process.exit(1)
  }
}
