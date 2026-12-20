import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import {
  advanceDay,
  chooseStarter,
  clearSave,
  createInitialState,
  createMemoryAdapter,
  type GameState,
  loadBoot,
  readRawSave,
  SAVE_KEY,
  SAVE_VERSION,
  type SaveAdapter,
  serializeSave,
} from "@apex/sim"
import { bootCloud } from "./cloud/boot"
import { createCloudSave } from "./cloud/cloud-save"
import { writeCredentials } from "./cloud/credentials"
import { buildRecoveryModal, recoveryCopy, recoveryFileName } from "./recovery"
import { createGameStore } from "./store"

describe("recoveryCopy", () => {
  test("the offer explains download-then-start-over", () => {
    const copy = recoveryCopy("offer")
    expect(copy.title).toBe("That save wouldn't open")
    expect(copy.text).toContain("Download")
    expect(copy.confirm).toBe("Start over")
  })

  test("the confirm states the file will be cleared", () => {
    const copy = recoveryCopy("confirm")
    expect(copy.title).toContain("fresh ranch")
    expect(copy.text).toContain("cleared")
    expect(copy.confirm).toContain("Clear")
  })
})

describe("recoveryFileName", () => {
  test("is dated and stable", () => {
    expect(recoveryFileName(new Date(2026, 9, 18))).toBe(
      "apex-league-broken-save-2026-10-18.json",
    )
  })
})

type Listener = (event: Record<string, unknown>) => void

class FakeElement {
  tagName: string
  children: FakeElement[] = []
  parent: FakeElement | null = null
  className = ""
  textContent: string | null = null
  innerHTML = ""
  type = ""
  hidden = false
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

