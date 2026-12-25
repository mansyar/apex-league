/**
 * The ghost board section (FR-4, AC-4): badge, team/score preview, and Fight
 * per fightable row; quiet notes for version-skewed, empty, stale, and
 * unreachable states. A tiny DOM harness stands in for the browser, matching
 * the board panel suite's precedent.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { getMove, SIM_VERSION } from "@apex/sim"
import type { GhostBoardEntry, GhostPreview } from "../cloud/api"
import {
  GHOST_EMPTY_COPY,
  GHOST_EMPTY_HINT,
  GHOST_ERROR_COPY,
  GHOST_SECTION_TITLE,
  GHOST_STALE_COPY,
  GHOST_VERSION_COPY,
  ghostPreviewLine,
} from "./copy"
import { buildGhostSection } from "./ghost-section"

type Listener = (event: Record<string, unknown>) => void

class FakeElement {
  tagName: string
  children: FakeElement[] = []
  className = ""
  textContent: string | null = null
  style: {
    display: string
    setProperty: (name: string, value: string) => void
  } = {
    display: "",
    setProperty: () => {},
  }
  attributes: Record<string, string> = {}
  listeners: Record<string, Listener[]> = {}
  hidden = false
  title = ""
  classList: {
    add: (...tokens: string[]) => void
    remove: (...tokens: string[]) => void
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
      remove: (...tokens: string[]): void => {
        const gone = new Set(tokens)
        this.className = parts()
          .filter((part) => !gone.has(part))
          .join(" ")
      },
      contains: (token: string): boolean => parts().includes(token),
    }
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }

  addEventListener(kind: string, listener: Listener): void {
    const known = this.listeners[kind] ?? []
    known.push(listener)
    this.listeners[kind] = known
  }

  append(...nodes: FakeElement[]): void {
    this.children.push(...nodes)
  }

  replaceChildren(...nodes: FakeElement[]): void {
    this.children = [...nodes]
  }

  fire(kind: string, event: Record<string, unknown> = {}): void {
    for (const listener of this.listeners[kind] ?? []) {
      listener({ target: this, ...event })
    }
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
    if (
      node.className
        .split(" ")
        .filter((part) => part.length > 0)
        .includes(className)
    ) {
      found.push(node)
    }
    for (const child of node.children) walk(child)
  }
  for (const child of fakeOf(root).children) walk(child)
  return found
}

function ghostPreview(overrides: Partial<GhostPreview> = {}): GhostPreview {
  return {
    simVersion: SIM_VERSION,
    seed: 424242,
    day: 12,
    round: 3,
    player: {
      name: "Ember",
      element: "fire",
      kit: ["spark", "flame_charge", "cinder_shot", "blaze_bolt"],
    },
    ...overrides,
  }
}

function entry(
  name: string,
  rank: number,
  ghost: GhostPreview = ghostPreview(),
): GhostBoardEntry {
  return { rank, trainerId: `trn_${name}`, name, updatedAt: 7, ghost }
}

describe("ghost board section", () => {
  // The preview resolves the contender's kit the way the section does, so
  // this pins the wiring (the kit rides along) without pinning the sim's
  // display names twice.
  const kitNames = ["spark", "flame_charge", "cinder_shot", "blaze_bolt"].map(
    (id) => getMove(id)?.displayName ?? id,
  )

  test("live rows wear the badge, preview, and a Fight button in served order", () => {
    const section = buildGhostSection(() => {})
    section.paint({
      kind: "live",
      entries: [entry("Ada", 1), entry("Bea", 1)],
    })
    const rows = nodesIn(section.element, "board-ghost-row")
    expect(rows.length).toBe(2)
    expect(rows.map((row) => row.children[0]?.textContent)).toEqual(["1", "1"])
    // The fake DOM harness keeps textContent per node instead of
    // concatenating it like a real browser, so the preview reads off the
    // main node's own children: trainer name, then champion preview.
    expect(
      nodesIn(section.element, "board-ghost-main").map((main) =>
        main.children.map((cell) => cell.textContent),
      ),
    ).toEqual([
      ["Ada", ghostPreviewLine("Ember", 12, 3, kitNames)],
      ["Bea", ghostPreviewLine("Ember", 12, 3, kitNames)],
    ])
    // the badge and preview keep their own nodes, and the static badge uses kit-badge (not kit-tab).
    const badges = nodesIn(section.element, "board-ghost-badge")
    expect(badges.length).toBe(2)
    for (const badge of badges) {
      expect(badge.classList.contains("kit-badge")).toBe(true)
      expect(badge.classList.contains("kit-tab")).toBe(false)
      expect(badge.attributes["aria-label"]).toBe("Ghost rival")
    }
    expect(nodesIn(section.element, "board-ghost-crest").length).toBe(2)
    expect(nodesIn(section.element, "board-fight").length).toBe(2)
  })

  test("a Fight click hands the whole entry back", () => {
    const seen: GhostBoardEntry[] = []
    const rows = entry("Ada", 2)
    const section = buildGhostSection((found) => seen.push(found))
    section.paint({ kind: "live", entries: [rows] })
    nodesIn(section.element, "board-fight")[0]?.fire("click")
    expect(seen).toEqual([rows])
  })

  test("a version-skewed champion lists with the quiet note and no button", () => {
    const section = buildGhostSection(() => {
      throw new Error("skipped rows must not fight")
    })
    section.paint({
      kind: "live",
      entries: [entry("Cy", 3, ghostPreview({ simVersion: SIM_VERSION + 1 }))],
    })
    const rows = nodesIn(section.element, "board-ghost-row")
    expect(rows.length).toBe(1)
    expect(rows[0]?.className).toContain("is-stale")
    expect(rows[0]?.children[0]?.textContent).toBe("3")
    expect(
      nodesIn(section.element, "board-ghost-main").map((main) =>
        main.children.map((cell) => cell.textContent),
      ),
    ).toEqual([["Cy", GHOST_VERSION_COPY]])
    expect(nodesIn(section.element, "board-fight").length).toBe(0)
  })

  test("a snapshot serves the last board with the stale note", () => {
    const section = buildGhostSection(() => {})
    section.paint({
      kind: "snapshot",
      entries: [entry("Ada", 1)],
      fetchedAt: Date.now(),
    })
    expect(nodesIn(section.element, "board-ghost-row").length).toBe(1)
    const text =
      nodesIn(section.element, "board-ghost-status")[0]?.textContent ?? ""
    // The stale note names the last rivals and stamps how stale.
    expect(text).toContain(GHOST_STALE_COPY)
    expect(text).toMatch(/Updated (just now|\d+ min ago)\./)
  })

  test("an unreachable board is a calm line, and an empty one is words", () => {
    const section = buildGhostSection(() => {})
    section.paint({ kind: "unavailable" })
    expect(nodesIn(section.element, "board-ghost-row").length).toBe(0)
    expect(nodesIn(section.element, "board-ghost-status")[0]?.textContent).toBe(
      GHOST_ERROR_COPY,
    )

    section.paint({ kind: "live", entries: [] })
    const empty = nodesIn(section.element, "board-empty")[0]
    expect(empty?.classList.contains("kit-empty")).toBe(true)
    expect(empty?.hidden).toBe(false)
    expect(nodesIn(empty, "kit-empty-message")[0]?.textContent).toBe(
      GHOST_EMPTY_COPY,
    )
    expect(nodesIn(empty, "kit-empty-hint")[0]?.textContent).toBe(
      GHOST_EMPTY_HINT,
    )
    // A repaint clears the rows wholesale: no stale ghost buttons linger.
    expect(nodesIn(section.element, "board-fight").length).toBe(0)
  })

  test("the section names itself like the score boards do", () => {
    const section = buildGhostSection(() => {})
    expect(
      nodesIn(section.element, "board-category-title")[0]?.textContent,
    ).toBe(GHOST_SECTION_TITLE)
  })
})
