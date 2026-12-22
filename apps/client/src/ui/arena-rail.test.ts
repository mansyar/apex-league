/**
 * Arena Settings rail docking (FR-4, AC-4): the helper moves the HUD rail
 * onto an open arena overlay and restores it after the overlay without
 * weakening modal background isolation.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { dockArenaRail, restoreArenaRail } from "./arena-rail"

class FakeElement {
  children: FakeElement[] = []
  parent: FakeElement | null = null
  className = ""
  attributes: Record<string, string> = {}

  constructor(className = "") {
    this.className = className
  }

  get parentElement(): FakeElement | null {
    return this.parent
  }

  get classList() {
    const classes = (): string[] =>
      this.className.split(" ").filter((token) => token.length > 0)
    return {
      contains: (token: string): boolean => classes().includes(token),
      add: (token: string): void => {
        if (!classes().includes(token)) {
          this.className = [...classes(), token].join(" ")
        }
      },
    }
  }

  get inert(): boolean {
    return "inert" in this.attributes
  }

  set inert(value: boolean) {
    if (value) this.attributes.inert = ""
    else delete this.attributes.inert
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }

  removeAttribute(name: string): void {
    delete this.attributes[name]
  }

  private detach(): void {
    if (!this.parent) return
    this.parent.children = this.parent.children.filter(
      (child) => child !== this,
    )
    this.parent = null
  }

  appendChild(node: FakeElement): FakeElement {
    node.detach()
    node.parent = this
    this.children.push(node)
    return node
  }

  after(node: FakeElement): void {
    const parent = this.parent
    if (!parent) return
    node.detach()
    const index = parent.children.indexOf(this)
    node.parent = parent
    parent.children.splice(index + 1, 0, node)
  }

  querySelector(selector: string): FakeElement | null {
    if (selector === ":scope > .hud-rail") {
      return (
        this.children.find((child) =>
          child.className.split(" ").includes("hud-rail"),
        ) ?? null
      )
    }
    if (selector === ".hud-rail") {
      const walk = (node: FakeElement): FakeElement | null => {
        for (const child of node.children) {
          if (child.className.split(" ").includes("hud-rail")) return child
          const nested = walk(child)
          if (nested) return nested
        }
        return null
      }
      return walk(this)
    }
    return null
  }
}

const realDocument = globalThis.document
let app: FakeElement
let overlay: FakeElement
let rail: FakeElement

beforeAll(() => {
  globalThis.document = {
    querySelector: (selector: string) =>
      selector === ".hud-rail" ? app.querySelector(selector) : null,
  } as unknown as Document
})

afterAll(() => {
  globalThis.document = realDocument
})

function setup(overlayOpen = false): void {
  app = new FakeElement("app")
  rail = new FakeElement("hud-rail rail")
  rail.inert = true
  rail.setAttribute("aria-hidden", "true")
  overlay = new FakeElement(
    overlayOpen ? "cup-overlay" : "cup-overlay is-hidden",
  )
  const other = new FakeElement("compass-wrap")
  app.appendChild(rail)
  app.appendChild(other)
  app.appendChild(overlay)
}

function asElement(node: FakeElement): HTMLElement {
  return node as unknown as HTMLElement
}

describe("arena rail docking helper", () => {
  test("dock moves the rail inside the overlay and clears inert state", () => {
    setup()
    dockArenaRail(asElement(overlay))
    expect(rail.parentElement).toBe(overlay)
    expect(overlay.children).toContain(rail)
    expect(app.children).not.toContain(rail)
    expect(rail.inert).toBe(false)
    expect(rail.getAttribute("aria-hidden")).toBeNull()
    // Idempotent while already docked.
    dockArenaRail(asElement(overlay))
    expect(overlay.children.filter((child) => child === rail)).toHaveLength(1)
  })

  test("restore moves the rail back after the overlay and clears inert state", () => {
    setup()
    dockArenaRail(asElement(overlay))
    restoreArenaRail(asElement(overlay))
    expect(rail.parentElement).toBe(app)
    expect(app.children.indexOf(rail)).toBe(app.children.indexOf(overlay) + 1)
    expect(overlay.children).not.toContain(rail)
    expect(rail.inert).toBe(false)
    expect(rail.getAttribute("aria-hidden")).toBeNull()
    // No-op when the rail was never docked or is already restored.
    restoreArenaRail(asElement(overlay))
    expect(rail.parentElement).toBe(app)
  })

  test("restore onto a still-open overlay keeps the rail isolated", () => {
    setup(true)
    dockArenaRail(asElement(overlay))
    expect(rail.inert).toBe(false)
    restoreArenaRail(asElement(overlay))
    expect(rail.parentElement).toBe(app)
    expect(app.children.indexOf(rail)).toBe(app.children.indexOf(overlay) + 1)
    expect(rail.inert).toBe(true)
    expect(rail.getAttribute("aria-hidden")).toBe("true")
  })

  test("explicit keepIsolated override controls the restored state", () => {
    setup(true)
    dockArenaRail(asElement(overlay))
    restoreArenaRail(asElement(overlay), { keepIsolated: false })
    expect(rail.inert).toBe(false)
    expect(rail.getAttribute("aria-hidden")).toBeNull()
  })

  test("restore leaves a rail that is merely elsewhere in the overlay alone", () => {
    setup()
    const nested = new FakeElement("nested")
    overlay.appendChild(nested)
    nested.appendChild(rail)
    restoreArenaRail(asElement(overlay))
    expect(rail.parentElement).toBe(nested)
  })
})
