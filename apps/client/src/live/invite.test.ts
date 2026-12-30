/**
 * The live cast must follow the server's `start.fighters` payload (FR-6):
 * side 0 is always the host (`owned`) and side 1 the guest (`rival`), on both
 * clients, using real species, archetype, stage, branch, seed, and name — never
 * hardcoded dummy species. Snapshots arriving before `start` are buffered until
 * `start` arrives so nothing ever casts a fallback fighter.
 *
 * Gating (FR-5, NFR-4, AC-6): the Live chip exists only when both a non-empty
 * `VITE_API_ORIGIN` and an explicit truthy `VITE_ENABLE_LIVE_PVP` are present;
 * disabled builds construct no panel, transport, or socket.
 */
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  spyOn,
  test,
} from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  type FightStream,
  getMove,
  LIVE_PROTOCOL_VERSION,
  type PlaybackStep,
  STREAM_FIELD,
  STREAM_FIELDS,
  STREAM_MOVE_IDS,
  STREAM_PHASE,
  type StartMessage,
} from "@apex/sim"
import type { TimerPort } from "../battle-session"
import type { FightCasting } from "../staging"
import { announcer } from "../ui/announcer"
import {
  castingFor,
  createLiveFrameController,
  createLiveInvite,
  type LiveFrameHooks,
  type LiveInviteDeps,
  VERDICT_HOLD_MS,
  VERDICT_HOLD_REDUCED_MS,
} from "./invite"
import type { LiveVerdict } from "./protocol"
import { errorCopy, type LiveStatus, statusCopy } from "./state"

const START_EVENT: StartMessage = {
  v: LIVE_PROTOCOL_VERSION,
  kind: "start",
  code: "APEX19",
  seed: 9001,
  fighters: [
    {
      trainerId: "host-trainer",
      name: "Bolt",
      speciesId: "electric_hound",
      archetypeId: "storm_hound",
      element: "electric",
      stage: "champion",
      branch: "storm_courser",
      seed: 1234,
      affinity: "wind",
    },
    {
      trainerId: "guest-trainer",
      name: "Gale",
      speciesId: "wind_falcon",
      archetypeId: "falcon",
      element: "wind",
      stage: "juvenile",
      branch: null,
      seed: 5678,
      affinity: null,
    },
  ],
}

function makeStream(step: number): FightStream {
  return {
    steps: 1,
    stepMs: 20,
    bounds: { minX: -4000, maxX: 4000, minZ: -3000, maxZ: 3000 },
    keys: ["host-trainer", "guest-trainer"],
    data: new Int16Array([step, 0]),
  }
}

describe("castingFor", () => {
  test("maps owned to start.fighters[0] and rival to start.fighters[1] with real metadata", () => {
    const cast = castingFor(START_EVENT)
    expect(cast.owned).toEqual({
      archetypeId: "storm_hound",
      seed: 1234,
      name: "Bolt",
      key: "host-trainer",
      stage: "champion",
      element: "electric",
      branch: "storm_courser",
    })
    expect(cast.rival).toEqual({
      archetypeId: "falcon",
      seed: 5678,
      name: "Gale",
      key: "guest-trainer",
      stage: "juvenile",
      element: "wind",
      branch: null,
    })
  })

  test("preserves archetypeId from start.fighters and never falls back to dummy species", () => {
    const custom: StartMessage = {
      ...START_EVENT,
      fighters: [
        { ...START_EVENT.fighters[0], archetypeId: "storm_hound_alt" },
        START_EVENT.fighters[1],
      ],
    }
    const cast = castingFor(custom)
    expect(cast.owned.archetypeId).toBe("storm_hound_alt")
    expect(cast.owned.archetypeId).not.toBe("draconic")
    expect(cast.rival.archetypeId).not.toBe("axolotl")
  })
})

function fakeTimers(): TimerPort & {
  advanceAll(): void
  readonly pending: number
  readonly lastMs: number | null
} {
  const jobs: Array<{ fn: () => void; ms: number } | undefined> = []
  let next = 0
  let lastMs: number | null = null
  return {
    set(fn, ms) {
      const token = next++
      lastMs = ms
      jobs[token] = { fn, ms }
      return token
    },
    clear(handle) {
      delete jobs[handle as number]
    },
    advanceAll() {
      const fns: Array<() => void> = []
      for (let i = 0; i < jobs.length; i++) {
        const job = jobs[i]
        if (job) fns.push(job.fn)
        delete jobs[i]
      }
      for (const fn of fns) fn()
    },
    get pending() {
      return jobs.filter(Boolean).length
    },
    get lastMs() {
      return lastMs
    },
  }
}

function recordHooks(): {
  hooks: LiveFrameHooks
  readonly entered: FightCasting[]
  readonly applied: number[]
  readonly statuses: LiveStatus[]
  readonly errors: string[]
  readonly rejections: string[]
  readonly verdicts: Array<{
    verdict: LiveVerdict
    seat: 0 | 1 | null
    names: readonly [string, string]
  }>
  readonly exitKeepIsolated: Array<boolean | undefined>
  readonly finishedCount: number
  readonly exited: number
  readonly intentsStarted: number
  readonly intentsStopped: number
  readonly closed: number
} {
  const state = {
    entered: [] as FightCasting[],
    applied: [] as number[],
    statuses: [] as LiveStatus[],
    errors: [] as string[],
    rejections: [] as string[],
    verdicts: [] as Array<{
      verdict: LiveVerdict
      seat: 0 | 1 | null
      names: readonly [string, string]
    }>,
    exitKeepIsolated: [] as Array<boolean | undefined>,
    finishedCount: 0,
    exited: 0,
    intentsStarted: 0,
    intentsStopped: 0,
    closed: 0,
  }
  const hooks: LiveFrameHooks = {
    enterArena(casting) {
      state.entered.push(casting)
    },
    finishBout() {
      state.finishedCount += 1
    },
    exitArena(keepIsolated) {
      state.exited += 1
      state.exitKeepIsolated.push(keepIsolated)
    },
    applyFrame(_stream, step) {
      state.applied.push(step)
    },
    status(next) {
      state.statuses.push(next)
    },
    error(code) {
      state.errors.push(code)
    },
    reject(code) {
      state.rejections.push(code)
    },
    verdict(verdict, seat, names) {
      state.verdicts.push({ verdict, seat, names })
    },
    startIntents() {
      state.intentsStarted += 1
    },
    stopIntents() {
      state.intentsStopped += 1
    },
    closeTransport() {
      state.closed += 1
    },
  }
  return {
    hooks,
    entered: state.entered,
    applied: state.applied,
    statuses: state.statuses,
    errors: state.errors,
    rejections: state.rejections,
    verdicts: state.verdicts,
    exitKeepIsolated: state.exitKeepIsolated,
    get finishedCount() {
      return state.finishedCount
    },
    get exited() {
      return state.exited
    },
    get intentsStarted() {
      return state.intentsStarted
    },
    get intentsStopped() {
      return state.intentsStopped
    },
    get closed() {
      return state.closed
    },
  }
}

