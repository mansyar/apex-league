/**
 * The arena hand-off and clean return for live bouts (FR-6, FR-7, FR-8, AC-6).
 * This is the only place that knows both the invite surface and the arena;
 * the transport stays ignorant of rendering, and the arena stays ignorant of
 * sockets. A verdict or an unexpected close always runs the same exit path.
 */
import type {
  FightStream,
  LiveFighterCast,
  PlaybackStep,
  StartMessage,
} from "@apex/sim"
import type { Arena } from "../app/arena"
import type { AudioWiring } from "../app/audio"
import {
  createFinishHold,
  defaultTimerPort,
  type TimerPort,
} from "../battle-session"
import { type BattleHudFighter, createBattleHud } from "../battleHud"
import { streamGapMm } from "../battleHudParts"
import { castFighter } from "../battleUI"
import { readCredentials, type TrainerCredentials } from "../cloud/credentials"
import { prefersReducedMotionOs } from "../motion"
import type { FightCasting, Staging } from "../staging"
import { dockArenaRail, restoreArenaRail } from "../ui/arena-rail"
import { focusablesIn, trapTarget } from "../ui/focus"
import { livePvpEnabled } from "./flag"
import { createLivePanel, type LivePanel } from "./panel"
import {
  type LiveVerdict,
  newRoomCode,
  normalizeRoomCode,
  type ServerEvent,
  socketUrl,
} from "./protocol"
import { isRoomEntryError, type LiveStatus, verdictCopy } from "./state"
import { createLiveStepAdapter, type LiveStepAdapter } from "./step-adapter"
import { createLiveTransport, type LiveTransport } from "./transport"
import "./live.css"
import "./live-arena.css"

const INTENT_INTERVAL_MS = 50
const MAX_PENDING_FRAMES = 60
const DEFAULT_NAMES: readonly [string, string] = ["Trainer 1", "Trainer 2"]
export const VERDICT_HOLD_MS = 2200
export const VERDICT_HOLD_REDUCED_MS = 900

function defaultReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    prefersReducedMotionOs()
  )
}

export interface LiveInviteDeps {
  app: HTMLElement
  arena: Arena
  staging: Staging
  storage: Storage
  apiOrigin: string | null
  /** Raw `VITE_ENABLE_LIVE_PVP` value; missing/non-truthy disables Live. */
  livePvpFlag: string | null | undefined
  /** Optional battle audio bridge (FR-4); omitted callers stay silent. */
  audio?: Pick<AudioWiring, "playStepCue">
  /** Optional timer port for the verdict stamp hold. */
  timers?: TimerPort
  /** Optional reduced-motion read shortening the verdict hold. */
  reducedMotion?: () => boolean
}

export interface LiveFrameControllerOptions {
  timers?: TimerPort
  reducedMotion?: () => boolean
}

interface PendingFrame {
  readonly stream: FightStream
  readonly step: number
}

export interface LiveFrameHooks {
  enterArena(casting: FightCasting, fighters?: StartMessage["fighters"]): void
  finishBout?(
    verdict: LiveVerdict,
    selfSeat: 0 | 1 | null,
    names: readonly [string, string],
  ): void
  exitArena(keepIsolated?: boolean): void
  applyFrame(stream: FightStream, step: number): void
  status(next: LiveStatus): void
  error(code: string): void
  reject(code: string): void
  verdict(
    verdict: LiveVerdict,
    selfSeat: 0 | 1 | null,
    names: readonly [string, string],
  ): void
  startIntents(): void
  stopIntents(): void
  closeTransport(): void
}

export interface LiveFrameController {
  begin(claimedId: string): void
  onEvent(event: ServerEvent): void
  leave(): void
  onClosed(): void
}

function fighterCast(fighter: LiveFighterCast): FightCasting["owned"] {
  return {
    ...castFighter({
      speciesId: fighter.speciesId,
      name: fighter.name,
      seed: fighter.seed,
      key: fighter.trainerId,
      stage: fighter.stage,
      branch: fighter.branch,
      context: "the live arena",
    }),
    archetypeId: fighter.archetypeId,
  }
}

/**
 * The dense stream is positional: side 0 is always the host (`owned`) and
 * side 1 the guest (`rival`). Both clients cast from the server's `start`
 * payload so real species, stage, branch, seed, and name match identically.
 */
export function castingFor(
  start: Pick<StartMessage, "fighters">,
): FightCasting {
  return {
    owned: fighterCast(start.fighters[0]),
    rival: fighterCast(start.fighters[1]),
  }
}

/**
 * Pure frame sequencer: buffers snapshots arriving before `start`, enters the
 * arena exactly once on `start`, and tears down cleanly on verdict, leave, or
 * unexpected socket close.
 */
