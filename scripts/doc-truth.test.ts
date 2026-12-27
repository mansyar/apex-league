/**
 * Documentation truth guard: living docs must agree with the code and CI
 * sources they describe. Every expected value is derived from its source file
 * or module; nothing here duplicates a constant it is meant to guard.
 *
 * The parser/check helpers are pure and exported so the negative tests can
 * feed them deliberate drift and prove the failure names the responsible
 * files. No network, no clocks, no temp files.
 */
import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { BRANCHES } from "../packages/sim/src/branch-catalog"
import { SAVE_VERSION } from "../packages/sim/src/save/schema"
import { ALL_SPECIES } from "../packages/sim/src/species/catalog"
import { DISCOVERY_SPECIES } from "../packages/sim/src/species/discovery"

const ROOT = join(import.meta.dir, "..")
const WORKFLOWS_DIR = join(ROOT, ".github/workflows")

/**
 * Single canonical production API origin. If it changes, update this constant
 * and the living docs in the same commit.
 */
export const CANONICAL_API_ORIGIN = "https://apex-api.ansyar.dev"
/** Retired host; any case, scheme, path, port, or query mention is drift. */
export const RETIRED_API_HOST = "apex-api.ansyar-world.top"

/** Living docs governed by the origin guard; `conductor/archive/**` is excluded. */
export const LIVING_ORIGIN_DOCS = [
  "README.md",
  "conductor/tech-stack.md",
  "conductor/workflow.md",
  "docs/runbooks/live-pvp-launch.md",
  ".env.example",
  "docs/ops/production-checks.md",
] as const

const RETIRED_HOST_PATTERN = new RegExp(
  RETIRED_API_HOST.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  "i",
)

export type CapArea =
  | "client"
  | "sim"
  | "ui-regression"
  | "css"
  | "server"
  | "voxel"

export const CAP_TEST_FILES: Record<CapArea, string> = {
  client: "apps/client/src/module-size.test.ts",
  sim: "packages/sim/src/module-size.test.ts",
  "ui-regression": "scripts/ui-regression/module-size.test.ts",
  css: "apps/client/src/css-size.test.ts",
  server: "apps/server/src/module-size.test.ts",
  voxel: "packages/voxel/src/module-size.test.ts",
}

const CAP_AREAS = Object.keys(CAP_TEST_FILES) as CapArea[]

function read(rel: string): string {
  return readFileSync(join(ROOT, rel), "utf8")
}

function readWorkflows(): Record<string, string> {
  const workflows: Record<string, string> = {}
  for (const name of readdirSync(WORKFLOWS_DIR).sort()) {
    if (!name.endsWith(".yml")) continue
    workflows[name] = readFileSync(join(WORKFLOWS_DIR, name), "utf8")
  }
  return workflows
}

/** Loads the six living docs from disk for the canonical-origin check. */
export function readLivingOriginDocs(): Record<string, string> {
  const docs: Record<string, string> = {}
  for (const file of LIVING_ORIGIN_DOCS) docs[file] = read(file)
  return docs
}

/**
 * Returns one violation per offending living doc, naming the responsible file.
 * The retired host is matched regardless of case, scheme, path, or query
 * suffix; immutable `conductor/archive/**` history is skipped.
 */
export function checkCanonicalOrigins(docs: Record<string, string>): string[] {
  const reports: string[] = []
  for (const [file, content] of Object.entries(docs)) {
    const normalized = file.replace(/\\/g, "/")
    if (normalized.startsWith("conductor/archive/")) continue
    if (!content.includes(CANONICAL_API_ORIGIN)) {
      reports.push(
        `${file} omits the canonical API origin ${CANONICAL_API_ORIGIN}`,
      )
    }
    if (RETIRED_HOST_PATTERN.test(content)) {
      reports.push(
        `${file} mentions retired API host ${RETIRED_API_HOST} (case/protocol/query variants included)`,
      )
    }
  }
  return reports
}

function livingDocsWith(
  target: string,
  content: string,
): Record<string, string> {
  return { ...readLivingOriginDocs(), [target]: content }
}

