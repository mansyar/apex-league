import type {
  ArenaConsoleSummary,
  FailedRequestSummary,
} from "./arena-evidence"
import type { FrameTimeSummary, WebglPresence } from "./atmosphere-evidence"
import { parseMatureFixture } from "./fixture"

export const SPECTATOR_EVIDENCE_SCHEMA = "spectator-evidence/v1"

/** Frames sampled per Spectator idle/impact timing window. */
export const SPECTATOR_FRAMES_TO_SAMPLE = 120

export type SpectatorMode = "spectator" | "cinematic" | "broadcast"

export const SPECTATOR_MODES: readonly SpectatorMode[] = [
  "spectator",
  "cinematic",
  "broadcast",
]

export const SPECTATOR_MODE_LABELS: Record<SpectatorMode, string> = {
  spectator: "Spectator",
  cinematic: "Cinematic",
  broadcast: "Broadcast",
}

export function nextSpectatorMode(mode: SpectatorMode): SpectatorMode {
  const index = SPECTATOR_MODES.indexOf(mode)
  return SPECTATOR_MODES[(index + 1) % SPECTATOR_MODES.length] ?? "spectator"
}

export function spectatorModeLabel(mode: SpectatorMode): string {
  return `Arena camera: ${SPECTATOR_MODE_LABELS[mode]}`
}

export function spectatorModeAccessibleLabel(mode: SpectatorMode): string {
  const next = SPECTATOR_MODE_LABELS[nextSpectatorMode(mode)]
  return `${spectatorModeLabel(mode)}. Next: ${next}.`
}

export type SpectatorScreenshotKind =
  | "settings"
  | "arena-settings"
  | "cup-arena-settings"
  | "idle"
  | "impact"
  | "cinematic"
  | "broadcast"

/** Deterministic screenshot file name for a viewport/capture pair. */
export function spectatorScreenshotName(
  viewport: string,
  kind: SpectatorScreenshotKind,
): string {
  return `spectator-${viewport}-${kind}.png`
}

export interface SpectatorViewportSpec {
  readonly name: string
  readonly width: number
  readonly height: number
  readonly touch: boolean
}

/** Fixed evidence cells: desktop and phone (portrait). */
export const SPECTATOR_VIEWPORTS: readonly SpectatorViewportSpec[] = [
  { name: "desktop", width: 1280, height: 800, touch: false },
  { name: "phone", width: 393, height: 852, touch: true },
]

/** Seed the mature v27 fixture with one explicit camera mode. */
export function cameraSeedPayload(raw: string, mode: SpectatorMode): string {
  const data = parseMatureFixture(raw)
  const next = {
    ...data,
    state: {
      ...data.state,
      settings: { ...data.state.settings, arenaCamera: mode },
    },
  }
  const nextRaw = JSON.stringify(next)
  parseMatureFixture(nextRaw)
  return nextRaw
}

export interface SpectatorSettingsObservation {
  readonly mode: SpectatorMode
  readonly label: string
  readonly ariaLabel: string
  readonly rowVisible: boolean
  readonly chipVisible: boolean
  readonly horizontalOverflow: boolean
  readonly storedMode: string
  readonly screenshot: string
}

export interface SpectatorCycleObservation {
  readonly mode: SpectatorMode
  readonly label: string
  readonly ariaLabel: string
  readonly storedMode: string
}

export interface SpectatorPersistenceObservation {
  readonly mode: SpectatorMode
  readonly label: string
  readonly ariaLabel: string
  readonly storedMode: string
}

export interface SpectatorArenaShot {
  readonly mode: SpectatorMode
  readonly screenshot: string
  readonly storedMode: string
  readonly frameTimes: FrameTimeSummary
}

export interface SpectatorModeTransition {
  readonly mode: SpectatorMode
  readonly enteredStoredMode: string
  readonly screenshot: string
  readonly returnedLabel: string
  readonly returnedStoredMode: string
}

export interface SpectatorArenaRailObservation {
  readonly visible: boolean
  readonly pointerEvents: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly hitTarget: boolean
  readonly overlapsBattlePlates: boolean
  readonly midBout: boolean
}

export interface SpectatorArenaSettingsCycle {
  readonly mode: SpectatorMode
  readonly label: string
  readonly ariaLabel: string
  readonly storedMode: string
  readonly changedRatio: number
  readonly meanDelta: number
  readonly maxDelta: number
  readonly baselineChangedRatio: number
  readonly baselineMeanDelta: number
}

export interface SpectatorArenaSettingsObservation {
  readonly screenshot: string
  readonly capturedMode: SpectatorMode
  readonly rail: SpectatorArenaRailObservation
  readonly cycles: readonly SpectatorArenaSettingsCycle[]
  readonly restoredMode: SpectatorMode
  readonly restoredLabel: string
  readonly restoredAriaLabel: string
  readonly restoredStoredMode: string
  readonly consoleErrorsDelta: number
}

export interface SpectatorCellReport {
  readonly viewport: string
  readonly width: number
  readonly height: number
  readonly touch: boolean
  readonly settings: SpectatorSettingsObservation
  readonly cycle: readonly SpectatorCycleObservation[]
  readonly persistence: readonly SpectatorPersistenceObservation[]
  readonly spectatorArena: {
    readonly idle: SpectatorArenaShot
    readonly impact: SpectatorArenaShot
    readonly returnedLabel: string
    readonly returnedStoredMode: string
  }
  readonly arenaSettings: SpectatorArenaSettingsObservation
  readonly cupArenaSettings?: SpectatorArenaSettingsObservation
  readonly modeTransitions: readonly SpectatorModeTransition[]
  readonly webgl: WebglPresence
  readonly console: ArenaConsoleSummary
  readonly failedRequests: FailedRequestSummary
}

export interface SpectatorEvidenceReport {
  readonly schema: string
  readonly capturedAt: string
  readonly approach: string
  readonly framesPerCell: number
  readonly cells: readonly SpectatorCellReport[]
}

export interface SpectatorReportOptions {
  readonly capturedAt: string
  readonly framesPerCell?: number
}

/**
 * Music beds fetch with `preload="auto"`; reloading or crossfading the scene
 * legitimately cancels an in-flight media range request with ERR_ABORTED.
 * Those are transport noise, not a failed app asset (other failures still fail
 * the probe).
 */
export function isExpectedMusicBedAbort(request: {
  readonly url: string
  readonly status: string
  readonly error?: string
}): boolean {
  if (request.status !== "failed" || request.error !== "net::ERR_ABORTED") {
    return false
  }
  try {
    return new URL(request.url).pathname.startsWith("/audio/music/")
  } catch {
    return false
  }
}

export function buildSpectatorEvidenceReport(
  cells: readonly SpectatorCellReport[],
  options: SpectatorReportOptions,
): SpectatorEvidenceReport {
  return {
    schema: SPECTATOR_EVIDENCE_SCHEMA,
    capturedAt: options.capturedAt,
    approach:
      "seeded mature-ranch v27 fixture over the in-process build server; " +
      "Settings camera control capture, three-mode cycle and reload " +
      "persistence, seeded Spar bouts in Spectator/Cinematic/Broadcast with " +
      "desktop/phone screenshots, mid-bout arena Settings cycling (Spar and " +
      "Cup) with live pixel-change proof, rAF frame sampler, WebGL probe, " +
      "console and failed-request summaries",
    framesPerCell: options.framesPerCell ?? SPECTATOR_FRAMES_TO_SAMPLE,
    cells: [...cells],
  }
}
