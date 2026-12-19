/**
 * The live cast must follow the dense stream's positional mapping (FR-6):
 * side 0 is always the host (`owned`) and side 1 the guest (`rival`), on both
 * clients. Only the visual seed may vary by seat. This pins the regression
 * where a joiner rendered the host's frame on its own fighter.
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
import { castingFor, createLiveInvite, type LiveInviteDeps } from "./invite"

const KEYS: readonly [string, string] = ["host-trainer", "guest-trainer"]

describe("castingFor", () => {
  for (const seat of [0, 1] as const) {
    test(`seat ${seat} maps owned to stream side 0 and rival to side 1`, () => {
      const cast = castingFor(seat, "APEX19", KEYS)
      expect(cast.owned.key).toBe(KEYS[0])
      expect(cast.owned.name).toBe(KEYS[0])
      expect(cast.rival.key).toBe(KEYS[1])
      expect(cast.rival.name).toBe(KEYS[1])
    })
  }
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
