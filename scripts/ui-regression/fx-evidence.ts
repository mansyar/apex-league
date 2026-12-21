/// <reference lib="dom" />
/**
 * Deterministic elemental-FX evidence capture.
 *
 * Boots the production client build with the seeded mature-ranch fixture,
 * opens a real spar bout through the in-process actions (`open-spar` +
 * `spar-start`), captures desktop and phone screenshots across the opening
 * FX beats, samples rAF frame deltas, and writes a JSON report with the
 * frame-time summary, WebGL probe, and console counters. An extra
 * reduced-motion desktop cell proves the instant-dump path lays out cleanly.
 *
 * Run against a fresh production build:
 *   bun run --filter @apex/client build
 *   bun scripts/ui-regression/fx-evidence.ts [--out <dir>]
 *
 * Default output is `.conductor/evidence/20261221-glsl-elemental-fx/baseline`.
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
import {
  loadMatureFixture,
  parseMatureFixture,
  seedStorageState,
} from "./fixture"
import { probePage } from "./probe"
import { startBuildServer } from "./server"
import { runSparAction } from "./spar-actions"

const REPO_ROOT = resolve(import.meta.dir, "../..")

export const FX_EVIDENCE_SCHEMA = "fx-evidence/v1"

/** At least 120 frames per cell, matching the atmosphere probe. */
export const FX_FRAMES_TO_SAMPLE = 150

const BOOT_TIMEOUT_MS = 60_000
const POLL_INTERVAL_MS = 250

export interface FxBeatSpec {
  readonly name: string
  readonly waitMs: number
}

/** Fixed post-start beats captured for the seeded spar bout. */
export const FX_BEATS: readonly FxBeatSpec[] = [
  { name: "launch", waitMs: 300 },
  { name: "flight", waitMs: 350 },
  { name: "impact", waitMs: 450 },
]

export interface FxViewportSpec {
  readonly name: string
  readonly width: number
  readonly height: number
  readonly touch: boolean
  readonly reducedMotion: boolean
}

/** The brief's two viewport sizes, plus the reduced-motion desktop cell. */
export const FX_EVIDENCE_VIEWPORTS: readonly FxViewportSpec[] = [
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
]

export const FX_REDUCED_MOTION_CELL: FxViewportSpec = {
  name: "desktop-reduced",
  width: 1280,
  height: 800,
  touch: false,
  reducedMotion: true,
}

/** Deterministic screenshot file name for one cell + beat. */
export function fxBeatScreenshotName(viewport: string, beat: string): string {
  return `fx-${viewport}-${beat}.png`
}

/**
 * Drop non-finite/negative frame deltas, then reuse the atmosphere
 * nearest-rank summary. Empty input still reports zeros, never NaN.
 */
export function summarizeFxFrameDeltas(
  samplesMs: readonly number[],
): FrameTimeSummary {
  const valid = samplesMs.filter(
    (value) => Number.isFinite(value) && value >= 0,
  )
  return summarizeFrameTimes(valid)
}

/**
 * Return a validated copy of the mature-ranch fixture with reduced motion
 * enabled, leaving the committed fixture file untouched.
 */
export function reducedMotionSeedPayload(raw: string): string {
  const parsed: unknown = JSON.parse(raw)
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("mature-ranch fixture is not a JSON object")
  }
  const record = parsed as { state?: unknown }
  if (
    record.state === null ||
    typeof record.state !== "object" ||
    Array.isArray(record.state)
  ) {
    throw new Error("mature-ranch fixture has no state object")
  }
  const state = record.state as { settings?: unknown }
  if (
    state.settings === null ||
    typeof state.settings !== "object" ||
    Array.isArray(state.settings)
  ) {
    throw new Error("mature-ranch fixture has no settings object")
  }
  const settings = state.settings as Record<string, unknown>
  const nextRaw = JSON.stringify({
    ...record,
    state: {
      ...state,
      settings: { ...settings, reducedMotion: true },
    },
  })
  parseMatureFixture(nextRaw)
  return nextRaw
}

export interface FxBeatCapture {
  readonly name: string
  readonly screenshot: string
}

