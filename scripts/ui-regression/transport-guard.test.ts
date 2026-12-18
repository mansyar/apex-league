import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"

const harnessDir = import.meta.dir
const repoRoot = resolve(harnessDir, "../..")

function readHarness(name: string): string {
  return readFileSync(resolve(harnessDir, name), "utf8")
}

function walkHarness(dir: string, prefix = ""): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory())
      found.push(...walkHarness(join(dir, entry.name), rel))
    else found.push(rel)
  }
  return found
}

const entries = walkHarness(harnessDir)
const sourceFiles = entries.filter(
  (name) => name.endsWith(".ts") && !name.endsWith(".test.ts"),
)

describe("harness transport guards", () => {
  test("no harness source drives a child process or a CLI transport", () => {
    const forbidden: { label: string; pattern: RegExp }[] = [
      { label: "spawnSync", pattern: /\bspawnSync\b/ },
      { label: "Bun.spawn", pattern: /\bBun\.spawn\b/ },
      { label: "Bun.$", pattern: /\bBun\.\$/ },
      { label: "child_process", pattern: /node:child_process/ },
      {
        label: "bare child_process",
        pattern: /["']child_process["']/,
      },
      { label: "playwright-cli", pattern: /playwright-cli/ },
      { label: "@playwright/cli", pattern: /@playwright\/cli/ },
      { label: "run-code", pattern: /\brun-code\b/ },
      { label: "--filename", pattern: /--filename\b/ },
      {
        label: "browser CLI import",
        pattern: /from\s+["']\.\.\/browser\/cli["']/,
      },
    ]
    expect(sourceFiles.length).toBeGreaterThan(8)
    for (const name of sourceFiles) {
      const source = readHarness(name)
      for (const rule of forbidden) {
        expect(`${name}:${source.match(rule.pattern)?.[0] ?? "clean"}`).toBe(
          `${name}:clean`,
        )
      }
    }
  })

  test("no generated probe or action snippet files exist or are written", () => {
    expect(entries.filter((name) => name.endsWith(".js"))).toEqual([])
    const run = readHarness("run.ts")
    const writes = run.match(/writeFileSync\(/g) ?? []
    expect(writes.length).toBe(2)
    expect(run).toContain("writeFileSync(reportFile")
    expect(run).toContain("writeFileSync(a11yFile")
    expect(run).not.toMatch(/["'`][^"'`]*\.js["'`]/)
    for (const name of sourceFiles) {
      const source = readHarness(name)
      expect(source).not.toMatch(/\bACTION_FILES\b/)
      expect(source).not.toMatch(/\bSPAR_ACTION_FILES\b/)
      expect(source).not.toMatch(/\bPROBE_FILE\b/)
      expect(source).not.toMatch(/\bACTION_FILE\b/)
      expect(source).not.toMatch(/\bA11Y_PROBE_FILE\b/)
      expect(source).not.toMatch(/\bRANCH_PROBE_FILE\b/)
      expect(source).not.toMatch(/\bSPAR_PROBE_FILE\b/)
    }
  })

  test("the harness uses the local Playwright library and an in-process server", () => {
    const browser = readHarness("browser.ts")
    expect(browser).toContain('import("playwright")')
    const server = readHarness("server.ts")
    expect(server).toContain("Bun.serve(")
    expect(server).not.toMatch(/\bBun\.spawn\b|\bspawnSync\b/)
    const packageJson = JSON.parse(
      readFileSync(resolve(repoRoot, "package.json"), "utf8"),
    ) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    expect(packageJson.dependencies?.playwright).toBeUndefined()
    expect(packageJson.devDependencies?.playwright).toBeString()
  })

  test("the deploy smoke seam stays intact", () => {
    const smoke = readFileSync(resolve(harnessDir, "../smoke/smoke.ts"), "utf8")
    expect(smoke).toContain('from "../browser/cli"')
    expect(smoke).toContain("resolveCli")
    const cli = readFileSync(resolve(harnessDir, "../browser/cli.ts"), "utf8")
    expect(cli).toContain("Bun.spawnSync")
    expect(cli).toContain("playwright-cli")
    const serve = readFileSync(resolve(harnessDir, "../smoke/serve.ts"), "utf8")
    expect(serve).toContain("export function startStaticServer")
  })
})
