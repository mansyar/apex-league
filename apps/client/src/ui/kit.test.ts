import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"
import { badge, emptyState, pipStates } from "./kit"

class FakeElement {
  tagName: string
  className = ""
  textContent: string | null = null
  title = ""
  children: FakeElement[] = []
  attributes: Record<string, string> = {}
  classList: {
    add: (...tokens: string[]) => void
    contains: (token: string) => boolean
  }

  constructor(tag: string) {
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

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }
}

describe("pipStates", () => {
  test("full pips up to ap, empty for the rest of the base slots", () => {
    expect(pipStates(3, 5)).toEqual(["full", "full", "full", "empty", "empty"])
  })

  test("zero ap means every base slot is empty", () => {
    expect(pipStates(0, 3)).toEqual(["empty", "empty", "empty"])
  })

  test("full ap means every base slot is full", () => {
    expect(pipStates(3, 3)).toEqual(["full", "full", "full"])
  })

  test("bonus pips append after the base slots", () => {
    expect(pipStates(1, 3, 2)).toEqual([
      "full",
      "empty",
      "empty",
      "bonus",
      "bonus",
    ])
  })

  test("no bonus appends nothing", () => {
    expect(pipStates(2, 4, 0)).toHaveLength(4)
  })
})

describe("badge and emptyState primitives", () => {
  const realDocument = globalThis.document

  beforeAll(() => {
    globalThis.document = {
      createElement: (tag: string) => new FakeElement(tag),
    } as unknown as Document
  })

  afterAll(() => {
    globalThis.document = realDocument
  })

  test("badge builds a static span with semantic tone classes and no interactive role", () => {
    const neutral = badge("Baby") as unknown as FakeElement
    expect(neutral.tagName).toBe("SPAN")
    expect(neutral.className).toBe("kit-badge")
    expect(neutral.textContent).toBe("Baby")
    expect(neutral.attributes.role).toBeUndefined()
    expect(neutral.attributes.tabindex).toBeUndefined()

    for (const tone of ["outline", "accent", "gold"] as const) {
      const node = badge(tone, tone, {
        className: "surface-tag",
        ariaLabel: `Status: ${tone}`,
        title: `Info: ${tone}`,
      }) as unknown as FakeElement
      expect(node.tagName).toBe("SPAN")
      expect(node.classList.contains("kit-badge")).toBe(true)
      expect(node.classList.contains(`is-${tone}`)).toBe(true)
      expect(node.classList.contains("surface-tag")).toBe(true)
      expect(node.attributes["aria-label"]).toBe(`Status: ${tone}`)
      expect(node.title).toBe(`Info: ${tone}`)
      expect(node.attributes.role).toBeUndefined()
      expect(node.attributes.tabindex).toBeUndefined()
    }
  })

  test("emptyState renders message with optional eyebrow, hint, tag, and className", () => {
    const bare = emptyState("Nothing here yet.") as unknown as FakeElement
    expect(bare.tagName).toBe("DIV")
    expect(bare.className).toBe("kit-empty")
    expect(bare.children.map((node) => node.className)).toEqual([
      "kit-empty-message",
    ])
    expect(bare.children[0]?.textContent).toBe("Nothing here yet.")

    const full = emptyState("No rivals yet.", {
      tag: "li",
      eyebrow: "Quiet bracket",
      hint: "Cup champions appear after they sync.",
      className: "board-empty extra-hook",
    }) as unknown as FakeElement
    expect(full.tagName).toBe("LI")
    expect(full.classList.contains("kit-empty")).toBe(true)
    expect(full.classList.contains("board-empty")).toBe(true)
    expect(full.classList.contains("extra-hook")).toBe(true)
    expect(full.children.map((node) => node.className)).toEqual([
      "kit-empty-eyebrow",
      "kit-empty-message",
      "kit-empty-hint",
    ])
    expect(full.children.map((node) => node.textContent)).toEqual([
      "Quiet bracket",
      "No rivals yet.",
      "Cup champions appear after they sync.",
    ])
  })

  test("kit.css defines .kit-badge and .kit-empty using tokens only and no interactive affordances", () => {
    const css = readFileSync(join(import.meta.dir, "kit.css"), "utf8")
    expect(css).toContain(".kit-badge {")
    expect(css).toContain(".kit-badge.is-outline")
    expect(css).toContain(".kit-badge.is-accent")
    expect(css).toContain(".kit-badge.is-gold")
    expect(css).toContain(".kit-empty {")
    expect(css).toContain(".kit-empty-eyebrow")
    expect(css).toContain(".kit-empty-message")
    expect(css).toContain(".kit-empty-hint")
    // Zero raw hex colors in kit.css.
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    // Static badges never carry hover, focus, pointer cursor, or transitions.
    expect(css).not.toMatch(/\.kit-badge[^{]*:(?:hover|focus)/)
    expect(css).not.toMatch(/\.kit-badge\s*\{[^}]*cursor\s*:/)
    expect(css).not.toMatch(/\.kit-badge\s*\{[^}]*transition\s*:/)
  })

  test("surface overrides keep .kit-empty dashed frame and .kit-badge specificity", () => {
    const hallCss = readFileSync(
      join(import.meta.dir, "..", "graduation-ceremony.css"),
      "utf8",
    )
    const hallEmpty = hallCss.match(/\.hall-entry\.is-empty\s*\{([^}]*)\}/)
    expect(hallEmpty?.[1]).toContain("border-style: dashed;")
    expect(hallEmpty?.[1]).toContain("border-radius: var(--radius-sm);")

    const nurseryCss = readFileSync(
      join(import.meta.dir, "..", "nursery.css"),
      "utf8",
    )
    expect(nurseryCss).not.toMatch(/(?:^|\n)\.nursery-trait\s*\{/)
    const traitRule = nurseryCss.match(
      /\.kit-badge\.is-outline\.nursery-trait\s*\{([^}]*)\}/,
    )
    expect(traitRule?.[1]).toContain("border-color: var(--espresso-line-soft);")
    expect(traitRule?.[1]).toContain("background: var(--espresso-wash);")
    expect(traitRule?.[1]).toContain("color: var(--espresso-mist);")
  })

  test("no static read-only badge uses kit-tab or tab() outside mock/", () => {
    const clientSrc = join(import.meta.dir, "..")
    const hits: string[] = []
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        const rel = relative(clientSrc, full).replace(/\\/g, "/")
        if (entry.isDirectory()) {
          if (rel === "mock") continue
          walk(full)
          continue
        }
        if (!entry.name.endsWith(".ts") || entry.name.endsWith(".test.ts")) {
          continue
        }
        if (rel === "ui/kit.ts") continue
        const src = readFileSync(full, "utf8")
        const lines = src.split("\n")
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i] ?? ""
          if (!/\bkit-tab\b|\btab\(/.test(line)) continue
          // Only genuinely interactive tab/toggle controls may wear kit-tab.
          if (
            rel === "creature-detail.ts" &&
            line.includes('button.classList.add("kit-tab", "detail-tab")')
          ) {
            continue
          }
          if (
            rel === "handbook.ts" &&
            line.includes('button.classList.add("kit-tab", "handbook-tab")')
          ) {
            continue
          }
          if (
            rel === "graduation/nursery-parts.ts" &&
            line.includes("nursery-species-option")
          ) {
            continue
          }
          hits.push(`${rel}:${i + 1}: ${line.trim()}`)
        }
      }
    }
    walk(clientSrc)
    expect(hits).toEqual([])
  })
})