describe("createLiveFrameController", () => {
  test("buffers snapshots before start, enters once on start, and holds verdict before exit", () => {
    const rec = recordHooks()
    const timers = fakeTimers()
    const ctrl = createLiveFrameController(rec.hooks, {
      timers,
      reducedMotion: () => false,
    })
    ctrl.begin("guest-trainer")

    ctrl.onEvent({ kind: "snapshot", stream: makeStream(0), step: 0 })
    ctrl.onEvent({ kind: "snapshot", stream: makeStream(1), step: 1 })
    expect(rec.entered).toHaveLength(0)
    expect(rec.applied).toHaveLength(0)
    expect(rec.intentsStarted).toBe(0)

    const { v: _v, ...startEvent } = START_EVENT
    ctrl.onEvent(startEvent)
    expect(rec.entered).toHaveLength(1)
    expect(rec.entered[0]).toEqual(castingFor(START_EVENT))
    expect(rec.statuses).toEqual(["fighting"])
    expect(rec.intentsStarted).toBe(1)
    expect(rec.applied).toEqual([0, 1])

    // Duplicate start is ignored; subsequent snapshots apply live.
    ctrl.onEvent(startEvent)
    expect(rec.entered).toHaveLength(1)
    expect(rec.intentsStarted).toBe(1)

    ctrl.onEvent({ kind: "snapshot", stream: makeStream(2), step: 2 })
    expect(rec.applied).toEqual([0, 1, 2])

    ctrl.onEvent({
      kind: "verdict",
      verdict: { code: "APEX19", reason: "ko", winnerSeat: 1 },
    })
    expect(rec.intentsStopped).toBe(1)
    expect(rec.closed).toBe(1)
    expect(rec.finishedCount).toBe(1)
    expect(rec.exited).toBe(0)
    expect(rec.verdicts).toHaveLength(0)
    expect(rec.statuses).toEqual(["fighting"])
    expect(timers.pending).toBe(1)
    expect(timers.lastMs).toBe(VERDICT_HOLD_MS)

    timers.advanceAll()
    expect(timers.pending).toBe(0)
    expect(rec.verdicts).toEqual([
      {
        verdict: { code: "APEX19", reason: "ko", winnerSeat: 1 },
        seat: 1,
        names: ["Bolt", "Gale"],
      },
    ])
    expect(rec.exited).toBe(1)
    expect(rec.exitKeepIsolated).toEqual([true])
    expect(rec.statuses).toEqual(["fighting", "verdict"])
  })

  test("reduced motion shortens verdict hold and leave/onClosed cancel pending hold without double-exit", () => {
    const recLeave = recordHooks()
    const leaveTimers = fakeTimers()
    const leaveCtrl = createLiveFrameController(recLeave.hooks, {
      timers: leaveTimers,
      reducedMotion: () => true,
    })
    const { v: _v, ...startEvent } = START_EVENT
    leaveCtrl.begin("host-trainer")
    leaveCtrl.onEvent(startEvent)
    leaveCtrl.onEvent({
      kind: "verdict",
      verdict: { code: "APEX19", reason: "ko", winnerSeat: 0 },
    })
    expect(leaveTimers.pending).toBe(1)
    expect(leaveTimers.lastMs).toBe(VERDICT_HOLD_REDUCED_MS)
    leaveCtrl.leave()
    expect(leaveTimers.pending).toBe(0)
    expect(recLeave.exited).toBe(1)
    expect(recLeave.exitKeepIsolated).toEqual([false])
    leaveTimers.advanceAll()
    expect(recLeave.exited).toBe(1)
    expect(recLeave.verdicts).toHaveLength(0)

    const recClose = recordHooks()
    const closeTimers = fakeTimers()
    const closeCtrl = createLiveFrameController(recClose.hooks, {
      timers: closeTimers,
      reducedMotion: () => false,
    })
    closeCtrl.begin("host-trainer")
    closeCtrl.onEvent(startEvent)
    closeCtrl.onEvent({
      kind: "verdict",
      verdict: { code: "APEX19", reason: "ko", winnerSeat: 0 },
    })
    expect(closeTimers.pending).toBe(1)
    expect(closeTimers.lastMs).toBe(VERDICT_HOLD_MS)
    closeCtrl.onClosed()
    expect(closeTimers.pending).toBe(0)
    expect(recClose.exited).toBe(1)
    expect(recClose.exitKeepIsolated).toEqual([true])
    closeTimers.advanceAll()
    expect(recClose.exited).toBe(1)
    expect(recClose.verdicts).toHaveLength(0)
  })

  test("caps pending pre-start snapshots by dropping oldest frames", () => {
    const rec = recordHooks()
    const ctrl = createLiveFrameController(rec.hooks)
    ctrl.begin("host-trainer")

    for (let step = 0; step < 70; step++) {
      ctrl.onEvent({ kind: "snapshot", stream: makeStream(step), step })
    }
    const { v: _v, ...startEvent } = START_EVENT
    ctrl.onEvent(startEvent)

    expect(rec.applied).toHaveLength(60)
    expect(rec.applied[0]).toBe(10)
    expect(rec.applied[59]).toBe(69)
  })

  test("verdict before start exits cleanly with neutral names and never enters arena", () => {
    const rec = recordHooks()
    const timers = fakeTimers()
    const ctrl = createLiveFrameController(rec.hooks, { timers })
    ctrl.begin("host-trainer")
    ctrl.onEvent({ kind: "snapshot", stream: makeStream(0), step: 0 })
    ctrl.onEvent({
      kind: "verdict",
      verdict: { code: "APEX19", reason: "forfeit", winnerSeat: 0 },
    })
    expect(timers.pending).toBe(0)
    expect(rec.entered).toHaveLength(0)
    expect(rec.applied).toHaveLength(0)
    expect(rec.exited).toBe(0)
    expect(rec.verdicts).toEqual([
      {
        verdict: { code: "APEX19", reason: "forfeit", winnerSeat: 0 },
        seat: null,
        names: ["Trainer 1", "Trainer 2"],
      },
    ])
    expect(rec.closed).toBe(1)
  })

  test("pre-start entry error clears buffered frames, closes transport, and rejects once", () => {
    const entryCodes = [
      "bad_code",
      "bad_passphrase",
      "no_save",
      "invalid_save",
      "room_not_found",
      "room_full",
      "duplicate_code",
      "duplicate_join",
      "malformed",
      "transport",
    ]
    const { v: _v, ...startEvent } = START_EVENT
    for (const code of entryCodes) {
      const rec = recordHooks()
      const ctrl = createLiveFrameController(rec.hooks)
      ctrl.begin("host-trainer")
      ctrl.onEvent({ kind: "snapshot", stream: makeStream(0), step: 0 })
      ctrl.onEvent({ kind: "error", code, detail: "raw detail" })

      expect(rec.rejections).toEqual([code])
      expect(rec.errors).toEqual([])
      expect(rec.closed).toBe(1)
      expect(rec.entered).toHaveLength(0)

      // Stray frames arriving after rejection never enter the arena.
      ctrl.onEvent({ kind: "snapshot", stream: makeStream(1), step: 1 })
      ctrl.onEvent(startEvent)
      expect(rec.entered).toHaveLength(0)
      expect(rec.applied).toEqual([])

      // Leaving and starting a fresh room clears everything for retry.
      ctrl.leave()
      ctrl.begin("host-trainer")
      ctrl.onEvent(startEvent)
      expect(rec.applied).toEqual([])
      expect(rec.entered).toHaveLength(1)
    }
  })

  test("non-entry errors before start and any error after start keep room and transport intact", () => {
    const rec = recordHooks()
    const ctrl = createLiveFrameController(rec.hooks)
    ctrl.begin("host-trainer")
    ctrl.onEvent({ kind: "snapshot", stream: makeStream(0), step: 0 })
    ctrl.onEvent({ kind: "error", code: "not_ready", detail: "wait" })
    ctrl.onEvent({ kind: "error", code: "weird_code", detail: "unknown" })

    expect(rec.errors).toEqual(["not_ready", "weird_code"])
    expect(rec.rejections).toEqual([])
    expect(rec.closed).toBe(0)

    const { v: _v, ...startEvent } = START_EVENT
    ctrl.onEvent(startEvent)
    expect(rec.entered).toHaveLength(1)
    expect(rec.applied).toEqual([0])

    ctrl.onEvent({ kind: "error", code: "stale_intent", detail: "late" })
    ctrl.onEvent({ kind: "error", code: "room_full", detail: "ignored" })
    expect(rec.errors).toEqual([
      "not_ready",
      "weird_code",
      "stale_intent",
      "room_full",
    ])
    expect(rec.rejections).toEqual([])
    expect(rec.closed).toBe(0)
    expect(rec.exited).toBe(0)
  })

  test("duplicate pre-start entry error does not trigger a second rejection or error", () => {
    const rec = recordHooks()
    const ctrl = createLiveFrameController(rec.hooks)
    ctrl.begin("host-trainer")
    ctrl.onEvent({ kind: "error", code: "no_save", detail: "first" })
    ctrl.onEvent({ kind: "error", code: "no_save", detail: "second" })

    expect(rec.rejections).toEqual(["no_save"])
    expect(rec.errors).toEqual([])
    expect(rec.closed).toBe(1)
  })

  test("unknown speciesId in start frame fails cleanly without entering arena", () => {
    const rec = recordHooks()
    const ctrl = createLiveFrameController(rec.hooks)
    ctrl.begin("host-trainer")
    ctrl.onEvent({ kind: "snapshot", stream: makeStream(0), step: 0 })

    const { v: _v, ...startEvent } = START_EVENT
    const badStart = {
      ...startEvent,
      fighters: [
        { ...startEvent.fighters[0], speciesId: "no_such_species" },
        startEvent.fighters[1],
      ] as StartMessage["fighters"],
    }

    expect(() => ctrl.onEvent(badStart)).not.toThrow()
    expect(rec.entered).toHaveLength(0)
    expect(rec.intentsStarted).toBe(0)
    expect(rec.statuses).toEqual([])
    expect(rec.errors).toEqual(["malformed"])
    expect(rec.closed).toBe(1)

    // Subsequent snapshots and duplicate starts are ignored after failure.
    ctrl.onEvent({ kind: "snapshot", stream: makeStream(1), step: 1 })
    ctrl.onEvent(startEvent)
    expect(rec.entered).toHaveLength(0)
    expect(rec.applied).toHaveLength(0)
  })
})

