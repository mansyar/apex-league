/// <reference lib="dom" />
/**
 * Creature FX evidence capture for the GLSL evolution/shimmer track.
 *
 * Boots the production build with the deterministic gilded growth-ready fixture
 * (`creature-fx-fixture.ts`), captures gilded ranch idle, a real day-advance
 * growth-evolution ceremony (glow -> peak -> swap -> settled), and the seeded
 * Spar arena idle on desktop, phone, and reduced-motion viewports. Records
 * screenshot paths, rAF frame-time summaries, WebGL presence, console counts,
 * and failed requests in versioned JSON under gitignored `.conductor/evidence/`.
 *
 * Run it against a fresh production build:
 *   bun run --filter @apex/client build
 *   bun scripts/ui-regression/creature-fx-evidence.ts [--out <dir>]
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { runRanchAction } from "./actions"
import {
  type FailedRequestSummary,
  summarizeFailedRequests,
} from "./arena-evidence"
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
  pageRanchReady,
  settleCreatureFxArenaIdle,
  waitForRenderedFrames,
} from "./creature-fx-capture"
import {
  type CreatureFxFixtureSummary,
  creatureFxFixtureSummary,
  creatureFxReducedMotionSeedPayload,
  creatureFxSeedStorageState,
  generateCreatureFxFixtureRaw,
} from "./creature-fx-fixture"
import { probePage, type UiProbe } from "./probe"
import { startBuildServer } from "./server"
import { runSparAction } from "./spar-actions"

const REPO_ROOT = resolve(import.meta.dir, "../..")

export const CREATURE_FX_EVIDENCE_SCHEMA = "creature-fx-evidence/v1"

/** Frames sampled per idle window; the evolution window samples continuously. */
export const CREATURE_FX_FRAMES_TO_SAMPLE = 120

const BOOT_TIMEOUT_MS = 60_000
const POLL_INTERVAL_MS = 250

export interface CreatureFxViewportSpec {
  readonly name: string
  readonly width: number
  readonly height: number
  readonly touch: boolean
  readonly reducedMotion: boolean
}

/** Fixed evidence cells: desktop, phone, and reduced-motion views. */
export const CREATURE_FX_VIEWPORTS: readonly CreatureFxViewportSpec[] = [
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

export interface CreatureFxEvolutionBeatSpec {
  readonly name: string
  readonly waitMs: number
}

/** Wait steps (from advance-day click) across the 1.4s glow + 0.6s settle. */
export const CREATURE_FX_EVOLUTION_BEATS: readonly CreatureFxEvolutionBeatSpec[] =
  [
    { name: "glow", waitMs: 300 },
    { name: "peak", waitMs: 650 },
    { name: "swap", waitMs: 600 },
    { name: "settled", waitMs: 900 },
  ]

export interface CreatureFxBeatCapture {
  readonly name: string
  readonly screenshot: string
}

export interface CreatureFxConsoleSummary {
  readonly total: number
  readonly errors: number
  readonly appWarnings: number
}

export interface CreatureFxCellReport {
  readonly viewport: string
  readonly width: number
  readonly height: number
  readonly reducedMotion: boolean
  readonly beats: readonly CreatureFxBeatCapture[]
  readonly webgl: WebglPresence
  readonly ranchIdleFrameTimes: FrameTimeSummary
  readonly evolutionFrameTimes: FrameTimeSummary
  readonly arenaIdleFrameTimes: FrameTimeSummary
  readonly console: CreatureFxConsoleSummary
  readonly failedRequests: FailedRequestSummary
}

export interface CreatureFxEvidenceReport {
  readonly schema: string
  readonly capturedAt: string
  readonly approach: string
  readonly framesPerCell: number
  readonly fixture: CreatureFxFixtureSummary
  readonly beats: readonly CreatureFxEvolutionBeatSpec[]
  readonly cells: readonly CreatureFxCellReport[]
}

export interface CreatureFxReportOptions {
  readonly capturedAt: string
  readonly framesPerCell?: number
  readonly approach?: string
}

/** Deterministic screenshot file name for a viewport/beat pair. */
export function creatureFxScreenshotName(
  viewport: string,
  beat: string,
): string {
  return `creature-fx-${viewport}-${beat}.png`
}

/** Drop non-finite/negative frame deltas, then nearest-rank summarize. */
export function summarizeCreatureFxFrameDeltas(
  samplesMs: readonly number[],
): FrameTimeSummary {
  const valid = samplesMs.filter(
    (value) => Number.isFinite(value) && value >= 0,
  )
  return summarizeFrameTimes(valid)
}

export function buildCreatureFxEvidenceReport(
  cells: readonly CreatureFxCellReport[],
  fixture: CreatureFxFixtureSummary,
  options: CreatureFxReportOptions,
): CreatureFxEvidenceReport {
  return {
    schema: CREATURE_FX_EVIDENCE_SCHEMA,
    capturedAt: options.capturedAt,
    approach:
      options.approach ??
      "deterministic gilded growth-ready save over the in-process build server; " +
        "gilded ranch idle, real advance-day growth evolution, and spar arena idle " +
        "at fixed viewports with WebGL, rAF frame, console, and failed-request evidence",
    framesPerCell: options.framesPerCell ?? CREATURE_FX_FRAMES_TO_SAMPLE,
    fixture: { ...fixture, rarity: [...fixture.rarity] },
    beats: CREATURE_FX_EVOLUTION_BEATS.map((beat) => ({ ...beat })),
    cells: cells.map((cell) => ({
      ...cell,
      beats: cell.beats.map((beat) => ({ ...beat })),
      failedRequests: {
        count: cell.failedRequests.count,
        items: cell.failedRequests.items.map((item) => ({ ...item })),
      },
    })),
  }
}

/** Non-empty means the probe must exit non-zero. */
export function creatureFxProbeFailures(
  report: CreatureFxEvidenceReport,
): string[] {
  const failures: string[] = []
  for (const cell of report.cells) {
    if (!cell.webgl.canvasPresent || !cell.webgl.webglAvailable) {
      failures.push(`${cell.viewport}: WebGL/canvas missing`)
    }
    if (cell.console.errors > 0) {
      failures.push(`${cell.viewport}: ${cell.console.errors} console error(s)`)
    }
    if (cell.failedRequests.count > 0) {
      failures.push(
        `${cell.viewport}: ${cell.failedRequests.count} failed request(s)`,
      )
    }
  }
  return failures
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}

export interface CreatureFxBootWaitOptions {
  readonly timeoutMs?: number
  readonly pollMs?: number
  readonly probe?: (page: PageLike) => Promise<UiProbe>
}

/**
 * Wait for the ranch shell AND the post-syncScene readiness flag on #app.
 * The old shell-only check returned before async rig/props were mounted.
 */
export async function waitForRanchBoot(
  page: PageLike,
  label: string,
  options: CreatureFxBootWaitOptions = {},
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? BOOT_TIMEOUT_MS
  const pollMs = options.pollMs ?? POLL_INTERVAL_MS
  const probe = options.probe ?? probePage
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const state = await probe(page)
    const shellReady =
      !state.bootPlate && state.canvas !== null && state.hudStack
    if (shellReady && (await page.evaluate(pageRanchReady))) return
    if (Date.now() >= deadline) {
      throw new Error(`the ranch did not boot in ${label}`)
    }
    await sleep(pollMs)
  }
}