export interface FxCellReport {
  readonly viewport: string
  readonly width: number
  readonly height: number
  readonly reducedMotion: boolean
  readonly beats: readonly FxBeatCapture[]
  readonly webgl: WebglPresence
  readonly frameTimes: FrameTimeSummary
  readonly console: {
    readonly total: number
    readonly errors: number
    readonly appWarnings: number
  }
}

export interface FxEvidenceReport {
  readonly schema: string
  readonly capturedAt: string
  readonly approach: string
  readonly framesPerCell: number
  readonly beats: readonly FxBeatSpec[]
  readonly cells: readonly FxCellReport[]
}

export interface FxReportOptions {
  readonly capturedAt: string
  readonly beats?: readonly FxBeatSpec[]
  readonly framesPerCell?: number
}

/** Pure report assembly: schema, fixed plan, and per-cell summaries. */
export function buildFxEvidenceReport(
  cells: readonly FxCellReport[],
  options: FxReportOptions,
): FxEvidenceReport {
  return {
    schema: FX_EVIDENCE_SCHEMA,
    capturedAt: options.capturedAt,
    approach:
      "seeded mature-ranch fixture over the in-process build server; " +
      "spar bout FX beat screenshots, WebGL probe, rAF frame sampler per cell",
    framesPerCell: options.framesPerCell ?? FX_FRAMES_TO_SAMPLE,
    beats: [...(options.beats ?? FX_BEATS)],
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

/** Capture one seeded spar cell across its FX beats + frame-time sample. */
export async function captureFxCell(
  browser: BrowserHandle,
  url: string,
  spec: FxViewportSpec,
  outDir: string,
  seedPayload: string,
): Promise<FxCellReport> {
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
    const opened = await runRanchAction(page, "open-spar")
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
    const beats = spec.reducedMotion
      ? [{ name: "settled", waitMs: 300 }]
      : FX_BEATS
    const captures: FxBeatCapture[] = []
    for (const beat of beats) {
      await sleep(beat.waitMs)
      const shotPath = resolve(
        outDir,
        fxBeatScreenshotName(spec.name, beat.name),
      )
      await captureScreenshot(page, shotPath)
      captures.push({
        name: beat.name,
        screenshot: toRepoRelativePath(shotPath, REPO_ROOT),
      })
    }
    const deltas = await sampleFrameDeltasPage(page, FX_FRAMES_TO_SAMPLE)
    const consoleReport = transport.consoleReport()
    await page.close()
    return {
      viewport: spec.name,
      width: spec.width,
      height: spec.height,
      reducedMotion: spec.reducedMotion,
      beats: captures,
      webgl,
      frameTimes: summarizeFxFrameDeltas(deltas),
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
  ".conductor/evidence/20261221-glsl-elemental-fx/baseline",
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
    const cells: FxCellReport[] = []
    for (const spec of FX_EVIDENCE_VIEWPORTS) {
      cells.push(
        await captureFxCell(browser, server.url, spec, outDir, rawFixture),
      )
    }
    cells.push(
      await captureFxCell(
        browser,
        server.url,
        FX_REDUCED_MOTION_CELL,
        outDir,
        reducedFixture,
      ),
    )
    const report = buildFxEvidenceReport(cells, {
      capturedAt: new Date().toISOString(),
    })
    const reportPath = resolve(outDir, "frame-times.json")
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`)
    console.log(`fx evidence written to ${outDir}`)
    for (const cell of cells) {
      console.log(
        `${cell.viewport}: ${cell.frameTimes.count} frames mean ${cell.frameTimes.meanMs.toFixed(2)}ms ` +
          `p50 ${cell.frameTimes.p50Ms.toFixed(2)}ms p95 ${cell.frameTimes.p95Ms.toFixed(2)}ms ` +
          `max ${cell.frameTimes.maxMs.toFixed(2)}ms webgl ${cell.webgl.webglAvailable} ` +
          `consoleErrors ${cell.console.errors} beats ${cell.beats.length}`,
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
      `fx evidence failed: ${error instanceof Error ? error.message : String(error)}`,
    )
    process.exit(1)
  }
}