type Listener = (event: Record<string, unknown>) => void

class FakeElement {
  tagName: string
  children: FakeElement[] = []
  parent: FakeElement | null = null
  className = ""
  textContent: string | null = null
  value = ""
  disabled = false
  hidden = false
  focused = false
  title = ""
  type = ""
  innerHTML = ""
  isConnected = true
  style: {
    display: string
    width: string
    transition: string
    setProperty: (name: string, value: string) => void
  } = {
    display: "",
    width: "",
    transition: "",
    setProperty: () => {},
  }
  dataset: Record<string, string> = {}
  attributes: Record<string, string> = {}
  listeners: Record<string, Array<{ fn: Listener; capture: boolean }>> = {}
  classList: {
    add: (...tokens: string[]) => void
    remove: (...tokens: string[]) => void
    toggle: (token: string, force?: boolean) => boolean
    contains: (token: string) => boolean
  }

  get offsetWidth(): number {
    return 0
  }

  get inert(): boolean {
    return this.hasAttribute("inert")
  }

  set inert(value: boolean) {
    if (value) this.setAttribute("inert", "")
    else this.removeAttribute("inert")
  }

  constructor(tag = "div") {
    this.tagName = tag.toUpperCase()
    const names = (): string[] =>
      this.className.split(" ").filter((part) => part.length > 0)
    this.classList = {
      add: (...tokens: string[]): void => {
        const seen = new Set(names())
        for (const token of tokens) seen.add(token)
        this.className = [...seen].join(" ")
      },
      remove: (...tokens: string[]): void => {
        const gone = new Set(tokens)
        this.className = names()
          .filter((name) => !gone.has(name))
          .join(" ")
      },
      toggle: (token: string, force?: boolean): boolean => {
        const next = force ?? !names().includes(token)
        if (next) this.classList.add(token)
        else this.classList.remove(token)
        return next
      },
      contains: (token: string): boolean => names().includes(token),
    }
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes
  }

  removeAttribute(name: string): void {
    delete this.attributes[name]
  }

  fire(
    kind: string,
    event: Record<string, unknown> = {},
  ): {
    defaultPrevented: boolean
    stopped: boolean
  } {
    const state = { defaultPrevented: false, stopped: false }
    const evt = {
      target: this,
      ...event,
      preventDefault: () => {
        state.defaultPrevented = true
      },
      stopPropagation: () => {
        state.stopped = true
      },
    }
    const entries = this.listeners[kind] ?? []
    for (const entry of entries) {
      if (!entry.capture) continue
      entry.fn(evt)
      if (state.stopped) return state
    }
    for (const entry of entries) {
      if (entry.capture) continue
      entry.fn(evt)
      if (state.stopped) return state
    }
    return state
  }

  addEventListener(kind: string, listener: Listener, capture = false): void {
    const known = this.listeners[kind] ?? []
    known.push({ fn: listener, capture: Boolean(capture) })
    this.listeners[kind] = known
  }

  removeEventListener(kind: string, listener: Listener, capture = false): void {
    const want = Boolean(capture)
    this.listeners[kind] = (this.listeners[kind] ?? []).filter(
      (known) => !(known.fn === listener && known.capture === want),
    )
  }

  getClientRects(): readonly object[] {
    if (this.hidden || this.classList.contains("is-hidden")) return []
    if (this.style.display === "none") return []
    return [{}]
  }

  private detachFromParent(node: FakeElement): void {
    if (node.parent) {
      node.parent.children = node.parent.children.filter(
        (child) => child !== node,
      )
    }
  }

  append(...nodes: FakeElement[]): void {
    for (const node of nodes) {
      this.detachFromParent(node)
      node.parent = this
      this.children.push(node)
    }
  }

  appendChild(node: FakeElement): FakeElement {
    this.append(node)
    return node
  }

