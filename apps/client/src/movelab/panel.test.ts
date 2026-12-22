import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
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
    expect(refs.camera.value).toBe("broadcast")
  })

  test("driver applies the initial selection and every camera change", () => {
    const lab = readFileSync(join(import.meta.dir, "lab.ts"), "utf8")
    expect(lab).toMatch(
      /scene\.setArenaCameraStyle\(\s*refs\.camera\.value as Parameters<SceneHandle\["setArenaCameraStyle"\]>\[0\],\s*\)/,
    )
    expect(lab).toContain(
      'refs.camera.addEventListener("change", applyCameraStyle)',
    )
    expect(lab).toMatch(/applyCameraStyle\(\)\s*cast\(lastSeeds\)/)
  })
})
