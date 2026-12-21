import { describe, expect, test } from "bun:test"
import { join, resolve } from "node:path"
import {
  ARENA_BEATS,
  ARENA_EVIDENCE_SCHEMA,
  ARENA_FRAMES_TO_SAMPLE,
  ARENA_VIEWPORTS,
  type ArenaCellReport,
  arenaScreenshotName,
  buildArenaEvidenceReport,
  summarizeArenaFrameDeltas,
  summarizeFailedRequests,
} from "./arena-evidence"
import { toRepoRelativePath } from "./atmosphere-evidence"
import { summarizeFxFrameDeltas } from "./fx-evidence"

describe("arena evidence constants and paths", () => {
  test("pins the versioned schema and >=120 frame sampler", () => {
    expect(ARENA_EVIDENCE_SCHEMA).toBe("arena-evidence/v1")
    expect(ARENA_FRAMES_TO_SAMPLE).toBeGreaterThanOrEqual(120)
  })

  test("pins desktop 1280x800, phone 393x852 and reduced-motion cells", () => {
    expect(ARENA_VIEWPORTS).toEqual([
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
    ])
  })

  test("beat list and screenshot names are deterministic", () => {
    expect(ARENA_BEATS).toEqual(["idle", "impact"])
    expect(arenaScreenshotName("desktop", "idle")).toBe(
      "arena-desktop-idle.png",
    )
    expect(arenaScreenshotName("phone-reduced", "impact")).toBe(
      "arena-phone-reduced-impact.png",
    )
    const repoRoot = resolve(import.meta.dir, "../..")
    const absolute = join(
      repoRoot,
      ".conductor",
      "evidence",
      "20261221-glsl-arena-pass",
      "baseline",
      "arena-desktop-idle.png",
    )
    expect(toRepoRelativePath(absolute, repoRoot)).toBe(
      ".conductor/evidence/20261221-glsl-arena-pass/baseline/arena-desktop-idle.png",
    )
  })
})

describe("summarizeArenaFrameDeltas", () => {
  test("matches the shared nearest-rank summary on valid samples", () => {
    const samples = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
    expect(summarizeArenaFrameDeltas(samples)).toEqual(
      summarizeFxFrameDeltas(samples),
    )
  })

  test("drops non-finite and negative samples without mutating input", () => {
    const input = [16, Number.NaN, -4, 32, Number.POSITIVE_INFINITY]
    const summary = summarizeArenaFrameDeltas(input)
    expect(summary.count).toBe(2)
    expect(summary.meanMs).toBe(24)
    expect(summary.maxMs).toBe(32)
    expect(input).toEqual([16, Number.NaN, -4, 32, Number.POSITIVE_INFINITY])
  })

  test("an empty sample reports zeros instead of NaN", () => {
    expect(summarizeArenaFrameDeltas([])).toEqual({
      count: 0,
      meanMs: 0,
      p50Ms: 0,
      p95Ms: 0,
      maxMs: 0,
    })
  })
})

describe("summarizeFailedRequests", () => {
  test("keeps only failed and 4xx/5xx requests in capture order", () => {
    const summary = summarizeFailedRequests([
      { url: "https://x/app.js", status: "200" },
      { url: "https://x/missing.png", status: "404" },
      { url: "https://x/busy", status: "503" },
      {
        url: "https://x/net",
        status: "failed",
        error: "net::ERR_FAILED",
      },
    ])
    expect(summary.count).toBe(3)
    expect(summary.items).toEqual([
      { url: "https://x/missing.png", status: "404" },
      { url: "https://x/busy", status: "503" },
      { url: "https://x/net", status: "failed", error: "net::ERR_FAILED" },
    ])
  })

  test("an empty or clean request list reports zero", () => {
    expect(summarizeFailedRequests([])).toEqual({ count: 0, items: [] })
    expect(
      summarizeFailedRequests([{ url: "https://x/a", status: "204" }]),
    ).toEqual({ count: 0, items: [] })
  })
})

describe("buildArenaEvidenceReport", () => {
  const cell: ArenaCellReport = {
    viewport: "desktop",
    width: 1280,
    height: 800,
    reducedMotion: false,
    beats: [
      {
        name: "idle",
        screenshot:
          ".conductor/evidence/20261221-glsl-arena-pass/baseline/arena-desktop-idle.png",
      },
    ],
    webgl: {
      canvasPresent: true,
      webglAvailable: true,
      renderer: "fake",
      viewport: { width: 1280, height: 800 },
      devicePixelRatio: 1,
    },
    idleFrameTimes: summarizeArenaFrameDeltas([16, 16]),
    impactFrameTimes: summarizeArenaFrameDeltas([20, 20]),
    console: { total: 2, errors: 0, appWarnings: 1 },
    failedRequests: { count: 0, items: [] },
  }

  test("assembles the versioned report without aliasing cell input", () => {
    const cells = [cell]
    const report = buildArenaEvidenceReport(cells, {
      capturedAt: "2026-12-21T00:00:00.000Z",
    })
    expect(report.schema).toBe(ARENA_EVIDENCE_SCHEMA)
    expect(report.capturedAt).toBe("2026-12-21T00:00:00.000Z")
    expect(report.framesPerCell).toBe(ARENA_FRAMES_TO_SAMPLE)
    expect(report.cells).toEqual([cell])
    expect(report.cells).not.toBe(cells)
    expect(report.cells[0]).toBe(cell)
    expect(report.approach).toContain("Spar arena")
  })

  test("honors an explicit frame count option", () => {
    const report = buildArenaEvidenceReport([cell], {
      capturedAt: "2026-12-21T00:00:00.000Z",
      framesPerCell: 60,
    })
    expect(report.framesPerCell).toBe(60)
  })
})