  prepend(...nodes: FakeElement[]): void {
    for (const node of nodes) {
      this.detachFromParent(node)
      node.parent = this
    }
    this.children.unshift(...nodes)
  }

  after(...nodes: FakeElement[]): void {
    const parent = this.parent
    if (!parent) return
    const idx = parent.children.indexOf(this)
    if (idx < 0) return
    for (const node of nodes) {
      this.detachFromParent(node)
      node.parent = parent
    }
    parent.children.splice(idx + 1, 0, ...nodes)
  }

  replaceChildren(...nodes: FakeElement[]): void {
    for (const child of this.children) child.parent = null
    this.children = []
    this.append(...nodes)
  }

  get parentElement(): FakeElement | null {
    return this.parent
  }

  focus(): void {
    this.focused = true
    ;(
      globalThis.document as unknown as { activeElement: unknown }
    ).activeElement = this
  }

  select(): void {
    // Rejection/close recovery selects the room code input.
  }

  querySelectorAll(selector = ""): FakeElement[] {
    if (!selector) return []
    const found: FakeElement[] = []
    const isFocusable = (node: FakeElement): boolean => {
      if (node.disabled) return false
      const tag = node.tagName
      if (
        tag === "BUTTON" ||
        tag === "INPUT" ||
        tag === "SELECT" ||
        tag === "TEXTAREA"
      ) {
        return true
      }
      if (tag === "A" && node.hasAttribute("href")) return true
      const tab = node.getAttribute("tabindex")
      return tab !== null && tab !== "-1"
    }
    const walk = (node: FakeElement): void => {
      if (
        node.hidden ||
        node.classList.contains("is-hidden") ||
        node.style.display === "none"
      ) {
        return
      }
      if (isFocusable(node)) found.push(node)
      for (const child of node.children) walk(child)
    }
    for (const child of this.children) walk(child)
    return found
  }

  querySelector(selector: string): FakeElement | null {
    if (selector === ":scope > .hud-rail") {
      return (
        this.children.find((child) => child.classList.contains("hud-rail")) ??
        null
      )
    }
    if (selector.startsWith(".")) {
      const cls = selector.slice(1)
      for (const child of this.children) {
        if (child.classList.contains(cls)) return child
        const nested = child.querySelector(selector)
        if (nested) return nested
      }
    }
    return null
  }
}

let activeApp: FakeElement | null = null
let createdElements = 0
let createdSockets = 0
let scheduledTimers = 0
let sockets: CountingSocket[] = []

const realDocument = globalThis.document
const realHTMLElement = globalThis.HTMLElement
const realWebSocket = globalThis.WebSocket
const realWindow = globalThis.window

class CountingSocket {
  static OPEN = 1
  readyState = 1
  closed = 0
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  onclose: (() => void) | null = null
  constructor() {
    createdSockets += 1
    sockets.push(this)
  }
  send(): void {}
  close(): void {
    this.closed += 1
    this.onclose?.()
  }
}

beforeAll(() => {
  globalThis.document = {
    activeElement: null,
    body: new FakeElement("body"),
    createElement: (tag: string) => {
      createdElements += 1
      return new FakeElement(tag)
    },
    querySelector: (selector: string) =>
      activeApp?.querySelector(selector) ?? null,
  } as unknown as Document
  globalThis.HTMLElement = FakeElement as unknown as typeof HTMLElement
  globalThis.WebSocket = CountingSocket as unknown as typeof WebSocket
  globalThis.window = {
    setInterval: () => {
      scheduledTimers += 1
      return 1
    },
    clearInterval: () => {},
  } as unknown as Window & typeof globalThis
})

afterEach(() => {
  activeApp = null
  createdElements = 0
  createdSockets = 0
  scheduledTimers = 0
  sockets = []
})

afterAll(() => {
  globalThis.document = realDocument
  globalThis.HTMLElement = realHTMLElement
  globalThis.WebSocket = realWebSocket
  globalThis.window = realWindow
})

function deps(overrides: Partial<LiveInviteDeps> = {}): {
  deps: LiveInviteDeps
  app: FakeElement
  appended: FakeElement[]
} {
  const app = new FakeElement("app")
  activeApp = app
  const appended: FakeElement[] = []
  const originalAppend = app.append.bind(app)
  app.append = (...nodes: FakeElement[]): void => {
    appended.push(...nodes)
    originalAppend(...nodes)
  }
  const value: LiveInviteDeps = {
    app: app as unknown as HTMLElement,
    arena: {} as LiveInviteDeps["arena"],
    staging: {} as LiveInviteDeps["staging"],
    storage: {} as Storage,
    apiOrigin: "https://api.example",
    livePvpFlag: "1",
    ...overrides,
  }
  return { deps: value, app, appended }
}

/** Disabled builds must be completely inert: null chip, no panel, no socket. */
function expectInert(value: ReturnType<typeof deps>): void {
  const chip = createLiveInvite(value.deps)
  expect(chip).toBeNull()
  expect(createdElements).toBe(0)
  expect(createdSockets).toBe(0)
  expect(scheduledTimers).toBe(0)
  expect(value.appended).toHaveLength(0)
}

describe("createLiveInvite gating matrix", () => {
  test("missing API origin hides Live even with a truthy flag", () => {
    expectInert(deps({ apiOrigin: null, livePvpFlag: "1" }))
    expectInert(deps({ apiOrigin: "", livePvpFlag: "true" }))
    expectInert(deps({ apiOrigin: "   ", livePvpFlag: "yes" }))
  })

  test("missing, falsy, or garbage flag hides Live even with an API origin", () => {
    for (const flag of [
      undefined,
      null,
      "",
      "  ",
      "0",
      "false",
      "no",
      "on",
      "garbage",
    ]) {
      expectInert(deps({ apiOrigin: "https://api.example", livePvpFlag: flag }))
    }
  })

  test("both present with a truthy flag creates the chip and mounts the panel", () => {
    for (const flag of ["1", "true", " TRUE ", "yes", "Yes"]) {
      createdElements = 0
      createdSockets = 0
      scheduledTimers = 0
      const value = deps({
        apiOrigin: "http://localhost:3457",
        livePvpFlag: flag,
      })
      const chip = createLiveInvite(value.deps)
      expect(chip).not.toBeNull()
      expect(createdElements).toBeGreaterThan(0)
      // Arena overlay (hidden outside fighting) and invite modal mount once.
      expect(value.appended).toHaveLength(2)
      expect(value.appended[0]?.className).toContain("live-arena-overlay")
      expect(value.appended[0]?.classList.contains("is-hidden")).toBe(true)
      expect(value.appended[1]?.className).toContain("live-modal")
      // The socket stays lazy until a room action is taken.
      expect(createdSockets).toBe(0)
      expect(scheduledTimers).toBe(0)
    }
  })
})

function nodesIn(root: FakeElement, className: string): FakeElement[] {
  const found: FakeElement[] = []
  const walk = (node: FakeElement): void => {
    if (node.classList.contains(className)) found.push(node)
    for (const child of node.children) walk(child)
  }
  for (const child of root.children) walk(child)
  return found
}

