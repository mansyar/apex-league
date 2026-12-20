/**
 * Give-up dialog semantics (A11Y-4): the root owns role, modal state and the
 * accessible name; the card is only layout.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { buildGiveupModal } from "./giveup"

class FakeElement {
  children: FakeElement[] = []
  attributes: Record<string, string> = {}
  className = ""
  textContent = ""
  type = ""
  id = ""
  classList: { add: (...tokens: string[]) => void }

  constructor(className = "") {
    this.className = className
    this.classList = {
      add: (...tokens: string[]): void => {
        const seen = new Set(this.className.split(" ").filter(Boolean))
        for (const token of tokens) seen.add(token)
        this.className = [...seen].join(" ")
      },
    }
  }

  append(...nodes: FakeElement[]): void {
    this.children.push(...nodes)
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null
  }
}

const realDocument = globalThis.document

beforeAll(() => {
  globalThis.document = {
    createElement: (tag: string) => new FakeElement(tag),
  } as unknown as Document
})

afterAll(() => {
  globalThis.document = realDocument
})

describe("give-up dialog", () => {
  test("the root carries the dialog semantics, not the card", () => {
    const refs = buildGiveupModal()
    const root = refs.root as unknown as FakeElement
    const card = root.children[0]
    expect(card).toBeDefined()

    expect(root.getAttribute("role")).toBe("dialog")
    expect(root.getAttribute("aria-modal")).toBe("true")
    expect(root.getAttribute("aria-labelledby")).toBe("cup-giveup-title")

    expect(card?.getAttribute("role")).toBeNull()
    expect(card?.getAttribute("aria-modal")).toBeNull()
    expect(card?.getAttribute("aria-labelledby")).toBeNull()
  })

  test("the labelled id resolves to the visible title", () => {
    const refs = buildGiveupModal()
    const root = refs.root as unknown as FakeElement
    const card = root.children[0]
    const title = card?.children[1]
    const labelledBy = root.getAttribute("aria-labelledby") ?? ""
    expect(title?.id).toBe(labelledBy)
    expect(title?.textContent).toBe("Walk away?")
  })

  test("the Espresso card keeps the forfeit copy and action pair", () => {
    const refs = buildGiveupModal()
    const root = refs.root as unknown as FakeElement
    const card = root.children[0]
    expect(card?.className).toBe("cup-giveup-card")
    expect(card?.children[0]?.className).toBe("cup-giveup-tab")
    expect(card?.children[0]?.textContent).toBe("Forfeit")
    expect(card?.children[3]?.className).toBe("cup-giveup-row")
    expect(card?.children[3]?.children[0]?.textContent).toBe(
      "Stay in the bracket",
    )
    expect(card?.children[3]?.children[1]?.textContent).toBe("Give up")
    expect(card?.children[3]?.children[1]?.className).toContain(
      "cup-cta-danger",
    )
  })
})
