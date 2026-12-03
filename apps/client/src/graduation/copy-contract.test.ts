/**
 * Retirement copy contract (spec FR-3, FR-4): every Hall of Fame surface reads
 * the one verb and the full term from `graduation/copy`, no player-facing
 * string says "Graduate"/"graduating"/"graduated", and no surface abbreviates
 * "Hall of Fame". These are source-seam assertions: the rendered wording is
 * pinned by the co-located copy tests.
 */
import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import {
  confirmCopy,
  confirmLabel,
  HALL_OF_FAME,
  hatchFailureCopy,
  RETIRE_VERB,
} from "./copy"

const SRC = join(import.meta.dir, "..")
const SURFACES = [
  "graduation/flow.ts",
  "graduation/hall.ts",
  "graduation/nursery.ts",
  "hud/copy-cup.ts",
  "hud/copy-growth.ts",
  "hud/dock.ts",
  "hud/plates-lineage.ts",
  "handbook/raising.ts",
]

/** Every non-test module under the client source tree. */
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) sourceFiles(path, out)
    else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
      out.push(path)
    }
  }
  return out
}

/** The text of every double-quoted or template literal in a module. */
function literals(source: string): string[] {
  return [...source.matchAll(/"([^"\n]*)"|`([^`]*)`/g)].map(
    (match) => match[1] ?? match[2] ?? "",
  )
}

/**
 * A lowercase slug: a module specifier, class name, cue id, or asset path.
 * Those are internal names (the spec keeps `graduation` as one), never read by
 * a player, so the sweep must not treat them as copy.
 */
const TECHNICAL_LITERAL = /^[a-z0-9@/._:-]+$/

/**
 * A class list: space-separated lowercase slugs with at least one hyphen, e.g.
 * "starter-overlay graduation-overlay". Also a DOM hook, never read by a player.
 */
const CLASS_LIST = /^(?=.*-)[a-z0-9@/._:-]+(?: [a-z0-9@/._:-]+)+$/

/** The literals a player could actually read. */
function playerLiterals(source: string): string[] {
  return literals(source).filter(
    (text) => !TECHNICAL_LITERAL.test(text) && !CLASS_LIST.test(text),
  )
}

/**
 * Every literal in the given files that matches `pattern`. The surface sweeps
 * read unfiltered literals — a standalone `"retired"` is copy, not a slug —
 * while the tree-wide sweep keeps `playerLiterals` for internal names.
 */
function literalHits(
  paths: string[],
  pattern: RegExp,
  extract: (source: string) => string[] = playerLiterals,
): string[] {
  return paths.flatMap((path) =>
    extract(readFileSync(path, "utf8"))
      .filter((text) => pattern.test(text))
      .map((text) => `${path}: ${text}`),
  )
}

// Identifier-shaped literals are filtered from the tree-wide sweep, so word
// guards suffice: standalone and hyphenated prose forms both still match.
const RETIRED_WORDS = /(?<![\w])graduat(e|es|ed|ing|ion)(?![\w])/i
const RETIRE_WORDS = /\bRetire\b|\bretire\b|\bretiring\b|\bretired\b/
const ABBREVIATED_HALL = /\bHall\b(?! of Fame)/

describe("retirement copy contract (FR-3, FR-4)", () => {
  test("no player-facing string says Graduate in any case or inflection", () => {
    expect(literalHits(sourceFiles(SRC), RETIRED_WORDS)).toEqual([])
  })

  test("no Hall surface re-types the retirement verb", () => {
    const surfaces = SURFACES.map((path) => join(SRC, path))
    expect(literalHits(surfaces, RETIRE_WORDS, literals)).toEqual([])
  })

  test("no Hall surface abbreviates the term", () => {
    const surfaces = SURFACES.map((path) => join(SRC, path))
    expect(literalHits(surfaces, ABBREVIATED_HALL, literals)).toEqual([])
  })

  test("no Hall surface re-types the full term", () => {
    // Any mention inside a literal counts — a bare value, a sentence, or a
    // template — so only the imported constant may carry the term.
    const offenders = SURFACES.map((path) => join(SRC, path)).filter((path) =>
      literals(readFileSync(path, "utf8")).some((text) =>
        text.includes("Hall of Fame"),
      ),
    )
    expect(offenders).toEqual([])
  })

  test("the confirm and refusal speak from the exported verb and term", () => {
    expect(confirmLabel("Ember Drake")).toBe(`${RETIRE_VERB} Ember Drake`)
    expect(confirmCopy("Ember Drake")).toBe(
      `Ember Drake has had a full career. ${RETIRE_VERB} Ember Drake to the ${HALL_OF_FAME} and pass a stat floor to the next egg?`,
    )
    expect(hatchFailureCopy("invalid-pair")).toBe(
      `That pairing is no longer in the ${HALL_OF_FAME} — pick again.`,
    )
  })
})