function one(root: FakeElement, className: string): FakeElement {
  const found = nodesIn(root, className)
  const [node] = found
  if (node === undefined || found.length !== 1) {
    throw new Error(`expected one .${className}, found ${found.length}`)
  }
  return node
}

function buttonLabel(node: FakeElement): string | null {
  if (node.classList.contains("kit-button-name")) return node.textContent
  for (const child of node.children) {
    const label = buttonLabel(child)
    if (label !== null) return label
  }
  return null
}

function namedButton(root: FakeElement, label: string): FakeElement {
  const found = nodesIn(root, "kit-button").find(
    (node) => buttonLabel(node) === label,
  )
  if (!found) throw new Error(`button not found: ${label}`)
  return found
}

function click(node: FakeElement): void {
  for (const listener of node.listeners.click ?? []) {
    listener.fn({ stopPropagation: () => {}, target: node })
  }
}

function fakeStorage(creds: {
  id: string
  name: string
  passphrase: string
}): Storage {
  const map = new Map<string, string>([["apex.trainer", JSON.stringify(creds)]])
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
    removeItem: (key: string) => {
      map.delete(key)
    },
  } as Storage
}

describe("createLiveInvite rejection recovery and retry", () => {
  test("no_save after open closes the socket, preserves error status and code, and unlocks the form", () => {
    const value = deps({
      storage: fakeStorage({
        id: "t-1",
        name: "Ada",
        passphrase: "secret",
      }),
    })
    const chip = createLiveInvite(value.deps)
    expect(chip).not.toBeNull()
    const root = value.appended[1]
    if (!root) throw new Error("expected mounted modal")

    const codeInput = one(root, "live-code-input")
    codeInput.value = "ABCD12"
    click(namedButton(root, "Join room"))

    expect(sockets).toHaveLength(1)
    const first = sockets[0]
    if (!first) throw new Error("expected socket")
    first.onopen?.()
    expect(root.dataset.status).toBe("waiting")

    first.onmessage?.({
      data: JSON.stringify({
        v: LIVE_PROTOCOL_VERSION,
        kind: "error",
        code: "no_save",
        detail: "missing save",
      }),
    })

    // Closing the rejected socket must not overwrite status="error" with "closed".
    expect(first.closed).toBe(1)
    expect(root.dataset.status).toBe("error")
    expect(one(root, "live-status").textContent).toBe(statusCopy("error"))
    expect(one(root, "live-result").textContent).toBe(errorCopy("no_save"))
    expect(one(root, "live-result").classList.contains("is-hidden")).toBe(false)
    expect(one(root, "live-room-card").classList.contains("is-hidden")).toBe(
      true,
    )
    expect(one(root, "live-room-code").textContent).toBe("")
    expect(codeInput.value).toBe("ABCD12")
    expect(codeInput.disabled).toBe(false)
    expect(namedButton(root, "Create room").disabled).toBe(false)
    expect(namedButton(root, "Join room").disabled).toBe(false)

    // Retry opens a new socket cleanly; triggering a second start closes the prior socket.
    codeInput.value = "WXYZ34"
    click(namedButton(root, "Join room"))
    expect(sockets).toHaveLength(2)
    const second = sockets[1]
    if (!second) throw new Error("expected second socket")
    click(namedButton(root, "Create room"))
    expect(second.closed).toBe(1)
    expect(sockets).toHaveLength(3)
  })

  test("transport handshake failure unlocks the form and keeps status=error", () => {
    const value = deps({
      storage: fakeStorage({
        id: "t-1",
        name: "Ada",
        passphrase: "secret",
      }),
    })
    createLiveInvite(value.deps)
    const root = value.appended[1]
    if (!root) throw new Error("expected mounted modal")

    const codeInput = one(root, "live-code-input")
    codeInput.value = "TRY123"
    click(namedButton(root, "Join room"))

    const socket = sockets[0]
    if (!socket) throw new Error("expected socket")
    socket.onerror?.()
    socket.onclose?.()

    expect(socket.closed).toBe(1)
    expect(root.dataset.status).toBe("error")
    expect(one(root, "live-result").textContent).toBe(errorCopy("transport"))
    expect(one(root, "live-room-card").classList.contains("is-hidden")).toBe(
      true,
    )
    expect(codeInput.value).toBe("TRY123")
    expect(codeInput.disabled).toBe(false)
    expect(namedButton(root, "Create room").disabled).toBe(false)
    expect(namedButton(root, "Join room").disabled).toBe(false)
  })
  test("duplicate_code unlocks the invite modal for immediate retry with coach copy", () => {
    const value = deps({
      storage: fakeStorage({
        id: "t-1",
        name: "Ada",
        passphrase: "secret",
      }),
    })
    createLiveInvite(value.deps)
    const root = value.appended[1]
    if (!root) throw new Error("expected mounted modal")

    click(namedButton(root, "Create room"))
    const first = sockets[0]
    if (!first) throw new Error("expected socket")
    first.onopen?.()
    first.onmessage?.({
      data: JSON.stringify({
        v: LIVE_PROTOCOL_VERSION,
        kind: "error",
        code: "duplicate_code",
        detail: "collision",
      }),
    })

    expect(first.closed).toBe(1)
    expect(root.dataset.status).toBe("error")
    expect(one(root, "live-result").textContent).toBe(
      errorCopy("duplicate_code"),
    )
    expect(one(root, "live-room-card").classList.contains("is-hidden")).toBe(
      true,
    )
    expect(one(root, "live-code-input").disabled).toBe(false)
    expect(namedButton(root, "Create room").disabled).toBe(false)
    expect(namedButton(root, "Join room").disabled).toBe(false)

    click(namedButton(root, "Create room"))
    expect(sockets).toHaveLength(2)
    expect(root.dataset.status).toBe("connecting")
  })
})

function liveRoot(): {
  value: ReturnType<typeof deps>
  root: FakeElement
  overlay: FakeElement
  rail: FakeElement
  settingsBtn: FakeElement
  timers: ReturnType<typeof fakeTimers>
  socket(): CountingSocket
  chip: FakeElement
} {
  const timers = fakeTimers()
  const rail = new FakeElement("div")
  rail.className = "hud-rail rail"
  const settingsBtn = new FakeElement("button")
  settingsBtn.className = "settings-chip"
  settingsBtn.setAttribute("aria-label", "Settings")
  rail.append(settingsBtn)
  const value = deps({
    storage: fakeStorage({
      id: "host-trainer",
      name: "Ada",
      passphrase: "secret",
    }),
    timers,
    reducedMotion: () => false,
    arena: {
      enterArena: () => {},
      exitArena: () => {},
    } as unknown as LiveInviteDeps["arena"],
    staging: {
      applyFrame: () => {},
      applyStep: () => {},
    } as unknown as LiveInviteDeps["staging"],
  })
  const chip = createLiveInvite(value.deps) as unknown as FakeElement | null
  if (!chip) throw new Error("expected live chip")
  const overlay = value.appended[0]
  const root = value.appended[1]
  if (!overlay || !root) throw new Error("expected mounted overlay and modal")
  value.app.append(rail)
  return {
    value,
    root,
    overlay,
    rail,
    settingsBtn,
    timers,
    chip,
    socket() {
      const socket = sockets[sockets.length - 1]
      if (!socket) throw new Error("expected socket")
      return socket
    },
  }
}