/** Bun version literals pinned by each workflow (`bun-version:`). */
export function parseWorkflowBunPins(
  workflows: Record<string, string>,
): Record<string, string[]> {
  const pins: Record<string, string[]> = {}
  for (const [name, source] of Object.entries(workflows)) {
    pins[name] = [
      ...new Set(
        [...source.matchAll(/bun-version:\s*["']?([\d.]+)["']?/g)].map(
          (match) => match[1] ?? "",
        ),
      ),
    ]
  }
  return pins
}

/** Bun version literals documented in README.md, e.g. `Bun 1.4.4`. */
export function readmeBunVersions(readme: string): string[] {
  return [
    ...new Set(
      [
        ...readme.matchAll(/Bun(?:\]\([^)]+\))?\s+(\d+(?:\.\d+)*(?:\+)?)/gi),
      ].map((match) => match[1] ?? ""),
    ),
  ]
}

export function checkBunPins(
  readme: string,
  pins: Record<string, string[]>,
): string | null {
  const entries = Object.entries(pins)
  const missing = entries
    .filter(([, versions]) => versions.length === 0)
    .map(([file]) => file)
  if (missing.length > 0) {
    return `Workflow(s) missing a bun-version pin: ${missing.join(", ")} (.github/workflows/*.yml)`
  }
  const pinned = entries.flatMap(([, versions]) => versions)
  if (pinned.length === 0) {
    return "No bun-version pin found in .github/workflows/*.yml"
  }
  const distinct = [...new Set(pinned)]
  if (distinct.length !== 1) {
    const detail = entries
      .map(([file, versions]) => `${file}: ${versions.join(",") || "none"}`)
      .join(", ")
    return `GitHub workflows disagree on the Bun pin: ${detail}`
  }
  const pin = distinct[0] ?? ""
  const documented = readmeBunVersions(readme)
  if (documented.length === 0) {
    return `README.md documents no Bun version literal; expected Bun ${pin} from .github/workflows/*.yml`
  }
  const wrong = documented.filter((version) => version !== pin)
  if (wrong.length > 0) {
    return `README.md Bun version ${wrong.join(", ")} does not match the workflow pin ${pin} (.github/workflows/*.yml)`
  }
  return null
}

export function readmeSpeciesCount(readme: string): number | null {
  const match = /roster is (\d+) species/i.exec(readme)
  return match?.[1] ? Number(match[1]) : null
}

export function checkSpeciesCount(
  readme: string,
  actual: number,
): string | null {
  const documented = readmeSpeciesCount(readme)
  if (documented === null) {
    return `README.md has no "roster is N species" claim; expected ${actual} from packages/sim/src/species/catalog.ts`
  }
  if (documented !== actual) {
    return `README.md roster count ${documented} does not match ALL_SPECIES.length ${actual} (packages/sim/src/species/catalog.ts)`
  }
  return null
}

export function readmeSaveVersion(readme: string): number | null {
  const match = /migrates?\s+to\s+v(\d+)/i.exec(readme)
  return match?.[1] ? Number(match[1]) : null
}

export function schemaDocSaveVersions(schemaDoc: string): {
  current: number | null
  header: number | null
} {
  const current = /current:\s*(\d+)\s*\(SAVE_VERSION\)/.exec(schemaDoc)?.[1]
  const header = /##\s*`?GameState`?\s+at\s+v(\d+)/.exec(schemaDoc)?.[1]
  return {
    current: current ? Number(current) : null,
    header: header ? Number(header) : null,
  }
}

export function checkSaveVersion(
  readme: string,
  schemaDoc: string,
  actual: number,
): string | null {
  const documented = readmeSaveVersion(readme)
  if (documented !== actual) {
    return `README.md save version ${documented === null ? "missing" : `v${documented}`} does not match SAVE_VERSION ${actual} (packages/sim/src/save/schema.ts; see docs/save-schema.md)`
  }
  if (!readme.includes("docs/save-schema.md")) {
    return "README.md save version is not linked to docs/save-schema.md"
  }
  const doc = schemaDocSaveVersions(schemaDoc)
  if (doc.current !== actual) {
    return `docs/save-schema.md current version ${doc.current === null ? "missing" : `v${doc.current}`} does not match SAVE_VERSION ${actual} (packages/sim/src/save/schema.ts)`
  }
  if (doc.header !== actual) {
    return `docs/save-schema.md GameState header ${doc.header === null ? "missing" : `v${doc.header}`} does not match SAVE_VERSION ${actual} (packages/sim/src/save/schema.ts)`
  }
  return null
}