function startFrameCollector(): void {
  const w = window as unknown as {
    __creatureFxFrames?: number[]
    __creatureFxStop?: boolean
    __creatureFxRaf?: number
  }
  const frames: number[] = []
  let last = -1
  w.__creatureFxStop = false
  w.__creatureFxFrames = frames
  const step = (time: number): void => {
    if (w.__creatureFxStop) return
    if (last >= 0) frames.push(time - last)
    last = time
    w.__creatureFxRaf = requestAnimationFrame(step)
  }
  w.__creatureFxRaf = requestAnimationFrame(step)
}

function stopFrameCollector(): number[] {
  const w = window as unknown as {
    __creatureFxFrames?: number[]
    __creatureFxStop?: boolean
    __creatureFxRaf?: number
  }
  w.__creatureFxStop = true
  if (w.__creatureFxRaf !== undefined) cancelAnimationFrame(w.__creatureFxRaf)
  return w.__creatureFxFrames ?? []
}

async function captureEvolutionBeats(
  page: PageLike,
  outDir: string,
  viewport: string,
): Promise<CreatureFxBeatCapture[]> {
  const captures: CreatureFxBeatCapture[] = []
  for (const beat of CREATURE_FX_EVOLUTION_BEATS) {
    await sleep(beat.waitMs)
    const name = `evolution-${beat.name}`
    const file = resolve(outDir, creatureFxScreenshotName(viewport, name))
    await captureScreenshot(page, file)
    captures.push({ name, screenshot: toRepoRelativePath(file, REPO_ROOT) })
  }
  return captures
}