function send(socket: CountingSocket, message: unknown): void {
  socket.onmessage?.({ data: JSON.stringify(message) })
}

describe("createLiveInvite bout focus, announcements and recovery", () => {
  test("fighting keeps a leave control, and verdict announces the result once after hold", () => {
    const { root, rail, chip, timers, socket } = liveRoot()
    click(chip)
    click(namedButton(root, "Create room"))
    const ws = socket()
    ws.onopen?.()
    expect(root.dataset.status).toBe("waiting")

    send(ws, START_EVENT)
    expect(root.dataset.status).toBe("fighting")
    expect(root.classList.contains("is-hidden")).toBe(false)
    expect(namedButton(root, "Back to ranch").focused).toBe(true)

    const saySpy = spyOn(announcer(), "say")
    try {
      send(ws, {
        v: LIVE_PROTOCOL_VERSION,
        kind: "verdict",
        code: START_EVENT.code,
        reason: "ko",
        winnerSeat: 0,
      })
      // Hold keeps fighting bar up while stamp plays unobstructed.
      expect(ws.closed).toBe(1)
      expect(timers.pending).toBe(1)
      expect(timers.lastMs).toBe(VERDICT_HOLD_MS)
      expect(root.dataset.status).toBe("fighting")
      expect(saySpy).toHaveBeenCalledTimes(0)

      timers.advanceAll()
      expect(root.dataset.status).toBe("verdict")
      expect(root.classList.contains("is-hidden")).toBe(false)
      expect(one(root, "live-result").textContent).toBe(
        "Victory — Your creature takes the bout.",
      )
      expect(namedButton(root, "Ready").disabled).toBe(true)
      expect(saySpy).toHaveBeenCalledTimes(1)
      expect(saySpy).toHaveBeenCalledWith(
        "Victory. Your creature takes the bout.",
      )
      expect(namedButton(root, "Back to ranch").focused).toBe(true)
      expect(rail.inert).toBe(true)
      expect(rail.getAttribute("aria-hidden")).toBe("true")
    } finally {
      saySpy.mockRestore()
    }
    click(namedButton(root, "Back to ranch"))
    expect(rail.inert).toBe(false)
    expect(rail.getAttribute("aria-hidden")).toBeNull()
  })

  test("fighting-state Tab/Shift+Tab bridge cycles docked rail Settings and Back to ranch without hijacking Escape", () => {
    const { root, overlay, rail, settingsBtn, chip, socket } = liveRoot()
    click(chip)
    click(namedButton(root, "Create room"))
    const ws = socket()
    ws.onopen?.()
    send(ws, START_EVENT)

    // Mirror live-arena.css display:none rules while data-status="fighting" so
    // focusablesIn(liveBox) sees only the compact Back to ranch control.
    for (const cls of [
      "live-head",
      "live-foot",
      "live-code-row",
      "live-note",
      "live-room",
      "live-optional-note",
      "live-result",
    ]) {
      one(root, cls).style.display = "none"
    }
    namedButton(root, "Ready").style.display = "none"

    const leaveBtn = namedButton(root, "Back to ranch")
    const active = (): unknown => globalThis.document.activeElement
    expect(root.dataset.status).toBe("fighting")
    expect(rail.parentElement).toBe(overlay)
    expect(active()).toBe(leaveBtn)

    // Tab from Back to ranch moves into the docked rail Settings button.
    const tabForward = root.fire("keydown", { key: "Tab", shiftKey: false })
    expect(tabForward.defaultPrevented).toBe(true)
    expect(tabForward.stopped).toBe(true)
    expect(active()).toBe(settingsBtn)

    // Tab from Settings wraps back to Back to ranch.
    const tabFromRail = overlay.fire("keydown", {
      key: "Tab",
      shiftKey: false,
    })
    expect(tabFromRail.defaultPrevented).toBe(true)
    expect(tabFromRail.stopped).toBe(true)
    expect(active()).toBe(leaveBtn)

    // Shift+Tab from Back to ranch moves back to Settings.
    const shiftTab = root.fire("keydown", { key: "Tab", shiftKey: true })
    expect(shiftTab.defaultPrevented).toBe(true)
    expect(shiftTab.stopped).toBe(true)
    expect(active()).toBe(settingsBtn)

    // Shift+Tab from Settings wraps back to Back to ranch.
    const shiftFromRail = overlay.fire("keydown", {
      key: "Tab",
      shiftKey: true,
    })
    expect(shiftFromRail.defaultPrevented).toBe(true)
    expect(shiftFromRail.stopped).toBe(true)
    expect(active()).toBe(leaveBtn)

    // Escape is NOT hijacked and leaves the bout cleanly, unmounting listeners.
    root.fire("keydown", { key: "Escape" })
    expect(root.dataset.status).toBe("idle")
    expect(overlay.classList.contains("is-hidden")).toBe(true)
    expect(rail.inert).toBe(false)
    expect(rail.getAttribute("aria-hidden")).toBeNull()
    expect(chip.focused).toBe(true)
    expect(overlay.listeners.keydown ?? []).toHaveLength(0)
  })

  test("Escape while waiting leaves the room, closes the socket and returns focus", () => {
    const { root, chip, socket } = liveRoot()
    click(chip)
    click(namedButton(root, "Create room"))
    const ws = socket()
    ws.onopen?.()
    expect(root.dataset.status).toBe("waiting")

    root.fire("keydown", { key: "Escape" })
    expect(ws.closed).toBe(1)
    expect(root.classList.contains("is-hidden")).toBe(true)
    expect(root.dataset.status).toBe("idle")
    expect(chip.focused).toBe(true)
  })

  test("unexpected close while waiting unlocks the form and allows a retry", () => {
    const { root, chip, socket } = liveRoot()
    click(chip)
    click(namedButton(root, "Create room"))
    const first = socket()
    first.onopen?.()
    expect(root.dataset.status).toBe("waiting")
    expect(one(root, "live-code-input").disabled).toBe(true)

    first.onclose?.()
    expect(root.dataset.status).toBe("closed")
    expect(one(root, "live-status").textContent).toBe(statusCopy("closed"))
    expect(one(root, "live-code-input").disabled).toBe(false)
    expect(one(root, "live-code-input").value).toBe("")
    expect(namedButton(root, "Create room").disabled).toBe(false)
    expect(namedButton(root, "Join room").disabled).toBe(false)
    expect(one(root, "live-room-card").classList.contains("is-hidden")).toBe(
      true,
    )

    click(namedButton(root, "Create room"))
    expect(sockets).toHaveLength(2)
    expect(root.dataset.status).toBe("connecting")
  })

  test("unexpected close mid-bout reopens the invite with closed copy instead of a stuck room", () => {
    const { root, chip, socket } = liveRoot()
    click(chip)
    click(namedButton(root, "Create room"))
    const ws = socket()
    ws.onopen?.()
    send(ws, START_EVENT)
    expect(root.dataset.status).toBe("fighting")
    expect(root.classList.contains("is-hidden")).toBe(false)

    ws.onclose?.()
    expect(root.dataset.status).toBe("closed")
    expect(root.classList.contains("is-hidden")).toBe(false)
    expect(one(root, "live-status").textContent).toBe(statusCopy("closed"))
    expect(one(root, "live-room-card").classList.contains("is-hidden")).toBe(
      true,
    )
    expect(one(root, "live-code-input").disabled).toBe(false)
  })
})

