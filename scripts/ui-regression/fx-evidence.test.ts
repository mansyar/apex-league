import { describe, expect, test } from "bun:test"
import { join, resolve } from "node:path"
import { toRepoRelativePath } from "./atmosphere-evidence"
import { loadMatureFixture, parseMatureFixture } from "./fixture"
import {
  buildFxEvidenceReport,
  elementFixtureSeedPayload,
  FX_BEATS,
  FX_COVERAGE_SCENARIOS,
  FX_ELEMENT_BEATS,
  FX_ELEMENT_SCENARIOS,
  FX_EVIDENCE_SCHEMA,
  FX_EVIDENCE_VIEWPORTS,
  FX_FALLBACK_BEATS,
  FX_FALLBACK_SCENARIO,
  FX_FRAMES_TO_SAMPLE,
  FX_PHONE_REDUCED_MOTION_CELL,
  FX_REDUCED_MOTION_CELL,
  fxBeatScreenshotName,
  fxCellNow,
  fxElementScreenshotName,
  fxSeedDateNow,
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

describe("element coverage scenarios", () => {
  test("covers all six elements plus the fallback with deterministic seeds", () => {
    expect(FX_ELEMENT_SCENARIOS.map((scenario) => scenario.name)).toEqual([
      "fire",
      "water",
      "plant",
      "electric",
      "earth",
      "wind",
    ])
    expect(new Set(FX_ELEMENT_SCENARIOS.map((s) => s.species)).size).toBe(6)
    expect(FX_COVERAGE_SCENARIOS.map((s) => s.name)).toEqual([
      "fire",
      "water",
      "plant",
      "electric",
      "earth",
      "wind",
      "fallback",
    ])
    for (const scenario of FX_ELEMENT_SCENARIOS) {
      expect(scenario.element as string).toBe(scenario.name)
      expect(scenario.seed).toBe(1)
      expect(scenario.trigger.length).toBeGreaterThan(0)
      expect(scenario.loadout?.length).toBe(4)
    }
    expect(FX_FALLBACK_SCENARIO).toMatchObject({
      name: "fallback",
      element: "fire",
      species: "fire_drake",
      seed: 208,
      trigger: "lands Strike",
    })
  })

  test("fixed epoch pins Date.now() % 2^31 to the spar seed", () => {
    expect(fxSeedDateNow(1) % 2 ** 31).toBe(1)
    expect(fxSeedDateNow(208) % 2 ** 31).toBe(208)
    expect(fxSeedDateNow(1)).toBeGreaterThan(1_600_000_000_000)
  })

  test("frame-time cells pin the spar seed deterministically", () => {
    expect(fxCellNow()).toBe(fxSeedDateNow(1))
    expect(fxCellNow() % 2 ** 31).toBe(1)
    expect(fxCellNow()).toBe(fxCellNow())
  })

  test("beat plans and screenshot names are deterministic", () => {
    expect(FX_ELEMENT_BEATS.map((beat) => beat.name)).toEqual([
      "t100",
      "t250",
      "t400",
      "t550",
      "t700",
      "t900",
    ])
    expect(FX_ELEMENT_BEATS.map((beat) => beat.waitMs)).toEqual([
      100, 150, 150, 150, 150, 200,
    ])
    expect(FX_FALLBACK_BEATS.map((beat) => beat.name)).toEqual(["t150", "t450"])
    expect(FX_FALLBACK_BEATS.every((beat) => beat.waitMs > 0)).toBe(true)
    expect(fxElementScreenshotName("fire", "desktop", "t250")).toBe(
      "fx-fire-desktop-t250.png",
    )
    expect(FX_PHONE_REDUCED_MOTION_CELL).toMatchObject({
      name: "phone-reduced",
      width: 393,
      height: 852,
      touch: true,
      reducedMotion: true,
    })
  })
})

describe("elementFixtureSeedPayload", () => {
  test("swaps species, element and loadout for every element and validates", () => {
    const raw = loadMatureFixture()
    for (const scenario of FX_ELEMENT_SCENARIOS) {
      const next = elementFixtureSeedPayload(raw, scenario)
      const parsed = parseMatureFixture(next)
      expect(parsed.state.creature?.speciesId).toBe(scenario.species as string)
      expect(parsed.state.creature?.element as string | undefined).toBe(
        scenario.element as string,
      )
      expect(parsed.state.creature?.loadout).toEqual([
        ...(scenario.loadout ?? []),
      ])
      expect(next).not.toBe(raw)
    }
    expect(loadMatureFixture()).toBe(raw)
  })

  test("fallback seeds the fire kit that lands a Strike", () => {
    const raw = loadMatureFixture()
    const next = elementFixtureSeedPayload(raw, FX_FALLBACK_SCENARIO)
    const parsed = parseMatureFixture(next)
    expect(parsed.state.creature?.speciesId).toBe("fire_drake")
    expect(parsed.state.creature?.loadout).toEqual([
      ...(FX_FALLBACK_SCENARIO.loadout ?? []),
    ])
  })

  test("rejects malformed fixture JSON or state", () => {
    const fire = FX_ELEMENT_SCENARIOS[0]
    if (!fire) throw new Error("missing fire scenario")
    expect(() => elementFixtureSeedPayload("[]", fire)).toThrow()
    expect(() => elementFixtureSeedPayload("{}", fire)).toThrow()
    const parsed = JSON.parse(loadMatureFixture()) as { state: object }
    const noCreature = JSON.stringify({
      ...(parsed as object),
      state: { ...parsed.state, creature: null },
    })
    expect(() => elementFixtureSeedPayload(noCreature, fire)).toThrow()
  })
})
