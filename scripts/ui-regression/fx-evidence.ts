/// <reference lib="dom" />
// Elemental-FX evidence: seeded spar beats + frame times, reduced-motion
// cells, six-element + fallback coverage. Default out dir is .../post.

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

export const FX_FRAMES_TO_SAMPLE = 150

const BOOT_TIMEOUT_MS = 60_000
const POLL_INTERVAL_MS = 250

export interface FxBeatSpec {
  readonly name: string
  readonly waitMs: number
}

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

export const FX_PHONE_REDUCED_MOTION_CELL: FxViewportSpec = {
  name: "phone-reduced",
  width: 393,
  height: 852,
  touch: true,
  reducedMotion: true,
}

export type FxElement =
  | "fire"
  | "water"
  | "plant"
  | "electric"
  | "earth"
  | "wind"

export interface FxElementScenario {
  readonly name: string
  readonly element: FxElement | null
  readonly species: string | null
  readonly loadout: readonly string[] | null
  readonly seed: number
  readonly trigger: string
}

const ELEMENT_ROWS: readonly [FxElement, string, readonly string[]][] = [
  ["fire", "fire_drake", ["spark", "cinder_shot", "blaze_bolt", "flare_dart"]],
  [
    "water",
    "water_axolotl",
    ["bubble", "tide_shot", "foam_volley", "splash_bolt"],
  ],
  [
    "plant",
    "plant_ox",
    ["seed_shot", "thorn_volley", "spore_burst", "bramble_dart"],
  ],
  [
    "electric",
    "electric_hound",
    ["static_jolt", "arc_shot", "storm_bolt", "ion_dart"],
  ],
  [
    "earth",
    "earth_tortoise",
    ["pebble_shot", "dust_devil", "clay_burst", "boulder_toss"],
  ],
  ["wind", "wind_falcon", ["gust", "feather_dart", "gale_cutter", "sky_bolt"]],
]

export const FX_ELEMENT_SCENARIOS: readonly FxElementScenario[] =
  ELEMENT_ROWS.map(([name, species, loadout]) => ({
    name,
    element: name,
    species,
    loadout,
    seed: 1,
    trigger: "Fixture Ember looses",
  }))

export const FX_FALLBACK_SCENARIO: FxElementScenario = {
  name: "fallback",
  element: "fire",
  species: "fire_drake",
  loadout: ["spark", "cinder_shot", "blaze_bolt", "flare_dart"],
  seed: 208,
  trigger: "lands Strike",
}

export const FX_COVERAGE_SCENARIOS: readonly FxElementScenario[] = [
  ...FX_ELEMENT_SCENARIOS,
  FX_FALLBACK_SCENARIO,
]

export const FX_ELEMENT_BEATS: readonly FxBeatSpec[] = [
  100, 250, 400, 550, 700, 900,
].map((at, i, all) => ({
  name: `t${at}`,
  waitMs: at - (all[i - 1] ?? 0),
}))

export const FX_FALLBACK_BEATS: readonly FxBeatSpec[] = [
  { name: "t150", waitMs: 150 },
  { name: "t450", waitMs: 300 },
]

export function fxElementScreenshotName(
  scenario: string,
  viewport: string,
  beat: string,
): string {
  return `fx-${scenario}-${viewport}-${beat}.png`
}

const SEED_EPOCH_BASE = 1_750_000_000_000
const SEED_MODULO = 2 ** 31

export function fxSeedDateNow(seed: number): number {
  return SEED_EPOCH_BASE - (SEED_EPOCH_BASE % SEED_MODULO) + seed
}

export const fxCellNow = (): number => fxSeedDateNow(1)

export function fxBeatScreenshotName(viewport: string, beat: string): string {
  return `fx-${viewport}-${beat}.png`
}

export function summarizeFxFrameDeltas(
  samplesMs: readonly number[],
): FrameTimeSummary {
  const valid = samplesMs.filter(
    (value) => Number.isFinite(value) && value >= 0,
  )
  return summarizeFrameTimes(valid)
}

type JsonRecord = Record<string, unknown>

