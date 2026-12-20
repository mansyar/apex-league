/**
 * Starter draft screen (Espresso Trailkeeper Phase 4): the sheet renders the
 * three partner cards with truthful element/move data, cards still pick in
 * one gesture, and the footer CTA mirrors and confirms the previewed card.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createStarterChoice } from "./starter"

type Listener = (event: Record<string, unknown>) => void

class FakeElement {
  tagName: string
  children: FakeElement[] = []
  className = ""
  textContent = ""
  innerHTML = ""
  disabled = false
  type = ""
  focused = false
  style = { setProperty: () => {} }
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

  append(...nodes: (FakeElement | string)[]): void {
    for (const node of nodes) {
      if (node instanceof FakeElement) this.children.push(node)
    }
  }

  appendChild(node: FakeElement): FakeElement {
    this.children.push(node)
    return node
  }

  addEventListener(kind: string, listener: Listener): void {
    const known = this.listeners[kind] ?? []
    known.push(listener)
    this.listeners[kind] = known
  }

  fire(kind: string): void {
    for (const listener of this.listeners[kind] ?? []) listener({})
  }

  focus(): void {
    this.focused = true
    ;(
      globalThis.document as unknown as { activeElement: FakeElement | null }
    ).activeElement = this
  }

  querySelector(selector: string): FakeElement | null {
    const wantClass = selector.startsWith(".") ? selector.slice(1) : null
    const wantTag = selector.startsWith(".") ? null : selector.toUpperCase()
    const visit = (node: FakeElement): FakeElement | null => {
      if (wantClass && node.classList.contains(wantClass)) return node
      if (wantTag && node.tagName === wantTag) return node
      for (const child of node.children) {
        const hit = visit(child)
        if (hit) return hit
      }
      return null
    }
    for (const child of this.children) {
      const hit = visit(child)
      if (hit) return hit
    }
    return null
  }
}

const realDocument = globalThis.document

beforeAll(() => {
  globalThis.document = {
    activeElement: null,
    createElement: (tag: string) => new FakeElement(tag),
  } as unknown as Document
})

afterAll(() => {
  globalThis.document = realDocument
})

function build(): {
  root: FakeElement
  picks: string[]
} {
  const picks: string[] = []
  const root = new FakeElement()
  createStarterChoice(root as unknown as HTMLElement, {
    onChoose: (id) => picks.push(id),
  })
  return { root, picks }
}

function one(root: FakeElement, className: string): FakeElement {
  const walk = (node: FakeElement): FakeElement | null => {
    if (node.classList.contains(className)) return node
    for (const child of node.children) {
      const found = walk(child)
      if (found) return found
    }
    return null
  }
  const found = walk(root)
  if (!found) throw new Error(`missing .${className}`)
  return found
}

describe("Espresso starter draft", () => {
  test("renders the draft-day sheet, three cards and focuses the first card", () => {
    const { root } = build()
    expect(one(root, "starter-overlay")).toBeDefined()
    expect(one(root, "starter-kicker").textContent).toBe("Draft day")
    expect(one(root, "starter-heading").textContent).toBe(
      "Choose your first partner",
    )
    const grid = one(root, "starter-grid")
    expect(grid.children).toHaveLength(3)
    for (const card of grid.children) {
      expect(card.classList.contains("starter-card")).toBe(true)
      expect(card.type).toBe("button")
      expect(one(card, "starter-name").textContent.length).toBeGreaterThan(0)
      expect(one(card, "starter-card-el").textContent).toContain("·")
    }
    expectsFocus(grid.children[0] ?? null)
    expect(one(root, "starter-cta")).toBeDefined()
    expect(one(root, "kit-cta-label").textContent).toBe(
      "Begin with Ember Drake",
    )
  })

  test("a card click still picks immediately and the CTA confirms the preview", () => {
    const { root, picks } = build()
    const grid = one(root, "starter-grid")
    const first = grid.children[0]
    const second = grid.children[1]
    if (!first || !second) throw new Error("missing starter cards")
    first.fire("click")
    expect(picks).toEqual(["fire_drake"])
    second.fire("pointerenter")
    expect(one(root, "kit-cta-label").textContent).toBe("Begin with Bramble Ox")
    expect(second.classList.contains("is-selected")).toBe(true)
    expect(first.classList.contains("is-selected")).toBe(false)
    one(root, "starter-cta").fire("click")
    expect(picks).toEqual(["fire_drake", "plant_ox"])
    second.fire("click")
    expect(picks).toEqual(["fire_drake", "plant_ox", "plant_ox"])
  })
})

function expectsFocus(node: FakeElement | null): void {
  const active = (
    globalThis.document as unknown as { activeElement: FakeElement | null }
  ).activeElement
  expect(active).toBe(node)
  expect(node?.focused).toBe(true)
}
