import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import type { GameState } from "@apex/sim"
import {
  arenaCameraAccessibleLabel,
  arenaCameraLabel,
  buildResetModal,
  prefChipView,
  volumePercent,
} from "./settings"

const settings = (
  reducedMotion: boolean,
  arenaCamera: GameState["settings"]["arenaCamera"],
  muted = false,
) => ({ reducedMotion, arenaCamera, muted })

describe("prefChipView", () => {
  test("golden: full motion + spectator camera (a fresh ranch)", () => {
    expect(prefChipView(settings(false, "spectator"))).toEqual({
      motionLabel: "Motion: full",
      motionPressed: false,
      cameraLabel: "Arena camera: Spectator",
      cameraAccessibleLabel: "Arena camera: Spectator. Next: Cinematic.",
      soundLabel: "Sound: on",
      soundPressed: false,
    })
  })

  test("golden: reduced motion + broadcast camera", () => {
    expect(prefChipView(settings(true, "broadcast"))).toEqual({
      motionLabel: "Motion: reduced",
      motionPressed: true,
      cameraLabel: "Arena camera: Broadcast",
      cameraAccessibleLabel: "Arena camera: Broadcast. Next: Spectator.",
      soundLabel: "Sound: on",
      soundPressed: false,
    })
  })

  test("golden: the toggles are independent", () => {
    expect(prefChipView(settings(true, "cinematic"))).toEqual({
      motionLabel: "Motion: reduced",
      motionPressed: true,
      cameraLabel: "Arena camera: Cinematic",
      cameraAccessibleLabel: "Arena camera: Cinematic. Next: Broadcast.",
      soundLabel: "Sound: on",
      soundPressed: false,
    })
  })

  test("golden: muted sound reads as the muted chip", () => {
    expect(prefChipView(settings(false, "spectator", true))).toEqual({
      motionLabel: "Motion: full",
      motionPressed: false,
      cameraLabel: "Arena camera: Spectator",
      cameraAccessibleLabel: "Arena camera: Spectator. Next: Cinematic.",
      soundLabel: "Sound: muted",
      soundPressed: true,
    })
  })
})

describe("arena camera label contract", () => {
  test("names all three modes in the cycle order", () => {
    expect(arenaCameraLabel("spectator")).toBe("Arena camera: Spectator")
    expect(arenaCameraLabel("cinematic")).toBe("Arena camera: Cinematic")
    expect(arenaCameraLabel("broadcast")).toBe("Arena camera: Broadcast")
  })

  test("accessible text names the current and next mode for every step", () => {
    expect(arenaCameraAccessibleLabel("spectator")).toBe(
      "Arena camera: Spectator. Next: Cinematic.",
    )
    expect(arenaCameraAccessibleLabel("cinematic")).toBe(
      "Arena camera: Cinematic. Next: Broadcast.",
    )
    expect(arenaCameraAccessibleLabel("broadcast")).toBe(
      "Arena camera: Broadcast. Next: Spectator.",
    )
  })
})

describe("volumePercent", () => {
  test("maps a 0..1 bus level to whole percent", () => {
    expect(volumePercent(1)).toBe(100)
    expect(volumePercent(0.42)).toBe(42)
    expect(volumePercent(0)).toBe(0)
  })

  test("clamps out-of-range and non-finite levels", () => {
    expect(volumePercent(-1)).toBe(0)
    expect(volumePercent(2)).toBe(100)
    expect(volumePercent(Number.NaN)).toBe(0)
  })
})

type Listener = (event: Record<string, unknown>) => void

class FakeElement {
  children: FakeElement[] = []
  parent: FakeElement | null = null
  attributes: Record<string, string> = {}
  listeners: Record<string, Listener[]> = {}
  className = ""
  textContent = ""
  type = ""
  id = ""
  focused = false
  isConnected = false
  classList: {
    add: (...tokens: string[]) => void
    remove: (...tokens: string[]) => void
    contains: (token: string) => boolean
  }

  constructor(className = "") {
    this.className = className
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
      contains: (token: string): boolean => names().includes(token),
    }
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

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }

  removeAttribute(name: string): void {
    delete this.attributes[name]
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null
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

  focus(): void {
    this.focused = true
  }
}

const realDocument = globalThis.document
const realHTMLElement = globalThis.HTMLElement
const body = new FakeElement("body")

function findById(node: FakeElement, id: string): FakeElement | null {
  if (node.id === id) return node
  for (const child of node.children) {
    const found = findById(child, id)
    if (found) return found
  }
  return null
}

function withClass(node: FakeElement, className: string): FakeElement[] {
  const found: FakeElement[] = []
  const walk = (current: FakeElement): void => {
    if (
      current.className
        .split(" ")
        .filter((part) => part.length > 0)
        .includes(className)
    ) {
      found.push(current)
    }
    for (const child of current.children) walk(child)
  }
  for (const child of node.children) walk(child)
  return found
}

describe("reset confirm dialog", () => {
  beforeAll(() => {
    globalThis.document = {
      activeElement: null,
      body,
      createElement: (tag: string) => new FakeElement(tag),
    } as unknown as Document
    globalThis.HTMLElement = FakeElement as unknown as typeof HTMLElement
  })

  afterAll(() => {
    globalThis.document = realDocument
    globalThis.HTMLElement = realHTMLElement
  })

  test("opening the reset names the dialog from its visible title", () => {
    const refs = buildResetModal(() => {})
    refs.open()
    expect(refs.resetModal.classList.contains("is-hidden")).toBe(false)
    expect(refs.resetModal.getAttribute("role")).toBe("dialog")
    expect(refs.resetModal.getAttribute("aria-modal")).toBe("true")
    const labelledBy = refs.resetModal.getAttribute("aria-labelledby")
    expect(labelledBy).toBe("reset-confirm-title")
    const title = labelledBy
      ? findById(refs.resetModal as unknown as FakeElement, labelledBy)
      : null
    expect(title?.textContent).toBe("Start a fresh ranch?")
  })

  test("wears the Espresso dialog chrome and danger confirm", () => {
    const refs = buildResetModal(() => {})
    refs.open()
    const root = refs.resetModal as unknown as FakeElement
    const boxes = withClass(root, "dialog-box")
    expect(boxes).toHaveLength(1)
    expect(withClass(root, "dialog-icon")).toHaveLength(1)
    expect(withClass(root, "dialog-kicker")[0]?.textContent).toBe("New game")
    expect(
      withClass(root, "dialog-notice")[0]?.children[1]?.textContent,
    ).toContain("cannot be undone")
    expect(refs.resetConfirm.className).toContain("kit-button-danger")
    expect(refs.resetConfirm.textContent).toBe("Start over")
  })
})