function rangedMoveIdx(): number {
  const idx = STREAM_MOVE_IDS.findIndex((id) => getMove(id)?.melee === false)
  if (idx < 0) throw new Error("expected at least one ranged move")
  return idx + 1
}

function makeRichStream(opts: {
  x0: number
  x1: number
  hp0: number
  hp1: number
  phase0?: number
  moveIdx0?: number
}): FightStream {
  const data = new Int16Array(2 * STREAM_FIELDS)
  data[STREAM_FIELD.x] = opts.x0
  data[STREAM_FIELD.phase] =
    (opts.phase0 ?? STREAM_PHASE.none) | ((opts.moveIdx0 ?? 0) << 2)
  data[STREAM_FIELD.hp] = opts.hp0
  const b = STREAM_FIELDS
  data[b + STREAM_FIELD.x] = opts.x1
  data[b + STREAM_FIELD.phase] = STREAM_PHASE.none
  data[b + STREAM_FIELD.hp] = opts.hp1
  return {
    steps: 1,
    stepMs: 20,
    bounds: { minX: -4000, maxX: 4000, minZ: -3000, maxZ: 3000 },
    keys: ["host-trainer", "guest-trainer"],
    data,
  }
}

function paritySetup(
  withAudio: boolean,
  reduced = false,
): {
  overlay: FakeElement
  root: FakeElement
  chip: FakeElement
  rail: FakeElement
  app: FakeElement
  timers: ReturnType<typeof fakeTimers>
  appliedFrames: number[]
  appliedSteps: Array<{ step: PlaybackStep; instant: boolean | undefined }>
  audioSteps: Array<{ step: PlaybackStep; instant: boolean }>
  getArenaExits(): number
  socket(): CountingSocket
} {
  const timers = fakeTimers()
  const appliedFrames: number[] = []
  const appliedSteps: Array<{
    step: PlaybackStep
    instant: boolean | undefined
  }> = []
  const audioSteps: Array<{ step: PlaybackStep; instant: boolean }> = []
  let arenaExits = 0
  const rail = new FakeElement("div")
  rail.className = "hud-rail rail"
  const value = deps({
    storage: fakeStorage({
      id: "host-trainer",
      name: "Ada",
      passphrase: "secret",
    }),
    timers,
    reducedMotion: () => reduced,
    arena: {
      enterArena: () => {},
      exitArena: () => {
        arenaExits += 1
      },
    } as unknown as LiveInviteDeps["arena"],
    staging: {
      applyFrame: (_stream: FightStream, step: number) => {
        appliedFrames.push(step)
      },
      applyStep: (step: PlaybackStep, instant?: boolean) => {
        appliedSteps.push({ step, instant })
      },
    } as unknown as LiveInviteDeps["staging"],
    ...(withAudio
      ? {
          audio: {
            playStepCue: (step: PlaybackStep, instant: boolean) => {
              audioSteps.push({ step, instant })
            },
          },
        }
      : {}),
  })
  const chip = createLiveInvite(value.deps) as unknown as FakeElement | null
  if (!chip) throw new Error("expected live chip")
  const overlay = value.appended[0]
  const root = value.appended[1]
  if (!overlay || !root) throw new Error("expected mounted overlay and modal")
  value.app.append(rail)
  return {
    overlay,
    root,
    chip,
    rail,
    app: value.app,
    timers,
    appliedFrames,
    appliedSteps,
    audioSteps,
    getArenaExits: () => arenaExits,
    socket() {
      const socket = sockets[sockets.length - 1]
      if (!socket) throw new Error("expected socket")
      return socket
    },
  }
}