export function parseCapTestKb(source: string): number | null {
  const match = /const CAP_BYTES = (\d+) \* (\d+)/.exec(source)
  if (!match?.[1] || !match[2]) return null
  return (Number(match[1]) * Number(match[2])) / 1024
}

export function techStackCaps(
  techStack: string,
): Partial<Record<CapArea, number | null>> {
  const lines = techStack.split("\n")
  const caps: Partial<Record<CapArea, number | null>> = {}
  for (const area of CAP_AREAS) {
    const file = CAP_TEST_FILES[area]
    const index = lines.findIndex((candidate) => candidate.includes(file))
    const line = index >= 0 ? lines[index] : undefined
    const own = line ? /(\d+) KB/.exec(line)?.[1] : undefined
    const previousLine = index > 0 ? lines[index - 1] : undefined
    const previous =
      own === undefined && previousLine
        ? /(\d+) KB/.exec(previousLine)?.[1]
        : undefined
    const kb = own ?? previous
    caps[area] = kb ? Number(kb) : null
  }
  return caps
}

type CapClaim = { label: string; area: CapArea; kb: number | null }

function toKb(value: string | undefined): number | null {
  return value ? Number(value) : null
}

export function workflowCapClaims(workflow: string): CapClaim[] {
  const rule =
    /Module size:\*\*[\s\S]*?fails `bun test`\./.exec(workflow)?.[0] ?? ""
  const sharedRule = /\*\*(\d+) KB raw bytes\*\*/.exec(rule)?.[1]
  const serverRule = /`apps\/server` stays at or under \*\*(\d+) KB\*\*/.exec(
    rule,
  )?.[1]
  const voxelRule = /`packages\/voxel` keeps\s+\*\*(\d+) KB\*\*/.exec(rule)?.[1]
  const checklist =
    /Modules stay at or under their cap \((\d+) KB client\/sim\/UI-harness\/CSS, (\d+) KB server, (\d+) KB voxel\)/.exec(
      workflow,
    )
  const shared = toKb(sharedRule)
  const server = toKb(serverRule)
  const voxel = toKb(voxelRule)
  const checklistShared = toKb(checklist?.[1])
  const checklistServer = toKb(checklist?.[2])
  const checklistVoxel = toKb(checklist?.[3])
  return [
    { label: "module rule client", area: "client", kb: shared },
    { label: "module rule sim", area: "sim", kb: shared },
    { label: "module rule UI-harness", area: "ui-regression", kb: shared },
    { label: "module rule CSS", area: "css", kb: shared },
    { label: "module rule server", area: "server", kb: server },
    { label: "module rule voxel", area: "voxel", kb: voxel },
    { label: "checklist client", area: "client", kb: checklistShared },
    { label: "checklist sim", area: "sim", kb: checklistShared },
    {
      label: "checklist UI-harness",
      area: "ui-regression",
      kb: checklistShared,
    },
    { label: "checklist CSS", area: "css", kb: checklistShared },
    { label: "checklist server", area: "server", kb: checklistServer },
    { label: "checklist voxel", area: "voxel", kb: checklistVoxel },
  ]
}

export function checkModuleCaps(
  workflow: string,
  techStack: string,
  caps: Record<CapArea, number | null>,
): string | null {
  const documented = techStackCaps(techStack)
  const claims = workflowCapClaims(workflow)
  for (const area of CAP_AREAS) {
    const file = CAP_TEST_FILES[area]
    const actual = caps[area]
    if (actual === null) return `${file} has no readable CAP_BYTES constant`
    const tech = documented[area]
    if (tech !== actual) {
      return `conductor/tech-stack.md documents ${tech === null ? "no" : tech} KB for ${area} modules, but ${file} enforces ${actual} KB`
    }
    for (const claim of claims.filter((item) => item.area === area)) {
      if (claim.kb !== actual) {
        return `conductor/workflow.md ${claim.label} documents ${claim.kb === null ? "no" : claim.kb} KB, but ${file} enforces ${actual} KB`
      }
    }
  }
  return null
}

