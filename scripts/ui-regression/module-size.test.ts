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
 * The 16 KB cap for the UI-regression harness: a script module that grows past
 * it has stopped owning one concern. This guard walks the whole harness tree
 * recursively, so a helper module anywhere under `scripts/ui-regression/` fails
 * on the same run that adds it.
 *
 * The rule is raw byte size, not line count. Only co-located test suites
 * (`*.test.ts`, `*.test.tsx`) are exempt, including this guard itself. There is
 * no allowlist by name and no per-folder exception.
 */
const CAP_BYTES = 16 * 1024

const HARNESS_DIR = import.meta.dir

const SOURCE_EXTENSIONS = /\.(ts|tsx|mts)$/

type ModuleFile = { path: string; bytes: number }

function isModule(name: string): boolean {
  return SOURCE_EXTENSIONS.test(name) && !name.includes(".test.")
}

/**
 * Every non-test module under `HARNESS_DIR`, recursively, with its raw byte
 * size. Paths are relative to the harness root and always use `/`, so the
 * report reads the same on every platform.
 */
function moduleFiles(dir: string = HARNESS_DIR, prefix = ""): ModuleFile[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    const full = join(dir, entry.name)
    // Follow the target, not the dirent, so a linked folder is still walked.
    if (statSync(full).isDirectory()) return moduleFiles(full, rel)
    return isModule(entry.name)
      ? [{ path: rel, bytes: statSync(full).size }]
      : []
  })
}

/**
 * One line per offender: path, size, and how far over the cap it sits, largest
 * first so the worst module is the first thing a reviewer reads.
 */
function offenders(files: readonly ModuleFile[]): string[] {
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
function capReport(files: readonly ModuleFile[]): string | null {
  const lines = offenders(files)
  if (lines.length === 0) return null
  return [
    `${lines.length} ui-regression module(s) exceed the ${CAP_BYTES} B cap. Split each one along the seams it already has:`,
    ...lines.map((line) => `  ${line}`),
    `The cap counts raw bytes, not lines. Only *.test.ts and *.test.tsx are exempt.`,
  ].join("\n")
}

describe("ui-regression module size cap", () => {
  test("walks every non-test module under scripts/ui-regression", () => {
    const files = moduleFiles()
    // An empty or non-recursive scan would pass this suite silently.
    expect(files.length).toBeGreaterThan(15)
    expect(files.map((file) => file.path)).toContain("run.ts")
    expect(files.map((file) => file.path)).toContain("actions.ts")
    expect(files.some((file) => file.path.endsWith(".test.ts"))).toBe(false)
    expect(files.map((file) => file.path)).not.toContain("module-size.test.ts")
  })

  test("every non-test module is at most 16 KB", () => {
    const report = capReport(moduleFiles())
    expect(report).toBeNull()
  })

  test("accepts a module exactly at the cap and flags one byte over", () => {
    expect(
      capReport([{ path: "fixture/edge.ts", bytes: CAP_BYTES }]),
    ).toBeNull()
    expect(capReport([{ path: "fixture/over.ts", bytes: CAP_BYTES + 1 }])).toBe(
      [
        `1 ui-regression module(s) exceed the ${CAP_BYTES} B cap. Split each one along the seams it already has:`,
        `  fixture/over.ts — ${CAP_BYTES + 1} B (1 B over the ${CAP_BYTES} B cap)`,
        `The cap counts raw bytes, not lines. Only *.test.ts and *.test.tsx are exempt.`,
      ].join("\n"),
    )
  })

  test("reports every offender largest first", () => {
    const report = capReport([
      { path: "a/small.ts", bytes: CAP_BYTES + 10 },
      { path: "b/largest.ts", bytes: CAP_BYTES + 900 },
      { path: "c/fine.ts", bytes: 100 },
    ])
    expect(report?.split("\n").slice(1, 3)).toEqual([
      `  b/largest.ts — ${CAP_BYTES + 900} B (900 B over the ${CAP_BYTES} B cap)`,
      `  a/small.ts — ${CAP_BYTES + 10} B (10 B over the ${CAP_BYTES} B cap)`,
    ])
  })

  test("negative control: nested oversized modules fail, tests stay exempt", () => {
    // A temp folder keeps the fixture out of the repo: a killed run cannot leave
    // an offender behind, and a read-only checkout still runs the control.
    const dir = mkdtempSync(join(tmpdir(), "apex-ui-guard-"))
    const nested = join(dir, "nested")
    const nestedName = "oversized.ts"
    const nestedPath = join(nested, nestedName)
    const testPath = join(dir, "exempt.test.ts")
    try {
      mkdirSync(nested)
      writeFileSync(
        nestedPath,
        `// Negative-control fixture for module-size.test.ts. Never shipped.\nexport const PAD = "${"x".repeat(CAP_BYTES)}"\n`,
      )
      writeFileSync(
        testPath,
        `// Exempt oversized test fixture.\nexport const PAD = "${"x".repeat(CAP_BYTES * 2)}"\n`,
      )
      const bytes = statSync(nestedPath).size
      expect(bytes).toBeGreaterThan(CAP_BYTES)
      const files = moduleFiles(dir)
      expect(files.map((file) => file.path)).toEqual([`nested/${nestedName}`])
      const report = capReport(files)
      expect(report).not.toBeNull()
      expect(report).toContain(`nested/${nestedName}`)
      expect(report).not.toContain("exempt.test.ts")
      expect(report).toContain(`${bytes} B`)
      expect(report).toContain(`${bytes - CAP_BYTES} B over`)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
    expect(existsSync(dir)).toBe(false)
  })
})
