/**
 * Invite-panel reset (FR-3, AC-3): after a verdict or "Back to ranch", the next
 * `open()` must hand the player a fresh invite — empty code, enabled controls,
 * hidden room/result rows and idle status — with no page reload.
 *
 * A tiny DOM harness stands in for the browser. The panel only touches
 * `document.createElement`, so a fake element with children, classes, text,
 * value and disabled state is enough to drive room → verdict → leave → reopen.
 */
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test"
import { announcer } from "../ui/announcer"
import type { LivePanelActions } from "./panel"
import { createLivePanel } from "./panel"
import type { LiveVerdict } from "./protocol"
import { errorCopy, statusCopy } from "./state"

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

  hasAttribute(name: string): boolean {
    return name in this.attributes
  }

  removeAttribute(name: string): void {
    delete this.attributes[name]
  }

  /** Boolean `inert` reflects the attribute, like the real DOM. */
  get inert(): boolean {
    return this.hasAttribute("inert")
  }

  set inert(value: boolean) {
    if (value) this.setAttribute("inert", "")
    else this.removeAttribute("inert")
  }

  addEventListener(kind: string, listener: Listener): void {
    const known = this.listeners[kind] ?? []
    known.push(listener)
    this.listeners[kind] = known
  }

  removeEventListener(kind: string, listener: Listener): void {
    this.listeners[kind] = (this.listeners[kind] ?? []).filter(
      (known) => known !== listener,
    )
  }

  append(...nodes: FakeElement[]): void {
    for (const node of nodes) {
      node.parent = this
      this.children.push(node)
    }
  }

  /** `modalBackground` reads the real `parentElement` chain. */
  get parentElement(): FakeElement | null {
    return this.parent
  }

  replaceChildren(...nodes: FakeElement[]): void {
    this.children = []
    this.append(...nodes)
  }

  focus(): void {
    this.focused = true
    ;(
      globalThis.document as unknown as { activeElement: unknown }
    ).activeElement = this
  }

  select(): void {
    // focusCode() selects the code input; no real selection is needed here.
  }

  querySelectorAll(): FakeElement[] {
    return []
  }

  querySelector(): null {
    return null
  }

  fire(kind: string, event: Record<string, unknown> = {}): void {
    for (const listener of this.listeners[kind] ?? []) {
      listener({ stopPropagation: () => {}, target: this, ...event })
    }
  }
}

const realDocument = globalThis.document
const realHTMLElement = globalThis.HTMLElement

beforeAll(() => {
  globalThis.document = {
    activeElement: null,
    createElement: (tag: string) => new FakeElement(tag),
  } as unknown as Document
  globalThis.HTMLElement = FakeElement as unknown as typeof HTMLElement
})

afterAll(() => {
  globalThis.document = realDocument
  globalThis.HTMLElement = realHTMLElement
})

function fakeOf(node: unknown): FakeElement {
  return node as unknown as FakeElement
}

function nodesIn(root: unknown, className: string): FakeElement[] {
  const found: FakeElement[] = []
  const walk = (node: FakeElement): void => {
    if (node.classList.contains(className)) found.push(node)
    for (const child of node.children) walk(child)
  }
  for (const child of fakeOf(root).children) walk(child)
  return found
}

function one(root: unknown, className: string): FakeElement {
  const found = nodesIn(root, className)
  const [node] = found
  if (node === undefined || found.length !== 1) {
    throw new Error(`expected one .${className}, found ${found.length}`)
  }
  return node
}

function allText(root: unknown): string {
  const parts: string[] = []
  const walk = (node: FakeElement): void => {
    if (node.textContent) parts.push(node.textContent)
    for (const child of node.children) walk(child)
  }
  for (const child of fakeOf(root).children) walk(child)
  return parts.join(" ")
}

function buttonLabel(node: FakeElement): string | null {
  if (node.classList.contains("kit-button-name")) return node.textContent
  for (const child of node.children) {
    const label = buttonLabel(child)
    if (label !== null) return label
  }
  return null
}

