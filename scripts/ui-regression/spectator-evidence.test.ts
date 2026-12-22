import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { SAVE_VERSION } from "../../packages/sim/src/index"
import { loadMatureFixture, parseMatureFixture } from "./fixture"
import {
  buildSpectatorEvidenceReport,
  cameraSeedPayload,
  isExpectedMusicBedAbort,
  nextSpectatorMode,
  SPECTATOR_EVIDENCE_SCHEMA,
  SPECTATOR_FRAMES_TO_SAMPLE,
  SPECTATOR_MODE_LABELS,
  SPECTATOR_MODES,
  SPECTATOR_VIEWPORTS,
  type SpectatorCellReport,
  spectatorModeAccessibleLabel,
  spectatorModeLabel,
  spectatorScreenshotName,
} from "./spectator-evidence-model"

describe("spectator evidence contract", () => {
  test("schema, frames and viewports are pinned", () => {
    expect(SPECTATOR_EVIDENCE_SCHEMA).toBe("spectator-evidence/v1")
    expect(SPECTATOR_FRAMES_TO_SAMPLE).toBeGreaterThanOrEqual(120)
    expect(SPECTATOR_VIEWPORTS).toEqual([
      { name: "desktop", width: 1280, height: 800, touch: false },
      { name: "phone", width: 393, height: 852, touch: true },
    ])
  })

  test("mode order, labels and accessible names match the three-way cycle", () => {
    expect(SPECTATOR_MODES).toEqual(["spectator", "cinematic", "broadcast"])
    expect(SPECTATOR_MODE_LABELS).toEqual({
      spectator: "Spectator",
      cinematic: "Cinematic",
      broadcast: "Broadcast",
    })
    expect(nextSpectatorMode("spectator")).toBe("cinematic")
    expect(nextSpectatorMode("cinematic")).toBe("broadcast")
    expect(nextSpectatorMode("broadcast")).toBe("spectator")
    expect(spectatorModeLabel("spectator")).toBe("Arena camera: Spectator")
    expect(spectatorModeAccessibleLabel("spectator")).toBe(
      "Arena camera: Spectator. Next: Cinematic.",
    )
    expect(spectatorModeAccessibleLabel("cinematic")).toBe(
      "Arena camera: Cinematic. Next: Broadcast.",
    )
    expect(spectatorModeAccessibleLabel("broadcast")).toBe(
      "Arena camera: Broadcast. Next: Spectator.",
    )
  })

  test("screenshot names are deterministic per viewport and capture", () => {
    expect(spectatorScreenshotName("desktop", "settings")).toBe(
      "spectator-desktop-settings.png",
    )
    expect(spectatorScreenshotName("phone", "idle")).toBe(
      "spectator-phone-idle.png",
    )
    expect(spectatorScreenshotName("desktop", "impact")).toBe(
      "spectator-desktop-impact.png",
    )
    expect(spectatorScreenshotName("phone", "cinematic")).toBe(
      "spectator-phone-cinematic.png",
    )
    expect(spectatorScreenshotName("desktop", "broadcast")).toBe(
      "spectator-desktop-broadcast.png",
    )
    expect(spectatorScreenshotName("desktop", "arena-settings")).toBe(
      "spectator-desktop-arena-settings.png",
    )
    expect(spectatorScreenshotName("phone", "arena-settings")).toBe(
      "spectator-phone-arena-settings.png",
    )
  })

  test("arena rail mid-bout detection is kind-specific", () => {
    const source = readFileSync(
      join(import.meta.dir, "spectator-evidence-arena.ts"),
      "utf8",
    )
    expect(source).toContain("readArenaRail(page, kind)")
    expect(source).toContain(
      'document.querySelector(".cup-overlay.cup-battling")',
    )
    expect(source).toMatch(
      /captureKind === "cup-arena-settings" \? cupBoutLive : sparBoutLive/,
    )
  })

  test("expected music-bed abort noise is scoped to aborted audio media only", () => {
    expect(
      isExpectedMusicBedAbort({
        url: "http://127.0.0.1/audio/music/ranch.ogg",
        status: "failed",
        error: "net::ERR_ABORTED",
      }),
    ).toBe(true)
    expect(
      isExpectedMusicBedAbort({
        url: "http://127.0.0.1/audio/music/ranch.ogg",
        status: "failed",
        error: "net::ERR_CONNECTION_REFUSED",
      }),
    ).toBe(false)
    expect(
      isExpectedMusicBedAbort({
        url: "http://127.0.0.1/audio/music/ranch.ogg",
        status: "404",
      }),
    ).toBe(false)
    expect(
      isExpectedMusicBedAbort({
        url: "http://127.0.0.1/src/main.ts",
        status: "failed",
        error: "net::ERR_ABORTED",
      }),
    ).toBe(false)
  })

  test("mature fixture defaults to Spectator under save v27", () => {
    const data = parseMatureFixture(loadMatureFixture())
    expect(data.version).toBe(SAVE_VERSION)
    expect(data.version).toBe(27)
    expect(data.state.settings.arenaCamera).toBe("spectator")
  })

  test("camera seed payloads load under v27 for all three modes", () => {
    const raw = loadMatureFixture()
    for (const mode of SPECTATOR_MODES) {
      const payload = cameraSeedPayload(raw, mode)
      const data = parseMatureFixture(payload)
      expect(data.version).toBe(27)
      expect(data.state.settings.arenaCamera).toBe(mode)
      expect(data.state.settings.reducedMotion).toBe(false)
      expect(data.state.day).toBe(56)
      expect(data.state.settings.seenHints).toEqual([])
    }
    const missing = JSON.parse(raw) as {
      state: { settings: { arenaCamera?: string } }
    }
    delete missing.state.settings.arenaCamera
    expect(() =>
      cameraSeedPayload(JSON.stringify(missing), "spectator"),
    ).toThrow()
  })

  test("report builder carries schema, approach and cells", () => {
    const cell = {
      viewport: "desktop",
      width: 1280,
      height: 800,
      touch: false,
      settings: {
        mode: "spectator",
        label: "Arena camera: Spectator",
        ariaLabel: "Arena camera: Spectator. Next: Cinematic.",
        rowVisible: true,
        chipVisible: true,
        horizontalOverflow: false,
        storedMode: "spectator",
        screenshot: ".conductor/evidence/settings.png",
      },
      cycle: [],
      persistence: [],
      spectatorArena: {
        idle: {
          mode: "spectator",
          screenshot: ".conductor/evidence/idle.png",
          storedMode: "spectator",
          frameTimes: {
            count: 0,
            meanMs: 0,
            p50Ms: 0,
            p95Ms: 0,
            maxMs: 0,
          },
        },
        impact: {
          mode: "spectator",
          screenshot: ".conductor/evidence/impact.png",
          storedMode: "spectator",
          frameTimes: {
            count: 0,
            meanMs: 0,
            p50Ms: 0,
            p95Ms: 0,
            maxMs: 0,
          },
        },
        returnedLabel: "Arena camera: Spectator",
        returnedStoredMode: "spectator",
      },
      arenaSettings: {
        screenshot: ".conductor/evidence/arena-settings.png",
        capturedMode: "cinematic",
        rail: {
          visible: true,
          pointerEvents: "auto",
          x: 0,
          y: 0,
          width: 44,
          height: 44,
          hitTarget: true,
          overlapsBattlePlates: false,
          midBout: true,
        },
        cycles: [
          {
            mode: "cinematic",
            label: "Arena camera: Cinematic",
            ariaLabel: "Arena camera: Cinematic. Next: Broadcast.",
            storedMode: "cinematic",
            changedRatio: 0.2,
            meanDelta: 1.5,
            maxDelta: 40,
            baselineChangedRatio: 0.001,
            baselineMeanDelta: 0.01,
          },
          {
            mode: "broadcast",
            label: "Arena camera: Broadcast",
            ariaLabel: "Arena camera: Broadcast. Next: Spectator.",
            storedMode: "broadcast",
            changedRatio: 0.2,
            meanDelta: 1.5,
            maxDelta: 40,
            baselineChangedRatio: 0.001,
            baselineMeanDelta: 0.01,
          },
          {
            mode: "spectator",
            label: "Arena camera: Spectator",
            ariaLabel: "Arena camera: Spectator. Next: Cinematic.",
            storedMode: "spectator",
            changedRatio: 0.2,
            meanDelta: 1.5,
            maxDelta: 40,
            baselineChangedRatio: 0.001,
            baselineMeanDelta: 0.01,
          },
        ],
        restoredMode: "spectator",
        restoredLabel: "Arena camera: Spectator",
        restoredAriaLabel: "Arena camera: Spectator. Next: Cinematic.",
        restoredStoredMode: "spectator",
        consoleErrorsDelta: 0,
      },
      modeTransitions: [],
      webgl: {
        canvasPresent: true,
        webglAvailable: true,
        renderer: "test",
        viewport: { width: 1280, height: 800 },
        devicePixelRatio: 1,
      },
      console: { total: 0, errors: 0, appWarnings: 0 },
      failedRequests: { count: 0, items: [] },
    } as SpectatorCellReport
    const report = buildSpectatorEvidenceReport([cell], {
      capturedAt: "2026-12-23T00:00:00.000Z",
    })
    expect(report.schema).toBe("spectator-evidence/v1")
    expect(report.capturedAt).toBe("2026-12-23T00:00:00.000Z")
    expect(report.framesPerCell).toBe(120)
    expect(report.approach).toContain("mature-ranch v27")
    expect(report.approach).toContain("mid-bout arena Settings")
    expect(report.cells).toHaveLength(1)
    expect(
      report.cells[0]?.arenaSettings.cycles.map((step) => step.mode),
    ).toEqual(["cinematic", "broadcast", "spectator"])
    expect(report.cells[0]).toBe(cell)
  })
})
