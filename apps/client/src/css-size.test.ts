import { describe, expect, test } from "bun:test"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

/**
 * The 16 KB raw-byte cap for client CSS. A stylesheet that grows past it has
 * stopped owning one screen or primitive seam. The guard walks the whole
 * client source tree recursively, so a new oversized file anywhere under
 * `src/` fails on the same run that adds it.
 *
 * The rule is raw file bytes (`statSync().size`), not lines, so CRLF and
 * Windows paths cannot hide an offender. Only co-located test stylesheets
 * (`*.test.css`) are exempt; there is no allowlist by name.
 */
const CAP_BYTES = 16 * 1024

const SRC_DIR = import.meta.dir

type StyleFile = { path: string; bytes: number }

function isStylesheet(name: string): boolean {
  return name.endsWith(".css") && !name.includes(".test.")
}

/**
 * Every non-test stylesheet under `dir`, recursively, with its raw byte size.
 * Paths are relative to `src/` and always use `/`, so the report reads the
 * same on every platform.
 */
function styleFiles(dir: string = SRC_DIR, prefix = ""): StyleFile[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    const full = join(dir, entry.name)
    // Follow the target, not the dirent, so a linked folder is still walked.
    if (statSync(full).isDirectory()) return styleFiles(full, rel)
    return isStylesheet(entry.name)
      ? [{ path: rel, bytes: statSync(full).size }]
      : []
  })
}

/**
 * One line per offender: path, size, and how far over the cap it sits, largest
 * first so the worst stylesheet is the first thing a reviewer reads.
 */
function offenders(files: readonly StyleFile[]): string[] {
  return files
    .filter((file) => file.bytes > CAP_BYTES)
    .sort((a, b) => b.bytes - a.bytes)
    .map(
      (file) =>
        `${file.path} — ${file.bytes} B (${file.bytes - CAP_BYTES} B over the ${CAP_BYTES} B cap)`,
    )
}

/**
 * The full failure report, or `null` when the tree is clean. Both the real
 * assertion and the negative control call this, so the control proves the
 * rule the guard actually enforces.
 */
function capReport(files: readonly StyleFile[]): string | null {
  const lines = offenders(files)
  if (lines.length === 0) return null
  return [
    `${lines.length} client stylesheet(s) exceed the ${CAP_BYTES} B cap. Split each one along the screen or primitive seam it already has:`,
    ...lines.map((line) => `  ${line}`),
    `The cap counts raw bytes, not lines. Only *.test.css files are exempt.`,
  ].join("\n")
}

describe("client stylesheet size cap", () => {
  test("walks every non-test stylesheet under apps/client/src", () => {
    const files = styleFiles()
    // An empty or non-recursive scan would pass this suite silently.
    expect(files.length).toBeGreaterThan(10)
    expect(files.some((file) => file.path.includes("/"))).toBe(true)
    const paths = files.map((file) => file.path)
    expect(paths).toContain("base.css")
    expect(paths).toContain("ranch.css")
    expect(paths).toContain("spar.css")
    expect(paths).toContain("ui/kit.css")
    expect(paths).toContain("ui/tokens.css")
    expect(paths.some((path) => path.endsWith(".test.css"))).toBe(false)
  })

  test("every non-test stylesheet is at most 16 KB", () => {
    const report = capReport(styleFiles())
    expect(report).toBeNull()
  })

  test("accepts a stylesheet exactly at the cap and flags one byte over", () => {
    expect(
      capReport([{ path: "fixture/edge.css", bytes: CAP_BYTES }]),
    ).toBeNull()
    expect(
      capReport([{ path: "fixture/over.css", bytes: CAP_BYTES + 1 }]),
    ).toBe(
      [
        `1 client stylesheet(s) exceed the ${CAP_BYTES} B cap. Split each one along the screen or primitive seam it already has:`,
        `  fixture/over.css — ${CAP_BYTES + 1} B (1 B over the ${CAP_BYTES} B cap)`,
        `The cap counts raw bytes, not lines. Only *.test.css files are exempt.`,
      ].join("\n"),
    )
  })

  test("reports every offender largest first", () => {
    const report = capReport([
      { path: "a/small.css", bytes: CAP_BYTES + 10 },
      { path: "b/largest.css", bytes: CAP_BYTES + 900 },
      { path: "c/fine.css", bytes: 100 },
    ])
    expect(report?.split("\n").slice(1, 3)).toEqual([
      `  b/largest.css — ${CAP_BYTES + 900} B (900 B over the ${CAP_BYTES} B cap)`,
      `  a/small.css — ${CAP_BYTES + 10} B (10 B over the ${CAP_BYTES} B cap)`,
    ])
  })

  test("exempts *.test.css while still walking nested folders", () => {
    const dir = mkdtempSync(join(tmpdir(), "apex-css-guard-"))
    try {
      writeFileSync(join(dir, "edge.css"), "x".repeat(CAP_BYTES))
      const nested = join(dir, "nested")
      mkdirSync(nested)
      writeFileSync(
        join(nested, "oversized.test.css"),
        "x".repeat(CAP_BYTES + 50),
      )
      writeFileSync(join(nested, "fine.css"), "x".repeat(100))
      const files = styleFiles(dir, "fixture")
      expect(files.map((file) => file.path).sort()).toEqual([
        "fixture/edge.css",
        "fixture/nested/fine.css",
      ])
      expect(files.every((file) => !file.path.endsWith(".test.css"))).toBe(true)
      expect(capReport(files)).toBeNull()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
    expect(existsSync(dir)).toBe(false)
  })

  test("negative control: an oversized nested stylesheet is rejected, then removed", () => {
    const dir = mkdtempSync(join(tmpdir(), "apex-css-guard-"))
    try {
      const nested = mkdtempSync(join(dir, "nested-"))
      const name = "oversized.css"
      const path = join(nested, name)
      writeFileSync(
        path,
        `/* Negative-control fixture. Never shipped. */\r\n${"x".repeat(CAP_BYTES)}`,
      )
      const bytes = statSync(path).size
      expect(bytes).toBeGreaterThan(CAP_BYTES)
      const files = styleFiles(dir, "fixture")
      const rel = files.find((file) => file.path.endsWith(`/${name}`))
      expect(rel).toBeDefined()
      expect(rel?.bytes).toBe(bytes)
      const report = capReport(files)
      expect(report).not.toBeNull()
      expect(report).toContain(`fixture/${nested.split(/[\\/]/).pop()}/${name}`)
      expect(report).toContain(`${bytes} B`)
      expect(report).toContain(`${bytes - CAP_BYTES} B over`)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
    expect(existsSync(dir)).toBe(false)
  })
})
