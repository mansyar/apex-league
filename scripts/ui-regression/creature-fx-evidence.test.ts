import { describe, expect, test } from "bun:test"
import { advanceDay } from "../../packages/sim/src/index"
import { summarizeFailedRequests } from "./arena-evidence"
import type { PageLike } from "./browser"
import {
  pageRanchReady,
  settleCreatureFxArenaIdle,
  waitForRenderedFrames,
} from "./creature-fx-capture"
import {
  buildCreatureFxEvidenceReport,
  CREATURE_FX_EVIDENCE_SCHEMA,
  CREATURE_FX_EVOLUTION_BEATS,
  CREATURE_FX_FRAMES_TO_SAMPLE,
  CREATURE_FX_VIEWPORTS,
  type CreatureFxCellReport,
  creatureFxProbeFailures,
  creatureFxScreenshotName,
  parseCreatureFxOutDir,
  summarizeCreatureFxFrameDeltas,
  waitForRanchBoot,
} from "./creature-fx-evidence"
import {
  buildCreatureFxFixture,
  CREATURE_FX_ARCHETYPE_ID,
  CREATURE_FX_CREATURE_AGE_DAYS,
  CREATURE_FX_CREATURE_NAME,
  CREATURE_FX_CREATURE_SEED,
  CREATURE_FX_FIXTURE_DAY,
  CREATURE_FX_FIXTURE_SAVE_VERSION,
  CREATURE_FX_FIXTURE_SAVED_AT,
  CREATURE_FX_NEXT_STAGE,
  CREATURE_FX_RARITY,
  CREATURE_FX_SPECIES_ID,
  creatureFxActiveDna,
  creatureFxFixtureSummary,
  creatureFxNonGildedFixtureSummary,
  creatureFxReducedMotionSeedPayload,
  creatureFxSeedStorageState,
  generateCreatureFxFixtureRaw,
  generateCreatureFxNonGildedFixtureRaw,
  parseCreatureFxFixture,
} from "./creature-fx-fixture"

const rawFixture = generateCreatureFxFixtureRaw()

const frameTimes = {
  count: 1,
  meanMs: 16,
  p50Ms: 16,
  p95Ms: 16,
  maxMs: 16,
}

function cleanCell(): CreatureFxCellReport {
  return {
    viewport: "desktop",
    width: 1280,
    height: 800,
    reducedMotion: false,
    beats: [
      {
        name: "ranch-idle",
        screenshot: "creature-fx-desktop-ranch-idle.png",
      },
    ],
    webgl: {
      canvasPresent: true,
      webglAvailable: true,
      renderer: "test",
      viewport: { width: 1280, height: 800 },
      devicePixelRatio: 1,
    },
    ranchIdleFrameTimes: frameTimes,
    evolutionFrameTimes: frameTimes,
    arenaIdleFrameTimes: frameTimes,
    console: { total: 0, errors: 0, appWarnings: 0 },
    failedRequests: { count: 0, items: [] },
  }
}

