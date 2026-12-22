import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import type { ArenaStyle } from "../camera/types"
import { buildLabPanel, LAB_CAMERAS } from "./panel"

/** Minimal DOM stand-in for the presentational Move Lab panel builder. */
class FakeElement {
  tagName: string
  children: FakeElement[] = []
  className = ""
  textContent: string | null = null
  value = ""
  type = ""
  label = ""
  checked = false
  dataset: Record<string, string> = {}

  constructor(tag = "div") {
    this.tagName = tag.toUpperCase()
  }

  append(...nodes: FakeElement[]): void {
    this.children.push(...nodes)
  }
}

const realDocument = globalThis.document

describe("Move Lab camera selector", () => {
  beforeEach(() => {
    globalThis.document = {
      createElement: (tag: string): FakeElement => new FakeElement(tag),
    } as unknown as Document
  })

  afterEach(() => {
    globalThis.document = realDocument
  })

  test("offers Spectator alongside Broadcast and Cinematic", () => {
    const styles: readonly ArenaStyle[] = LAB_CAMERAS.map(({ style }) => style)
    expect(styles).toEqual(["broadcast", "cinematic", "spectator"])
    expect(LAB_CAMERAS.find(({ style }) => style === "spectator")?.label).toBe(
      "Spectator",
    )
  })

  test("renders every LAB_CAMERAS entry as a camera option", () => {
    const refs = buildLabPanel([])
    const options = Array.from(refs.camera.children) as HTMLOptionElement[]
    expect(options.map((option) => option.value)).toEqual([
      "broadcast",
      "cinematic",
      "spectator",
    ])
    expect(options.map((option) => option.textContent)).toEqual([
      "Broadcast",
      "Cinematic",
      "Spectator",
    ])
  })
})