export async function captureCreatureFxCell(
  browser: BrowserHandle,
  url: string,
  spec: CreatureFxViewportSpec,
  outDir: string,
  seedPayload: string,
): Promise<CreatureFxCellReport> {
  const context = await browser.newContext({
    viewport: { width: spec.width, height: spec.height },
    hasTouch: spec.touch,
    isMobile: spec.touch,
    storageState: creatureFxSeedStorageState(url, seedPayload),
  })
  try {
    const page = await withTimeout(
      context.newPage(),
      BOOT_TIMEOUT_MS,
      `opening the browser page in ${spec.name}`,
    )
    const transport = captureTransport(page)
    await withTimeout(
      page.goto(url),
      BOOT_TIMEOUT_MS,
      `loading the build in ${spec.name}`,
    )
    await waitForRanchBoot(page, spec.name)
    await runRanchAction(page, "dismiss-hints")
    const webgl = await webglProbePage(page)

    // Gilded ranch idle: yield rendered frames, screenshot, then sample rAF.
    await waitForRenderedFrames(page, 2)
    const ranchPath = resolve(
      outDir,
      creatureFxScreenshotName(spec.name, "ranch-idle"),
    )
    await captureScreenshot(page, ranchPath)
    const ranchDeltas = await sampleFrameDeltasPage(
      page,
      CREATURE_FX_FRAMES_TO_SAMPLE,
    )

    // Real growth evolution via advance-day; collect frames across all beats.
    await page.evaluate(startFrameCollector)
    const advanced = await runRanchAction(page, "advance-day")
    if (!advanced.label) {
      await page.evaluate(stopFrameCollector)
      throw new Error(`advance-day was unavailable in ${spec.name}`)
    }
    const evolutionBeats = await captureEvolutionBeats(page, outDir, spec.name)
    const evolutionDeltas = await page.evaluate(stopFrameCollector)
    await sleep(400)

    // Spar arena idle with the evolved gilded creature on the player side.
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
    if (spec.reducedMotion) {
      await settleCreatureFxArenaIdle(page)
    } else {
      await sleep(900)
    }
    const arenaPath = resolve(
      outDir,
      creatureFxScreenshotName(spec.name, "arena-idle"),
    )
    await captureScreenshot(page, arenaPath)
    const arenaDeltas = await sampleFrameDeltasPage(
      page,
      CREATURE_FX_FRAMES_TO_SAMPLE,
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
          name: "ranch-idle",
          screenshot: toRepoRelativePath(ranchPath, REPO_ROOT),
        },
        ...evolutionBeats,
        {
          name: "arena-idle",
          screenshot: toRepoRelativePath(arenaPath, REPO_ROOT),
        },
      ],
      webgl,
      ranchIdleFrameTimes: summarizeCreatureFxFrameDeltas(ranchDeltas),
      evolutionFrameTimes: summarizeCreatureFxFrameDeltas(evolutionDeltas),
      arenaIdleFrameTimes: summarizeCreatureFxFrameDeltas(arenaDeltas),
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
  ".conductor/evidence/20261222-glsl-evolution-shimmer/baseline",
)
const DIST_INDEX = resolve(REPO_ROOT, "apps/client/dist/index.html")

export function parseCreatureFxOutDir(
  argv: readonly string[],
  fallback: string = DEFAULT_OUT_DIR,
): string {
  const at = argv.indexOf("--out")
  if (at !== -1) {
    const value = argv[at + 1]
    if (!value) throw new Error("--out needs a directory value")
    return resolve(value)
  }
  const joined = argv.find((entry) => entry.startsWith("--out="))
  if (joined) return resolve(joined.slice("--out=".length))
  return fallback
}

async function main(): Promise<void> {
  if (!existsSync(DIST_INDEX)) {
    throw new Error(
      `no production build at ${DIST_INDEX}; run: bun run --filter @apex/client build`,
    )
  }
  const outDir = parseCreatureFxOutDir(Bun.argv)
  mkdirSync(outDir, { recursive: true })
  const rawFixture = generateCreatureFxFixtureRaw()
  const summary = creatureFxFixtureSummary(rawFixture)
  const reducedFixture = creatureFxReducedMotionSeedPayload(rawFixture)
  const server = startBuildServer()
  const browser = await launchChromium()
  try {
    const cells: CreatureFxCellReport[] = []
    for (const spec of CREATURE_FX_VIEWPORTS) {
      const payload = spec.reducedMotion ? reducedFixture : rawFixture
      const cell = await captureCreatureFxCell(
        browser,
        server.url,
        spec,
        outDir,
        payload,
      )
      cells.push(cell)
      console.log(
        `captured ${spec.name}: ${cell.beats.length} beats, ` +
          `${cell.console.errors} console errors, ` +
          `${cell.failedRequests.count} failed requests`,
      )
    }
    const report = buildCreatureFxEvidenceReport(cells, summary, {
      capturedAt: new Date().toISOString(),
    })
    const jsonPath = resolve(outDir, "creature-fx-evidence.json")
    writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`)
    const failures = creatureFxProbeFailures(report)
    if (failures.length > 0) {
      throw new Error(`creature-fx evidence failed: ${failures.join("; ")}`)
    }
    console.log(
      `wrote ${toRepoRelativePath(jsonPath, REPO_ROOT)} ` +
        `(${summary.speciesId}, ${summary.stage} -> ${summary.nextStage}, ` +
        `${summary.rarity.join("+")})`,
    )
  } finally {
    await browser.close()
    await server.stop()
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
}