describe("creature-fx fixture", () => {
  test("regenerates byte-stable through the real save writer and loader", () => {
    const again = generateCreatureFxFixtureRaw()
    expect(again).toBe(rawFixture)
    const parsed = parseCreatureFxFixture(rawFixture)
    expect(parsed.version).toBe(CREATURE_FX_FIXTURE_SAVE_VERSION)
    expect(parsed.savedAt).toBe(CREATURE_FX_FIXTURE_SAVED_AT)
    expect(parsed.state.day).toBe(CREATURE_FX_FIXTURE_DAY)
    expect(parsed.state.phase).toBe("day")
  })

  test("exposes a validated gilded baby one day from its growth evolution", () => {
    const data = parseCreatureFxFixture(rawFixture)
    const creature = data.state.creature
    expect(creature).not.toBeNull()
    if (!creature) return
    expect(creature.speciesId).toBe(CREATURE_FX_SPECIES_ID)
    expect(creature.name).toBe(CREATURE_FX_CREATURE_NAME)
    expect(creature.stage).toBe("baby")
    expect(creature.ageDays).toBe(CREATURE_FX_CREATURE_AGE_DAYS)
    expect(creature.branch).toBeNull()
    const dna = creatureFxActiveDna(data)
    expect(dna.rarity).toContain(CREATURE_FX_RARITY)

    const next = advanceDay(data.state)
    expect(next.day).toBe(CREATURE_FX_FIXTURE_DAY + 1)
    expect(next.phase).toBe("day")
    expect(next.creature?.stage).toBe(CREATURE_FX_NEXT_STAGE)
    expect(next.creature?.branch).not.toBeNull()
    const nextData = { ...data, state: next }
    expect(creatureFxActiveDna(nextData).rarity).toContain(CREATURE_FX_RARITY)

    const summary = creatureFxFixtureSummary(rawFixture)
    expect(summary).toEqual({
      speciesId: CREATURE_FX_SPECIES_ID,
      archetypeId: CREATURE_FX_ARCHETYPE_ID,
      seed: CREATURE_FX_CREATURE_SEED,
      visualSeed: summary.visualSeed,
      rarity: [CREATURE_FX_RARITY],
      stage: "baby",
      nextStage: CREATURE_FX_NEXT_STAGE,
      ageDays: CREATURE_FX_CREATURE_AGE_DAYS,
      day: CREATURE_FX_FIXTURE_DAY,
    })
  })

  test("is synthetic and PII-free", () => {
    expect(rawFixture).not.toMatch(
      /https?:|localhost|127\.0\.0\.1|@[^"\s]+\.[a-z]/i,
    )
    expect(rawFixture).toContain(CREATURE_FX_CREATURE_NAME)
    expect(buildCreatureFxFixture().state.creature?.name).toBe(
      CREATURE_FX_CREATURE_NAME,
    )
  })

  test("derives a reduced-motion variant through the same loader", () => {
    const original = parseCreatureFxFixture(rawFixture)
    const reducedRaw = creatureFxReducedMotionSeedPayload(rawFixture)
    const reduced = parseCreatureFxFixture(reducedRaw)
    expect(original.state.settings.reducedMotion).toBe(false)
    expect(reduced.state.settings.reducedMotion).toBe(true)
    expect(reduced.state.creature).toEqual(original.state.creature)
    expect(creatureFxActiveDna(reduced).rarity).toContain(CREATURE_FX_RARITY)
  })

  test("derives a deterministic non-gilded variant through the same loader", () => {
    const raw = generateCreatureFxNonGildedFixtureRaw()
    expect(raw).toBe(generateCreatureFxNonGildedFixtureRaw())
    const data = parseCreatureFxFixture(raw, "plain")
    expect(creatureFxActiveDna(data).rarity).not.toContain(CREATURE_FX_RARITY)
    expect(() => parseCreatureFxFixture(raw)).toThrow(/not gilded/)
    const reducedRaw = creatureFxReducedMotionSeedPayload(raw, "plain")
    expect(
      parseCreatureFxFixture(reducedRaw, "plain").state.settings.reducedMotion,
    ).toBe(true)
    const summary = creatureFxNonGildedFixtureSummary(raw)
    expect(summary.seed).toBe(1)
    expect(summary.rarity).not.toContain(CREATURE_FX_RARITY)
  })

  test("seeds the save key into storage state and rejects malformed saves", () => {
    const state = creatureFxSeedStorageState(
      "http://127.0.0.1:4321/",
      rawFixture,
    )
    const origin = state.origins[0]
    expect(origin?.localStorage[0]?.name).toBe("apex.save")
    expect(origin?.localStorage[0]?.value.length).toBeGreaterThan(0)
    expect(() => parseCreatureFxFixture("{}")).toThrow(/creature-fx fixture/)
  })
})

describe("creature-fx evidence constants and pure helpers", () => {
  test("pins schema, viewports, beats, and fixture constants", () => {
    expect(CREATURE_FX_EVIDENCE_SCHEMA).toBe("creature-fx-evidence/v1")
    expect(CREATURE_FX_FRAMES_TO_SAMPLE).toBe(120)
    expect(CREATURE_FX_VIEWPORTS).toEqual([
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
    expect(CREATURE_FX_EVOLUTION_BEATS).toEqual([
      { name: "glow", waitMs: 300 },
      { name: "peak", waitMs: 650 },
      { name: "swap", waitMs: 600 },
      { name: "settled", waitMs: 900 },
    ])
    expect(CREATURE_FX_FIXTURE_SAVED_AT).toBe(1_750_000_000_000)
    expect(CREATURE_FX_FIXTURE_DAY).toBe(54)
    expect(CREATURE_FX_CREATURE_SEED).toBe(5)
    expect(CREATURE_FX_CREATURE_AGE_DAYS).toBe(10)
    expect(CREATURE_FX_SPECIES_ID).toBe("fire_drake")
    expect(CREATURE_FX_ARCHETYPE_ID).toBe("draconic")
    expect(CREATURE_FX_RARITY).toBe("gilded")
    expect(CREATURE_FX_CREATURE_NAME).toBe("Fixture Gilt")
    expect(CREATURE_FX_NEXT_STAGE).toBe("juvenile")
  })

  test("builds deterministic screenshot names and parses the output dir", () => {
    expect(creatureFxScreenshotName("desktop", "ranch-idle")).toBe(
      "creature-fx-desktop-ranch-idle.png",
    )
    expect(creatureFxScreenshotName("phone-reduced", "evolution-swap")).toBe(
      "creature-fx-phone-reduced-evolution-swap.png",
    )
    expect(parseCreatureFxOutDir(["--out", "tmp/out"])).toBeDefined()
    expect(() => parseCreatureFxOutDir(["--out"])).toThrow(/--out/)
  })

  test("summarizes valid frame deltas and drops invalid ones", () => {
    expect(summarizeCreatureFxFrameDeltas([])).toEqual({
      count: 0,
      meanMs: 0,
      p50Ms: 0,
      p95Ms: 0,
      maxMs: 0,
    })
    expect(summarizeCreatureFxFrameDeltas([16, -1, Number.NaN, 32])).toEqual({
      count: 2,
      meanMs: 24,
      p50Ms: 16,
      p95Ms: 32,
      maxMs: 32,
    })
  })

  test("summarizes failed requests only", () => {
    const summary = summarizeFailedRequests([
      { url: "http://x/ok", status: "200" },
      { url: "http://x/a", status: "404" },
      { url: "http://x/b", status: "failed", error: "reset" },
    ])
    expect(summary).toEqual({
      count: 2,
      items: [
        { url: "http://x/a", status: "404" },
        { url: "http://x/b", status: "failed", error: "reset" },
      ],
    })
    expect(summarizeFailedRequests([])).toEqual({ count: 0, items: [] })
  })

  test("builds a copied report and flags probe failures", () => {
    const cell = cleanCell()
    const summary = creatureFxFixtureSummary(rawFixture)
    const report = buildCreatureFxEvidenceReport([cell], summary, {
      capturedAt: "2026-12-22T00:00:00.000Z",
    })
    expect(report.schema).toBe(CREATURE_FX_EVIDENCE_SCHEMA)
    expect(report.framesPerCell).toBe(CREATURE_FX_FRAMES_TO_SAMPLE)
    expect(report.fixture).toEqual(summary)
    expect(report.fixture).not.toBe(summary)
    expect(report.beats).toEqual([...CREATURE_FX_EVOLUTION_BEATS])
    expect(report.cells).not.toBe([cell])
    expect(report.cells[0]).not.toBe(cell)
    expect(report.cells[0]?.beats[0]).not.toBe(cell.beats[0])
    expect(creatureFxProbeFailures(report)).toEqual([])

    const bad: CreatureFxCellReport = {
      ...cleanCell(),
      webgl: {
        ...cleanCell().webgl,
        canvasPresent: false,
        webglAvailable: false,
      },
      console: { total: 2, errors: 1, appWarnings: 0 },
      failedRequests: {
        count: 1,
        items: [{ url: "http://x/a", status: "500" }],
      },
    }
    const failures = creatureFxProbeFailures(
      buildCreatureFxEvidenceReport([bad], summary, {
        capturedAt: "2026-12-22T00:00:00.000Z",
      }),
    )
    expect(failures.length).toBe(3)
    expect(failures.join(" ")).toContain("WebGL")
    expect(failures.join(" ")).toContain("console error")
    expect(failures.join(" ")).toContain("failed request")
  })
})

const shellProbe = {
  bootPlate: false,
  canvas: { width: 1280, height: 800 },
  hudStack: true,
}

describe("creature-fx evidence readiness and arena waits", () => {
  test("waits for data-ranch-ready after the shell is up", async () => {
    const readySequence = [false, true]
    let readyChecks = 0
    const page = {
      evaluate: async (fn: (arg?: unknown) => unknown) => {
        if (fn === pageRanchReady) {
          readyChecks += 1
          return readySequence.shift() ?? true
        }
        return shellProbe
      },
    } as unknown as PageLike
    await waitForRanchBoot(page, "desktop", { timeoutMs: 100, pollMs: 1 })
    expect(readyChecks).toBe(2)
  })

  test("fails labelled boot wait when readiness never arrives", async () => {
    const page = {
      evaluate: async (fn: (arg?: unknown) => unknown) =>
        fn === pageRanchReady ? false : shellProbe,
    } as unknown as PageLike
    await expect(
      waitForRanchBoot(page, "phone", { timeoutMs: 0, pollMs: 0 }),
    ).rejects.toThrow(/did not boot in phone/)
  })

  test("reads the readiness flag from #app and yields rendered frames", async () => {
    const globals = globalThis as unknown as {
      document?: { querySelector: (selector: string) => unknown }
      requestAnimationFrame?: (cb: (time: number) => number) => number
    }
    const previousDocument = globals.document
    const previousRaf = globals.requestAnimationFrame
    let rafCalls = 0
    try {
      const setDocument = (node: unknown): void => {
        globals.document = { querySelector: () => node }
      }
      setDocument({ dataset: { ranchReady: "true" } })
      expect(pageRanchReady()).toBe(true)
      setDocument({ dataset: { ranchReady: "false" } })
      expect(pageRanchReady()).toBe(false)
      setDocument({ dataset: {} })
      expect(pageRanchReady()).toBe(false)
      setDocument(null)
      expect(pageRanchReady()).toBe(false)

      globals.requestAnimationFrame = (cb) => {
        rafCalls += 1
        queueMicrotask(() => cb(0))
        return rafCalls
      }
      const page = {
        evaluate: async (fn: (arg: number) => unknown, arg: number) => fn(arg),
      } as unknown as PageLike
      await waitForRenderedFrames(page, 2)
      expect(rafCalls).toBe(2)
    } finally {
      if (previousDocument === undefined) delete globals.document
      else globals.document = previousDocument
      if (previousRaf === undefined) delete globals.requestAnimationFrame
      else globals.requestAnimationFrame = previousRaf
    }
  })

  test("replays then pauses a reduced-motion arena to clear the verdict stamp", async () => {
    type Stage = "victory" | "replay" | "paused"
    let stage: Stage = "victory"
    const calls: string[] = []
    const globals = globalThis as unknown as {
      document?: { querySelector: (selector: string) => unknown }
      requestAnimationFrame?: (cb: (time: number) => number) => number
    }
    const previousDocument = globals.document
    const previousRaf = globals.requestAnimationFrame
    let rafCalls = 0
    try {
      const stampNode = {
        classList: {
          contains: (cls: string) =>
            stage === "victory" && cls === "battle-stamp-show",
        },
      }
      const pauseNode = {
        get hidden() {
          return stage === "victory"
        },
        disabled: false,
        get textContent() {
          return stage === "paused" ? "Resume" : "Pause"
        },
        getAttribute: (name: string) =>
          name === "aria-pressed" ? String(stage === "paused") : null,
      }
      const replayNode = {
        get disabled() {
          return stage !== "victory"
        },
      }
      const appNode = {
        classList: {
          contains: (cls: string) => cls === "app-in-arena",
        },
      }
      globals.document = {
        querySelector: (selector: string) => {
          if (selector === "#app") return appNode
          if (selector === ".battle-stamp") return stampNode
          if (selector === ".spar-pause") return pauseNode
          if (selector === ".spar-replay") return replayNode
          return null
        },
      }
      globals.requestAnimationFrame = (cb) => {
        rafCalls += 1
        queueMicrotask(() => cb(0))
        return rafCalls
      }
      const page = {
        waitForSelector: async (
          selector: string,
          options?: { state?: string },
        ) => {
          calls.push(`select:${selector}:${options?.state}`)
        },
        locator: (selector: string) => ({
          click: async () => {
            calls.push(`click:${selector}`)
            if (selector === ".spar-replay") stage = "replay"
            else if (selector === ".spar-pause") stage = "paused"
          },
        }),
        waitForFunction: async (fn: (arg: unknown) => unknown) => {
          calls.push("waitFn")
          if (!fn(null)) throw new Error("arena wait predicate was false")
        },
        evaluate: async (fn: (arg: number) => unknown, arg: number) => fn(arg),
      } as unknown as PageLike
      await settleCreatureFxArenaIdle(page)
      expect(stage as Stage).toBe("paused")
      expect(stampNode.classList.contains("battle-stamp-show")).toBe(false)
      expect(rafCalls).toBe(1)
      expect(calls).toEqual([
        "select:.spar-replay:visible",
        "click:.spar-replay",
        "waitFn",
        "select:.spar-pause:visible",
        "click:.spar-pause",
        "waitFn",
      ])
    } finally {
      if (previousDocument === undefined) delete globals.document
      else globals.document = previousDocument
      if (previousRaf === undefined) delete globals.requestAnimationFrame
      else globals.requestAnimationFrame = previousRaf
    }
  })
})
