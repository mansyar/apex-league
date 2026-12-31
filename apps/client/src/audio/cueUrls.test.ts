import { describe, expect, test } from "bun:test"
import { readdirSync } from "node:fs"
import { join } from "node:path"
import { BED_SCENES } from "./beds"
import type { AnyCueId } from "./cueUrls"
import { CUE_IDS } from "./cueUrls"

function findOggFiles(dir: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) found.push(...findOggFiles(full))
    else if (entry.name.endsWith(".ogg")) found.push(full)
  }
  return found
}

describe("cueUrls and procedural audio truth", () => {
  test("the table covers exactly the battle + care + presentation cue unions", () => {
    // Declared here as literals: if either union grows, this list fails
    // first and the missing row is added to the table.
    const all: AnyCueId[] = [
      "melee-hit",
      "melee-hit-calm",
      "hit-plate",
      "hit-plate-calm",
      "fire",
      "fire-calm",
      "ko",
      "ko-bell",
      "verdict-0",
      "verdict-1",
      "care-feed",
      "care-rest",
      "care-treat",
      "care-play",
      "care-pet",
      "dawn-chime",
      "ui-navigate",
      "ui-navigate-calm",
      "ui-confirm",
      "ui-confirm-calm",
      "cup-transition",
      "cup-transition-calm",
      "evolution",
      "evolution-calm",
      "graduation",
      "graduation-calm",
    ]
    expect([...CUE_IDS].sort()).toEqual([...all].sort())
  })

  test("every cue id and bed scene is documented in CREDITS.md as procedural synthesis", async () => {
    const audioDir = join(import.meta.dir, "..", "..", "public", "audio")
    const credits = await Bun.file(join(audioDir, "CREDITS.md")).text()
    expect(credits.toLowerCase()).toContain("procedural")
    expect(credits.toLowerCase()).toContain("web audio")
    for (const id of [...CUE_IDS, ...BED_SCENES]) {
      expect(
        credits.includes(`\`${id}\``),
        `${id} missing from CREDITS.md`,
      ).toBe(true)
    }
  })

  test("zero legacy .ogg files remain under apps/client/public/audio/", () => {
    const audioDir = join(import.meta.dir, "..", "..", "public", "audio")
    expect(findOggFiles(audioDir)).toEqual([])
  })

  test("zero non-test audio modules contain .ogg string literals", async () => {
    const entries = readdirSync(import.meta.dir, { withFileTypes: true })
    const tsFiles = entries
      .filter(
        (e) =>
          e.isFile() && e.name.endsWith(".ts") && !e.name.endsWith(".test.ts"),
      )
      .map((e) => join(import.meta.dir, e.name))
    expect(tsFiles.length).toBeGreaterThan(0)
    const oggLiteral = /["'`][^"'`]*\.ogg[^"'`]*["'`]/
    for (const file of tsFiles) {
      const raw = await Bun.file(file).text()
      const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")
      expect(
        oggLiteral.test(code),
        `${file} must not contain .ogg string literals`,
      ).toBe(false)
    }
  })
})