export function parsePackageScripts(source: string): Record<string, string> {
  const parsed: unknown = JSON.parse(source)
  if (typeof parsed !== "object" || parsed === null) return {}
  const scripts = (parsed as { scripts?: unknown }).scripts
  if (typeof scripts !== "object" || scripts === null) return {}
  const out: Record<string, string> = {}
  for (const [name, value] of Object.entries(scripts)) {
    if (typeof value === "string") out[name] = value
  }
  return out
}

export function parseVerifyPhaseClaim(workflowDoc: string): string | null {
  const match = /verify_phase:\s*"([^"]+)"/.exec(workflowDoc)
  return match?.[1] ?? null
}

export function checkVerifyCommand(
  workflowDoc: string,
  packageJson: string,
  workflows: Record<string, string>,
): string | null {
  const scripts = parsePackageScripts(packageJson)
  const verify = scripts.verify
  const build = scripts.build
  if (!verify) return "package.json has no verify script"
  if (!build) return "package.json has no build script"
  const expected = "bun run verify && bun run build"
  const claim = parseVerifyPhaseClaim(workflowDoc)
  if (claim !== expected) {
    return `conductor/workflow.md verify_phase is ${claim ?? "missing"}, expected "${expected}" from package.json scripts`
  }
  for (const token of [
    "bun run check",
    "bun test",
    "biome check",
    "bun run gate:determinism",
  ]) {
    if (!verify.includes(token)) {
      return `package.json verify script no longer includes ${token} claimed by conductor/workflow.md`
    }
  }
  for (const [name, source] of Object.entries(workflows)) {
    if (
      ["ci.yml", "deploy.yml", "server-image.yml"].includes(name) &&
      !source.includes("run: bun run verify")
    ) {
      return `${name} does not run "bun run verify" as claimed by conductor/workflow.md`
    }
  }
  return null
}

function currentCaps(): Record<CapArea, number | null> {
  const caps: Record<CapArea, number | null> = {
    client: null,
    sim: null,
    "ui-regression": null,
    css: null,
    server: null,
    voxel: null,
  }
  for (const area of CAP_AREAS) {
    caps[area] = parseCapTestKb(read(CAP_TEST_FILES[area]))
  }
  return caps
}

describe("living docs match their sources", () => {
  test("README Bun version matches every workflow pin", () => {
    expect(
      checkBunPins(read("README.md"), parseWorkflowBunPins(readWorkflows())),
    ).toBeNull()
  })

  test("README roster count matches ALL_SPECIES.length", () => {
    expect(ALL_SPECIES.length).toBeGreaterThan(0)
    expect(checkSpeciesCount(read("README.md"), ALL_SPECIES.length)).toBeNull()
  })

  test("branch catalog has 60 unique signatures and README names every line", () => {
    expect(BRANCHES.length).toBe(60)
    expect(new Set(BRANCHES.map((b) => b.signatureMove)).size).toBe(60)
    expect(DISCOVERY_SPECIES).toHaveLength(21)
    const readme = read("README.md")
    for (const species of DISCOVERY_SPECIES) {
      expect(readme, `README names ${species.displayName}`).toContain(
        species.displayName,
      )
    }
  })

  test("README and save-schema versions match SAVE_VERSION", () => {
    expect(SAVE_VERSION).toBeGreaterThan(0)
    expect(
      checkSaveVersion(
        read("README.md"),
        read("docs/save-schema.md"),
        SAVE_VERSION,
      ),
    ).toBeNull()
  })

  test("documented module caps match every cap test constant", () => {
    expect(
      checkModuleCaps(
        read("conductor/workflow.md"),
        read("conductor/tech-stack.md"),
        currentCaps(),
      ),
    ).toBeNull()
  })

  test("workflow verification-command claims match package.json and CI", () => {
    expect(
      checkVerifyCommand(
        read("conductor/workflow.md"),
        read("package.json"),
        readWorkflows(),
      ),
    ).toBeNull()
  })

  test("living docs name the canonical API origin and exclude the retired host", () => {
    expect(
      LIVING_ORIGIN_DOCS.every(
        (file) => !file.replace(/\\/g, "/").startsWith("conductor/archive/"),
      ),
    ).toBe(true)
    expect(checkCanonicalOrigins(readLivingOriginDocs())).toEqual([])
  })
})