function fixtureRecord(value: unknown, message: string): JsonRecord {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(message)
  }
  return value as JsonRecord
}

function fixtureParts(raw: string): { record: JsonRecord; state: JsonRecord } {
  const record = fixtureRecord(
    JSON.parse(raw),
    "mature-ranch fixture is not a JSON object",
  )
  const state = fixtureRecord(
    record.state,
    "mature-ranch fixture has no state object",
  )
  return { record, state }
}

export function reducedMotionSeedPayload(raw: string): string {
  const { record, state } = fixtureParts(raw)
  const settings = fixtureRecord(
    state.settings,
    "mature-ranch fixture has no settings object",
  )
  const nextRaw = JSON.stringify({
    ...record,
    state: { ...state, settings: { ...settings, reducedMotion: true } },
  })
  parseMatureFixture(nextRaw)
  return nextRaw
}

export function elementFixtureSeedPayload(
  raw: string,
  scenario: FxElementScenario,
): string {
  if (
    scenario.species === null ||
    scenario.element === null ||
    scenario.loadout === null
  ) {
    parseMatureFixture(raw)
    return raw
  }
  const { record, state } = fixtureParts(raw)
  const creature = fixtureRecord(
    state.creature,
    "mature-ranch fixture has no creature object",
  )
  const nextRaw = JSON.stringify({
    ...record,
    state: {
      ...state,
      creature: {
        ...creature,
        speciesId: scenario.species,
        element: scenario.element,
        loadout: [...scenario.loadout],
      },
    },
  })
  parseMatureFixture(nextRaw)
  return nextRaw
}

export interface FxBeatCapture {
  readonly name: string
  readonly screenshot: string
}

export interface FxConsoleCounts {
  readonly total: number
  readonly errors: number
  readonly appWarnings: number
}

export interface FxCellReport {
  readonly viewport: string
  readonly width: number
  readonly height: number
  readonly reducedMotion: boolean
  readonly scenario?: string
  readonly seed?: number
  readonly beats: readonly FxBeatCapture[]
  readonly webgl: WebglPresence
  readonly frameTimes: FrameTimeSummary
  readonly console: FxConsoleCounts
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

function setSeedNow(fixed: number | null): void {
  const w = window as unknown as { fxRealNow?: () => number }
  if (fixed === null) {
    if (w.fxRealNow) Date.now = w.fxRealNow
    return
  }
  w.fxRealNow = Date.now
  Date.now = () => fixed
}

async function openCell(
  browser: BrowserHandle,
  url: string,
  spec: FxViewportSpec,
  seedPayload: string,
  label: string,
  fixedNow?: number,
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
    await waitForRanchBoot(page, label)
    await runRanchAction(page, "dismiss-hints")
    const webgl = await webglProbePage(page)
    if (fixedNow !== undefined) await page.evaluate(setSeedNow, fixedNow)
    const opened = await runRanchAction(page, "open-spar")
    if (fixedNow !== undefined) await page.evaluate(setSeedNow, null)
    if (!opened.clicked) {
      throw new Error(`the Spar setup could not open in ${label}`)
    }
    await page.waitForSelector(".spar-start", {
      state: "visible",
      timeout: 15_000,
    })
    const started = await runSparAction(page, "spar-start")
    if (!started.clicked) {
      throw new Error(`the Spar bout could not start in ${label}`)
    }
    return { context, page, transport, webgl }
  } catch (error) {
    await context.close()
    throw error
  }
}

function consoleCounts(c: FxConsoleCounts): FxConsoleCounts {
  return { total: c.total, errors: c.errors, appWarnings: c.appWarnings }
}

async function captureBeats(
  page: PageLike,
  outDir: string,
  beats: readonly FxBeatSpec[],
  nameFor: (beat: FxBeatSpec) => string,
): Promise<FxBeatCapture[]> {
  const captures: FxBeatCapture[] = []
  for (const beat of beats) {
    await sleep(beat.waitMs)
    const shotPath = resolve(outDir, nameFor(beat))
    await captureScreenshot(page, shotPath)
    captures.push({
      name: beat.name,
      screenshot: toRepoRelativePath(shotPath, REPO_ROOT),
    })
  }
  return captures
}

