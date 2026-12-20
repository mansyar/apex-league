/**
 * Graduation dialog names (A11Y-3): both shells take their title id from the
 * caller, so `aria-labelledby` resolves to the visible heading instead of
 * leaving the dialog unnamed.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { buildHall } from "./hall"
import { modalShell } from "./modal"

class FakeElement {
  children: FakeElement[] = []
  attributes: Record<string, string> = {}
  className = ""
  textContent = ""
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

function findById(node: FakeElement, id: string): FakeElement | null {
  if (node.id === id) return node
  for (const child of node.children) {
    const found = findById(child, id)
    if (found) return found
  }
  return null
}

beforeAll(() => {
  globalThis.document = {
    createElement: (tag: string) => new FakeElement(tag),
  } as unknown as Document
})

afterAll(() => {
  globalThis.document = realDocument
})

describe("graduation dialog names", () => {
  test("each shell's aria-labelledby resolves to its own title", () => {
    const confirm = modalShell("graduation-confirm-title")
    confirm.title.textContent = "Retire Ember Drake?"
    const hall = modalShell("hall-of-fame-title")
    hall.title.textContent = "Hall of Fame"

    for (const shell of [confirm, hall]) {
      const labelledBy = shell.root.getAttribute("aria-labelledby")
      expect(labelledBy).toBe(shell.title.id)
      expect(
        findById(shell.root as unknown as FakeElement, labelledBy ?? ""),
      ).toBe(shell.title as unknown as FakeElement)
    }
    expect(confirm.title.id).not.toBe(hall.title.id)
  })

  test("each shell renders the Espresso header with kicker, title and copy", () => {
    const shell = modalShell("header-title")
    shell.kicker.textContent = "Legacy"
    shell.title.textContent = "Ember Drake"
    const box = (shell.root as unknown as FakeElement)
      .children[0] as FakeElement
    const head = box.children[0] as FakeElement
    expect(head.className).toBe("sheet-head")
    const copy = head.children[0] as FakeElement
    expect(copy.children.map((node) => node.textContent)).toEqual([
      "Legacy",
      "Ember Drake",
      "",
    ])
  })

  test("the production Hall shell uses its own title id", () => {
    const hall = buildHall()
    const labelledBy = hall.root.getAttribute("aria-labelledby")
    expect(labelledBy).toBe("hall-of-fame-title")
    expect(
      findById(hall.root as unknown as FakeElement, labelledBy ?? ""),
    ).toBe(hall.title as unknown as FakeElement)
    expect(hall.title.textContent).toBe("Hall of Fame")
  })

  test("the graduation flow wires the confirm shell to its title id", () => {
    const flow = readFileSync(join(import.meta.dir, "flow.ts"), "utf8")
    expect(flow).toContain('modalShell("graduation-confirm-title")')
  })
})
