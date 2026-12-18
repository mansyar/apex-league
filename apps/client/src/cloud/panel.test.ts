/**
 * Trainer-cloud dialog contract (FR-4, FR-5, FR-7): the panel is unreachable
 * in the default UI-regression build because `VITE_API_ORIGIN` is unset, so
 * pin its dialog wiring and Retry control with a tiny DOM harness beside the
 * source contract.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { cloudStatusLine } from "./copy"
import { buildCloudPanel } from "./panel"
import type { CloudStatus, CloudSync } from "./sync"

const panelSource = readFileSync(join(import.meta.dir, "panel.ts"), "utf8")
const cloudCss = readFileSync(join(import.meta.dir, "cloud.css"), "utf8")

type Listener = (event: Record<string, unknown>) => void

class FakeElement {
  tagName: string
  children: FakeElement[] = []
  parent: FakeElement | null = null
  className = ""
  textContent: string | null = null
  value = ""
  title = ""
  type = ""
  hidden = false
  placeholder = ""
  autocomplete = ""
  attributes: Record<string, string> = {}
  dataset: Record<string, string> = {}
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

  append(...nodes: FakeElement[]): void {
    for (const node of nodes) {
      node.parent = this
      this.children.push(node)
    }
  }

  get parentElement(): FakeElement | null {
    return this.parent
  }

  fire(kind: string, event: Record<string, unknown> = {}): void {
    for (const listener of this.listeners[kind] ?? []) {
      listener({ stopPropagation: () => {}, target: this, ...event })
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

function nodesIn(root: unknown, className: string): FakeElement[] {
  const found: FakeElement[] = []
  const walk = (node: FakeElement): void => {
    if (node.classList.contains(className)) found.push(node)
    for (const child of node.children) walk(child)
  }
  for (const child of (root as FakeElement).children) walk(child)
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

function fakeSync(initial: CloudStatus) {
  let current = initial
  let retryCalls = 0
  let retryImpl: () => Promise<void> = async () => undefined
  const sync: CloudSync = {
    start: async () => undefined,
    signIn: async () => ({ ok: true }),
    createTrainer: async () => ({ ok: true }),
    signOut: () => undefined,
    noteLocalWrite: () => undefined,
    retry: () => {
      retryCalls += 1
      return retryImpl()
    },
    queueGhost: () => undefined,
    queuedPushes: () => 0,
    adoptWith: () => undefined,
    subscribe: () => () => undefined,
    status: () => current,
  }
  return {
    sync,
    setStatus(next: CloudStatus): void {
      current = next
    },
    setRetry(next: () => Promise<void>): void {
      retryImpl = next
    },
    retryCalls: (): number => retryCalls,
  }
}

async function flush(): Promise<void> {
  for (let hop = 0; hop < 8; hop++) await Promise.resolve()
}

describe("trainer cloud dialog contract", () => {
  test("is a named, modal, isolated dialog", () => {
    expect(panelSource).toContain('root.setAttribute("role", "dialog")')
    expect(panelSource).toContain('root.setAttribute("aria-modal", "true")')
    expect(panelSource).toContain(
      'root.setAttribute("aria-label", "Trainer cloud")',
    )
    expect(panelSource).toContain("background: modalBackground(root)")
  })

  test("Retry is a real button with an accessible name and touch target", () => {
    expect(panelSource).toContain('chip({ label: "Retry"')
    expect(panelSource).toContain('"aria-label", "Retry cloud sync"')
    expect(panelSource).toContain('chip({ label: "Sign in" })')
    expect(panelSource).toContain('button({ label: "Create trainer" })')
    expect(panelSource).toContain('chip({ label: "Sign out"')
    expect(panelSource).toContain('chip({ label: "Done"')
    expect(cloudCss).toContain(".cloud-retry")
    expect(cloudCss).toContain("min-height: 44px")
    expect(cloudCss).toContain("min-width: 44px")
    expect(cloudCss).toContain(".cloud-retry:focus-visible")
    expect(cloudCss).toMatch(
      /prefers-reduced-motion: reduce[\s\S]*\.cloud-retry/,
    )
  })

  test("Retry is visible only in the error state and announces politely", () => {
    const fake = fakeSync({ kind: "error" })
    const panel = buildCloudPanel({ sync: fake.sync, credentials: () => null })
    panel.paint({ kind: "error" })
    const retry = one(panel.root, "cloud-retry")
    expect(retry.tagName).toBe("BUTTON")
    expect(retry.getAttribute("aria-label")).toBe("Retry cloud sync")
    expect(retry.classList.contains("is-hidden")).toBe(false)
    expect(one(panel.root, "cloud-status").textContent).toBe(
      cloudStatusLine({ kind: "error" }),
    )
    const regions = nodesIn(body, "ui-announcer")
    expect(regions).toHaveLength(1)
    expect(regions[0]?.getAttribute("aria-live")).toBe("polite")
    expect(regions[0]?.getAttribute("aria-atomic")).toBe("true")
    expect(regions[0]?.textContent).toBe(cloudStatusLine({ kind: "error" }))

    for (const status of [
      { kind: "signed-out" },
      { kind: "syncing" },
      { kind: "synced", at: 1 },
      { kind: "pending" },
      { kind: "ahead" },
      { kind: "offline" },
      { kind: "locked" },
      { kind: "unreadable" },
    ] as CloudStatus[]) {
      panel.paint(status)
      expect(retry.classList.contains("is-hidden")).toBe(true)
    }
    panel.paint({ kind: "error" })
    expect(retry.classList.contains("is-hidden")).toBe(false)
  })

  test("Retry is single-flight and returns to the error state on failure", async () => {
    const fake = fakeSync({ kind: "error" })
    let release: () => void = () => undefined
    fake.setRetry(
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        }),
    )
    const panel = buildCloudPanel({ sync: fake.sync, credentials: () => null })
    const retry = one(panel.root, "cloud-retry")
    panel.paint({ kind: "error" })

    retry.fire("click")
    retry.fire("click")
    expect(fake.retryCalls()).toBe(1)
    expect(retry.getAttribute("aria-disabled")).toBe("true")
    expect(retry.classList.contains("is-hidden")).toBe(false)

    release()
    await flush()
    expect(retry.getAttribute("aria-disabled")).toBeNull()
    expect(retry.classList.contains("is-hidden")).toBe(false)

    fake.setStatus({ kind: "error" })
    retry.fire("click")
    expect(fake.retryCalls()).toBe(2)
    release()
    await flush()
    expect(retry.classList.contains("is-hidden")).toBe(false)
    expect(retry.getAttribute("aria-disabled")).toBeNull()
  })
})