export async function captureFxCell(
  browser: BrowserHandle,
  url: string,
  spec: FxViewportSpec,
  outDir: string,
  seedPayload: string,
): Promise<FxCellReport> {
  const { context, page, transport, webgl } = await openCell(
    browser,
    url,
    spec,
    seedPayload,
    spec.name,
    fxCellNow(),
  )
  try {
    const beats = spec.reducedMotion
      ? [{ name: "settled", waitMs: 300 }]
      : FX_BEATS
    const captures = await captureBeats(page, outDir, beats, (beat) =>
      fxBeatScreenshotName(spec.name, beat.name),
    )
    const deltas = await sampleFrameDeltasPage(page, FX_FRAMES_TO_SAMPLE)
    const counts = consoleCounts(transport.consoleReport())
    await page.close()
    return {
      viewport: spec.name,
      width: spec.width,
      height: spec.height,
      reducedMotion: spec.reducedMotion,
      beats: captures,
      webgl,
      frameTimes: summarizeFxFrameDeltas(deltas),
      console: counts,
    }
  } finally {
    await context.close()
  }
}

export async function captureFxCoverageCell(
  browser: BrowserHandle,
  url: string,
  spec: FxViewportSpec,
  scenario: FxElementScenario,
  outDir: string,
  seedPayload: string,
): Promise<FxCellReport> {
  const label = `${scenario.name}/${spec.name}`
  const { context, page, transport, webgl } = await openCell(
    browser,
    url,
    spec,
    seedPayload,
    label,
    fxSeedDateNow(scenario.seed),
  )
  try {
    await page.waitForFunction(
      (needle) =>
        (document.querySelector(".spar-log")?.textContent ?? "").includes(
          needle,
        ),
      scenario.trigger,
      { timeout: 20_000 },
    )
    const beats =
      scenario.name === "fallback" ? FX_FALLBACK_BEATS : FX_ELEMENT_BEATS
    const captures = await captureBeats(page, outDir, beats, (beat) =>
      fxElementScreenshotName(scenario.name, spec.name, beat.name),
    )
    const counts = consoleCounts(transport.consoleReport())
    await page.close()
    return {
      scenario: scenario.name,
      seed: scenario.seed,
      viewport: spec.name,
      width: spec.width,
      height: spec.height,
      reducedMotion: false,
      beats: captures,
      webgl,
      frameTimes: summarizeFxFrameDeltas([]),
      console: counts,
    }
  } finally {
    await context.close()
  }
}

const DEFAULT_OUT_DIR = resolve(
  REPO_ROOT,
  ".conductor/evidence/20261221-glsl-elemental-fx/post",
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
    cells.push(
      await captureFxCell(
        browser,
        server.url,
        FX_PHONE_REDUCED_MOTION_CELL,
        outDir,
        reducedFixture,
      ),
    )
    const report = buildFxEvidenceReport(cells, {
      capturedAt: new Date().toISOString(),
    })
    writeFileSync(
      resolve(outDir, "frame-times.json"),
      `${JSON.stringify(report, null, 2)}\n`,
    )
    const coverage: FxCellReport[] = []
    for (const scenario of FX_COVERAGE_SCENARIOS) {
      const payload = elementFixtureSeedPayload(rawFixture, scenario)
      for (const spec of FX_EVIDENCE_VIEWPORTS) {
        coverage.push(
          await captureFxCoverageCell(
            browser,
            server.url,
            spec,
            scenario,
            outDir,
            payload,
          ),
        )
      }
    }
    writeFileSync(
      resolve(outDir, "element-coverage.json"),
      `${JSON.stringify(
        {
          schema: "fx-element-coverage/v1",
          capturedAt: new Date().toISOString(),
          cells: coverage,
        },
        null,
        2,
      )}\n`,
    )
    const errors = [...cells, ...coverage].reduce(
      (sum, cell) => sum + cell.console.errors,
      0,
    )
    if (errors > 0) throw new Error(`console errors detected: ${errors}`)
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