function namedButton(root: unknown, label: string): FakeElement {
  const found = nodesIn(root, "kit-button").find(
    (node) => buttonLabel(node) === label,
  )
  if (!found) throw new Error(`button not found: ${label}`)
  return found
}

function parentOf(node: FakeElement): FakeElement {
  if (node.parent === null) throw new Error("node has no parent")
  return node.parent
}

function noopActions(): LivePanelActions {
  return {
    create() {},
    join() {},
    ready() {},
    leave() {},
  }
}

const ko: LiveVerdict = { code: "ko", reason: "ko", winnerSeat: 0 }

function assertFresh(root: unknown): void {
  expect(one(root, "live-code-input").value).toBe("")
  expect(one(root, "live-code-input").disabled).toBe(false)
  expect(namedButton(root, "Create room").disabled).toBe(false)
  expect(namedButton(root, "Join room").disabled).toBe(false)
  expect(namedButton(root, "Ready").disabled).toBe(false)
  expect(one(root, "live-room").classList.contains("is-hidden")).toBe(true)
  expect(
    parentOf(namedButton(root, "Ready")).classList.contains("is-hidden"),
  ).toBe(true)
  expect(one(root, "live-result").classList.contains("is-hidden")).toBe(true)
  expect(one(root, "live-result").textContent).toBe("")
  expect(one(root, "live-room-code").textContent).toBe("")
  expect(one(root, "live-status").textContent).toBe(statusCopy("idle"))
}

