import { describe, expect, test } from "bun:test"
import { join, resolve } from "node:path"
import { toRepoRelativePath } from "./atmosphere-evidence"
import { loadMatureFixture, parseMatureFixture } from "./fixture"
import {
  buildFxEvidenceReport,
  FX_BEATS,
  FX_EVIDENCE_SCHEMA,
  FX_EVIDENCE_VIEWPORTS,
  FX_FRAMES_TO_SAMPLE,
  FX_REDUCED_MOTION_CELL,
  fxBeatScreenshotName,
  reducedMotionSeedPayload,
  summarizeFxFrameDeltas,
} from "./fx-evidence"

describe("summarizeFxFrameDeltas", () => {
  test("reports the nearest-rank summary over valid samples", () => {
    const summary = summarizeFxFrameDeltas([
      10, 20, 30, 40, 50, 60, 70, 80, 90, 100,
    ])
    expect(summary).toEqual({
      count: 10,
      meanMs: 55,
      p50Ms: 50,
      p95Ms: 100,
      maxMs: 100,
    })
  })

  test("drops non-finite and negative samples without mutating input", () => {
    const input = [16, Number.NaN, -4, 32, Number.POSITIVE_INFINITY]
    const summary = summarizeFxFrameDeltas(input)
    expect(summary.count).toBe(2)
    expect(summary.meanMs).toBe(24)
    expect(summary.maxMs).toBe(32)
    expect(input).toEqual([16, Number.NaN, -4, 32, Number.POSITIVE_INFINITY])
  })

  test("an empty sample reports zeros instead of NaN", () => {
    expect(summarizeFxFrameDeltas([])).toEqual({
      count: 0,
      meanMs: 0,
      p50Ms: 0,
      p95Ms: 0,
      maxMs: 0,
    })
  })
})

describe("fx evidence constants and paths", () => {
  test("samples at least 120 frames and pins the desktop/phone viewports", () => {
    expect(FX_FRAMES_TO_SAMPLE).toBeGreaterThanOrEqual(120)
    expect(FX_EVIDENCE_VIEWPORTS).toEqual([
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
    ])
    expect(FX_REDUCED_MOTION_CELL.reducedMotion).toBe(true)
  })

  test("the beat plan covers launch, flight and impact with positive waits", () => {
    expect(FX_BEATS.map((beat) => beat.name)).toEqual([
      "launch",
      "flight",
      "impact",
    ])
    for (const beat of FX_BEATS) {
      expect(beat.waitMs).toBeGreaterThan(0)
    }
  })

  test("beat screenshot names are deterministic and repo-relative paths normalize", () => {
    expect(fxBeatScreenshotName("desktop", "impact")).toBe(
      "fx-desktop-impact.png",
    )
    const repoRoot = resolve(import.meta.dir, "../..")
    const absolute = join(
      repoRoot,
      ".conductor",
      "evidence",
      "20261221-glsl-elemental-fx",
      "baseline",
      "fx-desktop-impact.png",
    )
    expect(toRepoRelativePath(absolute, repoRoot)).toBe(
      ".conductor/evidence/20261221-glsl-elemental-fx/baseline/fx-desktop-impact.png",
    )
  })
})

describe("reducedMotionSeedPayload", () => {
  test("enables reduced motion and stays valid through the fixture loader", () => {
    const raw = loadMatureFixture()
    const reduced = reducedMotionSeedPayload(raw)
    const parsed = parseMatureFixture(reduced)
    expect(parsed.state.settings.reducedMotion).toBe(true)
    expect(parseMatureFixture(raw).state.settings.reducedMotion).toBe(false)
    expect(reduced).not.toBe(raw)
  })

  test("rejects malformed fixture JSON", () => {
    expect(() => reducedMotionSeedPayload("[]")).toThrow()
    expect(() => reducedMotionSeedPayload("{}")).toThrow()
  })
})

describe("buildFxEvidenceReport", () => {
  test("assembles schema, plan and cell summaries without aliasing input", () => {
    const cells = [
      {
        viewport: "desktop",
        width: 1280,
        height: 800,
        reducedMotion: false,
        beats: [
          {
            name: "launch",
            screenshot:
              ".conductor/evidence/20261221-glsl-elemental-fx/baseline/fx-desktop-launch.png",
          },
        ],
        webgl: {
          canvasPresent: true,
          webglAvailable: true,
          renderer: "fake",
          viewport: { width: 1280, height: 800 },
          devicePixelRatio: 1,
        },
        frameTimes: summarizeFxFrameDeltas([16, 16]),
        console: { total: 1, errors: 0, appWarnings: 0 },
      },
    ]
    const report = buildFxEvidenceReport(cells, {
      capturedAt: "2026-12-21T00:00:00.000Z",
    })
    expect(report.schema).toBe(FX_EVIDENCE_SCHEMA)
    expect(report.capturedAt).toBe("2026-12-21T00:00:00.000Z")
    expect(report.framesPerCell).toBe(FX_FRAMES_TO_SAMPLE)
    expect(report.beats).toEqual(FX_BEATS)
    expect(report.cells.length).toBe(1)
    expect(report.cells[0]?.frameTimes.count).toBe(2)
    expect(report.cells).not.toBe(cells)
    expect(report.beats).not.toBe(FX_BEATS)
  })
})