export function createLiveFrameController(
  hooks: LiveFrameHooks,
  options: LiveFrameControllerOptions = {},
): LiveFrameController {
  const hold = createFinishHold(options.timers ?? defaultTimerPort)
  const reducedMotion = options.reducedMotion ?? defaultReducedMotion
  let selfId = ""
  let selfSeat: 0 | 1 | null = null
  let names: readonly [string, string] = DEFAULT_NAMES
  let started = false
  let inArena = false
  let finished = false
  let pendingFrames: PendingFrame[] = []

  function reset(): void {
    hold.cancel()
    started = false
    finished = false
    selfSeat = null
    names = DEFAULT_NAMES
    pendingFrames = []
  }

  function exitIfInArena(keepIsolated: boolean): void {
    if (!inArena) return
    hooks.exitArena(keepIsolated)
    inArena = false
  }

  return {
    begin(claimedId) {
      selfId = claimedId
      reset()
    },

    onEvent(event) {
      if (event.kind === "error") {
        if (!started && isRoomEntryError(event.code)) {
          if (finished) return
          finished = true
          pendingFrames = []
          hooks.closeTransport()
          hooks.reject(event.code)
          return
        }
        hooks.error(event.code)
        return
      }

      if (event.kind === "verdict") {
        if (finished) return
        finished = true
        pendingFrames = []
        hooks.stopIntents()
        hooks.closeTransport()
        if (inArena) {
          const seat = selfSeat
          const boutNames = names
          const holdMs = reducedMotion()
            ? VERDICT_HOLD_REDUCED_MS
            : VERDICT_HOLD_MS
          hooks.finishBout?.(event.verdict, seat, boutNames)
          hold.begin(() => {
            exitIfInArena(true)
            hooks.verdict(event.verdict, seat, boutNames)
            hooks.status("verdict")
          }, holdMs)
          return
        }
        hooks.verdict(event.verdict, selfSeat, names)
        hooks.status("verdict")
        return
      }

      if (event.kind === "start") {
        if (finished || started) return
        let casting: FightCasting
        try {
          casting = castingFor(event)
        } catch {
          finished = true
          pendingFrames = []
          hooks.error("malformed")
          hooks.closeTransport()
          return
        }
        started = true
        selfSeat = event.fighters[1].trainerId === selfId ? 1 : 0
        names = [event.fighters[0].name, event.fighters[1].name]
        hooks.enterArena(casting, event.fighters)
        inArena = true
        hooks.status("fighting")
        hooks.startIntents()
        const buffered = pendingFrames
        pendingFrames = []
        for (const frame of buffered) {
          hooks.applyFrame(frame.stream, frame.step)
        }
        return
      }

      if (finished) return
      if (!started) {
        if (pendingFrames.length >= MAX_PENDING_FRAMES) {
          pendingFrames.shift()
        }
        pendingFrames.push({ stream: event.stream, step: event.step })
        return
      }
      hooks.applyFrame(event.stream, event.step)
    },

    leave() {
      hold.cancel()
      hooks.stopIntents()
      exitIfInArena(false)
      hooks.closeTransport()
      reset()
    },

    onClosed() {
      hold.cancel()
      hooks.stopIntents()
      exitIfInArena(true)
      reset()
    },
  }
}

