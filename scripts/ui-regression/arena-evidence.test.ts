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
import type { PageLike } from "./browser"
import { summarizeFxFrameDeltas } from "./fx-evidence"
import {
  ARENA_COLLISION_PAIRS,
  ARENA_OVERLAY_SELECTORS,
  ARENA_TOUCH_MIN_PX,
  ARENA_TOUCH_SELECTORS,
  type ArenaBox,
  type ArenaLayoutObservation,
  arenaLayoutViolations,
  probeCupBattleLayout,
} from "./spar-probe"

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

describe("arena layout regression guard (FR-7, AC-4, AC-7)", () => {
  const lane = (index: number, width = 393): ArenaBox => ({
    left: 0,
    top: index * 60,
    right: width,
    bottom: index * 60 + 44,
    width,
    height: 44,
  })

  type MutableObservation = {
    viewport: { width: number; height: number }
    touch: boolean
    boxes: Record<string, ArenaBox | null>
    targets: Record<string, ArenaBox | null>
  }

  const cleanObservation = (): MutableObservation => ({
    viewport: { width: 393, height: 852 },
    touch: true,
    boxes: Object.fromEntries<ArenaBox | null>(
      ARENA_OVERLAY_SELECTORS.map((selector, index) => [selector, lane(index)]),
    ),
    targets: Object.fromEntries<ArenaBox | null>(
      ARENA_TOUCH_SELECTORS.map((selector, index) => [
        selector,
        lane(index, 60),
      ]),
    ),
  })

  test("pins the AC-4 overlay layers and every unordered pair", () => {
    expect(ARENA_OVERLAY_SELECTORS).toContain(".battle-hud-lower")
    expect(ARENA_OVERLAY_SELECTORS).toContain(".spar-chips")
    expect(ARENA_OVERLAY_SELECTORS).toContain(".cup-battle-chips")
    expect(ARENA_OVERLAY_SELECTORS).toContain(".cup-boss-intro")
    expect(ARENA_OVERLAY_SELECTORS).toContain(".hud-rail")
    expect(ARENA_OVERLAY_SELECTORS).toContain(".battle-plate-left")
    expect(ARENA_OVERLAY_SELECTORS).toContain(".battle-plate-right")
    expect(ARENA_OVERLAY_SELECTORS).toContain(
      '.live-modal[data-status="fighting"] .live-box',
    )
    expect(ARENA_COLLISION_PAIRS.length).toBe(
      (ARENA_OVERLAY_SELECTORS.length * (ARENA_OVERLAY_SELECTORS.length - 1)) /
        2,
    )
    expect(ARENA_TOUCH_MIN_PX).toBe(44)
    expect(ARENA_TOUCH_SELECTORS).toEqual(
      expect.arrayContaining([
        ".spar-pause",
        ".spar-fast",
        ".cup-pause",
        ".cup-speed",
        ".cup-replay",
        ".cup-close",
        ".hud-rail > .settings-chip",
        ".live-close",
        '.live-modal[data-status="fighting"] .live-match-controls .live-ghost',
      ]),
    )
  })

  test("accepts disjoint lanes with full-size controls", () => {
    expect(arenaLayoutViolations(cleanObservation())).toEqual([])
  })

  test("flags every guarded overlay pair when their boxes intersect", () => {
    for (const [a, b] of ARENA_COLLISION_PAIRS) {
      const obs = cleanObservation()
      obs.boxes[b] = obs.boxes[a] ?? null
      expect(arenaLayoutViolations(obs)).toContain(
        `arena overlay collision between ${a} and ${b}`,
      )
    }
  })

  test("flags undersized mobile and Cup controls below 44 px", () => {
    for (const selector of ARENA_TOUCH_SELECTORS) {
      for (const axis of ["width", "height"] as const) {
        const obs = cleanObservation()
        const box = obs.targets[selector]
        if (!box) throw new Error(`missing target ${selector}`)
        const shrunk =
          axis === "width"
            ? { ...box, width: 30, right: box.left + 30 }
            : { ...box, height: 30, bottom: box.top + 30 }
        obs.targets[selector] = shrunk
        expect(arenaLayoutViolations(obs)).toContain(
          `${selector} touch target is ${shrunk.width}x${shrunk.height} px, below 44 px`,
        )
      }
    }
  })

  test("allows adjacent edges and ignores absent or hidden boxes", () => {
    const obs = cleanObservation()
    obs.boxes[".spar-chips"] = { ...lane(0), top: 44, bottom: 88 }
    obs.boxes[".cup-boss-intro"] = null
    obs.targets[".cup-pause"] = null
    expect(arenaLayoutViolations(obs)).toEqual([])
  })

  test("guards the Live fighting bar against overlap and undersized leave targets", () => {
    const liveBar = '.live-modal[data-status="fighting"] .live-box'
    const liveLeave =
      '.live-modal[data-status="fighting"] .live-match-controls .live-ghost'

    // Positive: disjoint bottom-lane bar with 44px+ Back to ranch control.
    const clean = cleanObservation()
    clean.boxes[liveBar] = {
      left: 160,
      top: 746,
      right: 377,
      bottom: 790,
      width: 217,
      height: 44,
    }
    clean.boxes[".hud-rail"] = {
      left: 12,
      top: 12,
      right: 56,
      bottom: 56,
      width: 44,
      height: 44,
    }
    clean.boxes[".battle-hud-lower"] = {
      left: 12,
      top: 678,
      right: 381,
      bottom: 736,
      width: 369,
      height: 58,
    }
    clean.targets[liveLeave] = {
      left: 245,
      top: 746,
      right: 377,
      bottom: 790,
      width: 132,
      height: 44,
    }
    expect(arenaLayoutViolations(clean)).toEqual([])

    // Negative: fighting bar colliding with .hud-rail or .battle-hud-lower.
    for (const blocker of [".hud-rail", ".battle-hud-lower"] as const) {
      const obs = cleanObservation()
      obs.boxes[liveBar] = obs.boxes[blocker] ?? null
      expect(arenaLayoutViolations(obs)).toContain(
        `arena overlay collision between ${blocker} and ${liveBar}`,
      )
    }

    // Negative: Back to ranch below 44 px on either axis.
    const shortLeave = cleanObservation()
    shortLeave.targets[liveLeave] = {
      left: 245,
      top: 746,
      right: 377,
      bottom: 782,
      width: 132,
      height: 36,
    }
    expect(arenaLayoutViolations(shortLeave)).toContain(
      `${liveLeave} touch target is 132x36 px, below 44 px`,
    )

    // Ignored when Live fighting modal is not active/visible.
    const inactive = cleanObservation()
    inactive.boxes[liveBar] = null
    inactive.targets[liveLeave] = null
    expect(arenaLayoutViolations(inactive)).toEqual([])
  })

  test("live Cup battle probing collects closed and boss-intro violations", async () => {
    const shared: ArenaBox = {
      left: 10,
      top: 10,
      right: 200,
      bottom: 60,
      width: 190,
      height: 50,
    }
    let bossIntro = true
    const page = {
      async waitForFunction() {
        return true
      },
      async evaluate(
        _fn: (arg: unknown) => unknown,
        arg?: unknown,
      ): Promise<unknown> {
        if (arg && typeof arg === "object" && "overlays" in arg) {
          const obs: ArenaLayoutObservation = {
            viewport: { width: 390, height: 844 },
            touch: true,
            boxes: {
              ".cup-battle-chips": shared,
              ".cup-boss-intro": bossIntro ? shared : null,
            },
            targets: {
              ".cup-pause": {
                left: 0,
                top: 0,
                right: 30,
                bottom: 44,
                width: 30,
                height: 44,
              },
            },
          }
          return obs
        }
        const wasVisible = bossIntro
        bossIntro = false
        return wasVisible
      },
    } as unknown as PageLike
    const found: string[] = []
    const samples = await probeCupBattleLayout(page, found)
    expect(samples).toBe(2)
    expect(found).toContain(".cup-pause touch target is 30x44 px, below 44 px")
    expect(
      found.filter(
        (v) =>
          v ===
          "arena overlay collision between .cup-battle-chips and .cup-boss-intro",
      ),
    ).toHaveLength(1)
  })
})
