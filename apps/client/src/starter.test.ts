/**
 * Starter draft screen (Draft Day clearing ceremony): renders the open-clearing
 * header and bottom dock with three partner cards, removes duplicate species
 * names, separates select/preview from explicit CTA commit, supports keyboard
 * navigation, and ignores locked entries.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { type SpeciesDef, STARTER_SPECIES } from "@apex/sim"
import {
  buildStarterChoice,
  createStarterChoice,
  nextAvailableIndex,
} from "./starter"

type Listener = (event: Record<string, unknown>) => void

class FakeElement {
  tagName: string
  children: FakeElement[] = []
  className = ""
  textContent = ""
  innerHTML = ""
  disabled = false
  hidden = false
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

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null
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

  fire(kind: string, event: Record<string, unknown> = {}): void {
    for (const listener of this.listeners[kind] ?? []) listener(event)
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

function build(speciesList?: readonly SpeciesDef[]): {
  root: FakeElement
  picks: string[]
  previews: string[]
} {
  const picks: string[] = []
  const previews: string[] = []
  const root = new FakeElement()
  const handlers = {
    onChoose: (id: string) => picks.push(id),
    onPreview: (id: string) => previews.push(id),
  }
  if (speciesList) {
    buildStarterChoice(root as unknown as HTMLElement, handlers, speciesList)
  } else {
    createStarterChoice(root as unknown as HTMLElement, handlers)
  }
  return { root, picks, previews }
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

function expectsFocus(node: FakeElement | null): void {
  const active = (
    globalThis.document as unknown as { activeElement: FakeElement | null }
  ).activeElement
  expect(active).toBe(node)
  expect(node?.focused).toBe(true)
}

describe("Draft Day starter clearing ceremony", () => {
  test("renders open-clearing header + bottom dock without duplicate names and focuses CTA", () => {
    const { root, previews, picks } = build()
    expect(one(root, "starter-overlay")).toBeDefined()
    expect(one(root, "starter-head")).toBeDefined()
    expect(one(root, "starter-dock")).toBeDefined()
    const detail = one(root, "starter-detail")
    expect(detail).toBeDefined()
    expect(detail.getAttribute("aria-live")).toBe("polite")
    expect(detail.getAttribute("aria-atomic")).toBe("true")
    expect(one(root, "starter-kicker").textContent).toBe("Draft day")
    expect(one(root, "starter-heading").textContent).toBe(
      "Choose your first partner",
    )

    const grid = one(root, "starter-grid")
    expect(grid.getAttribute("role")).toBe("group")
    expect(grid.children).toHaveLength(3)
    grid.children.forEach((card, index) => {
      const species = STARTER_SPECIES[index]
      if (!species) throw new Error("missing species fixture")
      expect(card.classList.contains("starter-card")).toBe(true)
      expect(card.type).toBe("button")
      expect(one(card, "starter-card-el").textContent).toBe(species.element)
      expect(one(card, "starter-card-el").textContent).not.toContain("·")
      expect(one(card, "starter-name").textContent).toBe(species.displayName)
      expect(card.getAttribute("aria-pressed")).toBe(
        index === 0 ? "true" : "false",
      )
    })

    const ctaButton = one(root, "starter-cta")
    expectsFocus(ctaButton)
    expect(one(root, "kit-cta-label").textContent).toBe(
      "Begin with Ember Drake",
    )
    expect(previews).toEqual(["fire_drake"])
    expect(picks).toEqual([])
  })

  test("pointerenter previews without changing selection; pointerleave reverts; click/focus select and CTA commits", () => {
    const { root, picks, previews } = build()
    const grid = one(root, "starter-grid")
    const [first, second, third] = grid.children
    if (!first || !second || !third) throw new Error("missing starter cards")

    // Clicking a card selects it without committing.
    second.fire("click")
    expect(picks).toEqual([])
    expect(previews).toEqual(["fire_drake", "plant_ox"])
    expect(second.classList.contains("is-selected")).toBe(true)
    expect(second.getAttribute("aria-pressed")).toBe("true")
    expect(first.classList.contains("is-selected")).toBe(false)
    expect(first.getAttribute("aria-pressed")).toBe("false")
    expect(one(root, "kit-cta-label").textContent).toBe("Begin with Bramble Ox")
    const secondSpecies = STARTER_SPECIES[1]
    if (!secondSpecies) throw new Error("missing second species")
    expect(one(root, "starter-detail-flavor").textContent).toBe(
      secondSpecies.flavor,
    )

    // Re-selecting/hovering the active card does not spam onPreview.
    second.fire("pointerenter")
    second.fire("focus")
    expect(previews).toEqual(["fire_drake", "plant_ox"])
    expect(picks).toEqual([])

    // Hovering a third card previews it WITHOUT changing committed selection,
    // aria-pressed, .is-selected, detail readout, or CTA label.
    third.fire("pointerenter")
    expect(previews).toEqual(["fire_drake", "plant_ox", "water_axolotl"])
    expect(second.classList.contains("is-selected")).toBe(true)
    expect(second.getAttribute("aria-pressed")).toBe("true")
    expect(third.classList.contains("is-selected")).toBe(false)
    expect(third.getAttribute("aria-pressed")).toBe("false")
    expect(one(root, "kit-cta-label").textContent).toBe("Begin with Bramble Ox")
    expect(one(root, "starter-detail-flavor").textContent).toBe(
      secondSpecies.flavor,
    )

    // Leaving the grid reverts preview back to the selected species.
    grid.fire("pointerleave")
    expect(previews).toEqual([
      "fire_drake",
      "plant_ox",
      "water_axolotl",
      "plant_ox",
    ])

    // Focusing or clicking the third card commits selection and updates UI.
    third.fire("focus")
    expect(previews).toEqual([
      "fire_drake",
      "plant_ox",
      "water_axolotl",
      "plant_ox",
      "water_axolotl",
    ])
    expect(third.classList.contains("is-selected")).toBe(true)
    expect(third.getAttribute("aria-pressed")).toBe("true")
    expect(second.classList.contains("is-selected")).toBe(false)
    expect(second.getAttribute("aria-pressed")).toBe("false")
    expect(one(root, "kit-cta-label").textContent).toBe(
      "Begin with Tide Axolotl",
    )
    expect(one(root, "starter-detail-note").textContent).toBe(
      "Obedient temperament",
    )

    // Hovering another card before clicking CTA still commits selected.id.
    first.fire("pointerenter")
    expect(previews.at(-1)).toBe("fire_drake")
    expect(one(root, "kit-cta-label").textContent).toBe(
      "Begin with Tide Axolotl",
    )
    one(root, "starter-cta").fire("click")
    expect(picks).toEqual(["water_axolotl"])
  })

  test("arrow keys cycle across available cards and move focus", () => {
    const { root, previews, picks } = build()
    const [first, second, third] = one(root, "starter-grid").children
    if (!first || !second || !third) throw new Error("missing starter cards")

    let prevented = 0
    const makeKey = (key: string) => ({
      key,
      preventDefault: () => {
        prevented++
      },
    })

    first.fire("keydown", makeKey("ArrowRight"))
    expectsFocus(second)
    expect(second.getAttribute("aria-pressed")).toBe("true")
    expect(previews).toEqual(["fire_drake", "plant_ox"])

    second.fire("keydown", makeKey("ArrowDown"))
    expectsFocus(third)
    expect(previews).toEqual(["fire_drake", "plant_ox", "water_axolotl"])

    third.fire("keydown", makeKey("ArrowRight"))
    expectsFocus(first)
    expect(previews).toEqual([
      "fire_drake",
      "plant_ox",
      "water_axolotl",
      "fire_drake",
    ])

    first.fire("keydown", makeKey("ArrowLeft"))
    expectsFocus(third)
    third.fire("keydown", makeKey("ArrowUp"))
    expectsFocus(second)
    expect(prevented).toBe(5)
    expect(picks).toEqual([])
  })

  test("locked cards stay disabled, never preview or commit, and are skipped by arrow keys", () => {
    const lockedMiddle: SpeciesDef[] = STARTER_SPECIES.map((species, index) =>
      index === 1 ? { ...species, available: false } : species,
    )
    const { root, previews, picks } = build(lockedMiddle)
    const [first, second, third] = one(root, "starter-grid").children
    if (!first || !second || !third) throw new Error("missing starter cards")

    expect(second.disabled).toBe(true)
    expect(second.classList.contains("locked")).toBe(true)
    expect(second.getAttribute("aria-disabled")).toBe("true")
    expect(second.getAttribute("aria-pressed")).toBe("false")

    second.fire("pointerenter")
    second.fire("focus")
    second.fire("click")
    expect(previews).toEqual(["fire_drake"])
    expect(picks).toEqual([])

    first.fire("keydown", { key: "ArrowRight", preventDefault: () => {} })
    expectsFocus(third)
    expect(previews).toEqual(["fire_drake", "water_axolotl"])

    expect(nextAvailableIndex(lockedMiddle, 0, 1)).toBe(2)
    expect(nextAvailableIndex(lockedMiddle, 2, -1)).toBe(0)
  })
})
