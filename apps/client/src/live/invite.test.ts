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
  test,
} from "bun:test"
import {
  type FightStream,
  LIVE_PROTOCOL_VERSION,
  type StartMessage,
} from "@apex/sim"
import type { FightCasting } from "../staging"
import {
  castingFor,
  createLiveFrameController,
  createLiveInvite,
  type LiveFrameHooks,
  type LiveInviteDeps,
} from "./invite"
import type { LiveVerdict } from "./protocol"
import type { LiveStatus } from "./state"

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
      branch: "storm_courser",
    })
    expect(cast.rival).toEqual({
      archetypeId: "falcon",
      seed: 5678,
      name: "Gale",
      key: "guest-trainer",
      stage: "juvenile",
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

function recordHooks(): {
  hooks: LiveFrameHooks
  readonly entered: FightCasting[]
  readonly applied: number[]
  readonly statuses: LiveStatus[]
  readonly errors: string[]
  readonly verdicts: Array<{
    verdict: LiveVerdict
    seat: 0 | 1 | null
    names: readonly [string, string]
  }>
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
    verdicts: [] as Array<{
      verdict: LiveVerdict
      seat: 0 | 1 | null
      names: readonly [string, string]
    }>,
    exited: 0,
    intentsStarted: 0,
    intentsStopped: 0,
    closed: 0,
  }
  const hooks: LiveFrameHooks = {
    enterArena(casting) {
      state.entered.push(casting)
    },
    exitArena() {
      state.exited += 1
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
    verdicts: state.verdicts,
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
  test("buffers snapshots before start, enters once on start, and flushes in order", () => {
    const rec = recordHooks()
    const ctrl = createLiveFrameController(rec.hooks)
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
    expect(rec.verdicts).toEqual([
      {
        verdict: { code: "APEX19", reason: "ko", winnerSeat: 1 },
        seat: 1,
        names: ["Bolt", "Gale"],
      },
    ])
    expect(rec.exited).toBe(1)
    expect(rec.intentsStopped).toBe(1)
    expect(rec.closed).toBe(1)
    expect(rec.statuses).toEqual(["fighting", "verdict"])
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
    const ctrl = createLiveFrameController(rec.hooks)
    ctrl.begin("host-trainer")
    ctrl.onEvent({ kind: "snapshot", stream: makeStream(0), step: 0 })
    ctrl.onEvent({
      kind: "verdict",
      verdict: { code: "APEX19", reason: "forfeit", winnerSeat: 0 },
    })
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

  test("error forwards code and leave clears buffered frames for the next room", () => {
    const rec = recordHooks()
    const ctrl = createLiveFrameController(rec.hooks)
    ctrl.begin("host-trainer")
    ctrl.onEvent({ kind: "error", code: "no_save", detail: "raw detail" })
    expect(rec.errors).toEqual(["no_save"])

    ctrl.onEvent({ kind: "snapshot", stream: makeStream(99), step: 99 })
    ctrl.leave()
    ctrl.begin("host-trainer")
    const { v: _v, ...startEvent } = START_EVENT
    ctrl.onEvent(startEvent)
    expect(rec.applied).toEqual([])
    expect(rec.entered).toHaveLength(1)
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
  isConnected = false
  style: { display: string } = { display: "" }
  dataset: Record<string, string> = {}
  attributes: Record<string, string> = {}
  listeners: Record<string, Listener[]> = {}
  classList: {
    add: (...tokens: string[]) => void
    remove: (...tokens: string[]) => void
    toggle: (token: string, force?: boolean) => boolean
    contains: (token: string) => boolean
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

  addEventListener(kind: string, listener: Listener): void {
    const known = this.listeners[kind] ?? []
    known.push(listener)
    this.listeners[kind] = known
  }

  append(...nodes: FakeElement[]): void {
    for (const node of nodes) {
      node.parent = this
      this.children.push(node)
    }
  }

  get parentElement(): FakeElement | null {
    return this.parent
  }

  focus(): void {
    this.focused = true
  }

  querySelectorAll(): FakeElement[] {
    return []
  }

  querySelector(): null {
    return null
  }
}

let createdElements = 0
let createdSockets = 0
let scheduledTimers = 0

const realDocument = globalThis.document
const realHTMLElement = globalThis.HTMLElement
const realWebSocket = globalThis.WebSocket
const realWindow = globalThis.window

class CountingSocket {
  static OPEN = 1
  constructor() {
    createdSockets += 1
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
  createdElements = 0
  createdSockets = 0
  scheduledTimers = 0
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
      // The panel root is mounted on the app exactly once.
      expect(value.appended).toHaveLength(1)
      expect(value.appended[0]?.className).toContain("live-modal")
      // The socket stays lazy until a room action is taken.
      expect(createdSockets).toBe(0)
      expect(scheduledTimers).toBe(0)
    }
  })
})
