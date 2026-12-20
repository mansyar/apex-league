/**
 * Trainer-cloud dialog contract (FR-4, FR-5, FR-7): the panel is unreachable
 * in the default UI-regression build because `VITE_API_ORIGIN` is unset, so
 * pin its dialog wiring and Retry control with a tiny DOM harness beside the
 * source contract.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { cloudQueueLine, cloudStatusLine, signInFailureLine } from "./copy"
import { buildCloudPanel } from "./panel"
import type { CloudStatus, CloudSync, SignInResult } from "./sync"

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

function inside(node: unknown, root: FakeElement): boolean {
  let current: FakeElement | null = node instanceof FakeElement ? node : null
  while (current !== null) {
    if (current === root) return true
    current = current.parent
  }
  return false
}

function findFirst(root: FakeElement, tagName: string): FakeElement | null {
  if (root.tagName === tagName) return root
  for (const child of root.children) {
    const found = findFirst(child, tagName)
    if (found !== null) return found
  }
  return null
}

const CREDS = { id: "trn_abc", name: "Ana", passphrase: "kestrel-42" }

function fakeSync(initial: CloudStatus) {
  let current = initial
  let retryCalls = 0
  let retryImpl: () => Promise<void> = async () => undefined
  let signInImpl: () => Promise<SignInResult> = async () => ({ ok: true })
  const listeners: Array<(status: CloudStatus) => void> = []
  const setStatus = (next: CloudStatus): void => {
    current = next
    for (const listener of [...listeners]) listener(next)
  }
  const sync: CloudSync = {
    start: async () => undefined,
    signIn: async () => signInImpl(),
    createTrainer: async () => ({ ok: true }),
    signOut: () => undefined,
    noteLocalWrite: () => undefined,
    retry: () => {
      retryCalls += 1
      setStatus({ kind: "syncing" })
      return retryImpl().finally(() => {
        if (current.kind === "syncing") setStatus({ kind: "error" })
      })
    },
    queueGhost: () => undefined,
    queuedPushes: () => 0,
    adoptWith: () => undefined,
    subscribe: (listener) => {
      listeners.push(listener)
      return () => {
        const at = listeners.indexOf(listener)
        if (at !== -1) listeners.splice(at, 1)
      }
    },
    status: () => current,
  }
  return {
    sync,
    setStatus,
    setRetry(next: () => Promise<void>): void {
      retryImpl = next
    },
    setSignIn(next: () => Promise<SignInResult>): void {
      signInImpl = next
    },
    retryCalls: (): number => retryCalls,
  }
}

function panelWith(
  fake: ReturnType<typeof fakeSync>,
  credentials: () => typeof CREDS | null = () => CREDS,
) {
  const panel = buildCloudPanel({ sync: fake.sync, credentials })
  fake.sync.subscribe((status) => panel.paint(status))
  return panel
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
    expect(panelSource).toMatch(/chip\(\{\s*label: "Retry",/)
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
    const panel = panelWith(fake, () => CREDS)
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
    const panel = panelWith(fake, () => CREDS)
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

  test("a retry in flight keeps Retry visible and focus in the dialog (F2)", async () => {
    const fake = fakeSync({ kind: "error" })
    let release: () => void = () => undefined
    fake.setRetry(
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        }),
    )
    const panel = panelWith(fake, () => CREDS)
    const retry = one(panel.root, "cloud-retry")
    panel.paint({ kind: "error" })
    retry.focus()
    const doc = globalThis.document as unknown as {
      activeElement: FakeElement | null
    }
    expect(doc.activeElement).toBe(retry)

    retry.fire("click")
    await flush()
    expect(retry.classList.contains("is-hidden")).toBe(false)
    expect(retry.getAttribute("aria-disabled")).toBe("true")
    expect(doc.activeElement).toBe(retry)

    fake.setStatus({ kind: "synced", at: 1 })
    release()
    await flush()
    expect(retry.classList.contains("is-hidden")).toBe(true)
    expect(retry.getAttribute("aria-disabled")).toBeNull()
    expect(doc.activeElement).not.toBe(retry)
    expect(doc.activeElement).not.toBe(body)
    expect(
      inside(doc.activeElement, panel.root as unknown as FakeElement),
    ).toBe(true)
  })

  test("wears the Espresso sheet, kit fields and a state-driven sync card", () => {
    const fake = fakeSync({ kind: "synced", at: 1 })
    const panel = panelWith(fake, () => CREDS)
    panel.open()
    expect(one(panel.root, "cloud-box")).toBeTruthy()
    expect(nodesIn(panel.root, "sheet-kicker")[0]?.textContent).toBe("Account")
    expect(nodesIn(panel.root, "sheet-sub")[0]?.textContent).toContain(
      "Pick a passphrase",
    )
    expect(nodesIn(panel.root, "kit-field")).toHaveLength(3)
    expect(nodesIn(panel.root, "kit-input")).toHaveLength(3)
    const card = one(panel.root, "cloud-sync-card")
    expect(card.dataset.sync).toBe("synced")
    expect(nodesIn(panel.root, "cloud-notice")).toHaveLength(1)
    panel.paint({ kind: "error" })
    expect(card.dataset.sync).toBe("error")
  })

  test("the pending queue reads in words inside its own notice box", () => {
    const fake = fakeSync({ kind: "offline" })
    const panel = buildCloudPanel({
      sync: fake.sync,
      credentials: () => CREDS,
      queued: () => 2,
    })
    panel.paint({ kind: "offline" })
    const queue = one(panel.root, "cloud-queue")
    expect(queue.hidden).toBe(false)
    expect(queue.textContent).toBe(cloudQueueLine(2))
    panel.paint({ kind: "synced", at: 1 })
  })

  test("signed out, a failed sign-in keeps its copy and offers no Retry (F6)", async () => {
    const fake = fakeSync({ kind: "error" })
    fake.setSignIn(async () => ({ ok: false, reason: "offline" }))
    const panel = panelWith(fake, () => null)
    panel.paint({ kind: "error" })
    const retry = one(panel.root, "cloud-retry")
    expect(retry.classList.contains("is-hidden")).toBe(true)

    const form = findFirst(panel.root as unknown as FakeElement, "FORM")
    expect(form).not.toBeNull()
    form?.fire("submit")
    await flush()
    expect(one(panel.root, "cloud-status").textContent).toBe(
      signInFailureLine("offline"),
    )
    expect(one(panel.root, "cloud-status").textContent).not.toBe(
      cloudStatusLine({ kind: "error" }),
    )
    expect(retry.classList.contains("is-hidden")).toBe(true)
  })
})