describe("createLiveInvite presentation parity", () => {
  test("replays buffered pre-start frames into BattleHud, staging.applyStep, audio, and rangefinder; stamps and restores rail on verdict", () => {
    const ctx = paritySetup(true)
    const moveIdx = rangedMoveIdx()
    click(ctx.chip)
    click(namedButton(ctx.root, "Create room"))
    const ws = ctx.socket()
    ws.onopen?.()

    // Pre-start snapshots buffered until start arrives.
    send(ws, {
      v: LIVE_PROTOCOL_VERSION,
      kind: "snapshot",
      step: 0,
      stream: makeRichStream({ x0: -2000, x1: 2000, hp0: 100, hp1: 90 }),
    })
    send(ws, {
      v: LIVE_PROTOCOL_VERSION,
      kind: "snapshot",
      step: 1,
      stream: makeRichStream({
        x0: -2000,
        x1: 2000,
        hp0: 100,
        hp1: 90,
        phase0: STREAM_PHASE.startup,
        moveIdx0: moveIdx,
      }),
    })
    expect(ctx.overlay.classList.contains("is-hidden")).toBe(true)
    expect(ctx.rail.parentElement).toBe(ctx.app)

    send(ws, START_EVENT)
    expect(ctx.overlay.classList.contains("is-hidden")).toBe(false)
    expect(one(ctx.overlay, "battle-hud-context").textContent).toBe("Live spar")
    expect(one(ctx.overlay, "battle-hud").style.display).toBe("")
    expect(ctx.rail.parentElement).toBe(ctx.overlay)
    expect(ctx.rail.inert).toBe(false)
    expect(ctx.rail.getAttribute("aria-hidden")).toBeNull()
    expect(ctx.appliedFrames).toEqual([0, 1])
    expect(one(ctx.overlay, "battle-hud-range-label").textContent).toBe(
      "At range",
    )
    expect(ctx.appliedSteps.map((s) => s.step.kind)).toEqual(["projectile"])
    expect(ctx.appliedSteps[0]?.step.moveId).toBe(STREAM_MOVE_IDS[moveIdx - 1])
    expect(ctx.appliedSteps[0]?.instant).toBe(false)
    expect(ctx.audioSteps.map((s) => s.step.kind)).toEqual(["projectile"])
    expect(ctx.audioSteps[0]?.instant).toBe(false)

    // Subsequent close-range snapshot with HP drop updates HUD, rangefinder, FX, and audio.
    send(ws, {
      v: LIVE_PROTOCOL_VERSION,
      kind: "snapshot",
      step: 2,
      stream: makeRichStream({ x0: -300, x1: 300, hp0: 100, hp1: 72 }),
    })
    expect(one(ctx.overlay, "battle-hud-range-label").textContent).toBe(
      "In close",
    )
    const hpNums = nodesIn(ctx.overlay, "battle-hp-num")
    expect(hpNums[0]?.textContent).toBe("100")
    expect(hpNums[1]?.textContent).toBe("72")
    expect(one(ctx.overlay, "battle-hud-line").textContent).toContain("18")
    expect(ctx.appliedSteps.map((s) => s.step.kind)).toEqual([
      "projectile",
      "impact",
    ])
    expect(ctx.audioSteps.map((s) => s.step.kind)).toEqual([
      "projectile",
      "impact",
    ])

    // Verdict emits terminal step, holds stamped HUD visible, then hides overlay
    // and restores rail isolated behind the open verdict modal.
    send(ws, {
      v: LIVE_PROTOCOL_VERSION,
      kind: "verdict",
      code: START_EVENT.code,
      reason: "ko",
      winnerSeat: 0,
    })
    expect(ctx.appliedSteps[ctx.appliedSteps.length - 1]?.step.kind).toBe(
      "down",
    )
    expect(ctx.audioSteps[ctx.audioSteps.length - 1]?.step.kind).toBe("down")
    expect(one(ctx.overlay, "battle-stamp-title").textContent).toBe("Victory")
    expect(one(ctx.overlay, "battle-hud").style.display).toBe("")
    expect(ctx.overlay.classList.contains("is-hidden")).toBe(false)
    expect(ctx.getArenaExits()).toBe(0)
    expect(ctx.timers.pending).toBe(1)
    expect(ctx.timers.lastMs).toBe(VERDICT_HOLD_MS)

    ctx.timers.advanceAll()
    expect(one(ctx.overlay, "battle-hud").style.display).toBe("none")
    expect(ctx.overlay.classList.contains("is-hidden")).toBe(true)
    expect(ctx.rail.parentElement).toBe(ctx.app)
    expect(ctx.rail.inert).toBe(true)
    expect(ctx.rail.getAttribute("aria-hidden")).toBe("true")
    expect(ctx.getArenaExits()).toBe(1)

    click(namedButton(ctx.root, "Back to ranch"))
    expect(ctx.rail.inert).toBe(false)
    expect(ctx.rail.getAttribute("aria-hidden")).toBeNull()
  })

  test("omitting audio stays silent without throwing", () => {
    const ctx = paritySetup(false)
    const moveIdx = rangedMoveIdx()
    click(ctx.chip)
    click(namedButton(ctx.root, "Create room"))
    const ws = ctx.socket()
    ws.onopen?.()
    send(ws, START_EVENT)
    send(ws, {
      v: LIVE_PROTOCOL_VERSION,
      kind: "snapshot",
      step: 0,
      stream: makeRichStream({
        x0: -2000,
        x1: 2000,
        hp0: 100,
        hp1: 100,
        phase0: STREAM_PHASE.startup,
        moveIdx0: moveIdx,
      }),
    })
    expect(ctx.appliedSteps).toHaveLength(1)
    expect(ctx.audioSteps).toHaveLength(0)
  })

  test("leave mid-bout hides overlay, restores rail, and exits arena once", () => {
    const ctx = paritySetup(true)
    click(ctx.chip)
    click(namedButton(ctx.root, "Create room"))
    const ws = ctx.socket()
    ws.onopen?.()
    send(ws, START_EVENT)
    expect(ctx.rail.parentElement).toBe(ctx.overlay)

    click(namedButton(ctx.root, "Back to ranch"))
    expect(ctx.overlay.classList.contains("is-hidden")).toBe(true)
    expect(one(ctx.overlay, "battle-hud").style.display).toBe("none")
    expect(ctx.rail.parentElement).toBe(ctx.app)
    expect(ctx.rail.inert).toBe(false)
    expect(ctx.rail.getAttribute("aria-hidden")).toBeNull()
    expect(ctx.getArenaExits()).toBe(1)
  })

  test("unexpected close mid-bout hides overlay, restores rail, and exits arena once", () => {
    const ctx = paritySetup(true)
    click(ctx.chip)
    click(namedButton(ctx.root, "Create room"))
    const ws = ctx.socket()
    ws.onopen?.()
    send(ws, START_EVENT)
    expect(ctx.rail.parentElement).toBe(ctx.overlay)

    ws.onclose?.()
    expect(ctx.overlay.classList.contains("is-hidden")).toBe(true)
    expect(one(ctx.overlay, "battle-hud").style.display).toBe("none")
    expect(ctx.rail.parentElement).toBe(ctx.app)
    expect(ctx.rail.inert).toBe(true)
    expect(ctx.rail.getAttribute("aria-hidden")).toBe("true")
    expect(ctx.getArenaExits()).toBe(1)

    click(namedButton(ctx.root, "Close"))
    expect(ctx.rail.inert).toBe(false)
    expect(ctx.rail.getAttribute("aria-hidden")).toBeNull()
  })

  test("forfeit before first snapshot stamps safely without initializing BattleHud plates", () => {
    const ctx = paritySetup(true)
    click(ctx.chip)
    click(namedButton(ctx.root, "Create room"))
    const ws = ctx.socket()
    ws.onopen?.()
    send(ws, START_EVENT)

    send(ws, {
      v: LIVE_PROTOCOL_VERSION,
      kind: "verdict",
      code: START_EVENT.code,
      reason: "forfeit",
      winnerSeat: 0,
    })

    expect(nodesIn(ctx.overlay, "battle-plate")).toHaveLength(0)
    expect(ctx.appliedSteps).toHaveLength(0)
    expect(ctx.audioSteps).toHaveLength(0)
    expect(one(ctx.overlay, "battle-stamp-title").textContent).toBe(
      "Opponent forfeited",
    )
    expect(one(ctx.overlay, "battle-stamp-sub").textContent).toContain("Gale")
    expect(ctx.timers.pending).toBe(1)
    ctx.timers.advanceAll()
    expect(ctx.overlay.classList.contains("is-hidden")).toBe(true)
    expect(ctx.rail.parentElement).toBe(ctx.app)
    expect(ctx.rail.inert).toBe(true)
    expect(ctx.rail.getAttribute("aria-hidden")).toBe("true")
    expect(ctx.getArenaExits()).toBe(1)

    click(namedButton(ctx.root, "Back to ranch"))
    expect(ctx.rail.inert).toBe(false)
    expect(ctx.rail.getAttribute("aria-hidden")).toBeNull()
  })

  test("live-arena.css places fighting bar in the bottom lane with >=44px target, >=11px type, and no scrim or hexes", () => {
    const baseCss = readFileSync(join(import.meta.dir, "live.css"), "utf8")
    const arenaCss = readFileSync(
      join(import.meta.dir, "live-arena.css"),
      "utf8",
    )
    expect(baseCss).not.toContain('data-status="fighting"')
    expect(arenaCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(arenaCss).toContain("align-items: flex-end")
    expect(arenaCss).not.toContain("align-items: flex-start")
    expect(arenaCss).toContain("--arena-lane-bottom")
    expect(arenaCss).toContain("background: transparent")
    expect(arenaCss).toContain("backdrop-filter: none")
    expect(arenaCss).toContain("min-height: var(--arena-control-h, 44px)")
    expect(arenaCss).toContain("min-width: var(--arena-control-h, 44px)")
    for (const size of arenaCss.matchAll(/font-size\s*:\s*([\d.]+)px/g)) {
      expect(Number(size[1])).toBeGreaterThanOrEqual(11)
    }
  })
})