  removeAttribute(name: string): void {
    delete this.attributes[name]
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

  get parentElement(): FakeElement | null {
    return this.parent
  }

  querySelectorAll(): FakeElement[] {
    return []
  }

  focus(): void {
    const doc = globalThis.document as unknown as {
      activeElement: FakeElement | null
    }
    doc.activeElement = this
  }

  fire(kind: string, event: Record<string, unknown> = {}): void {
    for (const listener of this.listeners[kind] ?? []) {
      listener({
        stopPropagation: () => {},
        preventDefault: () => {},
        target: this,
        ...event,
      })
    }
  }
}

const realDocument = globalThis.document
const realHTMLElement = globalThis.HTMLElement
let body: FakeElement

beforeAll(() => {
  body = new FakeElement("body")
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

function nodesIn(root: FakeElement, className: string): FakeElement[] {
  const found: FakeElement[] = []
  const walk = (node: FakeElement): void => {
    if (node.classList.contains(className)) found.push(node)
    for (const child of node.children) walk(child)
  }
  for (const child of root.children) walk(child)
  return found
}

function buttonByLabel(root: FakeElement, label: string): FakeElement {
  const found = nodesIn(root, "kit-chip-label").find(
    (node) => node.textContent === label,
  )
  const button = found?.parent
  if (!button) throw new Error(`no button labelled ${label}`)
  return button
}

function buttonByText(root: FakeElement, label: string): FakeElement {
  const find = (node: FakeElement): FakeElement | null => {
    if (node.tagName === "BUTTON" && node.textContent === label) return node
    for (const child of node.children) {
      const found = find(child)
      if (found) return found
    }
    return null
  }
  for (const child of root.children) {
    const found = find(child)
    if (found) return found
  }
  throw new Error(`no button with text ${label}`)
}

describe("recovery dialog (Espresso)", () => {
  test("walks offer → confirm → reset with truthful copy and download status", () => {
    const events: string[] = []
    const refs = buildRecoveryModal({
      onDownload: () => {
        events.push("download")
        return true
      },
      onReset: () => events.push("reset"),
    })
    const root = refs.root as unknown as FakeElement
    refs.open()
    expect(root.classList.contains("is-hidden")).toBe(false)
    expect(root.getAttribute("role")).toBe("dialog")
    expect(nodesIn(root, "dialog-box")).toHaveLength(1)
    expect(nodesIn(root, "dialog-icon")).toHaveLength(1)
    expect(nodesIn(root, "dialog-kicker")[0]?.textContent).toBe("Save recovery")
    expect(nodesIn(root, "dialog-title")[0]?.textContent).toBe(
      "That save wouldn't open",
    )
    const primary = buttonByText(root, "Start over")
    expect(primary.className).toContain("kit-button-danger")
    const keep = buttonByLabel(root, "Keep trying")
    expect(keep.hidden).toBe(true)
    expect(keep.classList.contains("is-hidden")).toBe(true)

    buttonByLabel(root, "Download broken save").fire("click")
    const status = nodesIn(root, "dialog-status")[0] as FakeElement
    expect(status.hidden).toBe(false)
    expect(status.textContent).toBe("Saved — check your downloads.")
    expect(events).toEqual(["download"])

    primary.fire("click")
    expect(nodesIn(root, "dialog-title")[0]?.textContent).toBe(
      "Start a fresh ranch?",
    )
    expect(buttonByText(root, "Clear and start over")).toBeTruthy()
    expect(keep.hidden).toBe(false)
    expect(keep.classList.contains("is-hidden")).toBe(false)

    buttonByText(root, "Clear and start over").fire("click")
    expect(events).toEqual(["download", "reset"])
    expect(root.classList.contains("is-hidden")).toBe(true)
  })

  test("is blocking: Escape and scrim clicks do not dismiss it", () => {
    const refs = buildRecoveryModal({
      onDownload: () => false,
      onReset: () => {},
    })
    const root = refs.root as unknown as FakeElement
    refs.open()
    root.fire("keydown", { key: "Escape" })
    root.fire("click", { target: root })
    expect(root.classList.contains("is-hidden")).toBe(false)
  })
})

const TRAINER = { id: "trn_abc", name: "Ana", passphrase: "kestrel-42" }

function stateOn(day: number): GameState {
  let state = chooseStarter(createInitialState(), "fire_drake", 42)
  while (state.day < day) state = advanceDay(state)
  return state
}

function rawOf(state: GameState, savedAt: number): string {
  return serializeSave({
    version: SAVE_VERSION,
    state,
    savedAt,
    session: null,
  })
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

describe("corrupt-boot recovery and cloud boot (FR-1, NFR-2, AC-1)", () => {
  test("download keeps exact raw bytes, then reset + reload resumes cloud boot", async () => {
    const raw = '  {"version":8,\n"state":{"day":2},"broken": '
    const base = createMemoryAdapter()
    base.setItem(SAVE_KEY, raw)
    writeCredentials(base, TRAINER)
    const writes: string[] = []
    const adapter: SaveAdapter = {
      getItem: (key) => base.getItem(key),
      setItem: (key, value) => {
        writes.push(`set:${key}`)
        base.setItem(key, value)
      },
      removeItem: (key) => {
        writes.push(`remove:${key}`)
        base.removeItem(key)
      },
    }

    const firstBoot = loadBoot(adapter)
    expect(firstBoot).toEqual({ corrupt: true })
    const requests: { method: string; url: string }[] = []
    const serverRaw = rawOf(stateOn(4), 400)
    const fetch = async (url: string, init?: RequestInit) => {
      requests.push({ method: init?.method ?? "GET", url })
      return json(200, { payload: serverRaw, savedAt: 400 })
    }
    const cloudOn = () =>
      createCloudSave({
        origin: "https://api.example.test",
        local: adapter,
        now: () => 400,
        schedule: () => 0,
        cancel: () => {},
        fetch,
        signal: () => undefined,
      })

    // Corrupt boot: the gate yields no cloud at all, so no request can run.
    const adopted: number[] = []
    const blocked = bootCloud({ boot: firstBoot, create: cloudOn })
    blocked?.sync.adoptWith((data) => {
      adopted.push(data.state.day)
    })
    await blocked?.sync.start()
    expect(blocked).toBeNull()
    expect(requests).toEqual([])
    expect(adopted).toEqual([])
    expect(writes).toEqual([])

    // The recovery download still reads the exact untrimmed, broken bytes.
    expect(readRawSave(adapter)).toBe(raw)
    expect(new TextEncoder().encode(readRawSave(adapter) ?? "")).toEqual(
      new TextEncoder().encode(raw),
    )

    // Explicit Reset clears the save and reloads; nothing wrote before this.
    clearSave(adapter)
    expect(writes).toEqual([`remove:${SAVE_KEY}`])
    expect(readRawSave(adapter)).toBeNull()

    // Reload: boot is clean, so the cloud is constructed, pulls, adopts, and
    // the store writes the adopted copy through the cloud adapter.
    const reloaded = loadBoot(adapter)
    expect(reloaded).toBeNull()
    const cloud = bootCloud({ boot: reloaded, create: cloudOn })
    expect(cloud).not.toBeNull()
    const store = createGameStore(
      createInitialState(),
      cloud?.adapter ?? adapter,
      { now: () => 400 },
    )
    cloud?.sync.adoptWith((data) => {
      adopted.push(data.state.day)
      store.replaceState(data.state, data.session)
    })
    await cloud?.sync.start()

    expect(adopted).toEqual([4])
    expect(store.get().day).toBe(4)
    expect(requests).toHaveLength(1)
    expect(requests[0]?.method).toBe("GET")
    expect(requests[0]?.url).toContain("/save")
    expect(writes).toContain(`set:${SAVE_KEY}`)
    expect(readRawSave(adapter)).toBe(serverRaw)
  })
})
