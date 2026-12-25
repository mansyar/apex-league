/**
 * Behavioral empty-state and badge transitions for Hall of Fame (Champions +
 * Scalps) and Nursery hatch preview (AC-2, F3). A tiny DOM stub stands in for
 * the browser, matching the precedent in `modal.test.ts` and `panel.test.ts`.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { BOSSES, type GameState, type RetiredRecord } from "@apex/sim"
import { buildHall, renderHall } from "./hall"
import { buildPreviewContent } from "./nursery-parts"
import { hatchPreview } from "./nursery-vm"

class FakeElement {
  tagName: string
  children: FakeElement[] = []
  attributes: Record<string, string> = {}
  className = ""
  textContent: string | null = null
  innerHTML = ""
  title = ""
  id = ""
  style: {
    color: string
    setProperty: (name: string, value: string) => void
  } = {
    color: "",
    setProperty: () => {},
  }
  classList: {
    add: (...tokens: string[]) => void
    contains: (token: string) => boolean
  }

  constructor(tag = "div") {
    this.tagName = tag.toUpperCase()
    const parts = (): string[] =>
      this.className.split(" ").filter((part) => part.length > 0)
    this.classList = {
      add: (...tokens: string[]): void => {
        const seen = new Set(parts())
        for (const token of tokens) seen.add(token)
        this.className = [...seen].join(" ")
      },
      contains: (token: string): boolean => parts().includes(token),
    }
  }

  append(...nodes: FakeElement[]): void {
    this.children.push(...nodes)
  }

  replaceChildren(...nodes: FakeElement[]): void {
    this.children = [...nodes]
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

function fakeOf(node: unknown): FakeElement {
  return node as unknown as FakeElement
}

function nodesIn(root: unknown, className: string): FakeElement[] {
  const found: FakeElement[] = []
  const walk = (node: FakeElement): void => {
    if (node.classList.contains(className)) found.push(node)
    for (const child of node.children) walk(child)
  }
  walk(fakeOf(root))
  return found
}

function retiredRecord(overrides: Partial<RetiredRecord> = {}): RetiredRecord {
  return {
    name: "Rolo",
    speciesId: "fire_drake",
    archetypeId: "draconic",
    element: "fire",
    stats: { hp: 160, atk: 24, def: 16, spd: 18 },
    trained: { hp: 0, atk: 0, def: 0, spd: 0 },
    cupsWon: 1,
    generation: 0,
    retiredOnDay: 60,
    traits: ["sturdy"],
    parents: [],
    affinity: null,
    branch: "legacy",
    giftEgg: false,
    ...overrides,
  }
}

function hallState(
  hallOfFame: RetiredRecord[],
  bossDefeats: string[],
): GameState {
  return {
    lineage: { hallOfFame },
    bossDefeats,
  } as unknown as GameState
}

describe("Hall of Fame empty and populated transitions", () => {
  test("renders .kit-empty for both Champions and Scalps when empty", () => {
    const view = buildHall()
    renderHall(view, hallState([], []))

    const championEmpties = nodesIn(view.list, "kit-empty")
    expect(championEmpties).toHaveLength(1)
    expect(championEmpties[0]?.tagName).toBe("LI")
    expect(championEmpties[0]?.classList.contains("hall-entry")).toBe(true)
    expect(championEmpties[0]?.classList.contains("is-empty")).toBe(true)
    expect(view.championCount.textContent).toBe("0 champions")

    const scalpEmpties = nodesIn(view.scalpsList, "kit-empty")
    expect(scalpEmpties).toHaveLength(1)
    expect(scalpEmpties[0]?.tagName).toBe("LI")
    expect(scalpEmpties[0]?.classList.contains("hall-entry")).toBe(true)
    expect(scalpEmpties[0]?.classList.contains("is-empty")).toBe(true)
    expect(view.scalpCount.textContent).toBe(
      `0 of ${BOSSES.length} gate bosses`,
    )
  })

  test("replaces .kit-empty with rows and marks scalped bosses with a gold badge", () => {
    const boss = BOSSES[0]
    if (!boss) throw new Error("expected at least one boss")

    const view = buildHall()
    renderHall(view, hallState([], []))
    renderHall(view, hallState([retiredRecord({ cupsWon: 2 })], [boss.id]))

    expect(nodesIn(view.list, "kit-empty")).toHaveLength(0)
    expect(nodesIn(view.list, "hall-entry")).toHaveLength(1)
    expect(view.championCount.textContent).toBe("1 champion")

    expect(nodesIn(view.scalpsList, "kit-empty")).toHaveLength(0)
    expect(nodesIn(view.scalpsList, "hall-entry")).toHaveLength(1)
    expect(view.scalpCount.textContent).toBe(
      `1 of ${BOSSES.length} gate bosses`,
    )

    const badges = nodesIn(view.scalpsList, "hall-entry-side")
    expect(badges).toHaveLength(1)
    expect(badges[0]?.classList.contains("kit-badge")).toBe(true)
    expect(badges[0]?.classList.contains("is-gold")).toBe(true)
    expect(badges[0]?.textContent).toBe("Scalped")
  })
})

describe("Nursery preview empty and populated transitions", () => {
  test("returns .kit-empty when preview is null", () => {
    const nodes = buildPreviewContent(null)
    expect(nodes).toHaveLength(1)
    const empty = fakeOf(nodes[0])
    expect(empty.classList.contains("kit-empty")).toBe(true)
    expect(empty.classList.contains("nursery-preview-empty")).toBe(true)
    expect(nodesIn(empty, "kit-empty-eyebrow")[0]?.textContent).toBe(
      "Hatch preview",
    )
    expect(nodesIn(empty, "kit-empty-message")[0]?.textContent).toBe(
      "Ready for a pairing.",
    )
  })

  test("replaces .kit-empty with populated content including trait badges", () => {
    const rolo = retiredRecord({ name: "Rolo", traits: ["sturdy"] })
    const moss = retiredRecord({
      name: "Moss",
      speciesId: "plant_ox",
      archetypeId: "bovine",
      element: "plant",
      stats: { hp: 180, atk: 20, def: 24, spd: 12 },
      generation: 1,
      traits: ["guarded"],
    })
    const preview = hatchPreview([rolo, moss], "fire_drake", 42, 3)
    if (!preview) throw new Error("expected a hatch preview")

    const nodes = buildPreviewContent(preview)
    const allEmpties = nodes.flatMap((node) => nodesIn(node, "kit-empty"))
    expect(allEmpties).toHaveLength(0)

    const traitBadges = nodes.flatMap((node) => nodesIn(node, "nursery-trait"))
    expect(traitBadges.length).toBeGreaterThanOrEqual(2)
    for (const pill of traitBadges) {
      expect(pill.classList.contains("kit-badge")).toBe(true)
      expect(pill.classList.contains("is-outline")).toBe(true)
      expect(pill.classList.contains("nursery-trait")).toBe(true)
    }
    expect(traitBadges.slice(0, 2).map((pill) => pill.textContent)).toEqual([
      "Sturdy",
      "Guarded",
    ])
  })
})