describe("live invite panel reset", () => {
  test("reopening after a verdict starts a fresh invite without a reload", () => {
    const panel = createLivePanel(noopActions())
    const root = panel.root

    panel.open()
    panel.room("ABC123")
    panel.verdict(ko, 0, ["Ada", "Bea"])
    panel.status("verdict")

    // The same teardown invite.ts::leave() performs on "Back to ranch".
    panel.status("idle")
    panel.close()

    // No reload: the chip is pressed again.
    panel.open()
    assertFresh(root)
  })

  test("reopening after an error clears the stale error line", () => {
    const panel = createLivePanel(noopActions())
    const root = panel.root

    panel.open()
    panel.error("bad_code")
    panel.close()
    panel.open()

    assertFresh(root)
  })

  test("reject after room unlocks invite controls, hides room card, preserves code and error, and resets cleanly on reopen", () => {
    const panel = createLivePanel(noopActions())
    const root = panel.root

    panel.open()
    panel.room("BAD999")
    panel.status("connecting")
    expect(one(root, "live-code-input").disabled).toBe(true)
    expect(namedButton(root, "Create room").disabled).toBe(true)
    expect(namedButton(root, "Join room").disabled).toBe(true)
    expect(namedButton(root, "Ready").disabled).toBe(true)
    expect(one(root, "live-room-card").classList.contains("is-hidden")).toBe(
      false,
    )

    const saySpy = spyOn(announcer(), "say")
    try {
      panel.reject("room_not_found")
      expect(saySpy).toHaveBeenCalledTimes(1)
      expect(saySpy).toHaveBeenCalledWith(errorCopy("room_not_found"))
    } finally {
      saySpy.mockRestore()
    }

    expect(one(root, "live-code-input").value).toBe("BAD999")
    expect(one(root, "live-code-input").disabled).toBe(false)
    expect(namedButton(root, "Create room").disabled).toBe(false)
    expect(namedButton(root, "Join room").disabled).toBe(false)
    expect(namedButton(root, "Ready").disabled).toBe(false)
    expect(one(root, "live-room-card").classList.contains("is-hidden")).toBe(
      true,
    )
    expect(one(root, "live-room").classList.contains("is-hidden")).toBe(true)
    expect(
      one(root, "live-match-controls").classList.contains("is-hidden"),
    ).toBe(true)
    expect(one(root, "live-room-code").textContent).toBe("")
    expect(one(root, "live-result").classList.contains("is-hidden")).toBe(false)
    expect(one(root, "live-result").textContent).toBe(
      errorCopy("room_not_found"),
    )
    expect(one(root, "live-status").textContent).toBe(statusCopy("error"))
    expect(fakeOf(root).dataset.status).toBe("error")

    // Player can edit the code and retry immediately in the same open modal.
    one(root, "live-code-input").value = "GOOD42"
    panel.room("GOOD42")
    expect(one(root, "live-room-card").classList.contains("is-hidden")).toBe(
      false,
    )
    expect(one(root, "live-room-code").textContent).toBe("GOOD42")
    expect(one(root, "live-result").classList.contains("is-hidden")).toBe(true)
    expect(one(root, "live-result").textContent).toBe("")

    // Closing and reopening still performs a full reset.
    panel.close()
    panel.open()
    assertFresh(root)
    expect(one(root, "live-room-card").classList.contains("is-hidden")).toBe(
      true,
    )
  })

  test("duplicate_code rejection unlocks invite controls, keeps typed code, and allows immediate retry", () => {
    const panel = createLivePanel(noopActions())
    const root = panel.root

    panel.open()
    panel.room("DUP123")
    panel.status("connecting")

    const saySpy = spyOn(announcer(), "say")
    try {
      panel.reject("duplicate_code")
      expect(saySpy).toHaveBeenCalledTimes(1)
      expect(saySpy).toHaveBeenCalledWith(errorCopy("duplicate_code"))
    } finally {
      saySpy.mockRestore()
    }

    expect(one(root, "live-code-input").value).toBe("DUP123")
    expect(one(root, "live-code-input").disabled).toBe(false)
    expect(namedButton(root, "Create room").disabled).toBe(false)
    expect(namedButton(root, "Join room").disabled).toBe(false)
    expect(one(root, "live-room-card").classList.contains("is-hidden")).toBe(
      true,
    )
    expect(one(root, "live-result").textContent).toBe(
      errorCopy("duplicate_code"),
    )
    expect(fakeOf(root).dataset.status).toBe("error")

    panel.room("NEW456")
    expect(one(root, "live-room-code").textContent).toBe("NEW456")
    expect(one(root, "live-result").classList.contains("is-hidden")).toBe(true)
  })

  test("fighting keeps the leave control focused without leaving; verdict announces the result once", () => {
    let leaveCalls = 0
    const actions: LivePanelActions = {
      ...noopActions(),
      leave() {
        leaveCalls += 1
      },
    }
    const panel = createLivePanel(actions)
    const root = panel.root

    panel.open()
    panel.room("ABC123")
    panel.status("connecting")
    panel.status("fighting")
    expect(root.classList.contains("is-hidden")).toBe(false)
    expect(fakeOf(root).dataset.status).toBe("fighting")
    expect(namedButton(root, "Back to ranch").focused).toBe(true)
    expect(leaveCalls).toBe(0)

    const saySpy = spyOn(announcer(), "say")
    try {
      panel.verdict(ko, 0, ["Ada", "Bea"])
      panel.status("verdict")
      expect(saySpy).toHaveBeenCalledTimes(1)
      expect(saySpy).toHaveBeenCalledWith(
        "Victory. Your creature takes the bout.",
      )
    } finally {
      saySpy.mockRestore()
    }

    expect(root.classList.contains("is-hidden")).toBe(false)
    expect(fakeOf(root).dataset.status).toBe("verdict")
    expect(one(root, "live-result").textContent).toBe(
      "Victory — Your creature takes the bout.",
    )
    expect(namedButton(root, "Ready").disabled).toBe(true)
    expect(namedButton(root, "Back to ranch").focused).toBe(true)
  })

  test("unexpected close unlocks the form and clears the room card", () => {
    const panel = createLivePanel(noopActions())
    const root = panel.root

    panel.open()
    panel.room("ABC123")
    panel.status("connecting")
    panel.status("waiting")
    panel.status("closed")

    expect(fakeOf(root).dataset.status).toBe("closed")
    expect(one(root, "live-status").textContent).toBe(statusCopy("closed"))
    expect(one(root, "live-code-input").disabled).toBe(false)
    expect(one(root, "live-code-input").value).toBe("")
    expect(namedButton(root, "Create room").disabled).toBe(false)
    expect(namedButton(root, "Join room").disabled).toBe(false)
    expect(one(root, "live-room-card").classList.contains("is-hidden")).toBe(
      true,
    )
    expect(
      one(root, "live-match-controls").classList.contains("is-hidden"),
    ).toBe(true)
    expect(one(root, "live-room-code").textContent).toBe("")

    // The panel stays retryable in the same open modal.
    one(root, "live-code-input").value = "GOOD42"
    panel.room("GOOD42")
    expect(one(root, "live-room-card").classList.contains("is-hidden")).toBe(
      false,
    )
    expect(one(root, "live-room-code").textContent).toBe("GOOD42")
  })

  test("Escape in a live room runs leave once instead of only hiding the modal", () => {
    let leaveCalls = 0
    let panel: ReturnType<typeof createLivePanel>
    panel = createLivePanel({
      ...noopActions(),
      leave() {
        leaveCalls += 1
        panel.status("idle")
        panel.close()
        panel.reset()
      },
    })
    panel.open()
    panel.room("ABC123")
    panel.status("waiting")

    fakeOf(panel.root).fire("keydown", { key: "Escape" })
    expect(leaveCalls).toBe(1)
    expect(panel.root.classList.contains("is-hidden")).toBe(true)
    expect(one(panel.root, "live-status").textContent).toBe(statusCopy("idle"))
  })

  test("open isolates visible siblings; Escape closes and returns focus", () => {
    const panel = createLivePanel(noopActions())
    const app = new FakeElement("app")
    const hud = new FakeElement("hud")
    app.append(fakeOf(panel.root), hud)

    const chip = fakeOf(panel.chip)
    chip.isConnected = true
    panel.open()
    expect(panel.root.classList.contains("is-hidden")).toBe(false)
    expect(hud.inert).toBe(true)
    expect(hud.getAttribute("aria-hidden")).toBe("true")

    // The invite keeps its explicit buttons: a scrim click does not dismiss.
    fakeOf(panel.root).fire("click", { target: panel.root })
    expect(panel.root.classList.contains("is-hidden")).toBe(false)

    fakeOf(panel.root).fire("keydown", { key: "Escape" })
    expect(panel.root.classList.contains("is-hidden")).toBe(true)
    expect(hud.inert).toBe(false)
    expect(hud.getAttribute("aria-hidden")).toBeNull()
    expect(chip.focused).toBe(true)
  })
})

