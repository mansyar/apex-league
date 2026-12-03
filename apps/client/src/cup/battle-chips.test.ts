/**
 * The cup battle chrome contract (FR-1..FR-4, FR-8): one pause pill and one
 * replay control built from the shared presenter, wired to the shared
 * `BattleSession` late (the arena creates it after the chips exist), and never
 * gated on the cup session's status — a bout that ended by elimination still
 * replays.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  type BattleControls,
  beginWithChrome,
  buildBattleChips,
} from "./screens/battle-chips"

type Listener = (event: Record<string, unknown>) => void

class FakeElement {
  children: FakeElement[] = []
  attributes: Record<string, string> = {}
  listeners: Record<string, Listener[]> = {}
  disabled = false
  hidden = false
  type = ""
  textContent = ""
  innerHTML = ""
  className: string

  constructor(className = "") {
    this.className = className
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }

  removeAttribute(name: string): void {
    delete this.attributes[name]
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
    this.children.push(...nodes)
  }

  replaceChildren(...nodes: FakeElement[]): void {
    this.children = [...nodes]
  }

  focus(): void {}
}

const realDocument = globalThis.document
const realHTMLElement = globalThis.HTMLElement

beforeAll(() => {
  globalThis.document = {
    createElement: () => new FakeElement(),
  } as unknown as Document
  globalThis.HTMLElement = FakeElement as unknown as typeof HTMLElement
})

afterAll(() => {
  globalThis.document = realDocument
  globalThis.HTMLElement = realHTMLElement
})

function click(node: FakeElement): void {
  for (const listener of node.listeners.click ?? []) listener({})
}

interface Spy {
  session: BattleControls
  calls: string[]
}

/** A shared battle session double: records holds and replays. */
function fakeSession(extra: Partial<BattleControls> = {}): Spy {
  const calls: string[] = []
  const session: BattleControls = {
    setPaused(paused) {
      calls.push(`pause:${paused}`)
    },
    replay() {
      calls.push("replay")
    },
    ...extra,
  }
  return { session, calls }
}

function build(spy: Spy, onPause?: (paused: boolean) => void) {
  const chrome = buildBattleChips(() => spy.session, onPause)
  return {
    chrome,
    pause: chrome.pauseButton as unknown as FakeElement,
    replay: chrome.replayButton as unknown as FakeElement,
    speed: chrome.fastButton as unknown as FakeElement,
    row: chrome.battleChips as unknown as FakeElement,
  }
}

describe("cup battle chrome (FR-1, FR-2)", () => {
  test("builds one pause pill, the speed pill and one replay control", () => {
    const { pause, replay, speed, row } = build(fakeSession())
    expect(row.className).toContain("cup-battle-chips")
    expect(pause.className).toContain("cup-pause")
    expect(pause.type).toBe("button")
    expect(pause.textContent).toBe("Pause")
    expect(pause.attributes["aria-pressed"]).toBe("false")
    expect(replay.className).toContain("cup-replay")
    expect(replay.textContent).toBe("Replay")
    expect(replay.hidden).toBe(true)
    expect(row.children).toContain(pause)
    expect(row.children).toContain(speed)
    expect(row.children).toContain(replay)
    expect(row.children.indexOf(pause)).toBeLessThan(
      row.children.indexOf(speed),
    )
    expect(row.children.indexOf(speed)).toBeLessThan(
      row.children.indexOf(replay),
    )
  })

  test("the pause path holds and resumes the shared session", () => {
    const spy = fakeSession()
    const { pause } = build(spy)
    click(pause)
    expect(spy.calls).toEqual(["pause:true"])
    expect(pause.textContent).toBe("Resume")
    expect(pause.attributes["aria-pressed"]).toBe("true")
    click(pause)
    expect(spy.calls).toEqual(["pause:true", "pause:false"])
    expect(pause.textContent).toBe("Pause")
    expect(pause.attributes["aria-pressed"]).toBe("false")
  })

  test("the target is read late: the live session object is the one held", () => {
    const first = fakeSession()
    const second = fakeSession()
    let live = first.session
    const chrome = buildBattleChips(() => live)
    live = second.session
    click(chrome.pauseButton as unknown as FakeElement)
    expect(first.calls).toEqual([])
    expect(second.calls).toEqual(["pause:true"])
  })

  test("the pause sink also reaches the scene/staging handler (FR-1, F2)", () => {
    const spy = fakeSession()
    const held: boolean[] = []
    const { pause, chrome } = build(spy, (paused) => held.push(paused))
    click(pause)
    expect(held).toEqual([true])
    chrome.pause.set(false)
    expect(held).toEqual([true, false])
    // The hidden-tab path drives the same sink.
    chrome.pause.set(true)
    expect(held).toEqual([true, false, true])
    expect(spy.calls).toEqual(["pause:true", "pause:false", "pause:true"])
  })
})