export function createLiveInvite(
  deps: LiveInviteDeps,
): HTMLButtonElement | null {
  // The Live spike is opt-in: no API origin or no explicit truthy flag means no
  // panel, no transport, no socket, and the ranch stays untouched.
  const origin = deps.apiOrigin?.trim() ?? ""
  if (!livePvpEnabled(origin, deps.livePvpFlag)) return null

  const url = socketUrl(origin)
  const overlay = document.createElement("div")
  overlay.className = "live-arena-overlay is-hidden"
  const battleHud = createBattleHud(overlay)
  battleHud.hide()
  let activeFighters: StartMessage["fighters"] | null = null
  let stepAdapter: LiveStepAdapter | null = null
  let hudShown = false
  let transport: LiveTransport | null = null
  let intentTimer: number | null = null
  let bridgeMounted = false
  let seq = 0

  function onFightKeydown(event: KeyboardEvent): void {
    if (event.key !== "Tab") return
    if (panel.root.dataset.status !== "fighting") return
    const rail = overlay.querySelector<HTMLElement>(":scope > .hud-rail")
    const box = panel.root.querySelector<HTMLElement>(".live-box")
    if (!rail || !box) return
    const items = [...focusablesIn(rail), ...focusablesIn(box)]
    if (items.length === 0) return
    const active = document.activeElement
    const target =
      trapTarget(items, active, event.shiftKey) ??
      items[items.indexOf(active as HTMLElement) + (event.shiftKey ? -1 : 1)] ??
      null
    if (!target) return
    event.preventDefault()
    event.stopPropagation()
    target.focus()
  }

  function mountFocusBridge(): void {
    if (bridgeMounted) return
    bridgeMounted = true
    panel.root.addEventListener("keydown", onFightKeydown, true)
    overlay.addEventListener("keydown", onFightKeydown, true)
  }

  function unmountFocusBridge(): void {
    if (!bridgeMounted) return
    bridgeMounted = false
    panel.root.removeEventListener("keydown", onFightKeydown, true)
    overlay.removeEventListener("keydown", onFightKeydown, true)
  }

  function stopIntents(): void {
    if (intentTimer !== null) {
      window.clearInterval(intentTimer)
      intentTimer = null
    }
  }

  function closeTransport(): void {
    transport?.close()
    transport = null
  }

  function playSteps(steps: readonly PlaybackStep[]): void {
    for (const beat of steps) {
      if (hudShown) battleHud.update(beat)
      deps.staging.applyStep(beat, false)
      deps.audio?.playStepCue(beat, false)
    }
  }

  const controller = createLiveFrameController(
    {
      enterArena(casting, fighters) {
        activeFighters = fighters ?? null
        stepAdapter = activeFighters
          ? createLiveStepAdapter(activeFighters)
          : null
        hudShown = false
        battleHud.setContext("Live spar")
        overlay.classList.remove("is-hidden")
        deps.arena.enterArena(casting)
        dockArenaRail(overlay)
        mountFocusBridge()
      },
      finishBout(verdict, selfSeat, names) {
        if (stepAdapter && hudShown) {
          playSteps(stepAdapter.finish(verdict))
        }
        const copy = verdictCopy(verdict, selfSeat, names)
        battleHud.stamp(copy.title, copy.sub)
      },
      exitArena(keepIsolated = false) {
        unmountFocusBridge()
        battleHud.hide()
        overlay.classList.add("is-hidden")
        restoreArenaRail(overlay, { keepIsolated })
        deps.arena.exitArena()
        stepAdapter?.reset()
        stepAdapter = null
        activeFighters = null
        hudShown = false
      },
      applyFrame(stream, step) {
        deps.staging.applyFrame(stream, step)
        if (!stepAdapter || !activeFighters) return
        const snap = stepAdapter.push(stream, step)
        if (!snap) return
        if (snap.opened && !hudShown) {
          battleHud.show({
            owned: hudFighter(activeFighters[0], snap.maxHp[0]),
            rival: hudFighter(activeFighters[1], snap.maxHp[1]),
          })
          hudShown = true
        }
        if (!hudShown) return
        battleHud.updateRange(streamGapMm(stream, step))
        playSteps(snap.steps)
      },
      status(next) {
        panel.status(next)
      },
      error(code) {
        panel.error(code)
      },
      reject(code) {
        panel.reject(code)
      },
      verdict(verdict, selfSeat, names) {
        panel.verdict(verdict, selfSeat, names)
      },
      startIntents() {
        stopIntents()
        intentTimer = window.setInterval(() => {
          seq += 1
          transport?.intent(seq)
        }, INTENT_INTERVAL_MS)
      },
      stopIntents,
      closeTransport,
    },
    { timers: deps.timers, reducedMotion: deps.reducedMotion },
  )

  function leave(): void {
    controller.leave()
    panel.status("idle")
    panel.close()
    panel.reset()
  }

  function start(action: "create" | "join", roomCode: string): void {
    const credentials: TrainerCredentials | null = readCredentials(deps.storage)
    if (!credentials?.passphrase) {
      panel.error("bad_passphrase")
      return
    }
    controller.leave()
    seq = 0
    controller.begin(credentials.id)
    panel.room(roomCode)
    panel.status("connecting")
    transport = createLiveTransport({
      url,
      handlers: {
        status(next) {
          panel.status(next)
          if (next === "closed") {
            controller.onClosed()
            transport = null
          }
        },
        event: controller.onEvent,
      },
    })
    transport.connect(action, roomCode, credentials)
  }

  const panel: LivePanel = createLivePanel({
    create() {
      start("create", newRoomCode(Math.random))
    },
    join(raw) {
      const next = normalizeRoomCode(raw)
      if (!next) {
        panel.error("bad_code")
        return
      }
      start("join", next)
    },
    ready() {
      transport?.ready()
    },
    leave,
  })
  deps.app.append(overlay, panel.root)
  panel.chip.addEventListener("click", () => panel.open())

  return panel.chip
}

function hudFighter(fighter: LiveFighterCast, maxHp: number): BattleHudFighter {
  return {
    name: fighter.name,
    key: fighter.trainerId,
    element: fighter.element,
    maxHp,
  }
}