describe("Espresso live invite sheet", () => {
  test("the sheet head, room code and status states stay wired", () => {
    const panel = createLivePanel(noopActions())
    panel.open()
    expect(one(panel.root, "sheet-head")).toBeDefined()
    expect(one(panel.root, "sheet-kicker").textContent).toBe(
      "Live spar · optional",
    )
    expect(fakeOf(panel.root).dataset.status).toBe("idle")
    panel.status("error")
    expect(fakeOf(panel.root).dataset.status).toBe("error")
    panel.room("K7M2QX")
    expect(one(panel.root, "live-room").classList.contains("is-hidden")).toBe(
      false,
    )
    expect(one(panel.root, "live-room-code").textContent).toBe("K7M2QX")
    panel.verdict(ko, 0, ["Ada", "Bea"])
    expect(one(panel.root, "live-result").classList.contains("is-hidden")).toBe(
      false,
    )
  })

  test("an enabled build shows player-facing optionality copy, not the build-flag gate note (F2)", () => {
    const panel = createLivePanel(noopActions())
    panel.open()
    const copy = allText(panel.root)
    expect(copy).not.toContain("gated behind")
    expect(copy).not.toContain("build flag")
    expect(copy).not.toContain("invite hidden")
    expect(one(panel.root, "live-optional-note").textContent).toBe(
      "Live spar is optional and not part of the cup ladder.",
    )
  })
})