describe("drift fixtures fail clearly and name the responsible files", () => {
  test("Bun pin drift in README is reported", () => {
    const report = checkBunPins(
      read("README.md").replace(/Bun \d+(?:\.\d+)+/, "Bun 1.3+"),
      parseWorkflowBunPins(readWorkflows()),
    )
    expect(report).not.toBeNull()
    expect(report).toContain("README.md")
    expect(report).toContain(".github/workflows/")
    expect(report).toContain("1.3+")
  })

  test("workflow Bun pin disagreement is reported with both files", () => {
    const report = checkBunPins(read("README.md"), {
      "ci.yml": ["1.4.4"],
      "deploy.yml": ["1.4.3"],
    })
    expect(report).not.toBeNull()
    expect(report).toContain("ci.yml")
    expect(report).toContain("deploy.yml")
  })

  test("quoted bun-version pins are parsed and match README", () => {
    const pins = parseWorkflowBunPins({
      "ci.yml": 'bun-version: "1.4.4"',
      "deploy.yml": "bun-version: '1.4.4'",
    })
    expect(pins).toEqual({ "ci.yml": ["1.4.4"], "deploy.yml": ["1.4.4"] })
    expect(checkBunPins(read("README.md"), pins)).toBeNull()
  })

  test("a workflow missing its bun-version pin is reported by name", () => {
    const pins = parseWorkflowBunPins({
      "ci.yml": "bun-version: 1.4.4",
      "deploy.yml": "runs-on: ubuntu-latest",
    })
    expect(pins["deploy.yml"]).toEqual([])
    const report = checkBunPins(read("README.md"), pins)
    expect(report).not.toBeNull()
    expect(report).toContain("deploy.yml")
  })

  test("a quoted workflow pin still detects README drift", () => {
    const pins = parseWorkflowBunPins({ "ci.yml": 'bun-version: "1.4.4"' })
    const report = checkBunPins(
      read("README.md").replace(/Bun \d+(?:\.\d+)+/, "Bun 1.3+"),
      pins,
    )
    expect(report).not.toBeNull()
    expect(report).toContain("README.md")
    expect(report).toContain("1.3+")
  })

  test("species count drift is reported", () => {
    const report = checkSpeciesCount(
      read("README.md").replace(
        /roster is \d+ species/,
        "roster is 15 species",
      ),
      ALL_SPECIES.length,
    )
    expect(report).not.toBeNull()
    expect(report).toContain("README.md")
    expect(report).toContain("15")
    expect(report).toContain(String(ALL_SPECIES.length))
    expect(report).toContain("packages/sim/src/species/catalog.ts")
  })

  test("README save version drift is reported", () => {
    const report = checkSaveVersion(
      read("README.md").replace(
        /migrates\s+to\s+v\d+/,
        `migrates to v${SAVE_VERSION + 1}`,
      ),
      read("docs/save-schema.md"),
      SAVE_VERSION,
    )
    expect(report).not.toBeNull()
    expect(report).toContain("README.md")
    expect(report).toContain(`v${SAVE_VERSION + 1}`)
    expect(report).toContain("packages/sim/src/save/schema.ts")
    expect(report).toContain("docs/save-schema.md")
  })

  test("save-schema doc drift is reported", () => {
    const doc = read("docs/save-schema.md").replace(
      `current: ${SAVE_VERSION} (SAVE_VERSION)`,
      `current: ${SAVE_VERSION + 1} (SAVE_VERSION)`,
    )
    const report = checkSaveVersion(read("README.md"), doc, SAVE_VERSION)
    expect(report).not.toBeNull()
    expect(report).toContain("docs/save-schema.md")
    expect(report).toContain("packages/sim/src/save/schema.ts")
  })

  test("tech-stack module cap drift names the doc and test file", () => {
    const techStack = read("conductor/tech-stack.md").replace(
      /client non-test TS — \*\*\d+ KB\*\*/,
      "client non-test TS — **99 KB**",
    )
    const report = checkModuleCaps(
      read("conductor/workflow.md"),
      techStack,
      currentCaps(),
    )
    expect(report).not.toBeNull()
    expect(report).toContain("conductor/tech-stack.md")
    expect(report).toContain("99")
    expect(report).toContain("apps/client/src/module-size.test.ts")
  })

  test("workflow module cap drift names the doc and test file", () => {
    const workflow = read("conductor/workflow.md").replace(
      /`apps\/server` stays at or under \*\*\d+ KB\*\*/,
      "`apps/server` stays at or under **99 KB**",
    )
    const report = checkModuleCaps(
      workflow,
      read("conductor/tech-stack.md"),
      currentCaps(),
    )
    expect(report).not.toBeNull()
    expect(report).toContain("conductor/workflow.md")
    expect(report).toContain("99")
    expect(report).toContain("apps/server/src/module-size.test.ts")
  })

  test("verification-command drift in workflow docs is reported", () => {
    const report = checkVerifyCommand(
      read("conductor/workflow.md").replace(
        'verify_phase: "bun run verify && bun run build"',
        'verify_phase: "bun run verify"',
      ),
      read("package.json"),
      readWorkflows(),
    )
    expect(report).not.toBeNull()
    expect(report).toContain("conductor/workflow.md")
    expect(report).toContain("package.json")
    expect(report).toContain("bun run verify && bun run build")
  })

  test("retired API host in a living doc is reported with the filename", () => {
    const file = "docs/runbooks/live-pvp-launch.md"
    const report = checkCanonicalOrigins(
      livingDocsWith(
        file,
        read(file).replace(CANONICAL_API_ORIGIN, `https://${RETIRED_API_HOST}`),
      ),
    )
    expect(report).toHaveLength(1)
    expect(report[0]).toContain(file)
    expect(report[0]).toContain(RETIRED_API_HOST)
  })

  test("retired host case, protocol, and query-suffix variants all fail", () => {
    const file = "README.md"
    const variants = [
      `http://${RETIRED_API_HOST.toUpperCase()}/health`,
      `wss://${RETIRED_API_HOST}/live`,
      `https://${RETIRED_API_HOST}?probe=1`,
    ]
    for (const variant of variants) {
      const report = checkCanonicalOrigins(
        livingDocsWith(file, `${read(file)}\n${variant}\n`),
      )
      expect(report).toHaveLength(1)
      expect(report[0]).toContain(file)
      expect(report[0]).toContain(RETIRED_API_HOST)
    }
  })

  test("a living doc missing the canonical origin is reported by name", () => {
    const file = "docs/ops/production-checks.md"
    const report = checkCanonicalOrigins(
      livingDocsWith(file, read(file).replaceAll(CANONICAL_API_ORIGIN, "")),
    )
    expect(report).toHaveLength(1)
    expect(report[0]).toContain(file)
    expect(report[0]).toContain(CANONICAL_API_ORIGIN)
  })

  test("every living-doc target fails on retired-host and missing-origin drift", () => {
    for (const file of LIVING_ORIGIN_DOCS) {
      const content = read(file)
      const retired = checkCanonicalOrigins(
        livingDocsWith(
          file,
          `${content}\nhttps://${RETIRED_API_HOST}?probe=1\n`,
        ),
      )
      expect(retired).toHaveLength(1)
      expect(retired[0]).toContain(file)
      const missing = checkCanonicalOrigins(
        livingDocsWith(file, content.replaceAll(CANONICAL_API_ORIGIN, "")),
      )
      expect(missing).toHaveLength(1)
      expect(missing[0]).toContain(file)
    }
  })

  test("archived history with the retired host is excluded from the guard", () => {
    const archive =
      "conductor/archive/20261027-prod-api-wiring/verification/phase-3.md"
    expect(
      checkCanonicalOrigins({
        ...readLivingOriginDocs(),
        [archive]: `VITE_API_ORIGIN=https://${RETIRED_API_HOST}`,
      }),
    ).toEqual([])
  })
})