describe("cup finished bout and replay (FR-3, FR-4, FR-8)", () => {
  test("a finished bout disables pause and offers replay", () => {
    const spy = fakeSession()
    const { pause, replay, chrome } = build(spy)
    chrome.start()
    chrome.finish()
    expect(pause.disabled).toBe(true)
    expect(pause.textContent).toBe("Pause")
    expect(replay.hidden).toBe(false)
    expect(replay.disabled).toBe(false)
  })

  test("a held session is resumed before the verdict disables the pill", () => {
    const spy = fakeSession()
    const { pause, chrome } = build(spy)
    chrome.start()
    click(pause)
    chrome.finish()
    expect(spy.calls).toEqual(["pause:true", "pause:false"])
    expect(pause.disabled).toBe(true)
  })

  test("replay restarts the shared bout running and pausable", () => {
    const spy = fakeSession()
    const { pause, replay, chrome } = build(spy)
    chrome.start()
    chrome.finish()
    click(replay)
    expect(spy.calls).toEqual(["replay"])
    expect(pause.disabled).toBe(false)
    expect(pause.hidden).toBe(false)
    expect(pause.textContent).toBe("Pause")
    click(pause)
    expect(spy.calls).toEqual(["replay", "pause:true"])
  })

  test("replay is not gated on the cup session's status", () => {
    const spy = fakeSession()
    const session = Object.defineProperty(spy.session, "status", {
      get() {
        throw new Error("the cup chrome must never read the cup status")
      },
    })
    const chrome = buildBattleChips(() => session)
    const replay = chrome.replayButton as unknown as FakeElement
    // A bracket that ended by elimination still has a last bout to rewatch.
    chrome.start()
    chrome.finish()
    click(replay)
    expect(spy.calls).toEqual(["replay"])
  })

  test("a new bout re-arms the chrome after the verdict", () => {
    const spy = fakeSession()
    const { pause, replay, chrome } = build(spy)
    chrome.start()
    chrome.finish()
    chrome.start()
    expect(pause.disabled).toBe(false)
    expect(pause.hidden).toBe(false)
    expect(replay.hidden).toBe(true)
  })

  test("the reduced-motion instant dump hides the pill (FR-8)", () => {
    const spy = fakeSession()
    const { pause, chrome } = build(spy)
    chrome.start(true)
    expect(pause.hidden).toBe(true)
    click(pause)
    expect(spy.calls).toEqual([])
  })

  test("an instant dump applied after the verdict keeps Replay (F1)", () => {
    const spy = fakeSession()
    const { pause, replay, chrome } = build(spy)
    // The cup's real order: arm the chrome, run the bout (the instant path
    // finishes synchronously), then apply the instant mode afterwards.
    chrome.start()
    chrome.finish()
    chrome.markInstant(true)
    expect(replay.hidden).toBe(false)
    expect(replay.disabled).toBe(false)
    expect(pause.hidden).toBe(true)
    // A new bout or a replay starts running and clears the flag again.
    chrome.start()
    expect(pause.hidden).toBe(false)
    expect(replay.hidden).toBe(true)
  })
})

describe("beginWithChrome — the arm order is pinned (round 2 F1)", () => {
  const arm = () => {
    const calls: string[] = []
    const chips = {
      start: () => calls.push("start"),
      markInstant: (instant: boolean) => calls.push(`markInstant:${instant}`),
    }
    return { calls, chips }
  }

  test("arms before the run and applies instant mode after it", () => {
    const { calls, chips } = arm()
    const path = beginWithChrome(chips, () => {
      calls.push("begin")
      return "instant"
    })
    expect(path).toBe("instant")
    // The regression this pins: begin() finishes synchronously, so arming
    // afterwards re-hides the Replay the finish just offered.
    expect(calls).toEqual(["start", "begin", "markInstant:true"])
  })

  test("a paced run is armed and never marked instant", () => {
    const { calls, chips } = arm()
    const path = beginWithChrome(chips, () => {
      calls.push("begin")
      return "paced"
    })
    expect(path).toBe("paced")
    expect(calls).toEqual(["start", "begin"])
  })
})

describe("the cup wires the arm order through the helper (round 2 F1)", () => {
  test("cup.ts arms through beginWithChrome, never by hand", () => {
    const source = readFileSync(join(import.meta.dir, "..", "cup.ts"), "utf8")
    expect(source).toMatch(/beginWithChrome\(\s*chips\b/)
    // A hand-rolled sequence is what hid Replay after an instant finish.
    expect(source).not.toMatch(/\bchips\s*\.\s*(?:start|markInstant)\s*\(/)
  })
})
