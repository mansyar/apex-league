import { describe, expect, test } from "bun:test"
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const REPO_ROOT = resolve(import.meta.dir, "../..")
const CLIENT_DIR = join(REPO_ROOT, "apps/client")

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"))
}

function packageScripts(path: string): Record<string, string> {
  const parsed = readJson(path)
  if (typeof parsed !== "object" || parsed === null || !("scripts" in parsed)) {
    throw new Error(`${path} has no scripts`)
  }
  const scripts = parsed.scripts
  if (typeof scripts !== "object" || scripts === null) {
    throw new Error(`${path} has invalid scripts`)
  }
  const entries = Object.entries(scripts)
  for (const [name, value] of entries) {
    if (typeof value !== "string") throw new Error(`${path} ${name} invalid`)
  }
  return scripts as Record<string, string>
}

function tsconfig(path: string): Record<string, unknown> {
  const parsed = readJson(path)
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(`${path} is not an object`)
  }
  return parsed as Record<string, unknown>
}

function runCheck(cwd: string, project: string) {
  return Bun.spawnSync({
    cmd: [process.execPath, "check", "--no-script", "-p", project],
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  })
}

describe("command contracts", () => {
  const scripts = packageScripts(join(REPO_ROOT, "package.json"))

  test("fast lane excludes voxel fuzz and the phase script points at it", () => {
    const fast = scripts["test:fast"] ?? ""
    expect(fast).toContain("bun test")
    expect(fast).toContain('--path-ignore-patterns="**/fuzz/**"')
    expect(fast).not.toContain("--check")
    expect(scripts["test:phase"]).toBe("bun run test:fast")
  })

  test("full test lane keeps voxel fuzz and verify has one typecheck", () => {
    const full = scripts.test ?? ""
    expect(full).toContain("bun test")
    expect(full).not.toContain("--path-ignore-patterns")
    expect(full).not.toContain("--check")
    expect(scripts["test:fuzz"]).toContain("packages/voxel/src/fuzz")
    expect(scripts["test:fuzz"]).not.toContain("--check")

    const verify = scripts.verify ?? ""
    expect(verify.match(/bun run check\b/g)?.length).toBe(1)
    expect(verify).not.toContain("--check")
    expect(verify).toContain("bun test")
    expect(verify).not.toContain("--path-ignore-patterns")
    expect(verify).toContain("biome check")
    expect(verify).toContain("bun run gate:determinism")
  })

  test("DX scripts exist and root check is a single strict typecheck", () => {
    expect(scripts.lint).toBe("biome check")
    expect(scripts.format).toBe("biome check --write")
    expect(scripts["dev:server"]).toBe("bun scripts/dev/launch.ts server")
    expect(scripts["dev:full"]).toBe("bun scripts/dev/launch.ts full")
    expect(scripts.check).toBe("bun check --no-script")
    expect(existsSync(join(REPO_ROOT, "scripts/dev/launch.ts"))).toBe(true)
  })

  test("root tsconfig references every workspace, test project, and scripts", () => {
    const root = tsconfig(join(REPO_ROOT, "tsconfig.json"))
    const references = root.references
    expect(Array.isArray(references)).toBe(true)
    const paths = new Set(
      (references as Array<{ path?: string }>).map((entry) => entry.path),
    )
    for (const expected of [
      "./apps/client/tsconfig.json",
      "./apps/client/tsconfig.test.json",
      "./apps/server/tsconfig.json",
      "./packages/sim/tsconfig.json",
      "./packages/voxel/tsconfig.json",
      "./scripts/tsconfig.json",
    ]) {
      expect(paths.has(expected)).toBe(true)
    }
  })
})

describe("client type boundary", () => {
  const browserConfig = tsconfig(join(CLIENT_DIR, "tsconfig.json"))
  const testConfig = tsconfig(join(CLIENT_DIR, "tsconfig.test.json"))
  const browserOptions = browserConfig.compilerOptions as {
    types?: string[]
  }
  const testOptions = testConfig.compilerOptions as { types?: string[] }

  test("browser source has no Bun types and excludes tests; tests keep Bun types", () => {
    expect(browserOptions.types).not.toContain("bun")
    expect(testOptions.types).toContain("bun")
    expect(testConfig.include).toContain("src/**/*.test.ts")
    expect(browserConfig.exclude).toContain("src/**/*.test.ts")
  })

  test("Bun globals are rejected in client browser source", () => {
    // A temp fixture keeps the check out of the live tree: a parallel
    // walker of `apps/client/src/` can never race the fixture's lifetime,
    // and a killed run cannot leave it behind.
    const dir = mkdtempSync(join(tmpdir(), "apex-type-boundary-"))
    try {
      writeFileSync(
        join(dir, "fixture.ts"),
        "export const bunVersion = Bun.version\n",
      )
      writeFileSync(
        join(dir, "tsconfig.json"),
        JSON.stringify({
          extends: join(CLIENT_DIR, "tsconfig.json").replaceAll("\\", "/"),
          // Out-of-tree, the inherited `types` entries only resolve against
          // this repo's installed packages.
          compilerOptions: {
            typeRoots: [
              join(REPO_ROOT, "node_modules/@types").replaceAll("\\", "/"),
              join(CLIENT_DIR, "node_modules").replaceAll("\\", "/"),
            ],
          },
          include: ["fixture.ts"],
        }),
      )
      const result = runCheck(dir, "tsconfig.json")
      const output = `${result.stdout.toString()}\n${result.stderr.toString()}`
      expect(result.exitCode).not.toBe(0)
      expect(output).toContain("Cannot find name 'Bun'")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("Bun globals are accepted in client tests", () => {
    const dir = mkdtempSync(join(tmpdir(), "apex-type-boundary-"))
    try {
      writeFileSync(
        join(dir, "fixture.test.ts"),
        "export const bunVersion: string = Bun.version\n",
      )
      writeFileSync(
        join(dir, "tsconfig.json"),
        JSON.stringify({
          extends: join(CLIENT_DIR, "tsconfig.test.json").replaceAll("\\", "/"),
          compilerOptions: {
            typeRoots: [
              join(REPO_ROOT, "node_modules/@types").replaceAll("\\", "/"),
              join(CLIENT_DIR, "node_modules").replaceAll("\\", "/"),
            ],
          },
          include: ["fixture.test.ts"],
        }),
      )
      const result = runCheck(dir, "tsconfig.json")
      const output = `${result.stdout.toString()}\n${result.stderr.toString()}`
      expect(result.exitCode).toBe(0)
      expect(output).not.toContain("Cannot find name 'Bun'")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
